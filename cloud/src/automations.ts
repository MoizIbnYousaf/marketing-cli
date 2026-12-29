import { parseJsonColumn, toBool, type Db, type DispatchJobRow } from "./db.ts";
import { refreshRepeatInFinalize, type OAuthRuntimeOptions } from "./oauth.ts";
import type { PostPublishedEvent } from "./dispatcher.ts";
import { ProviderRegistry, type ProviderContext } from "./providers.ts";
import type { TokenVault } from "./vault.ts";

export const EVERGREEN_GRACE_SECONDS = 7_200; // 2-hour reanchor_interval grace window
export const DEFAULT_UNREPOST_AFTER_SECONDS = 43_200; // 12 hours automatic un-retweet

export interface EngagementRow {
  id: string;
  parent_post_id: string;
  child_post_id: string | null;
  target_account_id: string | null;
  kind: "quote" | "auto_plug" | "auto_repost" | "first_comment" | "evergreen";
  offset_seconds: number;
  threshold_metric: string | null;
  threshold_value: number | null;
  max_polls: number;
  polls_done: number;
  unrepost_after_seconds: number | null;
  follows_parent: unknown;
  config_json: unknown;
  state: string;
  armed_at: string | null;
  executed_at: string | null;
  remote_id: string | null;
}

/**
 * Clean-room evergreen `reanchor_interval` with a 2-hour grace window.
 * If downtime or a late edit leaves the next cadence occurrence >2h in the past,
 * jumps cleanly to the next future boundary (preserving time-of-day cadence)
 * instead of machine-gunning missed intervals.
 */
export function reanchorEvergreenInterval(
  lastDueIso: string,
  intervalInDays: number,
  nowIso: string,
  graceSeconds: number = EVERGREEN_GRACE_SECONDS,
): { nextDueAt: string; reanchored: boolean; skippedIntervals: number } {
  if (!Number.isInteger(intervalInDays) || intervalInDays < 1) {
    throw new Error(`Invalid interval_in_days: ${intervalInDays}`);
  }
  const intervalMs = intervalInDays * 86_400_000;
  const graceMs = graceSeconds * 1000;
  const lastMs = Date.parse(lastDueIso);
  const nowMs = Date.parse(nowIso);

  let candidateMs = lastMs + intervalMs;
  if (nowMs - candidateMs <= graceMs) {
    return {
      nextDueAt: new Date(candidateMs).toISOString(),
      reanchored: false,
      skippedIntervals: 0,
    };
  }

  let skippedIntervals = 0;
  while (candidateMs <= nowMs) {
    candidateMs += intervalMs;
    skippedIntervals++;
  }
  return {
    nextDueAt: new Date(candidateMs).toISOString(),
    reanchored: true,
    skippedIntervals,
  };
}

/**
 * Account-level STOP opt-out registry surviving OAuth token reconnects.
 */
export async function recordOptOut(
  db: Db,
  params: {
    platform: string;
    accountExternalId: string;
    senderExternalId: string;
    reason?: string;
    nowIso?: string;
  },
): Promise<void> {
  await db.execute(
    `INSERT INTO automation_opt_outs (platform, account_external_id, sender_external_id, reason, created_at)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (platform, account_external_id, sender_external_id) DO UPDATE SET reason = EXCLUDED.reason`,
    [
      params.platform,
      params.accountExternalId,
      params.senderExternalId,
      params.reason ?? "STOP",
      params.nowIso ?? new Date().toISOString(),
    ],
  );
}

export async function isOptedOut(
  db: Db,
  platform: string,
  accountExternalId: string,
  senderExternalId: string,
): Promise<boolean> {
  const row = await db.queryOne<{ reason: string }>(
    `SELECT reason FROM automation_opt_outs
     WHERE platform = $1 AND account_external_id = $2 AND sender_external_id = $3`,
    [platform, accountExternalId, senderExternalId],
  );
  return row !== null;
}

/**
 * Arms all waiting growth engagements attached to a newly published parent post:
 * - auto_plug: schedules metric-threshold check job
 * - auto_repost: schedules delayed retweet job (which in turn schedules 12h auto_unrepost)
 * - quote (follows_parent): populates child post quote_post_url + due_at across Social Sets
 * - first_comment: schedules delayed first comment part
 * - evergreen: schedules next cadence occurrence with 2h reanchor_interval protection
 */
export async function armEngagementsOnPublish(
  db: Db,
  event: PostPublishedEvent,
): Promise<{ armedEngagementIds: string[]; enqueuedJobs: string[] }> {
  const engagements = await db.query<EngagementRow>(
    `SELECT * FROM post_engagements WHERE parent_post_id = $1 AND state = 'waiting'`,
    [event.postId],
  );

  const publishedMs = Date.parse(event.publishedAtIso);
  const armedEngagementIds: string[] = [];
  const enqueuedJobs: string[] = [];

  for (const eng of engagements) {
    const runAtIso = new Date(publishedMs + Number(eng.offset_seconds) * 1000).toISOString();
    const targetAccountId = eng.target_account_id ?? event.accountId;

    await db.execute(
      `UPDATE post_engagements SET state = 'armed', armed_at = $1, updated_at = $1 WHERE id = $2`,
      [event.publishedAtIso, eng.id],
    );
    armedEngagementIds.push(eng.id);

    if (eng.kind === "auto_plug") {
      const idem = `auto_plug:${eng.id}:poll:0`;
      await db.execute(
        `INSERT INTO dispatch_jobs (
           job_kind, social_set_id, account_id, post_id, part_index,
           idempotency_key, dispatch_phase, run_at, payload_json, updated_at
         ) VALUES ('auto_plug_check', $1, $2, $3, 0, $4, 'queued', $5, $6, $7)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          event.socialSetId,
          targetAccountId,
          event.postId,
          idem,
          runAtIso,
          JSON.stringify({
            engagement_id: eng.id,
            platform: event.platform,
            root_published_id: event.rootPublishedId,
            root_published_url: event.rootPublishedUrl,
          }),
          event.publishedAtIso,
        ],
      );
      enqueuedJobs.push(idem);
    } else if (eng.kind === "auto_repost") {
      const idem = `auto_repost:${eng.id}`;
      await db.execute(
        `INSERT INTO dispatch_jobs (
           job_kind, social_set_id, account_id, post_id, part_index,
           idempotency_key, dispatch_phase, run_at, payload_json, updated_at
         ) VALUES ('auto_repost', $1, $2, $3, 0, $4, 'queued', $5, $6, $7)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          event.socialSetId,
          targetAccountId,
          event.postId,
          idem,
          runAtIso,
          JSON.stringify({
            engagement_id: eng.id,
            platform: event.platform,
            root_published_id: event.rootPublishedId,
          }),
          event.publishedAtIso,
        ],
      );
      enqueuedJobs.push(idem);
    } else if (eng.kind === "quote" && toBool(eng.follows_parent) && eng.child_post_id) {
      // Cross-social-set follows_parent quote arming
      await db.execute(
        `UPDATE post_parts SET quote_post_url = $1, updated_at = $2
         WHERE post_id = $3 AND part_index = 0`,
        [event.rootPublishedUrl, event.publishedAtIso, eng.child_post_id],
      );
      await db.execute(
        `UPDATE posts SET due_at = $1, updated_at = $2 WHERE id = $3`,
        [runAtIso, event.publishedAtIso, eng.child_post_id],
      );
      const child = await db.queryOne<{ social_set_id: string }>(
        `SELECT social_set_id FROM posts WHERE id = $1`,
        [eng.child_post_id],
      );
      const idem = `follows_parent_quote:${eng.id}`;
      await db.execute(
        `INSERT INTO dispatch_jobs (
           job_kind, social_set_id, account_id, post_id, part_index,
           idempotency_key, dispatch_phase, run_at, payload_json, updated_at
         ) VALUES ('follows_parent_quote', $1, $2, $3, 0, $4, 'queued', $5, $6, $7)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          child?.social_set_id ?? event.socialSetId,
          targetAccountId,
          eng.child_post_id,
          idem,
          runAtIso,
          JSON.stringify({
            engagement_id: eng.id,
            parent_post_id: event.postId,
            quote_post_url: event.rootPublishedUrl,
          }),
          event.publishedAtIso,
        ],
      );
      enqueuedJobs.push(idem);
    } else if (eng.kind === "first_comment") {
      const idem = `first_comment:${eng.id}`;
      await db.execute(
        `INSERT INTO dispatch_jobs (
           job_kind, social_set_id, account_id, post_id, part_index,
           idempotency_key, dispatch_phase, run_at, payload_json, updated_at
         ) VALUES ('publish_part', $1, $2, $3, 1, $4, 'queued', $5, $6, $7)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          event.socialSetId,
          targetAccountId,
          event.postId,
          idem,
          runAtIso,
          JSON.stringify({ engagement_id: eng.id, platform: event.platform }),
          event.publishedAtIso,
        ],
      );
      enqueuedJobs.push(idem);
    }
  }

  // Evergreen cadence check on the post itself
  const postRow = await db.queryOne<{ interval_in_days: number | null; due_at: string | null }>(
    `SELECT interval_in_days, due_at FROM posts WHERE id = $1`,
    [event.postId],
  );
  if (postRow?.interval_in_days && Number(postRow.interval_in_days) >= 1) {
    const baseDue = postRow.due_at ?? event.publishedAtIso;
    const { nextDueAt } = reanchorEvergreenInterval(
      baseDue,
      Number(postRow.interval_in_days),
      event.publishedAtIso,
    );
    const idem = `evergreen:${event.postId}:${nextDueAt}`;
    await db.execute(
      `INSERT INTO dispatch_jobs (
         job_kind, social_set_id, account_id, post_id, part_index,
         idempotency_key, dispatch_phase, run_at, payload_json, updated_at
       ) VALUES ('evergreen_spawn', $1, $2, $3, 0, $4, 'queued', $5, $6, $7)
       ON CONFLICT (idempotency_key) DO NOTHING`,
      [
        event.socialSetId,
        event.accountId,
        event.postId,
        idem,
        nextDueAt,
        JSON.stringify({ interval_in_days: Number(postRow.interval_in_days) }),
        event.publishedAtIso,
      ],
    );
    enqueuedJobs.push(idem);
  }

  return { armedEngagementIds, enqueuedJobs };
}

export interface AutomationExecutionResult {
  action: "fired" | "repolled" | "cleaned" | "blocked_opt_out" | "reanchored" | "failed";
  detail?: string;
  enqueuedJobKey?: string;
  remoteId?: string;
  nextDueAt?: string;
}

export async function executeAutomationJob(
  db: Db,
  vault: TokenVault,
  providers: ProviderRegistry,
  job: DispatchJobRow,
  options: {
    fetchFn?: typeof fetch;
    now?: () => Date;
    oauthOptions?: OAuthRuntimeOptions;
  } = {},
): Promise<AutomationExecutionResult> {
  const now = (options.now ?? (() => new Date()))();
  const nowIso = now.toISOString();
  const fetchFn = options.fetchFn ?? fetch;
  const payload = parseJsonColumn<Record<string, unknown>>(job.payload_json, {});

  if (job.job_kind === "evergreen_spawn" && job.post_id) {
    const post = await db.queryOne<{
      id: string;
      due_at: string | null;
      interval_in_days: number | null;
    }>(`SELECT id, due_at, interval_in_days FROM posts WHERE id = $1`, [job.post_id]);
    if (!post || !post.interval_in_days) {
      await db.execute(`UPDATE dispatch_jobs SET dispatch_phase = 'done', updated_at = $1 WHERE id = $2`, [nowIso, job.id]);
      return { action: "cleaned", detail: "Post is no longer evergreen" };
    }
    const { nextDueAt, reanchored, skippedIntervals } = reanchorEvergreenInterval(
      post.due_at ?? job.run_at,
      Number(post.interval_in_days),
      nowIso,
    );
    await db.execute(
      `UPDATE posts SET due_at = $1, last_reanchored_at = $2, updated_at = $3 WHERE id = $4`,
      [nextDueAt, reanchored ? nowIso : null, nowIso, post.id],
    );
    await db.execute(
      `UPDATE dispatch_jobs SET dispatch_phase = 'done', leased_by = NULL, lease_until = NULL, updated_at = $1 WHERE id = $2`,
      [nowIso, job.id],
    );
    return {
      action: reanchored ? "reanchored" : "fired",
      nextDueAt,
      detail: reanchored
        ? `Reanchored evergreen cadence skipping ${skippedIntervals} missed interval(s)`
        : "Evergreen cadence scheduled cleanly",
    };
  }

  const engagementId = String(payload.engagement_id ?? "");
  const eng = engagementId
    ? await db.queryOne<EngagementRow>(`SELECT * FROM post_engagements WHERE id = $1`, [engagementId])
    : null;
  if (!eng) {
    await db.execute(`UPDATE dispatch_jobs SET dispatch_phase = 'dead', updated_at = $1 WHERE id = $2`, [nowIso, job.id]);
    return { action: "failed", detail: "Engagement row not found" };
  }

  const config = parseJsonColumn<Record<string, unknown>>(eng.config_json, {});
  const platform = String(payload.platform ?? config.platform ?? "x");
  const accountId = job.account_id ?? eng.target_account_id;

  // Enforce account-level STOP opt-out registry before any automated outreach/reply
  const targetRecipient = String(config.recipient_external_id ?? config.sender_external_id ?? "");
  if (accountId && targetRecipient) {
    const optedOut = await isOptedOut(db, platform, accountId, targetRecipient);
    if (optedOut) {
      await db.execute(
        `UPDATE post_engagements SET state = 'cancelled', updated_at = $1 WHERE id = $2`,
        [nowIso, eng.id],
      );
      await db.execute(
        `UPDATE dispatch_jobs SET dispatch_phase = 'done', leased_by = NULL, lease_until = NULL, updated_at = $1 WHERE id = $2`,
        [nowIso, job.id],
      );
      return { action: "blocked_opt_out", detail: `Recipient ${targetRecipient} opted out (STOP)` };
    }
  }

  const provider = providers.get(platform);
  if (!provider || !accountId) {
    await db.execute(`UPDATE dispatch_jobs SET dispatch_phase = 'dead', updated_at = $1 WHERE id = $2`, [nowIso, job.id]);
    return { action: "failed", detail: "Missing provider or account" };
  }

  if (job.job_kind === "auto_plug_check") {
    const rootPublishedId = String(payload.root_published_id ?? "");
    const { result: metrics } = await refreshRepeatInFinalize(
      db,
      vault,
      accountId,
      async (tok) => {
        const ctx: ProviderContext = {
          account: {
            accountId: tok.accountId,
            platform: tok.platform,
            handle: tok.handle,
            accessToken: tok.accessToken,
          },
          fetchFn,
        };
        const readings = await provider.results(ctx, [rootPublishedId], [0]);
        return { kind: "ok", readings };
      },
      { fetchFn, now: options.now, ...(options.oauthOptions ?? {}) },
    );

    const reading = metrics.readings[0];
    const metricName = eng.threshold_metric ?? "likes";
    const thresholdVal = Number(eng.threshold_value ?? 1);
    const currentVal =
      metricName === "reposts"
        ? (reading?.reposts ?? 0)
        : metricName === "replies"
          ? (reading?.replies ?? 0)
          : (reading?.likes ?? 0);

    if (currentVal >= thresholdVal) {
      const plugText = String(config.text ?? "");
      const { result: pub } = await refreshRepeatInFinalize(
        db,
        vault,
        accountId,
        async (tok) => {
          const ctx: ProviderContext = {
            account: {
              accountId: tok.accountId,
              platform: tok.platform,
              handle: tok.handle,
              accessToken: tok.accessToken,
            },
            fetchFn,
          };
          return provider.publish_part(
            ctx,
            {
              part_index: 99,
              text: plugText,
              delay_minutes: 0,
              media_ids: [],
              provider_options: {},
            },
            rootPublishedId,
            [],
            `auto_plug_reply:${eng.id}`,
          );
        },
        { fetchFn, now: options.now, ...(options.oauthOptions ?? {}) },
      );

      if (pub.kind === "Published" || pub.kind === "PublishedWithError") {
        await db.execute(
          `UPDATE post_engagements
           SET state = 'fired', executed_at = $1, remote_id = $2, polls_done = polls_done + 1, updated_at = $1
           WHERE id = $3`,
          [nowIso, pub.remote_id, eng.id],
        );
        await db.execute(
          `UPDATE dispatch_jobs SET dispatch_phase = 'done', leased_by = NULL, lease_until = NULL, updated_at = $1 WHERE id = $2`,
          [nowIso, job.id],
        );
        return { action: "fired", remoteId: pub.remote_id, detail: `Threshold met (${metricName}=${currentVal}>=${thresholdVal})` };
      }
      return { action: "failed", detail: `Auto-plug reply failed: ${pub.kind}` };
    }

    const nextPolls = Number(eng.polls_done) + 1;
    await db.execute(
      `UPDATE post_engagements SET polls_done = $1, updated_at = $2 WHERE id = $3`,
      [nextPolls, nowIso, eng.id],
    );
    if (nextPolls < Number(eng.max_polls)) {
      const nextRunAt = new Date(now.getTime() + 3600_000).toISOString();
      await db.execute(
        `UPDATE dispatch_jobs
         SET dispatch_phase = 'queued', run_at = $1, leased_by = NULL, lease_until = NULL, updated_at = $2
         WHERE id = $3`,
        [nextRunAt, nowIso, job.id],
      );
      return { action: "repolled", detail: `Metric ${metricName}=${currentVal} < ${thresholdVal}; poll ${nextPolls}/${eng.max_polls}` };
    }

    await db.execute(
      `UPDATE post_engagements SET state = 'cleaned', updated_at = $1 WHERE id = $2`,
      [nowIso, eng.id],
    );
    await db.execute(
      `UPDATE dispatch_jobs SET dispatch_phase = 'done', leased_by = NULL, lease_until = NULL, updated_at = $1 WHERE id = $2`,
      [nowIso, job.id],
    );
    return { action: "cleaned", detail: "Auto-plug max polls reached without crossing threshold" };
  }

  if (job.job_kind === "auto_repost") {
    const rootPublishedId = String(payload.root_published_id ?? "");
    const { result: rt } = await refreshRepeatInFinalize(
      db,
      vault,
      accountId,
      async (tok) => {
        const ctx: ProviderContext = {
          account: {
            accountId: tok.accountId,
            platform: tok.platform,
            handle: tok.handle,
            accessToken: tok.accessToken,
          },
          fetchFn,
        };
        const r = provider.repost ? await provider.repost(ctx, rootPublishedId) : { ok: false, detail: "repost unsupported" };
        return { kind: r.ok ? "ok" : "err", ...r };
      },
      { fetchFn, now: options.now, ...(options.oauthOptions ?? {}) },
    );

    if (!rt.ok) {
      await db.execute(`UPDATE dispatch_jobs SET dispatch_phase = 'dead', last_error = $1, updated_at = $2 WHERE id = $3`, [rt.detail ?? "repost failed", nowIso, job.id]);
      return { action: "failed", detail: rt.detail };
    }

    const unrepostAfterSec = Number(eng.unrepost_after_seconds ?? DEFAULT_UNREPOST_AFTER_SECONDS);
    const unrepostRunAt = new Date(now.getTime() + unrepostAfterSec * 1000).toISOString();
    const unrepostKey = `auto_unrepost:${eng.id}`;

    await db.execute(
      `UPDATE post_engagements
       SET state = 'fired', executed_at = $1, remote_id = $2, updated_at = $1
       WHERE id = $3`,
      [nowIso, rt.remote_id ?? rootPublishedId, eng.id],
    );
    await db.execute(
      `INSERT INTO dispatch_jobs (
         job_kind, social_set_id, account_id, post_id, part_index,
         idempotency_key, dispatch_phase, run_at, payload_json, updated_at
       ) VALUES ('auto_unrepost', $1, $2, $3, 0, $4, 'queued', $5, $6, $7)
       ON CONFLICT (idempotency_key) DO NOTHING`,
      [
        job.social_set_id,
        accountId,
        job.post_id,
        unrepostKey,
        unrepostRunAt,
        JSON.stringify({
          engagement_id: eng.id,
          platform,
          root_published_id: rootPublishedId,
        }),
        nowIso,
      ],
    );
    await db.execute(
      `UPDATE dispatch_jobs SET dispatch_phase = 'done', leased_by = NULL, lease_until = NULL, updated_at = $1 WHERE id = $2`,
      [nowIso, job.id],
    );
    return {
      action: "fired",
      remoteId: rt.remote_id ?? rootPublishedId,
      enqueuedJobKey: unrepostKey,
      nextDueAt: unrepostRunAt,
    };
  }

  if (job.job_kind === "auto_unrepost") {
    const rootPublishedId = String(payload.root_published_id ?? eng.remote_id ?? "");
    const { result: ur } = await refreshRepeatInFinalize(
      db,
      vault,
      accountId,
      async (tok) => {
        const ctx: ProviderContext = {
          account: {
            accountId: tok.accountId,
            platform: tok.platform,
            handle: tok.handle,
            accessToken: tok.accessToken,
          },
          fetchFn,
        };
        const r = provider.unrepost ? await provider.unrepost(ctx, rootPublishedId) : { ok: false, detail: "unrepost unsupported" };
        return { kind: r.ok ? "ok" : "err", ...r };
      },
      { fetchFn, now: options.now, ...(options.oauthOptions ?? {}) },
    );

    if (!ur.ok) {
      await db.execute(`UPDATE dispatch_jobs SET dispatch_phase = 'dead', last_error = $1, updated_at = $2 WHERE id = $3`, [ur.detail ?? "unrepost failed", nowIso, job.id]);
      return { action: "failed", detail: ur.detail };
    }
    await db.execute(
      `UPDATE post_engagements SET state = 'cleaned', updated_at = $1 WHERE id = $2`,
      [nowIso, eng.id],
    );
    await db.execute(
      `UPDATE dispatch_jobs SET dispatch_phase = 'done', leased_by = NULL, lease_until = NULL, updated_at = $1 WHERE id = $2`,
      [nowIso, job.id],
    );
    return { action: "cleaned", detail: "Auto-retweet removed after 12h" };
  }

  return { action: "cleaned" };
}
