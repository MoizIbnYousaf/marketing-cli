import { createHmac, timingSafeEqual } from "node:crypto";
import { parseJsonColumn, toBool, type Db } from "./db.ts";

export interface SealV2Part {
  part_index: number;
  text: string;
  delay_minutes: number;
  ordered_media_sha256s: string[];
  quote_post_url: string | null;
  hide_link_preview: boolean;
  reply_settings: string | null;
  community_id: string | null;
  subscribers_only: boolean;
  paid_partnership: boolean;
  made_with_ai: boolean;
  linkedin_reshare_urn: string | null;
  provider_options: Record<string, unknown>;
}

export interface SealV2Platform {
  platform: string;
  account_id: string | null;
  parts: SealV2Part[];
}

export interface SealV2Input {
  post_id: string;
  social_set_id: string | null;
  rev: number;
  local_schedule_wall: string | null;
  schedule_tz: string;
  due_at: string | null;
  approved_at: string;
  approved_by: string;
  platforms: SealV2Platform[];
}

/**
 * Deterministic compact JSON matching Blood's ground.js.compact:
 * object keys are sorted lexicographically by UTF-16 code unit order, with zero whitespace.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "boolean" || typeof value === "number") {
    return JSON.stringify(value);
  }
  if (typeof value === "string") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    const pairs = entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`);
    return `{${pairs.join(",")}}`;
  }
  return JSON.stringify(String(value));
}

/**
 * Canonical JSON payload for approval_seal v2 matching blood/core/posts_approval.blood
 * and unified-studio-spec.md Section 3B.
 */
export function sealV2Payload(input: SealV2Input): string {
  const orderedPlatforms = [...input.platforms]
    .filter((plat) => plat.platform !== "global")
    .sort((a, b) => (a.platform < b.platform ? -1 : a.platform > b.platform ? 1 : 0))
    .map((plat) => {
      const orderedParts = [...plat.parts]
        .sort((a, b) => a.part_index - b.part_index)
        .map((p) => [
          p.part_index,
          p.text,
          p.delay_minutes,
          p.ordered_media_sha256s,
          p.quote_post_url ?? null,
          Boolean(p.hide_link_preview),
          p.reply_settings ?? null,
          p.community_id ?? null,
          Boolean(p.subscribers_only),
          Boolean(p.paid_partnership),
          Boolean(p.made_with_ai),
          p.linkedin_reshare_urn ?? null,
          p.provider_options ?? {},
        ]);
      return [plat.platform, plat.account_id ?? null, orderedParts];
    });

  const socialSetId =
    input.social_set_id && input.social_set_id.length > 0 ? input.social_set_id : null;

  return canonicalJson([
    "studio-post-seal",
    "approval-v2",
    String(input.post_id),
    socialSetId,
    input.rev,
    input.local_schedule_wall ?? null,
    input.schedule_tz,
    input.due_at ?? null,
    input.approved_at,
    input.approved_by,
    orderedPlatforms,
  ]);
}

export function computeApprovalSealV2(input: SealV2Input, secretKey: string | Buffer): string {
  const payload = sealV2Payload(input);
  return createHmac("sha256", secretKey).update(payload, "utf8").digest("hex");
}

export function constantTimeEqualHex(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function verifyApprovalSealV2(
  seal: string | null | undefined,
  input: SealV2Input,
  secretKey: string | Buffer,
): boolean {
  if (!seal) return false;
  const expected = computeApprovalSealV2(input, secretKey);
  return constantTimeEqualHex(seal, expected);
}

export async function loadSealV2InputFromDb(
  db: Db,
  postId: string,
  overrides?: { approved_at?: string; approved_by?: string; rev?: number },
): Promise<{
  post: {
    id: string;
    social_set_id: string;
    rev: number;
    local_schedule_wall: string | null;
    schedule_tz: string;
    due_at: string | null;
    approval_seal: string | null;
    approved_at: string | null;
    approved_by: string | null;
    approved_rev: number | null;
    status: string;
  };
  input: SealV2Input | null;
  mediaAssets: Array<{ id: string; public_url: string; sha256: string; mime: string }>;
} | null> {
  const post = await db.queryOne<{
    id: string;
    social_set_id: string;
    rev: number;
    local_schedule_wall: string | null;
    schedule_tz: string;
    due_at: string | null;
    approval_seal: string | null;
    approved_at: string | null;
    approved_by: string | null;
    approved_rev: number | null;
    status: string;
  }>(
    `SELECT id, social_set_id, rev, local_schedule_wall, schedule_tz, due_at,
            approval_seal, approved_at, approved_by, approved_rev, status
     FROM posts WHERE id = $1`,
    [postId],
  );
  if (!post) return null;

  const parts = await db.query<{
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
    subscribers_only: unknown;
    paid_partnership: unknown;
    made_with_ai: unknown;
    linkedin_reshare_urn: string | null;
    provider_options_json: unknown;
  }>(
    `SELECT platform, account_id, part_index, text, delay_minutes, media_json,
            quote_post_url, hide_link_preview, reply_settings, community_id,
            subscribers_only, paid_partnership, made_with_ai, linkedin_reshare_urn,
            provider_options_json
     FROM post_parts
     WHERE post_id = $1 AND platform != 'global'
     ORDER BY platform ASC, part_index ASC`,
    [postId],
  );

  const mediaRows = await db.query<{
    id: string;
    public_url: string;
    sha256: string;
    mime: string;
  }>(`SELECT id, public_url, sha256, mime FROM media_assets WHERE post_id = $1`, [postId]);
  const mediaById = new Map(mediaRows.map((m) => [m.id, m]));

  // Also load any media IDs referenced in media_json that are linked by ID only
  const referencedIds = new Set<string>();
  for (const p of parts) {
    const ids = parseJsonColumn<string[]>(p.media_json, []);
    for (const id of ids) {
      if (!mediaById.has(id)) referencedIds.add(id);
    }
  }
  for (const id of referencedIds) {
    const row = await db.queryOne<{ id: string; public_url: string; sha256: string; mime: string }>(
      `SELECT id, public_url, sha256, mime FROM media_assets WHERE id = $1`,
      [id],
    );
    if (row) {
      mediaById.set(row.id, row);
      mediaRows.push(row);
    }
  }

  const approvedAt = overrides?.approved_at ?? post.approved_at;
  const approvedBy = overrides?.approved_by ?? post.approved_by;
  if (!approvedAt || !approvedBy) {
    return { post, input: null, mediaAssets: mediaRows };
  }

  const byPlatform = new Map<string, SealV2Platform>();
  for (const row of parts) {
    let entry = byPlatform.get(row.platform);
    if (!entry) {
      entry = { platform: row.platform, account_id: row.account_id, parts: [] };
      byPlatform.set(row.platform, entry);
    } else if (!entry.account_id && row.account_id) {
      entry.account_id = row.account_id;
    }
    const mediaIds = parseJsonColumn<string[]>(row.media_json, []);
    const orderedMediaSha256s = mediaIds.map((id) => mediaById.get(id)?.sha256 || id);
    entry.parts.push({
      part_index: Number(row.part_index),
      text: row.text,
      delay_minutes: Number(row.delay_minutes),
      ordered_media_sha256s: orderedMediaSha256s,
      quote_post_url: row.quote_post_url,
      hide_link_preview: toBool(row.hide_link_preview),
      reply_settings: row.reply_settings,
      community_id: row.community_id,
      subscribers_only: toBool(row.subscribers_only),
      paid_partnership: toBool(row.paid_partnership),
      made_with_ai: toBool(row.made_with_ai),
      linkedin_reshare_urn: row.linkedin_reshare_urn,
      provider_options: parseJsonColumn<Record<string, unknown>>(row.provider_options_json, {}),
    });
  }

  const input: SealV2Input = {
    post_id: String(post.id),
    social_set_id:
      post.social_set_id && post.social_set_id.length > 0 ? post.social_set_id : null,
    rev: overrides?.rev ?? Number(post.rev),
    local_schedule_wall: post.local_schedule_wall,
    schedule_tz: post.schedule_tz,
    due_at: post.due_at,
    approved_at: approvedAt,
    approved_by: approvedBy,
    platforms: Array.from(byPlatform.values()),
  };
  return { post, input, mediaAssets: mediaRows };
}

export async function verifyPostSealFromDb(
  db: Db,
  postId: string,
  secretKey: string | Buffer,
  verifyRemoteSha256?: (asset: {
    id: string;
    public_url: string;
    sha256: string;
    mime: string;
  }) => Promise<boolean>,
): Promise<{ valid: boolean; reason?: string; input?: SealV2Input }> {
  const loaded = await loadSealV2InputFromDb(db, postId);
  if (!loaded) return { valid: false, reason: "Post not found" };
  const { post, input, mediaAssets } = loaded;
  if (!post.approval_seal || !post.approved_at || !post.approved_by || !input) {
    return { valid: false, reason: "Post has no approval seal" };
  }
  if (Number(post.approved_rev) !== Number(post.rev)) {
    return {
      valid: false,
      reason: `Post revision changed after approval (approved_rev=${post.approved_rev}, rev=${post.rev})`,
    };
  }
  if (!verifyApprovalSealV2(post.approval_seal, input, secretKey)) {
    return { valid: false, reason: "Post changed after approval (approval_seal v2 mismatch)" };
  }
  if (verifyRemoteSha256) {
    for (const asset of mediaAssets) {
      const ok = await verifyRemoteSha256(asset);
      if (!ok) {
        return {
          valid: false,
          reason: `R2 media SHA-256 mismatch for asset ${asset.id}`,
        };
      }
    }
  }
  return { valid: true, input };
}
