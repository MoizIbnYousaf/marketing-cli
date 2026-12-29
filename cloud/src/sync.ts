import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { parseJsonColumn, toBool, toBytes, type Db } from "./db.ts";
import { computeUtcDueAt, enqueuePublishJob } from "./dispatcher.ts";
import { presignR2PutUrl, verifyR2Object, type R2Config } from "./r2.ts";
import { canonicalJson, verifyPostSealFromDb } from "./seal.ts";
import type { TokenVault } from "./vault.ts";

export const SYNC_MAX_SKEW_SECONDS = 300; // 5 minutes
export const SYNC_NONCE_WINDOW_SECONDS = 600; // 10 minutes

export interface SyncDeviceRecord {
  device_id: string;
  social_set_id: string;
  kind: string;
  label: string;
  vault_key_version: number;
  credential_nonce: Uint8Array;
  credential_blob: Uint8Array;
  can_approve: unknown;
  revoked_at: string | null;
}

export class SyncReplayGuard {
  private readonly seen = new Map<string, number>();

  checkAndRemember(deviceId: string, nonce: string, nowSec: number): boolean {
    // Evict expired nonces older than 10m window
    const cutoff = nowSec - SYNC_NONCE_WINDOW_SECONDS;
    for (const [k, exp] of this.seen.entries()) {
      if (exp < cutoff) this.seen.delete(k);
    }
    const key = `${deviceId}:${nonce}`;
    if (this.seen.has(key)) {
      return false;
    }
    this.seen.set(key, nowSec);
    return true;
  }
}

export function canonicalSyncSigningString(
  method: string,
  pathAndQuery: string,
  timestamp: string,
  nonce: string,
  rawBody: string | Uint8Array,
): string {
  const bodyHash = createHash("sha256").update(rawBody).digest("hex");
  return `${method.toUpperCase()}\n${pathAndQuery}\n${timestamp}\n${nonce}\n${bodyHash}`;
}

export function signSyncRequest(params: {
  deviceId: string;
  secret: string;
  method: string;
  pathAndQuery: string;
  rawBody?: string | Uint8Array;
  timestampSec?: number;
  nonce?: string;
}): Record<string, string> {
  const timestamp = String(params.timestampSec ?? Math.floor(Date.now() / 1000));
  const nonce = params.nonce ?? randomUUID();
  const canonical = canonicalSyncSigningString(
    params.method,
    params.pathAndQuery,
    timestamp,
    nonce,
    params.rawBody ?? "",
  );
  const sig = createHmac("sha256", params.secret).update(canonical, "utf8").digest("hex");
  return {
    "X-Mktg-Device-Id": params.deviceId,
    "X-Mktg-Timestamp": timestamp,
    "X-Mktg-Nonce": nonce,
    "X-Mktg-Signature": `sha256=${sig}`,
  };
}

export async function registerStudioDevice(
  db: Db,
  vault: TokenVault,
  params: {
    deviceId: string;
    socialSetId: string;
    label: string;
    hmacSecret: string;
    canApprove?: boolean;
  },
): Promise<void> {
  const enc = vault.encryptJson(
    { hmac_secret: params.hmacSecret },
    { accountId: params.deviceId, platform: "studio_hmac", socialSetId: params.socialSetId },
  );
  await db.execute(
    `INSERT INTO sync_devices (
       device_id, social_set_id, kind, label, vault_key_version,
       credential_nonce, credential_blob, can_approve, created_at
     ) VALUES ($1, $2, 'studio_hmac', $3, $4, $5, $6, $7, $8)`,
    [
      params.deviceId,
      params.socialSetId,
      params.label,
      enc.version,
      enc.nonce,
      enc.ciphertext,
      params.canApprove ?? true,
      new Date().toISOString(),
    ],
  );
}

export async function authenticateSyncRequest(
  req: Request,
  rawBody: string,
  db: Db,
  vault: TokenVault,
  replayGuard: SyncReplayGuard,
  nowFn: () => Date = () => new Date(),
): Promise<
  | { ok: true; deviceId: string; socialSetId: string }
  | { ok: false; status: number; code: string; message: string }
> {
  const deviceId = req.headers.get("x-mktg-device-id")?.trim();
  const timestamp = req.headers.get("x-mktg-timestamp")?.trim();
  const nonce = req.headers.get("x-mktg-nonce")?.trim();
  const signature = req.headers.get("x-mktg-signature")?.trim();

  if (!deviceId || !timestamp || !nonce || !signature) {
    return {
      ok: false,
      status: 401,
      code: "MISSING_AUTH_HEADERS",
      message: "Required sync auth headers missing (X-Mktg-Device-Id/Timestamp/Nonce/Signature)",
    };
  }

  const tsNum = Number.parseInt(timestamp, 10);
  const nowSec = Math.floor(nowFn().getTime() / 1000);
  if (!Number.isFinite(tsNum) || Math.abs(nowSec - tsNum) > SYNC_MAX_SKEW_SECONDS) {
    return {
      ok: false,
      status: 401,
      code: "TIMESTAMP_SKEW",
      message: `Sync timestamp outside +/-${SYNC_MAX_SKEW_SECONDS}s window`,
    };
  }

  const device = await db.queryOne<SyncDeviceRecord>(
    `SELECT device_id, social_set_id, kind, label, vault_key_version,
            credential_nonce, credential_blob, can_approve, revoked_at
     FROM sync_devices WHERE device_id = $1`,
    [deviceId],
  );
  if (!device || device.kind !== "studio_hmac" || device.revoked_at) {
    return {
      ok: false,
      status: 401,
      code: "DEVICE_UNAUTHORIZED",
      message: "Unknown or revoked sync device",
    };
  }

  const { hmac_secret } = vault.decryptJson<{ hmac_secret: string }>(
    {
      version: Number(device.vault_key_version),
      nonce: toBytes(device.credential_nonce),
      ciphertext: toBytes(device.credential_blob),
    },
    { accountId: device.device_id, platform: device.kind, socialSetId: device.social_set_id },
  );

  const url = new URL(req.url);
  const pathAndQuery = `${url.pathname}${url.search}`;
  const canonical = canonicalSyncSigningString(req.method, pathAndQuery, timestamp, nonce, rawBody);
  const expected = `sha256=${createHmac("sha256", hmac_secret).update(canonical, "utf8").digest("hex")}`;

  const a = Buffer.from(signature, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return {
      ok: false,
      status: 401,
      code: "INVALID_SIGNATURE",
      message: "HMAC-SHA256 sync signature verification failed",
    };
  }

  if (!replayGuard.checkAndRemember(deviceId, nonce, nowSec)) {
    return {
      ok: false,
      status: 401,
      code: "REPLAY_DETECTED",
      message: "Sync nonce already used within replay window",
    };
  }

  await db.execute(`UPDATE sync_devices SET last_seen_at = $1 WHERE device_id = $2`, [
    nowFn().toISOString(),
    deviceId,
  ]);

  return { ok: true, deviceId: device.device_id, socialSetId: device.social_set_id };
}

export interface SyncPushPartPayload {
  platform: string;
  account_id?: string | null;
  part_index: number;
  text: string;
  delay_minutes?: number;
  media_ids?: string[];
  quote_post_url?: string | null;
  hide_link_preview?: boolean;
  reply_settings?: string | null;
  community_id?: string | null;
  share_with_followers?: boolean;
  subscribers_only?: boolean;
  paid_partnership?: boolean;
  made_with_ai?: boolean;
  linkedin_reshare_urn?: string | null;
  provider_options?: Record<string, unknown>;
}

export interface SyncPushRequestBody {
  client_mutation_id: string;
  base_rev?: number;
  cloud_id?: string | null;
  post: {
    id?: string;
    cloud_id?: string | null;
    local_post_id?: number | null;
    global_group_id?: string | null;
    title?: string;
    status: string;
    local_schedule_wall?: string | null;
    schedule_tz?: string;
    due_at?: string | null;
    interval_in_days?: number | null;
    scratchpad?: string;
    approval_seal?: string | null;
    seal_version?: number;
    approved_by?: string | null;
    approved_at?: string | null;
    approved_rev?: number | null;
    parts: SyncPushPartPayload[];
  };
}

export interface SyncContext {
  db: Db;
  vault: TokenVault;
  sealKey: string | Buffer;
  r2Config: R2Config;
  replayGuard: SyncReplayGuard;
  mutationCache: Map<string, { status: number; body: Record<string, unknown> }>;
  fetchFn?: typeof fetch;
  now?: () => Date;
  onWebhookEvent?: (socialSetId: string, event: string, payload: Record<string, unknown>) => Promise<void>;
}

async function upsertParts(
  db: Db,
  postId: string,
  parts: SyncPushPartPayload[],
  nowIso: string,
): Promise<void> {
  await db.execute(`DELETE FROM post_parts WHERE post_id = $1`, [postId]);
  for (const p of parts) {
    await db.execute(
      `INSERT INTO post_parts (
         post_id, platform, account_id, part_index, text, delay_minutes,
         media_json, quote_post_url, hide_link_preview, reply_settings,
         community_id, share_with_followers, subscribers_only, paid_partnership,
         made_with_ai, linkedin_reshare_urn, provider_options_json, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [
        postId,
        p.platform,
        p.account_id && p.account_id.length > 0 ? p.account_id : null,
        p.part_index,
        p.text,
        p.delay_minutes ?? 0,
        JSON.stringify(p.media_ids ?? []),
        p.quote_post_url ?? null,
        Boolean(p.hide_link_preview),
        p.reply_settings ?? null,
        p.community_id ?? null,
        p.share_with_followers ?? true,
        Boolean(p.subscribers_only),
        Boolean(p.paid_partnership),
        Boolean(p.made_with_ai),
        p.linkedin_reshare_urn ?? null,
        JSON.stringify(p.provider_options ?? {}),
        nowIso,
      ],
    );
  }
}

function canonicalSyncPostSnapshot(input: {
  global_group_id: string | null;
  title: string;
  status: string;
  local_schedule_wall: string | null;
  schedule_tz: string;
  due_at: string | null;
  interval_in_days: number | null;
  scratchpad: string;
  approval_seal: string | null;
  seal_version: number;
  approved_by: string | null;
  approved_at: string | null;
  approved_rev: number | null;
  parts: Array<{
    platform: string;
    account_id: string | null;
    part_index: number;
    text: string;
    delay_minutes: number;
    media_ids: string[];
    quote_post_url: string | null;
    hide_link_preview: boolean;
    reply_settings: string | null;
    community_id: string | null;
    share_with_followers: boolean;
    subscribers_only: boolean;
    paid_partnership: boolean;
    made_with_ai: boolean;
    linkedin_reshare_urn: string | null;
    provider_options: Record<string, unknown>;
  }>;
}): string {
  const orderedParts = [...input.parts]
    .map((part) => ({
      platform: part.platform,
      account_id: part.account_id && part.account_id.length > 0 ? part.account_id : null,
      part_index: Number(part.part_index),
      text: part.text,
      delay_minutes: Number(part.delay_minutes),
      media_ids: part.media_ids,
      quote_post_url: part.quote_post_url ?? null,
      hide_link_preview: Boolean(part.hide_link_preview),
      reply_settings: part.reply_settings ?? null,
      community_id: part.community_id ?? null,
      share_with_followers: Boolean(part.share_with_followers),
      subscribers_only: Boolean(part.subscribers_only),
      paid_partnership: Boolean(part.paid_partnership),
      made_with_ai: Boolean(part.made_with_ai),
      linkedin_reshare_urn: part.linkedin_reshare_urn ?? null,
      provider_options: part.provider_options ?? {},
    }))
    .sort((a, b) => {
      if (a.platform < b.platform) return -1;
      if (a.platform > b.platform) return 1;
      return a.part_index - b.part_index;
    });

  return canonicalJson({
    global_group_id: input.global_group_id ?? null,
    title: input.title,
    status: input.status,
    local_schedule_wall: input.local_schedule_wall ?? null,
    schedule_tz: input.schedule_tz,
    due_at: input.due_at ?? null,
    interval_in_days: input.interval_in_days === null ? null : Number(input.interval_in_days),
    scratchpad: input.scratchpad,
    approval_seal: input.approval_seal ?? null,
    seal_version: Number(input.seal_version),
    approved_by: input.approved_by ?? null,
    approved_at: input.approved_at ?? null,
    approved_rev: input.approved_rev === null ? null : Number(input.approved_rev),
    parts: orderedParts,
  });
}

export async function handleSyncPush(
  ctx: SyncContext,
  auth: { deviceId: string; socialSetId: string },
  body: SyncPushRequestBody,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const nowIso = (ctx.now ?? (() => new Date()))().toISOString();
  const mutationKey = `${auth.deviceId}:${body.client_mutation_id}`;
  const cached = ctx.mutationCache.get(mutationKey);
  if (cached) return cached;

  const p = body.post;
  const requestedId = [p.id, p.cloud_id, body.cloud_id]
    .find((v): v is string => typeof v === "string" && v.trim().length > 0)
    ?.trim();
  const postId = requestedId ?? `post_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const scheduleTz = p.schedule_tz ?? "America/New_York";
  const computedDueAt =
    p.due_at ?? (p.local_schedule_wall ? computeUtcDueAt(p.local_schedule_wall, scheduleTz) : null);

  const existing = await ctx.db.queryOne<{
    id: string;
    social_set_id: string;
    global_group_id: string | null;
    title: string;
    status: string;
    local_schedule_wall: string | null;
    schedule_tz: string;
    due_at: string | null;
    interval_in_days: number | null;
    rev: number;
    approval_seal: string | null;
    seal_version: number;
    approved_by: string | null;
    approved_at: string | null;
    approved_rev: number | null;
    scratchpad: string;
  }>(
    `SELECT id, social_set_id, global_group_id, title, status, local_schedule_wall,
            schedule_tz, due_at, interval_in_days, rev, approval_seal, seal_version,
            approved_by, approved_at, approved_rev, scratchpad
     FROM posts WHERE id = $1`,
    [postId],
  );

  if (existing && existing.social_set_id !== auth.socialSetId) {
    return { status: 403, body: { error: "SOCIAL_SET_MISMATCH", message: "Post belongs to another social set" } };
  }

  // Case 1: Post already publishing or posted -> 409 ALREADY_DISPATCHED
  if (existing && (existing.status === "publishing" || existing.status === "posted")) {
    const publishedParts = await ctx.db.query<{
      platform: string;
      part_index: number;
      published_id: string | null;
      published_url: string | null;
    }>(
      `SELECT platform, part_index, published_id, published_url
       FROM post_parts WHERE post_id = $1 ORDER BY part_index ASC`,
      [existing.id],
    );
    const remoteIds = publishedParts.map((x) => x.published_id).filter(Boolean);
    const publishedUrl = publishedParts.find((x) => x.published_url)?.published_url ?? null;
    return {
      status: 409,
      body: {
        error: "ALREADY_DISPATCHED",
        post_id: existing.id,
        status: existing.status,
        published_url: publishedUrl,
        remote_ids: remoteIds,
      },
    };
  }

  // Case 2: Concurrent edit conflict (stale base_rev) -> preserve conflict_copy, strip approval_seal, flip to needs_you!
  if (existing && body.base_rev !== undefined && Number(body.base_rev) < Number(existing.rev)) {
    const conflictId = `post_conflict_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
    await ctx.db.execute(
      `INSERT INTO posts (
         id, social_set_id, local_post_id, global_group_id, conflict_of_id,
         title, status, local_schedule_wall, schedule_tz, due_at,
         interval_in_days, rev, approval_seal, seal_version, approved_by,
         approved_at, approved_rev, scratchpad, detail, updated_by, created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,'needs_you',$7,$8,$9,$10,1,NULL,2,NULL,NULL,NULL,$11,$12,$13,$14,$14)`,
      [
        conflictId,
        auth.socialSetId,
        p.local_post_id ?? null,
        p.global_group_id ?? null,
        existing.id,
        p.title ?? "",
        p.local_schedule_wall ?? null,
        scheduleTz,
        computedDueAt,
        p.interval_in_days ?? null,
        p.scratchpad ?? "",
        `Concurrent edit conflict against rev ${existing.rev} (base_rev=${body.base_rev}); approval_seal stripped`,
        `studio:${auth.deviceId}`,
        nowIso,
      ],
    );
    await upsertParts(ctx.db, conflictId, p.parts ?? [], nowIso);

    // Strip approval_seal and hold original post in needs_you if it was scheduled,
    // guaranteeing conflicting edits NEVER auto-publish silently.
    if (existing.status === "scheduled" || existing.approval_seal) {
      await ctx.db.execute(
        `UPDATE posts
         SET status = 'needs_you', approval_seal = NULL, approved_at = NULL,
             approved_by = NULL, approved_rev = NULL,
             detail = 'Held in needs_you due to concurrent offline edit conflict',
             updated_at = $1
         WHERE id = $2`,
        [nowIso, existing.id],
      );
    }

    const res = {
      status: 200,
      body: {
        outcome: "CONFLICT_COPY",
        conflict_id: conflictId,
        conflict_of_id: existing.id,
        server_rev: Number(existing.rev),
        status: "needs_you",
        approval_seal: null,
      },
    };
    ctx.mutationCache.set(mutationKey, res);
    return res;
  }

  // Case 2.5: Idempotent repeat push with unchanged canonical payload -> return existing rev without mutating
  if (existing) {
    const existingPartRows = await ctx.db.query<{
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
    }>(
      `SELECT platform, account_id, part_index, text, delay_minutes, media_json,
              quote_post_url, hide_link_preview, reply_settings, community_id,
              share_with_followers, subscribers_only, paid_partnership,
              made_with_ai, linkedin_reshare_urn, provider_options_json
       FROM post_parts
       WHERE post_id = $1
       ORDER BY platform ASC, part_index ASC`,
      [existing.id],
    );

    const existingSnapshot = canonicalSyncPostSnapshot({
      global_group_id: existing.global_group_id,
      title: existing.title,
      status: existing.status,
      local_schedule_wall: existing.local_schedule_wall,
      schedule_tz: existing.schedule_tz,
      due_at: existing.due_at,
      interval_in_days: existing.interval_in_days,
      scratchpad: existing.scratchpad,
      approval_seal: existing.approval_seal,
      seal_version: Number(existing.seal_version),
      approved_by: existing.approved_by,
      approved_at: existing.approved_at,
      approved_rev: existing.approved_rev === null ? null : Number(existing.approved_rev),
      parts: existingPartRows.map((row) => ({
        platform: row.platform,
        account_id: row.account_id,
        part_index: Number(row.part_index),
        text: row.text,
        delay_minutes: Number(row.delay_minutes),
        media_ids: parseJsonColumn<string[]>(row.media_json, []),
        quote_post_url: row.quote_post_url,
        hide_link_preview: toBool(row.hide_link_preview),
        reply_settings: row.reply_settings,
        community_id: row.community_id,
        share_with_followers: toBool(row.share_with_followers),
        subscribers_only: toBool(row.subscribers_only),
        paid_partnership: toBool(row.paid_partnership),
        made_with_ai: toBool(row.made_with_ai),
        linkedin_reshare_urn: row.linkedin_reshare_urn,
        provider_options: parseJsonColumn<Record<string, unknown>>(row.provider_options_json, {}),
      })),
    });

    const incomingSnapshot = canonicalSyncPostSnapshot({
      global_group_id: p.global_group_id ?? null,
      title: p.title ?? "",
      status: p.status,
      local_schedule_wall: p.local_schedule_wall ?? null,
      schedule_tz: scheduleTz,
      due_at: computedDueAt,
      interval_in_days: p.interval_in_days ?? null,
      scratchpad: p.scratchpad ?? "",
      approval_seal: p.approval_seal ?? null,
      seal_version: p.seal_version ?? 2,
      approved_by: p.approved_by ?? null,
      approved_at: p.approved_at ?? null,
      approved_rev: p.approved_rev ?? null,
      parts: (p.parts ?? []).map((part) => ({
        platform: part.platform,
        account_id: part.account_id ?? null,
        part_index: Number(part.part_index),
        text: part.text,
        delay_minutes: Number(part.delay_minutes ?? 0),
        media_ids: part.media_ids ?? [],
        quote_post_url: part.quote_post_url ?? null,
        hide_link_preview: Boolean(part.hide_link_preview),
        reply_settings: part.reply_settings ?? null,
        community_id: part.community_id ?? null,
        share_with_followers: part.share_with_followers ?? true,
        subscribers_only: Boolean(part.subscribers_only),
        paid_partnership: Boolean(part.paid_partnership),
        made_with_ai: Boolean(part.made_with_ai),
        linkedin_reshare_urn: part.linkedin_reshare_urn ?? null,
        provider_options: part.provider_options ?? {},
      })),
    });

    if (existingSnapshot === incomingSnapshot) {
      const res = {
        status: 200,
        body: {
          outcome: "SYNCED",
          cloud_id: existing.id,
          rev: Number(existing.rev),
          status: existing.status,
        },
      };
      ctx.mutationCache.set(mutationKey, res);
      return res;
    }
  }

  // Case 3: Clean insert or rev-matched update
  const nextRev = existing ? Number(existing.rev) + 1 : 1;
  const effectiveRev = p.approved_rev ?? nextRev;

  if (!existing) {
    await ctx.db.execute(
      `INSERT INTO posts (
         id, social_set_id, local_post_id, global_group_id, title, status,
         local_schedule_wall, schedule_tz, due_at, interval_in_days, rev,
         approval_seal, seal_version, approved_by, approved_at, approved_rev,
         scratchpad, updated_by, created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$19)`,
      [
        postId,
        auth.socialSetId,
        p.local_post_id ?? null,
        p.global_group_id ?? null,
        p.title ?? "",
        p.status,
        p.local_schedule_wall ?? null,
        scheduleTz,
        computedDueAt,
        p.interval_in_days ?? null,
        effectiveRev,
        p.approval_seal ?? null,
        p.seal_version ?? 2,
        p.approved_by ?? null,
        p.approved_at ?? null,
        p.approved_rev ?? null,
        p.scratchpad ?? "",
        `studio:${auth.deviceId}`,
        nowIso,
      ],
    );
  } else {
    await ctx.db.execute(
      `UPDATE posts
       SET title = $1, status = $2, local_schedule_wall = $3, schedule_tz = $4,
           due_at = $5, interval_in_days = $6, rev = $7, approval_seal = $8,
           seal_version = $9, approved_by = $10, approved_at = $11, approved_rev = $12,
           scratchpad = $13, updated_by = $14, updated_at = $15
       WHERE id = $16`,
      [
        p.title ?? "",
        p.status,
        p.local_schedule_wall ?? null,
        scheduleTz,
        computedDueAt,
        p.interval_in_days ?? null,
        effectiveRev,
        p.approval_seal ?? null,
        p.seal_version ?? 2,
        p.approved_by ?? null,
        p.approved_at ?? null,
        p.approved_rev ?? null,
        p.scratchpad ?? "",
        `studio:${auth.deviceId}`,
        nowIso,
        postId,
      ],
    );
  }

  await upsertParts(ctx.db, postId, p.parts ?? [], nowIso);

  // If pushed as scheduled, verify approval_seal v2 and enqueue dispatch jobs per platform
  if (p.status === "scheduled" && p.approval_seal) {
    const check = await verifyPostSealFromDb(ctx.db, postId, ctx.sealKey);
    if (!check.valid) {
      await ctx.db.execute(
        `UPDATE posts SET status = 'needs_you', approval_seal = NULL, detail = $1, updated_at = $2 WHERE id = $3`,
        [check.reason ?? "Invalid approval_seal", nowIso, postId],
      );
      return {
        status: 200,
        body: {
          outcome: "SYNCED",
          cloud_id: postId,
          rev: effectiveRev,
          status: "needs_you",
          seal_rejected: check.reason,
        },
      };
    }
    const platforms = new Map<string, string | null>();
    for (const part of p.parts ?? []) {
      if (part.platform !== "global" && !platforms.has(part.platform)) {
        platforms.set(part.platform, part.account_id ?? null);
      }
    }
    for (const [platform, accountId] of platforms.entries()) {
      await enqueuePublishJob(ctx.db, {
        postId,
        socialSetId: auth.socialSetId,
        accountId,
        platform,
        rev: effectiveRev,
        runAtIso: computedDueAt ?? nowIso,
      });
    }
  }

  await ctx.onWebhookEvent?.(auth.socialSetId, existing ? "draft.status_changed" : "draft.created", {
    post_id: postId,
    status: p.status,
    rev: effectiveRev,
  });

  const res = {
    status: 200,
    body: { outcome: "SYNCED", cloud_id: postId, rev: effectiveRev, status: p.status },
  };
  ctx.mutationCache.set(mutationKey, res);
  return res;
}

export async function handleSyncPull(
  ctx: SyncContext,
  auth: { deviceId: string; socialSetId: string },
  cursor: string | null,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const nowIso = (ctx.now ?? (() => new Date()))().toISOString();
  const since = cursor && cursor.trim().length > 0 ? cursor.trim() : "1970-01-01T00:00:00.000Z";

  const posts = await ctx.db.query(
    `SELECT * FROM posts WHERE social_set_id = $1 AND updated_at > $2 ORDER BY updated_at ASC`,
    [auth.socialSetId, since],
  );
  const postParts = await ctx.db.query(
    `SELECT pp.* FROM post_parts pp
     JOIN posts p ON p.id = pp.post_id
     WHERE p.social_set_id = $1 AND pp.updated_at > $2
     ORDER BY pp.post_id ASC, pp.platform ASC, pp.part_index ASC`,
    [auth.socialSetId, since],
  );
  const postResults = await ctx.db.query(
    `SELECT pr.* FROM post_results pr
     JOIN posts p ON p.id = pr.post_id
     WHERE p.social_set_id = $1 AND pr.measured_at > $2
     ORDER BY pr.measured_at ASC`,
    [auth.socialSetId, since],
  );
  const followerSnapshots = await ctx.db.query(
    `SELECT * FROM follower_snapshots
     WHERE social_set_id = $1 AND observed_at > $2
     ORDER BY day ASC`,
    [auth.socialSetId, since],
  );
  const mediaAssets = await ctx.db.query(
    `SELECT * FROM media_assets
     WHERE social_set_id = $1 AND updated_at > $2
     ORDER BY updated_at ASC`,
    [auth.socialSetId, since],
  );

  return {
    status: 200,
    body: {
      cursor: nowIso,
      posts,
      post_parts: postParts,
      post_results: postResults,
      follower_snapshots: followerSnapshots,
      media_assets: mediaAssets,
    },
  };
}

export async function handleMediaInit(
  ctx: SyncContext,
  auth: { socialSetId: string },
  body: {
    file_name: string;
    mime: string;
    bytes: number;
    sha256: string;
    post_id?: string | null;
    platform?: string | null;
    part_index?: number;
    alt_text?: string;
  },
): Promise<{ status: number; body: Record<string, unknown> }> {
  const now = (ctx.now ?? (() => new Date()))();
  if (!body.bytes || body.bytes <= 0 || !body.sha256) {
    return { status: 400, body: { error: "INVALID_MEDIA_INIT", message: "bytes > 0 and sha256 required" } };
  }
  const mediaId = randomUUID();
  const safeName = body.file_name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  const r2Key = `staging/${auth.socialSetId}/${mediaId}/${safeName}`;
  const presigned = presignR2PutUrl(ctx.r2Config, r2Key, { expiresSeconds: 3600, now });

  await ctx.db.execute(
    `INSERT INTO media_assets (
       id, social_set_id, post_id, platform, part_index, r2_key, public_url,
       mime, bytes, sha256, alt_text, status, expires_at, created_at, updated_at
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'pending',$12,$13,$13)`,
    [
      mediaId,
      auth.socialSetId,
      body.post_id ?? null,
      body.platform ?? null,
      body.part_index ?? 0,
      presigned.r2Key,
      presigned.publicUrl,
      body.mime,
      body.bytes,
      body.sha256.toLowerCase(),
      body.alt_text ?? "",
      presigned.expiresAt,
      now.toISOString(),
    ],
  );

  return {
    status: 201,
    body: {
      media_id: mediaId,
      upload_url: presigned.uploadUrl,
      public_url: presigned.publicUrl,
      r2_key: presigned.r2Key,
      expires_at: presigned.expiresAt,
      status: "pending",
    },
  };
}

export async function handleMediaComplete(
  ctx: SyncContext,
  auth: { socialSetId: string },
  mediaId: string,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const nowIso = (ctx.now ?? (() => new Date()))().toISOString();
  const row = await ctx.db.queryOne<{
    id: string;
    social_set_id: string;
    public_url: string;
    mime: string;
    sha256: string;
    bytes: number;
  }>(`SELECT id, social_set_id, public_url, mime, sha256, bytes FROM media_assets WHERE id = $1`, [
    mediaId,
  ]);
  if (!row || row.social_set_id !== auth.socialSetId) {
    return { status: 404, body: { error: "NOT_FOUND", message: "Media asset not found" } };
  }

  try {
    const verified = await verifyR2Object(row.public_url, {
      expectedMime: row.mime,
      expectedSha256: row.sha256,
      fetchFn: ctx.fetchFn,
    });
    await ctx.db.execute(
      `UPDATE media_assets SET status = 'ready', mime = $1, bytes = $2, error_reason = NULL, updated_at = $3 WHERE id = $4`,
      [verified.detectedMime, verified.bytes, nowIso, mediaId],
    );
    return {
      status: 200,
      body: {
        media_id: mediaId,
        status: "ready",
        mime: verified.detectedMime,
        bytes: verified.bytes,
        sha256: verified.sha256,
        public_url: row.public_url,
      },
    };
  } catch (err) {
    const reason = (err as Error).message;
    await ctx.db.execute(
      `UPDATE media_assets SET status = 'failed', error_reason = $1, updated_at = $2 WHERE id = $3`,
      [reason, nowIso, mediaId],
    );
    return {
      status: 422,
      body: {
        media_id: mediaId,
        status: "failed",
        error_reason: reason,
      },
    };
  }
}

export async function handleMediaGet(
  ctx: SyncContext,
  auth: { socialSetId: string },
  mediaId: string,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const row = await ctx.db.queryOne<Record<string, unknown>>(
    `SELECT * FROM media_assets WHERE id = $1 AND social_set_id = $2`,
    [mediaId, auth.socialSetId],
  );
  if (!row) {
    return { status: 404, body: { error: "NOT_FOUND", message: "Media asset not found" } };
  }
  return {
    status: 200,
    body: {
      ...row,
      platform_media_ids: parseJsonColumn(row.platform_media_ids_json, {}),
    },
  };
}
