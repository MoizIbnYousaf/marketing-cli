import { parseJsonColumn, toBool, type Db, type DispatchJobRow } from "./db.ts";
import { AccountDisconnectedError, refreshRepeatInFinalize, type OAuthRuntimeOptions } from "./oauth.ts";
import {
  ProviderRegistry,
  type MediaAssetForProvider,
  type PartToPublish,
  type ProviderContext,
  type R2ChunkReader,
} from "./providers.ts";
import { streamR2Chunks, verifyR2Object } from "./r2.ts";
import { verifyPostSealFromDb } from "./seal.ts";
import type { TokenVault } from "./vault.ts";

export const DEFAULT_LATE_AFTER_SECONDS = 10_800; // 3 hours
export const DEFAULT_LEASE_SECONDS = 180;
export const MAX_MEDIA_POLL_CHECKS = 90;
export const MIN_MEDIA_POLL_INTERVAL_SECONDS = 20;
export const DEFAULT_VIDEO_POLL_TIMEOUT_SECONDS = 1200;

export interface WallClockParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function parseWallClock(localWall: string): WallClockParts {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(localWall.trim());
  if (!m) {
    throw new Error(`Invalid local_schedule_wall format (expected YYYY-MM-DDTHH:MM:SS): ${localWall}`);
  }
  return {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
    hour: Number(m[4]),
    minute: Number(m[5]),
    second: Number(m[6] ?? "0"),
  };
}

function zonedPartsAt(epochMs: number, ianaTz: string): WallClockParts {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: ianaTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = fmt.formatToParts(new Date(epochMs));
  const get = (t: string): number => Number(parts.find((p) => p.type === t)?.value ?? "0");
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour") % 24,
    minute: get("minute"),
    second: get("second"),
  };
}

function wallToPseudoUtcMs(p: WallClockParts): number {
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

/**
 * DST-safe local_schedule_wall + IANA timezone -> UTC RFC 3339 instant.
 * - Spring-forward nonexistent wall times (e.g. 02:30 on US spring-forward) shift forward
 *   to the first valid instant after the gap (03:00 EDT).
 * - Fall-back ambiguous wall times (e.g. 01:30 occurring twice) deterministically pick
 *   the FIRST occurrence (DST / earlier UTC instant).
 */
export function computeUtcDueAt(localWall: string, ianaTz: string): string {
  const target = parseWallClock(localWall);
  const targetPseudo = wallToPseudoUtcMs(target);

  // Sample offsets across +/-2h to discover both sides of any DST transition.
  const probeOffsets = [-3 * 3600_000, -1 * 3600_000, 0, 1 * 3600_000, 3 * 3600_000];
  const exactMatches: number[] = [];

  for (const shift of probeOffsets) {
    let guess = targetPseudo + shift;
    for (let iter = 0; iter < 5; iter++) {
      const actual = zonedPartsAt(guess, ianaTz);
      const diff = targetPseudo - wallToPseudoUtcMs(actual);
      if (diff === 0) break;
      guess += diff;
    }
    const verify = zonedPartsAt(guess, ianaTz);
    if (wallToPseudoUtcMs(verify) === targetPseudo && !exactMatches.includes(guess)) {
      exactMatches.push(guess);
    }
  }

  if (exactMatches.length > 0) {
    // Deterministic earliest occurrence (picks first occurrence on fall-back).
    exactMatches.sort((a, b) => a - b);
    return new Date(exactMatches[0]!).toISOString();
  }

  // Spring-forward nonexistent wall time: binary-search in whole seconds for the exact
  // transition instant so we land on the first valid second after the gap (e.g. 03:00:00 EDT).
  let loSec = Math.floor((targetPseudo - 14 * 3600_000) / 1000);
  let hiSec = Math.floor((targetPseudo + 14 * 3600_000) / 1000);
  while (wallToPseudoUtcMs(zonedPartsAt(loSec * 1000, ianaTz)) >= targetPseudo) loSec -= 3600;
  while (wallToPseudoUtcMs(zonedPartsAt(hiSec * 1000, ianaTz)) < targetPseudo) hiSec += 3600;
  while (hiSec - loSec > 1) {
    const midSec = Math.floor((loSec + hiSec) / 2);
    if (wallToPseudoUtcMs(zonedPartsAt(midSec * 1000, ianaTz)) < targetPseudo) {
      loSec = midSec;
    } else {
      hiSec = midSec;
    }
  }
  return new Date(hiSec * 1000).toISOString();
}

export interface PostPublishedEvent {
  postId: string;
  socialSetId: string;
  platform: string;
  accountId: string;
  rootPublishedId: string;
  rootPublishedUrl: string;
  publishedAtIso: string;
}

export interface DispatchOutcome {
  jobId: number;
  postId: string | null;
  status:
    | "posted"
    | "published_with_error"
    | "delayed_next_part"
    | "pending_media"
    | "late"
    | "unclear"
    | "rolled_back"
    | "failed"
    | "requeued"
    | "seal_invalid"
    | "skipped";
  detail?: string;
  publishedIds?: string[];
  rolledBackIds?: string[];
}

export interface DispatcherOptions {
  db: Db;
  vault: TokenVault;
  sealKey: string | Buffer;
  providers?: ProviderRegistry;
  fetchFn?: typeof fetch;
  r2Reader?: R2ChunkReader;
  verifyRemoteR2?: boolean;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  oauthOptions?: OAuthRuntimeOptions;
  lateAfterSeconds?: number;
  leaseSeconds?: number;
  videoPollTimeoutSeconds?: number;
  atomicRollback?: boolean;
  onPostPublished?: (event: PostPublishedEvent) => Promise<void>;
  onWebhookEvent?: (socialSetId: string, event: string, payload: Record<string, unknown>) => Promise<void>;
  onOtherJob?: (job: DispatchJobRow) => Promise<void>;
}

interface PostDbRow {
  id: string;
  social_set_id: string;
  status: string;
  rev: number;
  due_at: string | null;
  local_schedule_wall: string | null;
  schedule_tz: string;
  approval_seal: string | null;
  approved_rev: number | null;
  detail: string | null;
}

interface PartDbRow {
  post_id: string;
  platform: string;
  account_id: string | null;
  part_index: number;
  text: string;
  delay_minutes: number;
  media_json: unknown;
  quote_post_url: string | null;
  hide_link_preview: unknown;
  reply_settings: string | null;
  community_id: string | null;
  share_with_followers: unknown;
  subscribers_only: unknown;
  paid_partnership: unknown;
  made_with_ai: unknown;
  linkedin_reshare_urn: string | null;
  provider_options_json: unknown;
  part_state: string;
  published_id: string | null;
  published_url: string | null;
}

interface MediaDbRow {
  id: string;
  public_url: string;
  mime: string;
  bytes: number;
  sha256: string;
  alt_text: string;
  width: number | null;
  height: number | null;
  duration_ms: number | null;
  platform_media_ids_json: unknown;
}

export async function enqueuePublishJob(
  db: Db,
  params: {
    postId: string;
    socialSetId: string;
    accountId: string | null;
    platform: string;
    rev: number;
    runAtIso: string;
    partIndex?: number;
    jobKind?: "publish_post" | "publish_part";
  },
): Promise<string> {
  const partIndex = params.partIndex ?? 0;
  const kind = params.jobKind ?? (partIndex === 0 ? "publish_post" : "publish_part");
  const idempotencyKey =
    partIndex === 0
      ? `pub:${params.postId}:rev:${params.rev}:${params.platform}`
      : `pub:${params.postId}:rev:${params.rev}:${params.platform}:part:${partIndex}`;
  const nowIso = new Date().toISOString();
  await db.execute(
    `INSERT INTO dispatch_jobs (
       job_kind, social_set_id, account_id, post_id, part_index,
       idempotency_key, dispatch_phase, run_at, max_attempts, payload_json, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, 'queued', $7, 1, $8, $9)
     ON CONFLICT (idempotency_key) DO NOTHING`,
    [
      kind,
      params.socialSetId,
      params.accountId,
      params.postId,
      partIndex,
      idempotencyKey,
      params.runAtIso,
      JSON.stringify({ platform: params.platform }),
      nowIso,
    ],
  );
  return idempotencyKey;
}

export class Dispatcher {
  private readonly db: Db;
  private readonly vault: TokenVault;
  private readonly sealKey: string | Buffer;
  private readonly providers: ProviderRegistry;
  private readonly fetchFn: typeof fetch;
  private readonly r2Reader: R2ChunkReader;
  private readonly verifyRemoteR2: boolean;
  private readonly nowFn: () => Date;
  private readonly sleepFn: (ms: number) => Promise<void>;
  private readonly oauthOptions: OAuthRuntimeOptions;
  private readonly lateAfterSeconds: number;
  private readonly leaseSeconds: number;
  private readonly videoPollTimeoutSeconds: number;
  private readonly atomicRollback: boolean;
  private readonly onPostPublished?: (event: PostPublishedEvent) => Promise<void>;
  private readonly onWebhookEvent?: (
    socialSetId: string,
    event: string,
    payload: Record<string, unknown>,
  ) => Promise<void>;
  private readonly onOtherJob?: (job: DispatchJobRow) => Promise<void>;

  private _draining = false;
  private readonly activeJobs = new Set<Promise<unknown>>();

  constructor(options: DispatcherOptions) {
    this.db = options.db;
    this.vault = options.vault;
    this.sealKey = options.sealKey;
    this.providers = options.providers ?? new ProviderRegistry();
    this.fetchFn = options.fetchFn ?? fetch;
    this.r2Reader =
      options.r2Reader ??
      ((url, chunkBytes) => streamR2Chunks(url, { chunkBytes, fetchFn: this.fetchFn }));
    this.verifyRemoteR2 = options.verifyRemoteR2 ?? false;
    this.nowFn = options.now ?? (() => new Date());
    this.sleepFn = options.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.oauthOptions = {
      fetchFn: this.fetchFn,
      now: this.nowFn,
      sleep: this.sleepFn,
      ...(options.oauthOptions ?? {}),
    };
    this.lateAfterSeconds = options.lateAfterSeconds ?? DEFAULT_LATE_AFTER_SECONDS;
    this.leaseSeconds = options.leaseSeconds ?? DEFAULT_LEASE_SECONDS;
    this.videoPollTimeoutSeconds =
      options.videoPollTimeoutSeconds ?? DEFAULT_VIDEO_POLL_TIMEOUT_SECONDS;
    this.atomicRollback = options.atomicRollback ?? true;
    this.onPostPublished = options.onPostPublished;
    this.onWebhookEvent = options.onWebhookEvent;
    this.onOtherJob = options.onOtherJob;
  }

  get draining(): boolean {
    return this._draining;
  }

  async beginDrain(): Promise<void> {
    this._draining = true;
    if (this.activeJobs.size > 0) {
      await Promise.allSettled(Array.from(this.activeJobs));
    }
  }

  async runOnce(workerId: string): Promise<DispatchOutcome | null> {
    if (this._draining) return null;
    const nowIso = this.nowFn().toISOString();
    const job = await this.db.claimNextDispatchJob(workerId, this.leaseSeconds, nowIso);
    if (!job) return null;

    const promise = this.executeJob(job, workerId);
    this.activeJobs.add(promise);
    try {
      return await promise;
    } finally {
      this.activeJobs.delete(promise);
    }
  }

  /**
   * Watchdog stale-lease recovery:
   * - Pre-arm jobs (`queued`, `pending_media`) with expired lease are safely released for retry.
   * - Post-arm jobs (`armed`, `confirmed`, `finalizing`) NEVER auto-retry (maximum_attempts = 1):
   *   they flip deterministically to `unclear` with `may_be_out = true`.
   */
  async reapStaleLeases(): Promise<{ requeued: number; markedUnclear: number }> {
    const nowIso = this.nowFn().toISOString();
    const stalePostArm = await this.db.query<DispatchJobRow>(
      `SELECT * FROM dispatch_jobs
       WHERE dispatch_phase IN ('armed', 'confirmed', 'finalizing')
         AND lease_until IS NOT NULL AND lease_until <= $1`,
      [nowIso],
    );
    let markedUnclear = 0;
    for (const job of stalePostArm) {
      await this.db.execute(
        `UPDATE dispatch_jobs
         SET dispatch_phase = 'unclear', leased_by = NULL, lease_until = NULL,
             last_error = 'Worker stopped after arming irreversible publish (maximum_attempts=1)',
             updated_at = $1
         WHERE id = $2`,
        [nowIso, job.id],
      );
      if (job.post_id) {
        await this.db.execute(
          `UPDATE posts
           SET status = 'unclear', may_be_out = $1,
               detail = 'Worker stopped after arming publish; confirm manually before retrying',
               updated_at = $2
           WHERE id = $3`,
          [true, nowIso, job.post_id],
        );
      }
      markedUnclear++;
    }

    const res = await this.db.execute(
      `UPDATE dispatch_jobs
       SET leased_by = NULL, lease_until = NULL, updated_at = $1
       WHERE dispatch_phase IN ('queued', 'pending_media')
         AND lease_until IS NOT NULL AND lease_until <= $1`,
      [nowIso],
    );
    return { requeued: res.changes, markedUnclear };
  }

  private async executeJob(job: DispatchJobRow, workerId: string): Promise<DispatchOutcome> {
    if (job.job_kind !== "publish_post" && job.job_kind !== "publish_part") {
      if (this.onOtherJob) {
        await this.onOtherJob(job);
      }
      return { jobId: job.id, postId: job.post_id, status: "skipped" };
    }
    if (!job.post_id) {
      await this.markJobPhase(job.id, "dead", "Missing post_id on publish job");
      return { jobId: job.id, postId: null, status: "failed", detail: "Missing post_id" };
    }
    return this.processPublishJob(job, workerId);
  }

  private async markJobPhase(
    jobId: number,
    phase: string,
    lastError?: string | null,
    extra: { runAt?: string; pendingData?: unknown; pendingChecks?: number; clearLease?: boolean } = {},
  ): Promise<void> {
    const nowIso = this.nowFn().toISOString();
    const sets = [`dispatch_phase = $1`, `updated_at = $2`];
    const params: unknown[] = [phase, nowIso];
    if (lastError !== undefined) {
      params.push(lastError);
      sets.push(`last_error = $${params.length}`);
    }
    if (extra.runAt !== undefined) {
      params.push(extra.runAt);
      sets.push(`run_at = $${params.length}`);
    }
    if (extra.pendingData !== undefined) {
      params.push(JSON.stringify(extra.pendingData));
      sets.push(`pending_data_json = $${params.length}`);
    }
    if (extra.pendingChecks !== undefined) {
      params.push(extra.pendingChecks);
      sets.push(`pending_checks = $${params.length}`);
    }
    if (extra.clearLease) {
      sets.push(`leased_by = NULL`, `lease_until = NULL`);
    }
    params.push(jobId);
    await this.db.execute(
      `UPDATE dispatch_jobs SET ${sets.join(", ")} WHERE id = $${params.length}`,
      params,
    );
  }

  private async renewLease(jobId: number, workerId: string): Promise<void> {
    const now = this.nowFn();
    const leaseUntil = new Date(now.getTime() + this.leaseSeconds * 1000).toISOString();
    await this.db.execute(
      `UPDATE dispatch_jobs SET leased_by = $1, lease_until = $2, heartbeat_at = $3, updated_at = $3 WHERE id = $4`,
      [workerId, leaseUntil, now.toISOString(), jobId],
    );
  }

  private async processPublishJob(job: DispatchJobRow, workerId: string): Promise<DispatchOutcome> {
    const postId = job.post_id!;
    const now = this.nowFn();
    const nowIso = now.toISOString();

    const post = await this.db.queryOne<PostDbRow>(
      `SELECT id, social_set_id, status, rev, due_at, local_schedule_wall, schedule_tz,
              approval_seal, approved_rev, detail
       FROM posts WHERE id = $1`,
      [postId],
    );
    if (!post) {
      await this.markJobPhase(job.id, "dead", "Post deleted", { clearLease: true });
      return { jobId: job.id, postId, status: "failed", detail: "Post not found" };
    }

    // 1. LATE_AFTER (3h) stale guard on root publish
    if (job.part_index === 0 && post.due_at) {
      const dueMs = Date.parse(post.due_at);
      if (Number.isFinite(dueMs) && now.getTime() - dueMs > this.lateAfterSeconds * 1000) {
        const detail = `Post missed schedule window by >${this.lateAfterSeconds}s (LATE_AFTER guard); confirm reschedule manually`;
        await this.db.execute(
          `UPDATE posts SET status = 'late', detail = $1, updated_at = $2 WHERE id = $3`,
          [detail, nowIso, postId],
        );
        await this.markJobPhase(job.id, "late", detail, { clearLease: true });
        await this.onWebhookEvent?.(post.social_set_id, "draft.status_changed", {
          post_id: postId,
          status: "late",
          detail,
        });
        return { jobId: job.id, postId, status: "late", detail };
      }
    }

    // 2. Cryptographic approval_seal v2 (+ optional R2 SHA-256 verification)
    const sealCheck = await verifyPostSealFromDb(
      this.db,
      postId,
      this.sealKey,
      this.verifyRemoteR2
        ? async (asset) => {
            try {
              await verifyR2Object(asset.public_url, {
                expectedMime: asset.mime,
                expectedSha256: asset.sha256,
                fetchFn: this.fetchFn,
              });
              return true;
            } catch {
              return false;
            }
          }
        : undefined,
    );
    if (!sealCheck.valid) {
      const reason = sealCheck.reason ?? "Post changed after approval";
      await this.db.execute(
        `UPDATE posts SET status = 'needs_you', detail = $1, updated_at = $2 WHERE id = $3`,
        [reason, nowIso, postId],
      );
      await this.markJobPhase(job.id, "dead", reason, { clearLease: true });
      return { jobId: job.id, postId, status: "seal_invalid", detail: reason };
    }

    const payload = parseJsonColumn<{ platform?: string }>(job.payload_json, {});
    const allParts = await this.db.query<PartDbRow>(
      `SELECT * FROM post_parts
       WHERE post_id = $1 AND platform != 'global'
       ORDER BY platform ASC, part_index ASC`,
      [postId],
    );
    const targetPlatform = payload.platform ?? allParts[0]?.platform;
    if (!targetPlatform) {
      await this.markJobPhase(job.id, "dead", "No target platform parts found", { clearLease: true });
      return { jobId: job.id, postId, status: "failed", detail: "No post_parts found" };
    }

    const parts = allParts
      .filter((p) => p.platform === targetPlatform)
      .sort((a, b) => Number(a.part_index) - Number(b.part_index));
    const provider = this.providers.get(targetPlatform);
    if (!provider) {
      const detail = `No provider registered for ${targetPlatform}`;
      await this.markJobPhase(job.id, "dead", detail, { clearLease: true });
      return { jobId: job.id, postId, status: "failed", detail };
    }

    const accountId = job.account_id ?? parts[0]?.account_id;
    if (!accountId) {
      const detail = `No account_id bound for ${targetPlatform}`;
      await this.markJobPhase(job.id, "dead", detail, { clearLease: true });
      return { jobId: job.id, postId, status: "failed", detail };
    }

    // 3. Profile-pinning guard (expected_x_handle prevents brand/personal mixups)
    if (targetPlatform === "x") {
      const socialSet = await this.db.queryOne<{ expected_x_handle: string | null }>(
        `SELECT expected_x_handle FROM social_sets WHERE id = $1`,
        [post.social_set_id],
      );
      const acct = await this.db.queryOne<{ handle: string }>(
        `SELECT handle FROM oauth_accounts WHERE id = $1`,
        [accountId],
      );
      if (socialSet?.expected_x_handle && acct?.handle) {
        const expected = socialSet.expected_x_handle.replace(/^@/, "").toLowerCase();
        const actual = acct.handle.replace(/^@/, "").toLowerCase();
        if (expected !== actual) {
          const detail = `Profile guard blocked publish: expected @${expected}, account is @${actual}`;
          await this.db.execute(
            `UPDATE posts SET status = 'needs_you', detail = $1, updated_at = $2 WHERE id = $3`,
            [detail, nowIso, postId],
          );
          await this.markJobPhase(job.id, "dead", detail, { clearLease: true });
          return { jobId: job.id, postId, status: "failed", detail };
        }
      }
    }

    const mediaRows = await this.db.query<MediaDbRow>(
      `SELECT id, public_url, mime, bytes, sha256, alt_text, width, height, duration_ms, platform_media_ids_json
       FROM media_assets WHERE social_set_id = $1`,
      [post.social_set_id],
    );
    const mediaMap = new Map<string, MediaAssetForProvider>();
    for (const m of mediaRows) {
      mediaMap.set(m.id, {
        id: m.id,
        public_url: m.public_url,
        mime: m.mime,
        bytes: Number(m.bytes),
        sha256: m.sha256,
        alt_text: m.alt_text,
        width: m.width,
        height: m.height,
        duration_ms: m.duration_ms,
        platform_media_ids: parseJsonColumn<Record<string, { id: string; expiresAt?: string }>>(
          m.platform_media_ids_json,
          {},
        ),
      });
    }

    // Track already published cards (for thread chaining or rollback)
    const publishedIds: string[] = [];
    let prevPublishedId: string | null = null;
    let rootPublishedId: string | null = null;
    let rootPublishedUrl: string | null = null;
    let hadPartialWarning: string | null = null;

    for (const p of parts) {
      if (Number(p.part_index) < Number(job.part_index) && p.published_id) {
        publishedIds.push(p.published_id);
        prevPublishedId = p.published_id;
        if (Number(p.part_index) === 0) {
          rootPublishedId = p.published_id;
          rootPublishedUrl = p.published_url;
        }
      }
    }

    const startIdx = parts.findIndex((p) => Number(p.part_index) === Number(job.part_index));
    if (startIdx < 0) {
      await this.markJobPhase(job.id, "done", null, { clearLease: true });
      return { jobId: job.id, postId, status: "posted", publishedIds };
    }

    for (let i = startIdx; i < parts.length; i++) {
      const partRow = parts[i]!;
      const partIndex = Number(partRow.part_index);
      const mediaIds = parseJsonColumn<string[]>(partRow.media_json, []);
      const partMediaAssets = mediaIds
        .map((id) => mediaMap.get(id))
        .filter(Boolean) as MediaAssetForProvider[];

      // Phase A: 2-phase async media prepare & status polling
      const remoteMediaIds: string[] = [];
      const pendingState = parseJsonColumn<{
        media_id?: string;
        pending_token?: string;
        part_index?: number;
        started_at?: string;
      }>(job.pending_data_json, {});

      if (
        job.dispatch_phase === "pending_media" &&
        pendingState.media_id &&
        pendingState.pending_token &&
        pendingState.part_index === partIndex
      ) {
        const checks = Number(job.pending_checks) + 1;
        const startedMs = pendingState.started_at ? Date.parse(pendingState.started_at) : now.getTime();
        const elapsedSec = (this.nowFn().getTime() - startedMs) / 1000;
        if (checks > MAX_MEDIA_POLL_CHECKS || elapsedSec > this.videoPollTimeoutSeconds) {
          const detail = `Media processing exceeded ceiling (${checks} checks / ${Math.round(elapsedSec)}s); zero posts created`;
          await this.db.execute(
            `UPDATE media_assets SET status = 'failed', error_reason = $1, updated_at = $2 WHERE id = $3`,
            [detail, this.nowFn().toISOString(), pendingState.media_id],
          );
          await this.db.execute(
            `UPDATE posts SET status = 'failed', detail = $1, updated_at = $2 WHERE id = $3`,
            [detail, this.nowFn().toISOString(), postId],
          );
          await this.markJobPhase(job.id, "dead", detail, { clearLease: true });
          return { jobId: job.id, postId, status: "failed", detail };
        }

        // Read-only poll: retry transient read errors up to 3x within tick
        let pollRes: Awaited<ReturnType<typeof provider.check_media_status>> | null = null;
        let lastPollErr: Error | null = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const { result } = await refreshRepeatInFinalize(
              this.db,
              this.vault,
              accountId,
              async (tok) => {
                const ctx: ProviderContext = {
                  account: {
                    accountId: tok.accountId,
                    platform: tok.platform,
                    handle: tok.handle,
                    accessToken: tok.accessToken,
                  },
                  fetchFn: this.fetchFn,
                };
                return provider.check_media_status(ctx, pendingState.pending_token!);
              },
              this.oauthOptions,
            );
            pollRes = result;
            break;
          } catch (err) {
            lastPollErr = err as Error;
          }
        }
        if (!pollRes) {
          const detail = `Media status poll failed after 3 retries: ${lastPollErr?.message ?? "unknown"}`;
          await this.markJobPhase(job.id, "dead", detail, { clearLease: true });
          await this.db.execute(
            `UPDATE posts SET status = 'failed', detail = $1, updated_at = $2 WHERE id = $3`,
            [detail, this.nowFn().toISOString(), postId],
          );
          return { jobId: job.id, postId, status: "failed", detail };
        }
        if (pollRes.kind === "Pending") {
          const waitSec = Math.max(MIN_MEDIA_POLL_INTERVAL_SECONDS, pollRes.check_after_secs);
          const nextRun = new Date(this.nowFn().getTime() + waitSec * 1000).toISOString();
          await this.markJobPhase(job.id, "pending_media", null, {
            runAt: nextRun,
            pendingData: pendingState,
            pendingChecks: checks,
            clearLease: true,
          });
          return { jobId: job.id, postId, status: "pending_media", detail: `Poll #${checks} scheduled in ${waitSec}s` };
        }
        if (pollRes.kind === "Failed") {
          await this.db.execute(
            `UPDATE media_assets SET status = 'failed', error_reason = $1, updated_at = $2 WHERE id = $3`,
            [pollRes.detail, this.nowFn().toISOString(), pendingState.media_id],
          );
          await this.db.execute(
            `UPDATE posts SET status = 'failed', detail = $1, updated_at = $2 WHERE id = $3`,
            [pollRes.detail, this.nowFn().toISOString(), postId],
          );
          await this.markJobPhase(job.id, "dead", pollRes.detail, { clearLease: true });
          return { jobId: job.id, postId, status: "failed", detail: pollRes.detail };
        }
        // Media is Ready: cache platform_media_id on media_assets!
        const mAsset = mediaMap.get(pendingState.media_id);
        if (mAsset) {
          mAsset.platform_media_ids = {
            ...(mAsset.platform_media_ids ?? {}),
            [targetPlatform]: { id: pollRes.remote_media_id, expiresAt: pollRes.expires_at },
          };
          await this.db.execute(
            `UPDATE media_assets SET platform_media_ids_json = $1, status = 'ready', updated_at = $2 WHERE id = $3`,
            [JSON.stringify(mAsset.platform_media_ids), this.nowFn().toISOString(), mAsset.id],
          );
        }
      }

      for (const mAsset of partMediaAssets) {
        const cached = mAsset.platform_media_ids?.[targetPlatform];
        const cacheValid =
          cached?.id &&
          (!cached.expiresAt || Date.parse(cached.expiresAt) > this.nowFn().getTime() + 60_000);
        if (cacheValid) {
          remoteMediaIds.push(cached.id);
          continue;
        }
        await this.renewLease(job.id, workerId);
        let prepRes: Awaited<ReturnType<typeof provider.prepare_media>>;
        try {
          const { result } = await refreshRepeatInFinalize(
            this.db,
            this.vault,
            accountId,
            async (tok) => {
              const ctx: ProviderContext = {
                account: {
                  accountId: tok.accountId,
                  platform: tok.platform,
                  handle: tok.handle,
                  accessToken: tok.accessToken,
                },
                fetchFn: this.fetchFn,
              };
              return provider.prepare_media(ctx, mAsset, this.r2Reader);
            },
            this.oauthOptions,
          );
          prepRes = result;
        } catch (err) {
          const detail = (err as Error).message;
          await this.markJobPhase(job.id, "dead", detail, { clearLease: true });
          await this.db.execute(
            `UPDATE posts SET status = 'failed', detail = $1, updated_at = $2 WHERE id = $3`,
            [detail, this.nowFn().toISOString(), postId],
          );
          return { jobId: job.id, postId, status: "failed", detail };
        }

        if (prepRes.kind === "Pending") {
          const waitSec = Math.max(MIN_MEDIA_POLL_INTERVAL_SECONDS, prepRes.check_after_secs);
          const nextRun = new Date(this.nowFn().getTime() + waitSec * 1000).toISOString();
          await this.markJobPhase(job.id, "pending_media", null, {
            runAt: nextRun,
            pendingData: {
              media_id: mAsset.id,
              pending_token: prepRes.pending_token,
              part_index: partIndex,
              started_at: this.nowFn().toISOString(),
            },
            pendingChecks: 0,
            clearLease: true,
          });
          return { jobId: job.id, postId, status: "pending_media", detail: `Media ${mAsset.id} processing` };
        }
        if (prepRes.kind === "Failed") {
          await this.db.execute(
            `UPDATE media_assets SET status = 'failed', error_reason = $1, updated_at = $2 WHERE id = $3`,
            [prepRes.detail, this.nowFn().toISOString(), mAsset.id],
          );
          await this.db.execute(
            `UPDATE posts SET status = 'failed', detail = $1, updated_at = $2 WHERE id = $3`,
            [prepRes.detail, this.nowFn().toISOString(), postId],
          );
          await this.markJobPhase(job.id, "dead", prepRes.detail, { clearLease: true });
          return { jobId: job.id, postId, status: "failed", detail: prepRes.detail };
        }

        mAsset.platform_media_ids = {
          ...(mAsset.platform_media_ids ?? {}),
          [targetPlatform]: { id: prepRes.remote_media_id, expiresAt: prepRes.expires_at },
        };
        await this.db.execute(
          `UPDATE media_assets SET platform_media_ids_json = $1, updated_at = $2 WHERE id = $3`,
          [JSON.stringify(mAsset.platform_media_ids), this.nowFn().toISOString(), mAsset.id],
        );
        remoteMediaIds.push(prepRes.remote_media_id);
      }

      // Phase B: Durable arm -> confirm -> publish handshake (maximum_attempts = 1)
      const armNow = this.nowFn().toISOString();
      await this.db.execute(
        `UPDATE posts SET status = 'publishing', publish_state = 'in_progress', updated_at = $1 WHERE id = $2`,
        [armNow, postId],
      );
      await this.db.execute(
        `UPDATE post_parts SET part_state = 'armed', updated_at = $1
         WHERE post_id = $2 AND platform = $3 AND part_index = $4`,
        [armNow, postId, targetPlatform, partIndex],
      );
      await this.db.execute(
        `UPDATE dispatch_jobs SET dispatch_phase = 'armed', heartbeat_at = $1, updated_at = $1 WHERE id = $2`,
        [armNow, job.id],
      );

      // Confirm phase commit right before irreversible network call
      const confirmNow = this.nowFn().toISOString();
      await this.db.execute(
        `UPDATE post_parts SET part_state = 'confirmed', updated_at = $1
         WHERE post_id = $2 AND platform = $3 AND part_index = $4`,
        [confirmNow, postId, targetPlatform, partIndex],
      );
      await this.db.execute(
        `UPDATE dispatch_jobs
         SET dispatch_phase = 'confirmed', attempts = attempts + 1, heartbeat_at = $1, updated_at = $1
         WHERE id = $2`,
        [confirmNow, job.id],
      );

      const partPayload: PartToPublish = {
        part_index: partIndex,
        text: partRow.text,
        delay_minutes: Number(partRow.delay_minutes),
        media_ids: mediaIds,
        quote_post_url: partRow.quote_post_url,
        hide_link_preview: toBool(partRow.hide_link_preview),
        reply_settings: partRow.reply_settings,
        community_id: partRow.community_id,
        share_with_followers: toBool(partRow.share_with_followers),
        subscribers_only: toBool(partRow.subscribers_only),
        paid_partnership: toBool(partRow.paid_partnership),
        made_with_ai: toBool(partRow.made_with_ai),
        linkedin_reshare_urn: partRow.linkedin_reshare_urn,
        provider_options: parseJsonColumn<Record<string, unknown>>(partRow.provider_options_json, {}),
      };

      const partIdemKey = `${job.idempotency_key}:part:${partIndex}`;
      let pubResult: Awaited<ReturnType<typeof provider.publish_part>>;
      let usedAccountCtx: ProviderContext | null = null;

      try {
        const finalized = await refreshRepeatInFinalize(
          this.db,
          this.vault,
          accountId,
          async (tok) => {
            usedAccountCtx = {
              account: {
                accountId: tok.accountId,
                platform: tok.platform,
                handle: tok.handle,
                accessToken: tok.accessToken,
              },
              fetchFn: this.fetchFn,
            };
            return provider.publish_part(
              usedAccountCtx,
              partPayload,
              prevPublishedId,
              remoteMediaIds,
              partIdemKey,
              partMediaAssets,
            );
          },
          this.oauthOptions,
        );
        pubResult = finalized.result;
      } catch (err) {
        if (err instanceof AccountDisconnectedError) {
          pubResult = { kind: "AccountDisconnected", detail: err.message };
        } else {
          // Crash / thrown error AFTER arm: maximum_attempts = 1 -> park in unclear, ZERO auto-retry!
          pubResult = { kind: "Unclear", detail: `Publish threw after arm: ${(err as Error).message}` };
        }
      }

      if (pubResult.kind === "Published" || pubResult.kind === "PublishedWithError") {
        // Per-card immediate published_id commit!
        const commitNow = this.nowFn().toISOString();
        const nextState =
          pubResult.kind === "PublishedWithError" ? "published_with_error" : "published";
        const errDetail = pubResult.kind === "PublishedWithError" ? pubResult.warning : null;
        if (errDetail) hadPartialWarning = errDetail;

        await this.db.execute(
          `UPDATE post_parts
           SET part_state = $1, published_id = $2, published_url = $3, error_detail = $4, updated_at = $5
           WHERE post_id = $6 AND platform = $7 AND part_index = $8`,
          [
            nextState,
            pubResult.remote_id,
            pubResult.url,
            errDetail,
            commitNow,
            postId,
            targetPlatform,
            partIndex,
          ],
        );
        publishedIds.push(pubResult.remote_id);
        prevPublishedId = pubResult.remote_id;
        if (partIndex === 0) {
          rootPublishedId = pubResult.remote_id;
          rootPublishedUrl = pubResult.url;
        }

        // Check if next part is delayed -> enqueue independent publish_part job!
        const nextPart = parts[i + 1];
        if (nextPart && Number(nextPart.delay_minutes) > 0) {
          const nextRunAt = new Date(
            this.nowFn().getTime() + Number(nextPart.delay_minutes) * 60_000,
          ).toISOString();
          await enqueuePublishJob(this.db, {
            postId,
            socialSetId: post.social_set_id,
            accountId,
            platform: targetPlatform,
            rev: Number(post.rev),
            runAtIso: nextRunAt,
            partIndex: Number(nextPart.part_index),
            jobKind: "publish_part",
          });
          await this.markJobPhase(job.id, "done", null, { clearLease: true });
          return {
            jobId: job.id,
            postId,
            status: "delayed_next_part",
            publishedIds,
            detail: `Scheduled part ${nextPart.part_index} for ${nextRunAt}`,
          };
        }
        continue;
      }

      if (pubResult.kind === "Unclear") {
        // Irreversible mutation unclear -> NEVER auto-retry (maximum_attempts = 1)
        const nowStr = this.nowFn().toISOString();
        await this.db.execute(
          `UPDATE posts SET status = 'unclear', may_be_out = $1, detail = $2, updated_at = $3 WHERE id = $4`,
          [true, pubResult.detail, nowStr, postId],
        );
        await this.markJobPhase(job.id, "unclear", pubResult.detail, { clearLease: true });
        return { jobId: job.id, postId, status: "unclear", detail: pubResult.detail, publishedIds };
      }

      if (pubResult.kind === "RetryableFailure") {
        // Safe retryable pre-creation rejection (e.g. HTTP 429 rate limit)
        const nextRunAt = new Date(this.nowFn().getTime() + pubResult.retry_after_ms).toISOString();
        await this.db.execute(
          `UPDATE post_parts SET part_state = 'pending', updated_at = $1
           WHERE post_id = $2 AND platform = $3 AND part_index = $4`,
          [this.nowFn().toISOString(), postId, targetPlatform, partIndex],
        );
        await this.markJobPhase(job.id, "queued", pubResult.detail, {
          runAt: nextRunAt,
          clearLease: true,
        });
        return { jobId: job.id, postId, status: "requeued", detail: pubResult.detail, publishedIds };
      }

      if (pubResult.kind === "AccountDisconnected") {
        const nowStr = this.nowFn().toISOString();
        await this.db.execute(
          `UPDATE oauth_accounts SET status = 'needs_reconnect', refresh_needed = $1, updated_at = $2 WHERE id = $3`,
          [true, nowStr, accountId],
        );
        await this.db.execute(
          `UPDATE posts SET status = 'failed', detail = $1, updated_at = $2 WHERE id = $3`,
          [pubResult.detail, nowStr, postId],
        );
        await this.markJobPhase(job.id, "dead", pubResult.detail, { clearLease: true });
        return { jobId: job.id, postId, status: "failed", detail: pubResult.detail };
      }

      // TerminalFailure (or unrecovered AuthRefreshNeeded)
      const failNow = this.nowFn().toISOString();
      await this.db.execute(
        `UPDATE post_parts SET part_state = 'failed', error_detail = $1, updated_at = $2
         WHERE post_id = $3 AND platform = $4 AND part_index = $5`,
        [pubResult.detail, failNow, postId, targetPlatform, partIndex],
      );

      // Automatic reverse-order take_down rollback for mid-thread failures!
      if (
        partIndex > 0 &&
        publishedIds.length > 0 &&
        this.atomicRollback &&
        provider.capabilities().supports_take_down &&
        usedAccountCtx
      ) {
        const report = await provider.take_down(usedAccountCtx, publishedIds);
        for (const deletedId of report.deleted) {
          await this.db.execute(
            `UPDATE post_parts SET part_state = 'rolled_back', updated_at = $1
             WHERE post_id = $2 AND platform = $3 AND published_id = $4`,
            [this.nowFn().toISOString(), postId, targetPlatform, deletedId],
          );
        }
        const receipt = `Card ${partIndex} failed (${pubResult.detail}); rolled back ${report.deleted.length}/${publishedIds.length} cards in reverse order`;
        await this.db.execute(
          `UPDATE posts SET status = 'failed', detail = $1, updated_at = $2 WHERE id = $3`,
          [receipt, this.nowFn().toISOString(), postId],
        );
        await this.markJobPhase(job.id, "dead", receipt, { clearLease: true });
        return {
          jobId: job.id,
          postId,
          status: "rolled_back",
          detail: receipt,
          publishedIds,
          rolledBackIds: report.deleted,
        };
      }

      await this.db.execute(
        `UPDATE posts SET status = 'failed', detail = $1, updated_at = $2 WHERE id = $3`,
        [pubResult.detail, failNow, postId],
      );
      await this.markJobPhase(job.id, "dead", pubResult.detail, { clearLease: true });
      return { jobId: job.id, postId, status: "failed", detail: pubResult.detail, publishedIds };
    }

    // All parts published cleanly (or PublishedWithError preserving live URL!)
    const doneNow = this.nowFn().toISOString();
    await this.db.execute(
      `UPDATE posts
       SET status = 'posted', publish_state = 'finished', detail = $1, updated_at = $2
       WHERE id = $3`,
      [hadPartialWarning, doneNow, postId],
    );
    await this.markJobPhase(job.id, "done", hadPartialWarning, { clearLease: true });

    if (rootPublishedId && rootPublishedUrl) {
      await this.onPostPublished?.({
        postId,
        socialSetId: post.social_set_id,
        platform: targetPlatform,
        accountId,
        rootPublishedId,
        rootPublishedUrl,
        publishedAtIso: doneNow,
      });
    }
    await this.onWebhookEvent?.(post.social_set_id, "draft.published", {
      post_id: postId,
      platform: targetPlatform,
      published_ids: publishedIds,
      published_url: rootPublishedUrl,
      warning: hadPartialWarning,
    });

    return {
      jobId: job.id,
      postId,
      status: hadPartialWarning ? "published_with_error" : "posted",
      detail: hadPartialWarning ?? undefined,
      publishedIds,
    };
  }
}
