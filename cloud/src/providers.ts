import { createHash } from "node:crypto";
import { canonicalJson } from "./seal.ts";
import type { R2Chunk } from "./r2.ts";

export interface ProviderCapabilities {
  id: string;
  display_name: string;
  tier: 1 | 2 | 3;
  media_transport: "binary_stream" | "public_url" | "hybrid";
  supports_threads: boolean;
  supports_delayed_parts: boolean;
  supports_take_down: boolean;
  supports_idempotency_key: boolean;
  max_concurrent_jobs: number;
  max_chars: number;
  max_media: number;
  options_json_schema: Record<string, unknown>;
}

export interface MediaAssetForProvider {
  id: string;
  public_url: string;
  mime: string;
  bytes: number;
  sha256: string;
  alt_text: string;
  width?: number | null;
  height?: number | null;
  duration_ms?: number | null;
  platform_media_ids?: Record<string, { id: string; expiresAt?: string }>;
}

export interface PartToPublish {
  part_index: number;
  text: string;
  delay_minutes: number;
  media_ids: string[];
  quote_post_url?: string | null;
  hide_link_preview?: boolean;
  reply_settings?: string | null;
  community_id?: string | null;
  share_with_followers?: boolean;
  subscribers_only?: boolean;
  paid_partnership?: boolean;
  made_with_ai?: boolean;
  linkedin_reshare_urn?: string | null;
  provider_options: Record<string, unknown>;
}

export interface ProviderAccountInfo {
  accountId: string;
  platform: string;
  handle: string;
  accessToken: string;
  extra?: Record<string, string>;
}

export interface ProviderContext {
  account: ProviderAccountInfo;
  fetchFn: typeof fetch;
  apiBaseUrl?: string;
}

export interface ValidationError {
  platform: string;
  part_index: number;
  field: string;
  code: string;
  message: string;
}

export type PrepareMediaResult =
  | { kind: "Ready"; remote_media_id: string; expires_at?: string }
  | { kind: "Pending"; pending_token: string; check_after_secs: number; remote_media_id?: string }
  | { kind: "Failed"; detail: string; retryable: boolean };

export type MediaStatusResult =
  | { kind: "Pending"; check_after_secs: number }
  | { kind: "Ready"; remote_media_id: string; expires_at?: string }
  | { kind: "Failed"; detail: string };

export type PublishPartResult =
  | { kind: "Published"; remote_id: string; url: string }
  | { kind: "PublishedWithError"; remote_id: string; url: string; warning: string }
  | { kind: "RetryableFailure"; detail: string; retry_after_ms: number }
  | { kind: "AuthRefreshNeeded"; detail: string }
  | { kind: "AccountDisconnected"; detail: string }
  | { kind: "TerminalFailure"; detail: string }
  | { kind: "Unclear"; detail: string };

export interface RollbackReport {
  deleted: string[];
  failed: Array<{ remote_id: string; detail: string }>;
}

export type LookUpResult =
  | { status: "found"; remote_id: string; url: string }
  | { status: "not_found" }
  | { status: "unknown"; detail: string };

export interface MetricReading {
  part_index: number;
  remote_id: string;
  likes: number | null;
  replies: number | null;
  reposts: number | null;
  quotes: number | null;
  views: number | null;
  bookmarks: number | null;
  profile_clicks: number | null;
  link_clicks: number | null;
}

export interface SignInStatus {
  ok: boolean;
  needs_reconnect: boolean;
  detail?: string;
}

export type R2ChunkReader = (
  url: string,
  chunkBytes?: number,
) => AsyncIterable<R2Chunk>;

export interface ProviderContract {
  capabilities(): ProviderCapabilities;
  validate(
    parts: PartToPublish[],
    mediaById: Map<string, MediaAssetForProvider>,
    account?: Partial<ProviderAccountInfo>,
  ): ValidationError[];
  prepare_media(
    ctx: ProviderContext,
    media: MediaAssetForProvider,
    r2Reader: R2ChunkReader,
  ): Promise<PrepareMediaResult>;
  check_media_status(
    ctx: ProviderContext,
    pendingToken: string,
  ): Promise<MediaStatusResult>;
  publish_part(
    ctx: ProviderContext,
    part: PartToPublish,
    prevPublishedId: string | null,
    remoteMediaIds: string[],
    idempotencyKey: string,
    mediaAssets?: MediaAssetForProvider[],
  ): Promise<PublishPartResult>;
  take_down(ctx: ProviderContext, remoteIds: string[]): Promise<RollbackReport>;
  look_up(ctx: ProviderContext, part: PartToPublish, triedAt: string): Promise<LookUpResult>;
  results(
    ctx: ProviderContext,
    remoteIds: string[],
    partIndices: number[],
  ): Promise<MetricReading[]>;
  follower_count(ctx: ProviderContext): Promise<number | null>;
  check(ctx: ProviderContext): Promise<SignInStatus>;
  repost?(ctx: ProviderContext, remoteId: string): Promise<{ ok: boolean; remote_id?: string; detail?: string }>;
  unrepost?(ctx: ProviderContext, remoteId: string): Promise<{ ok: boolean; detail?: string }>;
}

// --- Exact X v3 weighted character counter (matching blood/core/send/x/words.blood) ---

const X_URL_WEIGHT = 23;
const X_URL_REGEX =
  /(?<![a-z0-9@\uff20$#\uff03])(?:https?:\/\/)(?:[a-z0-9](?:[a-z0-9_-]{0,61}[a-z0-9])?\.)+[a-z]{2,}(?::\d+)?(?:\/[^\s]*)?/gi;
const X_EMOJI_REGEX =
  /\p{Regional_Indicator}{2}|[0-9#*]\ufe0f?\u20e3|(?:\p{Emoji_Presentation}[\u{1f3fb}-\u{1f3ff}]?\ufe0f?|\p{Extended_Pictographic}[\ufe0f\u{1f3fb}-\u{1f3ff}])(?:\u200d\p{Extended_Pictographic}[\u{1f3fb}-\u{1f3ff}]?\ufe0f?)*[\u{e0020}-\u{e007f}]*/gu;
const X_CASHTAG_REGEX =
  /(?<!\S)\$[a-z]{1,6}(?:[._][a-z]{1,2})?(?=$|\s|[!'#%&()*+,\\\-.\/:;<=>?@[\]^_{|}~$])/gi;

function xCodepointWeight(cp: number): number {
  if (
    cp <= 0x10ff ||
    (cp >= 0x2000 && cp <= 0x200d) ||
    (cp >= 0x2010 && cp <= 0x201f) ||
    (cp >= 0x2032 && cp <= 0x2037)
  ) {
    return 1;
  }
  return 2;
}

export function countXChars(raw: string): number {
  const text = raw.normalize("NFC");
  let total = 0;
  let cursor = 0;
  X_URL_REGEX.lastIndex = 0;
  for (const match of text.matchAll(X_URL_REGEX)) {
    const start = match.index ?? 0;
    const rawUrl = match[0].replace(/[.,!?;:)]+$/, "");
    const end = start + rawUrl.length;
    total += weighXSegment(text.slice(cursor, start)) + X_URL_WEIGHT;
    cursor = end;
  }
  return total + weighXSegment(text.slice(cursor));
}

function weighXSegment(segment: string): number {
  let n = 0;
  const rest = segment.replace(X_EMOJI_REGEX, () => {
    n += 2;
    return "";
  });
  for (const ch of rest) {
    n += xCodepointWeight(ch.codePointAt(0)!);
  }
  return n;
}

export function findXCashtags(text: string): string[] {
  return Array.from(text.matchAll(X_CASHTAG_REGEX), (m) => m[0]);
}

export function hasXHiddenMark(text: string): boolean {
  return text.includes("\ufffe") || text.includes("\ufeff") || text.includes("\uffff");
}

function extractTweetIdFromUrl(url: string): string | null {
  const m = /\/status\/(\d+)/.exec(url);
  return m ? m[1]! : /^\d+$/.test(url.trim()) ? url.trim() : null;
}

function parseRetryAfterMs(headers: Headers): number {
  const retryAfter = headers.get("retry-after");
  if (retryAfter) {
    const sec = Number.parseFloat(retryAfter);
    if (Number.isFinite(sec) && sec > 0) return Math.ceil(sec * 1000);
  }
  const reset = headers.get("x-rate-limit-reset");
  if (reset) {
    const epochSec = Number.parseInt(reset, 10);
    if (Number.isFinite(epochSec)) {
      const diff = epochSec * 1000 - Date.now();
      if (diff > 0) return diff;
    }
  }
  return 60_000;
}

function computeIdempotencyHeader(idempotencyKey: string, body: unknown): string {
  return createHash("sha256")
    .update(canonicalJson([idempotencyKey, body]), "utf8")
    .digest("hex");
}

async function readAllR2Bytes(
  r2Reader: R2ChunkReader,
  url: string,
  chunkBytes: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const c of r2Reader(url, chunkBytes)) {
    chunks.push(c.chunk);
    total += c.chunk.byteLength;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

// ============================================================================
// 1. X (Twitter) Tier 1 Native Sender
//    - Lossless image upload (PNG/JPEG/WEBP/GIF, NEVER downgraded to 1000px GIF)
//    - Optional /2/media/metadata alt text
//    - 4 MiB chunked video upload (INIT -> APPEND -> FINALIZE -> STATUS)
//    - SHA-256 Idempotency-Key header
//    - Reverse-order take_down rollback
// ============================================================================

const X_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const X_VIDEO_MIMES = new Set(["video/mp4", "video/quicktime"]);
const X_CHUNK_BYTES = 4 * 1024 * 1024;

export const xProvider: ProviderContract = {
  capabilities(): ProviderCapabilities {
    return {
      id: "x",
      display_name: "X",
      tier: 1,
      media_transport: "binary_stream",
      supports_threads: true,
      supports_delayed_parts: true,
      supports_take_down: true,
      supports_idempotency_key: true,
      max_concurrent_jobs: 1,
      max_chars: 280,
      max_media: 4,
      options_json_schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          longPosts: { type: "boolean", description: "Allow up to 25,000 weighted chars (X Premium)" },
          longVideo: { type: "boolean", description: "Allow long videos up to 16 GB (X Premium)" },
          reply_settings: {
            type: "string",
            enum: ["everyone", "following", "mentionedUsers", "subscribers", "verified"],
          },
          community_id: { type: "string" },
          quote_post_url: { type: "string", format: "uri" },
          share_with_followers: { type: "boolean" },
          subscribers_only: { type: "boolean" },
          paid_partnership: { type: "boolean" },
          made_with_ai: { type: "boolean" },
        },
      },
    };
  },

  validate(parts, mediaById): ValidationError[] {
    const errors: ValidationError[] = [];
    if (parts.length === 0) {
      errors.push({
        platform: "x",
        part_index: 0,
        field: "parts",
        code: "EMPTY_POST",
        message: "At least one post card is required",
      });
      return errors;
    }
    if (parts.length > 50) {
      errors.push({
        platform: "x",
        part_index: 50,
        field: "parts",
        code: "THREAD_TOO_LONG",
        message: "X threads support at most 50 cards",
      });
    }
    for (const part of parts) {
      const longPosts = Boolean(part.provider_options?.longPosts);
      const limit = longPosts ? 25_000 : 280;
      const trimmed = part.text.trim();
      if (!trimmed && part.media_ids.length === 0) {
        errors.push({
          platform: "x",
          part_index: part.part_index,
          field: "text",
          code: "EMPTY_CARD",
          message: "Card has neither text nor media",
        });
      }
      const weighted = countXChars(part.text);
      if (weighted > limit) {
        errors.push({
          platform: "x",
          part_index: part.part_index,
          field: "text",
          code: "TEXT_TOO_LONG",
          message: `X weighted length is ${weighted}, exceeding ${limit}`,
        });
      }
      if (findXCashtags(part.text).length > 1) {
        errors.push({
          platform: "x",
          part_index: part.part_index,
          field: "text",
          code: "TOO_MANY_CASHTAGS",
          message: "X allows at most one cashtag per automated post",
        });
      }
      if (hasXHiddenMark(part.text)) {
        errors.push({
          platform: "x",
          part_index: part.part_index,
          field: "text",
          code: "HIDDEN_CONTROL_CHAR",
          message: "Text contains forbidden invisible Unicode marker",
        });
      }

      const attached = part.media_ids.map((id) => mediaById.get(id)).filter(Boolean) as MediaAssetForProvider[];
      if (attached.length > 4) {
        errors.push({
          platform: "x",
          part_index: part.part_index,
          field: "media_ids",
          code: "TOO_MANY_MEDIA",
          message: "X allows at most 4 images per card",
        });
      }
      const hasVideo = attached.some((m) => X_VIDEO_MIMES.has(m.mime));
      const hasGif = attached.some((m) => m.mime === "image/gif");
      if ((hasVideo || hasGif) && attached.length > 1) {
        errors.push({
          platform: "x",
          part_index: part.part_index,
          field: "media_ids",
          code: "MEDIA_MIX_NOT_ALLOWED",
          message: "X requires a video or GIF to be attached alone",
        });
      }
      for (const m of attached) {
        if (!X_IMAGE_MIMES.has(m.mime) && !X_VIDEO_MIMES.has(m.mime)) {
          errors.push({
            platform: "x",
            part_index: part.part_index,
            field: "media_ids",
            code: "UNSUPPORTED_MEDIA_MIME",
            message: `Unsupported X media type ${m.mime}`,
          });
        }
        if (X_IMAGE_MIMES.has(m.mime) && m.bytes > 5_000_000) {
          errors.push({
            platform: "x",
            part_index: part.part_index,
            field: "media_ids",
            code: "IMAGE_TOO_LARGE",
            message: `X image exceeds 5 MB limit (${m.bytes} bytes)`,
          });
        }
        if (m.alt_text && m.alt_text.length > 1000) {
          errors.push({
            platform: "x",
            part_index: part.part_index,
            field: "alt_text",
            code: "ALT_TEXT_TOO_LONG",
            message: "X image alt text exceeds 1000 characters",
          });
        }
      }
    }
    return errors;
  },

  async prepare_media(ctx, media, r2Reader): Promise<PrepareMediaResult> {
    const base = ctx.apiBaseUrl ?? "https://api.x.com";
    const authHeaders = { Authorization: `Bearer ${ctx.account.accessToken}` };
    const isVideo = X_VIDEO_MIMES.has(media.mime);
    const mediaCategory = isVideo
      ? "tweet_video"
      : media.mime === "image/gif"
        ? "tweet_gif"
        : "tweet_image";

    if (!isVideo) {
      // Lossless image upload: stream original bytes unchanged (NEVER convert to 1000px GIF)
      const bytes = await readAllR2Bytes(r2Reader, media.public_url, X_CHUNK_BYTES);
      const initRes = await ctx.fetchFn(`${base}/2/media/upload`, {
        method: "POST",
        headers: {
          ...authHeaders,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          media: Buffer.from(bytes).toString("base64"),
          media_type: media.mime,
          media_category: mediaCategory,
        }),
      });
      if (!initRes.ok) {
        const detail = await initRes.text();
        return { kind: "Failed", detail: `X image upload failed (${initRes.status}): ${detail}`, retryable: initRes.status >= 500 || initRes.status === 429 };
      }
      const data = (await initRes.json()) as { data?: { id?: string }; media_id_string?: string };
      const remoteId = data.data?.id ?? data.media_id_string;
      if (!remoteId) {
        return { kind: "Failed", detail: "X image upload returned no media ID", retryable: false };
      }
      if (media.alt_text.trim().length > 0) {
        const metaRes = await ctx.fetchFn(`${base}/2/media/metadata`, {
          method: "POST",
          headers: {
            ...authHeaders,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            id: remoteId,
            alt_text: { text: media.alt_text.slice(0, 1000) },
          }),
        });
        if (!metaRes.ok) {
          const detail = await metaRes.text();
          return {
            kind: "Failed",
            detail: `X /2/media/metadata alt_text failed (${metaRes.status}): ${detail}`,
            retryable: metaRes.status >= 500,
          };
        }
      }
      return {
        kind: "Ready",
        remote_media_id: remoteId,
        expires_at: new Date(Date.now() + 23 * 3600 * 1000).toISOString(),
      };
    }

    // 4 MiB chunked video upload: INIT -> APPEND -> FINALIZE -> async STATUS polling
    const initRes = await ctx.fetchFn(`${base}/2/media/upload/initialize`, {
      method: "POST",
      headers: { ...authHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({
        total_bytes: media.bytes,
        media_type: media.mime,
        media_category: mediaCategory,
      }),
    });
    if (!initRes.ok) {
      return {
        kind: "Failed",
        detail: `X video INIT failed (${initRes.status}): ${await initRes.text()}`,
        retryable: initRes.status >= 500 || initRes.status === 429,
      };
    }
    const initJson = (await initRes.json()) as { data?: { id?: string }; media_id_string?: string };
    const mediaId = initJson.data?.id ?? initJson.media_id_string;
    if (!mediaId) {
      return { kind: "Failed", detail: "X video INIT returned no media ID", retryable: false };
    }

    for await (const piece of r2Reader(media.public_url, X_CHUNK_BYTES)) {
      const form = new FormData();
      form.append("segment_index", String(piece.index));
      form.append("media", new Blob([piece.chunk], { type: media.mime }), "chunk.bin");
      const appendRes = await ctx.fetchFn(`${base}/2/media/upload/${encodeURIComponent(mediaId)}/append`, {
        method: "POST",
        headers: authHeaders,
        body: form,
      });
      if (!appendRes.ok) {
        return {
          kind: "Failed",
          detail: `X video APPEND segment ${piece.index} failed (${appendRes.status})`,
          retryable: appendRes.status >= 500 || appendRes.status === 429,
        };
      }
    }

    const finRes = await ctx.fetchFn(`${base}/2/media/upload/${encodeURIComponent(mediaId)}/finalize`, {
      method: "POST",
      headers: authHeaders,
    });
    if (!finRes.ok) {
      return {
        kind: "Failed",
        detail: `X video FINALIZE failed (${finRes.status}): ${await finRes.text()}`,
        retryable: finRes.status >= 500 || finRes.status === 429,
      };
    }
    const finJson = (await finRes.json()) as {
      data?: {
        id?: string;
        processing_info?: { state: string; check_after_secs?: number; error?: { message?: string } };
      };
      processing_info?: { state: string; check_after_secs?: number; error?: { message?: string } };
    };
    const proc = finJson.data?.processing_info ?? finJson.processing_info;
    if (!proc || proc.state === "succeeded") {
      return {
        kind: "Ready",
        remote_media_id: mediaId,
        expires_at: new Date(Date.now() + 23 * 3600 * 1000).toISOString(),
      };
    }
    if (proc.state === "failed") {
      return {
        kind: "Failed",
        detail: `X video processing failed: ${proc.error?.message ?? "unknown codec error"}`,
        retryable: false,
      };
    }
    return {
      kind: "Pending",
      pending_token: mediaId,
      remote_media_id: mediaId,
      check_after_secs: Math.max(20, Math.min(60, Number(proc.check_after_secs ?? 20))),
    };
  },

  async check_media_status(ctx, pendingToken): Promise<MediaStatusResult> {
    const base = ctx.apiBaseUrl ?? "https://api.x.com";
    const res = await ctx.fetchFn(
      `${base}/2/media/upload?command=STATUS&media_id=${encodeURIComponent(pendingToken)}`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${ctx.account.accessToken}` },
      },
    );
    if (!res.ok) {
      throw new Error(`X media STATUS HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      data?: { processing_info?: { state: string; check_after_secs?: number; error?: { message?: string } } };
      processing_info?: { state: string; check_after_secs?: number; error?: { message?: string } };
    };
    const proc = json.data?.processing_info ?? json.processing_info;
    if (!proc || proc.state === "succeeded") {
      return {
        kind: "Ready",
        remote_media_id: pendingToken,
        expires_at: new Date(Date.now() + 23 * 3600 * 1000).toISOString(),
      };
    }
    if (proc.state === "failed") {
      return {
        kind: "Failed",
        detail: `X video transcode failed: ${proc.error?.message ?? "codec error"}`,
      };
    }
    return {
      kind: "Pending",
      check_after_secs: Math.max(20, Math.min(60, Number(proc.check_after_secs ?? 20))),
    };
  },

  async publish_part(ctx, part, prevPublishedId, remoteMediaIds, idempotencyKey): Promise<PublishPartResult> {
    const base = ctx.apiBaseUrl ?? "https://api.x.com";
    const body: Record<string, unknown> = { text: part.text };
    if (prevPublishedId) {
      body.reply = { in_reply_to_tweet_id: prevPublishedId };
    }
    if (remoteMediaIds.length > 0) {
      body.media = { media_ids: remoteMediaIds };
    }
    if (part.quote_post_url) {
      const qid = extractTweetIdFromUrl(part.quote_post_url);
      if (qid) body.quote_tweet_id = qid;
    }
    if (part.reply_settings && part.reply_settings !== "everyone") {
      body.reply_settings = part.reply_settings;
    }
    if (part.community_id) {
      body.community_id = part.community_id;
      if (part.share_with_followers !== undefined) {
        body.share_with_followers = part.share_with_followers;
      }
    }
    if (part.subscribers_only) {
      body.for_super_followers_only = true;
    }
    if (part.made_with_ai) {
      body.made_with_ai = true;
    }
    if (part.paid_partnership) {
      body.paid_partnership = true;
    }

    const idemHeader = computeIdempotencyHeader(idempotencyKey, body);
    let res: Response;
    try {
      res = await ctx.fetchFn(`${base}/2/tweets`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ctx.account.accessToken}`,
          "Content-Type": "application/json",
          "Idempotency-Key": idemHeader,
        },
        body: JSON.stringify(body),
      });
    } catch (err) {
      // Network drop after request dispatch: outcome is unclear; NEVER auto-retry.
      return { kind: "Unclear", detail: `Network error posting to X: ${(err as Error).message}` };
    }

    if (res.status === 401) {
      return { kind: "AuthRefreshNeeded", detail: "X returned 401 Unauthorized" };
    }
    if (res.status === 429) {
      return {
        kind: "RetryableFailure",
        detail: "X rate limit hit (HTTP 429)",
        retry_after_ms: parseRetryAfterMs(res.headers),
      };
    }

    const json = (await res.json().catch(() => ({}))) as {
      data?: { id?: string };
      type?: string;
      detail?: string;
      title?: string;
    };
    const problemKind = typeof json.type === "string" ? json.type.split("/problems/")[1] ?? "" : "";

    if (res.status === 402 || problemKind === "credits-depleted" || problemKind === "spend-cap-reached") {
      return {
        kind: "TerminalFailure",
        detail: `X API credit/spend limit reached (${problemKind || res.status}): ${json.detail ?? ""}`,
      };
    }
    if (problemKind === "missing-scopes") {
      return {
        kind: "AccountDisconnected",
        detail: "X OAuth token missing required scopes; reconnect account",
      };
    }
    if (problemKind.startsWith("idempotency-")) {
      return {
        kind: "Unclear",
        detail: `X idempotency conflict (${problemKind}); confirm manually before retrying`,
      };
    }
    if (res.status >= 500) {
      return { kind: "Unclear", detail: `X returned HTTP ${res.status} post-send` };
    }
    if (!res.ok || !json.data?.id) {
      return {
        kind: "TerminalFailure",
        detail: `X publish refused (${res.status}): ${json.detail ?? json.title ?? "unknown error"}`,
      };
    }

    const handle = ctx.account.handle.replace(/^@/, "") || "i";
    const remoteId = json.data.id;
    return {
      kind: "Published",
      remote_id: remoteId,
      url: `https://x.com/${handle}/status/${remoteId}`,
    };
  },

  async take_down(ctx, remoteIds): Promise<RollbackReport> {
    const base = ctx.apiBaseUrl ?? "https://api.x.com";
    const deleted: string[] = [];
    const failed: Array<{ remote_id: string; detail: string }> = [];
    // Reverse order: delete last card first back to root card 0
    for (let i = remoteIds.length - 1; i >= 0; i--) {
      const id = remoteIds[i]!;
      try {
        const res = await ctx.fetchFn(`${base}/2/tweets/${encodeURIComponent(id)}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${ctx.account.accessToken}` },
        });
        if (res.ok || res.status === 404) {
          deleted.push(id);
        } else {
          failed.push({ remote_id: id, detail: `HTTP ${res.status}` });
        }
      } catch (err) {
        failed.push({ remote_id: id, detail: (err as Error).message });
      }
    }
    return { deleted, failed };
  },

  async look_up(): Promise<LookUpResult> {
    return {
      status: "unknown",
      detail: "X charges per read; skipped automatic lookup to avoid spending credits",
    };
  },

  async results(ctx, remoteIds, partIndices): Promise<MetricReading[]> {
    const base = ctx.apiBaseUrl ?? "https://api.x.com";
    const out: MetricReading[] = [];
    for (let i = 0; i < remoteIds.length; i++) {
      const id = remoteIds[i]!;
      const partIdx = partIndices[i] ?? i;
      const res = await ctx.fetchFn(
        `${base}/2/tweets/${encodeURIComponent(id)}?tweet.fields=public_metrics,non_public_metrics,organic_metrics`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${ctx.account.accessToken}` },
        },
      );
      if (!res.ok) continue;
      const json = (await res.json()) as {
        data?: {
          public_metrics?: Record<string, number>;
          non_public_metrics?: Record<string, number>;
        };
      };
      const pub = json.data?.public_metrics;
      const nonPub = json.data?.non_public_metrics;
      if (!pub) continue;
      const reposts =
        typeof pub.repost_count === "number"
          ? pub.repost_count
          : typeof pub.retweet_count === "number"
            ? pub.retweet_count
            : null;
      out.push({
        part_index: partIdx,
        remote_id: id,
        likes: typeof pub.like_count === "number" ? pub.like_count : null,
        replies: typeof pub.reply_count === "number" ? pub.reply_count : null,
        reposts,
        quotes: typeof pub.quote_count === "number" ? pub.quote_count : null,
        views: typeof pub.impression_count === "number" ? pub.impression_count : null,
        bookmarks: typeof pub.bookmark_count === "number" ? pub.bookmark_count : null,
        profile_clicks: typeof nonPub?.user_profile_clicks === "number" ? nonPub.user_profile_clicks : null,
        link_clicks: typeof nonPub?.url_link_clicks === "number" ? nonPub.url_link_clicks : null,
      });
    }
    return out;
  },

  async follower_count(ctx): Promise<number | null> {
    const base = ctx.apiBaseUrl ?? "https://api.x.com";
    const res = await ctx.fetchFn(`${base}/2/users/me?user.fields=public_metrics`, {
      method: "GET",
      headers: { Authorization: `Bearer ${ctx.account.accessToken}` },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: { public_metrics?: { followers_count?: number } } };
    return typeof json.data?.public_metrics?.followers_count === "number"
      ? json.data.public_metrics.followers_count
      : null;
  },

  async check(ctx): Promise<SignInStatus> {
    return { ok: Boolean(ctx.account.accessToken), needs_reconnect: !ctx.account.accessToken };
  },

  async repost(ctx, remoteId) {
    const base = ctx.apiBaseUrl ?? "https://api.x.com";
    const userId = ctx.account.accountId.replace(/^x:/, "");
    const res = await ctx.fetchFn(`${base}/2/users/${encodeURIComponent(userId)}/retweets`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ctx.account.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ tweet_id: remoteId }),
    });
    if (!res.ok) {
      return { ok: false, detail: `X retweet failed (${res.status})` };
    }
    return { ok: true, remote_id: remoteId };
  },

  async unrepost(ctx, remoteId) {
    const base = ctx.apiBaseUrl ?? "https://api.x.com";
    const userId = ctx.account.accountId.replace(/^x:/, "");
    const res = await ctx.fetchFn(
      `${base}/2/users/${encodeURIComponent(userId)}/retweets/${encodeURIComponent(remoteId)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${ctx.account.accessToken}` },
      },
    );
    if (!res.ok && res.status !== 404) {
      return { ok: false, detail: `X un-retweet failed (${res.status})` };
    }
    return { ok: true };
  },
};

// ============================================================================
// 2. LinkedIn Personal Tier 1 Native Sender
// ============================================================================

function defineProvider(contract: ProviderContract): ProviderContract {
  return contract;
}

export const linkedinProvider = defineProvider({
  capabilities: () => ({
    id: "linkedin",
    display_name: "LinkedIn Personal",
    tier: 1,
    media_transport: "binary_stream",
    supports_threads: true,
    supports_delayed_parts: true,
    supports_take_down: true,
    supports_idempotency_key: false,
    max_concurrent_jobs: 1,
    max_chars: 3000,
    max_media: 9,
    options_json_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        visibility: { type: "string", enum: ["PUBLIC", "CONNECTIONS"], default: "PUBLIC" },
        linkedin_reshare_urn: { type: "string" },
      },
    },
  }),

  validate(parts, mediaById): ValidationError[] {
    const errors: ValidationError[] = [];
    for (const part of parts) {
      if (part.text.length > 3000) {
        errors.push({
          platform: "linkedin",
          part_index: part.part_index,
          field: "text",
          code: "TEXT_TOO_LONG",
          message: `LinkedIn text length ${part.text.length} exceeds 3000`,
        });
      }
      for (const id of part.media_ids) {
        const m = mediaById.get(id);
        if (m && m.width && m.height && m.width * m.height > 36_000_000) {
          errors.push({
            platform: "linkedin",
            part_index: part.part_index,
            field: "media_ids",
            code: "IMAGE_TOO_MANY_PIXELS",
            message: "LinkedIn images must be <= 36 megapixels",
          });
        }
      }
    }
    return errors;
  },

  async prepare_media(ctx, media, r2Reader): Promise<PrepareMediaResult> {
    const base = ctx.apiBaseUrl ?? "https://api.linkedin.com";
    const ownerUrn = ctx.account.extra?.personUrn ?? `urn:li:person:${ctx.account.accountId.replace(/^linkedin:/, "")}`;
    const isPdf = media.mime === "application/pdf";
    const endpoint = isPdf ? "/rest/documents?action=initializeUpload" : "/rest/images?action=initializeUpload";
    const initRes = await ctx.fetchFn(`${base}${endpoint}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ctx.account.accessToken}`,
        "Content-Type": "application/json",
        "LinkedIn-Version": "202504",
        "X-Restli-Protocol-Version": "2.0.0",
      },
      body: JSON.stringify({ initializeUploadRequest: { owner: ownerUrn } }),
    });
    if (!initRes.ok) {
      return { kind: "Failed", detail: `LinkedIn media init failed (${initRes.status})`, retryable: initRes.status >= 500 };
    }
    const initJson = (await initRes.json()) as {
      value?: { uploadUrl?: string; image?: string; document?: string };
    };
    const uploadUrl = initJson.value?.uploadUrl;
    const urn = initJson.value?.image ?? initJson.value?.document;
    if (!uploadUrl || !urn) {
      return { kind: "Failed", detail: "LinkedIn initializeUpload missing uploadUrl/urn", retryable: false };
    }
    const bytes = await readAllR2Bytes(r2Reader, media.public_url, 2 * 1024 * 1024);
    const putRes = await ctx.fetchFn(uploadUrl, {
      method: "PUT",
      headers: { Authorization: `Bearer ${ctx.account.accessToken}`, "Content-Type": media.mime },
      body: bytes,
    });
    if (!putRes.ok) {
      return { kind: "Failed", detail: `LinkedIn binary PUT failed (${putRes.status})`, retryable: putRes.status >= 500 };
    }
    return { kind: "Ready", remote_media_id: urn };
  },

  async check_media_status(_ctx, pendingToken): Promise<MediaStatusResult> {
    return { kind: "Ready", remote_media_id: pendingToken };
  },

  async publish_part(ctx, part, prevPublishedId, remoteMediaIds): Promise<PublishPartResult> {
    const base = ctx.apiBaseUrl ?? "https://api.linkedin.com";
    const authorUrn = ctx.account.extra?.personUrn ?? `urn:li:person:${ctx.account.accountId.replace(/^linkedin:/, "")}`;
    const commonHeaders = {
      Authorization: `Bearer ${ctx.account.accessToken}`,
      "Content-Type": "application/json",
      "LinkedIn-Version": "202504",
      "X-Restli-Protocol-Version": "2.0.0",
    };

    try {
      if (part.part_index > 0 && prevPublishedId) {
        // Delayed first comment / follow-up comment on LinkedIn post
        const res = await ctx.fetchFn(
          `${base}/rest/socialActions/${encodeURIComponent(prevPublishedId)}/comments`,
          {
            method: "POST",
            headers: commonHeaders,
            body: JSON.stringify({ actor: authorUrn, message: { text: part.text } }),
          },
        );
        if (res.status === 401) return { kind: "AuthRefreshNeeded", detail: "LinkedIn 401" };
        if (res.status === 429) return { kind: "RetryableFailure", detail: "LinkedIn 429", retry_after_ms: parseRetryAfterMs(res.headers) };
        if (!res.ok) return { kind: "TerminalFailure", detail: `LinkedIn comment failed (${res.status})` };
        const id = res.headers.get("x-restli-id") ?? `comment:${Date.now()}`;
        return { kind: "Published", remote_id: id, url: `https://www.linkedin.com/feed/update/${prevPublishedId}` };
      }

      const payload: Record<string, unknown> = {
        author: authorUrn,
        commentary: part.text,
        visibility: String(part.provider_options?.visibility ?? "PUBLIC"),
        distribution: { feedDistribution: "MAIN_FEED" },
        lifecycleState: "PUBLISHED",
      };
      if (part.linkedin_reshare_urn) {
        payload.reshareContext = { parent: part.linkedin_reshare_urn };
      }
      if (remoteMediaIds.length === 1) {
        payload.content = { media: { id: remoteMediaIds[0] } };
      } else if (remoteMediaIds.length > 1) {
        payload.content = { multiImage: { images: remoteMediaIds.map((id) => ({ id })) } };
      }
      const res = await ctx.fetchFn(`${base}/rest/posts`, {
        method: "POST",
        headers: commonHeaders,
        body: JSON.stringify(payload),
      });
      if (res.status === 401) return { kind: "AuthRefreshNeeded", detail: "LinkedIn 401" };
      if (res.status === 429) return { kind: "RetryableFailure", detail: "LinkedIn 429", retry_after_ms: parseRetryAfterMs(res.headers) };
      if (res.status >= 500) return { kind: "Unclear", detail: `LinkedIn HTTP ${res.status}` };
      if (!res.ok) return { kind: "TerminalFailure", detail: `LinkedIn publish failed (${res.status}): ${await res.text()}` };
      const urn = res.headers.get("x-restli-id") ?? ((await res.json().catch(() => ({}))) as { id?: string }).id ?? "";
      return { kind: "Published", remote_id: urn, url: `https://www.linkedin.com/feed/update/${urn}` };
    } catch (err) {
      return { kind: "Unclear", detail: `LinkedIn network error: ${(err as Error).message}` };
    }
  },

  async take_down(ctx, remoteIds): Promise<RollbackReport> {
    const base = ctx.apiBaseUrl ?? "https://api.linkedin.com";
    const deleted: string[] = [];
    const failed: Array<{ remote_id: string; detail: string }> = [];
    for (let i = remoteIds.length - 1; i >= 0; i--) {
      const id = remoteIds[i]!;
      const res = await ctx.fetchFn(`${base}/rest/posts/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${ctx.account.accessToken}`, "LinkedIn-Version": "202504" },
      });
      if (res.ok || res.status === 404) deleted.push(id);
      else failed.push({ remote_id: id, detail: `HTTP ${res.status}` });
    }
    return { deleted, failed };
  },

  async look_up(): Promise<LookUpResult> {
    return { status: "unknown", detail: "LinkedIn lookup not implemented" };
  },
  async results(): Promise<MetricReading[]> {
    return [];
  },
  async follower_count(): Promise<number | null> {
    return null;
  },
  async check(ctx): Promise<SignInStatus> {
    return { ok: Boolean(ctx.account.accessToken), needs_reconnect: !ctx.account.accessToken };
  },
});

// ============================================================================
// 3. Bluesky (ATProto) Tier 1 Native Sender
// ============================================================================

export const blueskyProvider: ProviderContract = {
  capabilities: () => ({
    id: "bluesky",
    display_name: "Bluesky",
    tier: 1,
    media_transport: "binary_stream",
    supports_threads: true,
    supports_delayed_parts: true,
    supports_take_down: true,
    supports_idempotency_key: false,
    max_concurrent_jobs: 1,
    max_chars: 300,
    max_media: 4,
    options_json_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        langs: { type: "array", items: { type: "string" }, default: ["en"] },
      },
    },
  }),

  validate(parts, mediaById): ValidationError[] {
    const errors: ValidationError[] = [];
    for (const part of parts) {
      const graphemes = Array.from(part.text).length;
      if (graphemes > 300) {
        errors.push({
          platform: "bluesky",
          part_index: part.part_index,
          field: "text",
          code: "TEXT_TOO_LONG",
          message: `Bluesky limit is 300 graphemes (got ${graphemes})`,
        });
      }
      for (const id of part.media_ids) {
        const m = mediaById.get(id);
        if (m && m.bytes > 976_560) {
          errors.push({
            platform: "bluesky",
            part_index: part.part_index,
            field: "media_ids",
            code: "IMAGE_TOO_LARGE",
            message: "Bluesky image exceeds 976 KB blob limit",
          });
        }
      }
    }
    return errors;
  },

  async prepare_media(ctx, media, r2Reader): Promise<PrepareMediaResult> {
    const base = ctx.apiBaseUrl ?? ctx.account.extra?.pdsUrl ?? "https://bsky.social";
    const bytes = await readAllR2Bytes(r2Reader, media.public_url, 1024 * 1024);
    const res = await ctx.fetchFn(`${base}/xrpc/com.atproto.repo.uploadBlob`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ctx.account.accessToken}`,
        "Content-Type": media.mime,
      },
      body: bytes,
    });
    if (!res.ok) return { kind: "Failed", detail: `Bluesky uploadBlob failed (${res.status})`, retryable: res.status >= 500 };
    const json = (await res.json()) as { blob?: unknown };
    return { kind: "Ready", remote_media_id: JSON.stringify(json.blob ?? {}) };
  },

  async check_media_status(_ctx, pendingToken): Promise<MediaStatusResult> {
    return { kind: "Ready", remote_media_id: pendingToken };
  },

  async publish_part(ctx, part, prevPublishedId, remoteMediaIds, _idem, mediaAssets): Promise<PublishPartResult> {
    const base = ctx.apiBaseUrl ?? ctx.account.extra?.pdsUrl ?? "https://bsky.social";
    const repo = ctx.account.extra?.did ?? ctx.account.handle;
    const record: Record<string, unknown> = {
      $type: "app.bsky.feed.post",
      text: part.text,
      createdAt: new Date().toISOString(),
      langs: (part.provider_options?.langs as string[] | undefined) ?? ["en"],
    };
    if (prevPublishedId) {
      const [uri, cid] = prevPublishedId.split("|");
      record.reply = { root: { uri, cid }, parent: { uri, cid } };
    }
    if (remoteMediaIds.length > 0) {
      record.embed = {
        $type: "app.bsky.embed.images",
        images: remoteMediaIds.map((blobJson, idx) => ({
          image: JSON.parse(blobJson),
          alt: mediaAssets?.[idx]?.alt_text ?? "",
        })),
      };
    }
    try {
      const res = await ctx.fetchFn(`${base}/xrpc/com.atproto.repo.createRecord`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ctx.account.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ repo, collection: "app.bsky.feed.post", record }),
      });
      if (res.status === 401) return { kind: "AuthRefreshNeeded", detail: "Bluesky 401" };
      if (!res.ok) return { kind: "TerminalFailure", detail: `Bluesky createRecord failed (${res.status})` };
      const json = (await res.json()) as { uri: string; cid: string };
      const rkey = json.uri.split("/").pop() ?? "";
      return {
        kind: "Published",
        remote_id: `${json.uri}|${json.cid}`,
        url: `https://bsky.app/profile/${ctx.account.handle}/post/${rkey}`,
      };
    } catch (err) {
      return { kind: "Unclear", detail: `Bluesky network error: ${(err as Error).message}` };
    }
  },

  async take_down(ctx, remoteIds): Promise<RollbackReport> {
    const base = ctx.apiBaseUrl ?? ctx.account.extra?.pdsUrl ?? "https://bsky.social";
    const repo = ctx.account.extra?.did ?? ctx.account.handle;
    const deleted: string[] = [];
    const failed: Array<{ remote_id: string; detail: string }> = [];
    for (let i = remoteIds.length - 1; i >= 0; i--) {
      const raw = remoteIds[i]!;
      const uri = raw.split("|")[0] ?? raw;
      const rkey = uri.split("/").pop() ?? "";
      const res = await ctx.fetchFn(`${base}/xrpc/com.atproto.repo.deleteRecord`, {
        method: "POST",
        headers: { Authorization: `Bearer ${ctx.account.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ repo, collection: "app.bsky.feed.post", rkey }),
      });
      if (res.ok || res.status === 404) deleted.push(raw);
      else failed.push({ remote_id: raw, detail: `HTTP ${res.status}` });
    }
    return { deleted, failed };
  },

  async look_up(): Promise<LookUpResult> {
    return { status: "unknown", detail: "Bluesky lookup skipped" };
  },
  async results(): Promise<MetricReading[]> {
    return [];
  },
  async follower_count(): Promise<number | null> {
    return null;
  },
  async check(ctx): Promise<SignInStatus> {
    return { ok: Boolean(ctx.account.accessToken), needs_reconnect: !ctx.account.accessToken };
  },
};

// ============================================================================
// 4. Mastodon Tier 1 Native Sender
// ============================================================================

export const mastodonProvider: ProviderContract = {
  capabilities: () => ({
    id: "mastodon",
    display_name: "Mastodon",
    tier: 1,
    media_transport: "binary_stream",
    supports_threads: true,
    supports_delayed_parts: true,
    supports_take_down: true,
    supports_idempotency_key: true,
    max_concurrent_jobs: 1,
    max_chars: 500,
    max_media: 4,
    options_json_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        visibility: { type: "string", enum: ["public", "unlisted", "private", "direct"], default: "public" },
        spoiler_text: { type: "string" },
        sensitive: { type: "boolean" },
      },
    },
  }),

  validate(parts): ValidationError[] {
    const errors: ValidationError[] = [];
    for (const part of parts) {
      if (part.text.length > 500) {
        errors.push({
          platform: "mastodon",
          part_index: part.part_index,
          field: "text",
          code: "TEXT_TOO_LONG",
          message: `Mastodon default limit is 500 chars (got ${part.text.length})`,
        });
      }
    }
    return errors;
  },

  async prepare_media(ctx, media, r2Reader): Promise<PrepareMediaResult> {
    const base = ctx.apiBaseUrl ?? ctx.account.extra?.instanceUrl ?? "https://mastodon.social";
    const bytes = await readAllR2Bytes(r2Reader, media.public_url, 4 * 1024 * 1024);
    const form = new FormData();
    form.append("file", new Blob([bytes], { type: media.mime }), "upload");
    if (media.alt_text) form.append("description", media.alt_text);
    const res = await ctx.fetchFn(`${base}/api/v2/media`, {
      method: "POST",
      headers: { Authorization: `Bearer ${ctx.account.accessToken}` },
      body: form,
    });
    if (!res.ok) return { kind: "Failed", detail: `Mastodon media upload failed (${res.status})`, retryable: res.status >= 500 };
    const json = (await res.json()) as { id: string; url?: string | null };
    if (res.status === 202 || !json.url) {
      return { kind: "Pending", pending_token: json.id, remote_media_id: json.id, check_after_secs: 20 };
    }
    return { kind: "Ready", remote_media_id: json.id };
  },

  async check_media_status(ctx, pendingToken): Promise<MediaStatusResult> {
    const base = ctx.apiBaseUrl ?? ctx.account.extra?.instanceUrl ?? "https://mastodon.social";
    const res = await ctx.fetchFn(`${base}/api/v1/media/${encodeURIComponent(pendingToken)}`, {
      headers: { Authorization: `Bearer ${ctx.account.accessToken}` },
    });
    if (res.status === 206) return { kind: "Pending", check_after_secs: 20 };
    if (!res.ok) return { kind: "Failed", detail: `Mastodon media poll failed (${res.status})` };
    return { kind: "Ready", remote_media_id: pendingToken };
  },

  async publish_part(ctx, part, prevPublishedId, remoteMediaIds, idempotencyKey): Promise<PublishPartResult> {
    const base = ctx.apiBaseUrl ?? ctx.account.extra?.instanceUrl ?? "https://mastodon.social";
    const payload: Record<string, unknown> = {
      status: part.text,
      visibility: String(part.provider_options?.visibility ?? "public"),
    };
    if (prevPublishedId) payload.in_reply_to_id = prevPublishedId;
    if (remoteMediaIds.length > 0) payload.media_ids = remoteMediaIds;
    if (part.provider_options?.spoiler_text) payload.spoiler_text = part.provider_options.spoiler_text;
    if (part.provider_options?.sensitive) payload.sensitive = true;
    try {
      const res = await ctx.fetchFn(`${base}/api/v1/statuses`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ctx.account.accessToken}`,
          "Content-Type": "application/json",
          "Idempotency-Key": computeIdempotencyHeader(idempotencyKey, payload),
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) return { kind: "AuthRefreshNeeded", detail: "Mastodon 401" };
      if (res.status === 429) return { kind: "RetryableFailure", detail: "Mastodon 429", retry_after_ms: parseRetryAfterMs(res.headers) };
      if (!res.ok) return { kind: "TerminalFailure", detail: `Mastodon publish failed (${res.status})` };
      const json = (await res.json()) as { id: string; url: string };
      return { kind: "Published", remote_id: json.id, url: json.url };
    } catch (err) {
      return { kind: "Unclear", detail: `Mastodon network error: ${(err as Error).message}` };
    }
  },

  async take_down(ctx, remoteIds): Promise<RollbackReport> {
    const base = ctx.apiBaseUrl ?? ctx.account.extra?.instanceUrl ?? "https://mastodon.social";
    const deleted: string[] = [];
    const failed: Array<{ remote_id: string; detail: string }> = [];
    for (let i = remoteIds.length - 1; i >= 0; i--) {
      const id = remoteIds[i]!;
      const res = await ctx.fetchFn(`${base}/api/v1/statuses/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${ctx.account.accessToken}` },
      });
      if (res.ok || res.status === 404) deleted.push(id);
      else failed.push({ remote_id: id, detail: `HTTP ${res.status}` });
    }
    return { deleted, failed };
  },

  async look_up(): Promise<LookUpResult> {
    return { status: "unknown", detail: "Mastodon lookup skipped" };
  },
  async results(): Promise<MetricReading[]> {
    return [];
  },
  async follower_count(): Promise<number | null> {
    return null;
  },
  async check(ctx): Promise<SignInStatus> {
    return { ok: Boolean(ctx.account.accessToken), needs_reconnect: !ctx.account.accessToken };
  },
};

// ============================================================================
// 5. Discord Tier 1 Native Sender
// ============================================================================

export const discordProvider: ProviderContract = {
  capabilities: () => ({
    id: "discord",
    display_name: "Discord",
    tier: 1,
    media_transport: "public_url",
    supports_threads: true,
    supports_delayed_parts: true,
    supports_take_down: true,
    supports_idempotency_key: false,
    max_concurrent_jobs: 1,
    max_chars: 2000,
    max_media: 10,
    options_json_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        channel_id: { type: "string" },
      },
    },
  }),

  validate(parts): ValidationError[] {
    const errors: ValidationError[] = [];
    for (const part of parts) {
      if (part.text.length > 2000) {
        errors.push({
          platform: "discord",
          part_index: part.part_index,
          field: "text",
          code: "TEXT_TOO_LONG",
          message: "Discord messages cannot exceed 2000 characters",
        });
      }
    }
    return errors;
  },

  async prepare_media(_ctx, media): Promise<PrepareMediaResult> {
    return { kind: "Ready", remote_media_id: media.public_url };
  },
  async check_media_status(_ctx, token): Promise<MediaStatusResult> {
    return { kind: "Ready", remote_media_id: token };
  },
  async publish_part(ctx, part, _prev, remoteMediaIds): Promise<PublishPartResult> {
    const base = ctx.apiBaseUrl ?? "https://discord.com/api/v10";
    const channelId = String(part.provider_options?.channel_id ?? ctx.account.extra?.channelId ?? "general");
    const embeds = remoteMediaIds.map((url) => ({ image: { url } }));
    try {
      const res = await ctx.fetchFn(`${base}/channels/${encodeURIComponent(channelId)}/messages`, {
        method: "POST",
        headers: { Authorization: `Bot ${ctx.account.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ content: part.text, embeds: embeds.length > 0 ? embeds : undefined }),
      });
      if (res.status === 429) return { kind: "RetryableFailure", detail: "Discord 429", retry_after_ms: parseRetryAfterMs(res.headers) };
      if (!res.ok) return { kind: "TerminalFailure", detail: `Discord failed (${res.status})` };
      const json = (await res.json()) as { id: string; channel_id?: string };
      return {
        kind: "Published",
        remote_id: `${json.channel_id ?? channelId}:${json.id}`,
        url: `https://discord.com/channels/@me/${json.channel_id ?? channelId}/${json.id}`,
      };
    } catch (err) {
      return { kind: "Unclear", detail: (err as Error).message };
    }
  },
  async take_down(ctx, remoteIds): Promise<RollbackReport> {
    const base = ctx.apiBaseUrl ?? "https://discord.com/api/v10";
    const deleted: string[] = [];
    const failed: Array<{ remote_id: string; detail: string }> = [];
    for (let i = remoteIds.length - 1; i >= 0; i--) {
      const raw = remoteIds[i]!;
      const [ch, msg] = raw.split(":");
      const res = await ctx.fetchFn(`${base}/channels/${ch}/messages/${msg}`, {
        method: "DELETE",
        headers: { Authorization: `Bot ${ctx.account.accessToken}` },
      });
      if (res.ok || res.status === 404) deleted.push(raw);
      else failed.push({ remote_id: raw, detail: `HTTP ${res.status}` });
    }
    return { deleted, failed };
  },
  async look_up(): Promise<LookUpResult> {
    return { status: "unknown", detail: "Discord lookup skipped" };
  },
  async results(): Promise<MetricReading[]> {
    return [];
  },
  async follower_count(): Promise<number | null> {
    return null;
  },
  async check(ctx): Promise<SignInStatus> {
    return { ok: Boolean(ctx.account.accessToken), needs_reconnect: !ctx.account.accessToken };
  },
};

// ============================================================================
// 6. Slack Tier 1 Native Sender
// ============================================================================

export const slackProvider: ProviderContract = {
  capabilities: () => ({
    id: "slack",
    display_name: "Slack",
    tier: 1,
    media_transport: "public_url",
    supports_threads: true,
    supports_delayed_parts: true,
    supports_take_down: true,
    supports_idempotency_key: false,
    max_concurrent_jobs: 1,
    max_chars: 40_000,
    max_media: 10,
    options_json_schema: {
      type: "object",
      additionalProperties: false,
      properties: { channel: { type: "string" } },
    },
  }),
  validate(parts): ValidationError[] {
    return parts
      .filter((p) => p.text.length > 40_000)
      .map((p) => ({
        platform: "slack",
        part_index: p.part_index,
        field: "text",
        code: "TEXT_TOO_LONG",
        message: "Slack message exceeds 40,000 characters",
      }));
  },
  async prepare_media(_ctx, media): Promise<PrepareMediaResult> {
    return { kind: "Ready", remote_media_id: media.public_url };
  },
  async check_media_status(_ctx, token): Promise<MediaStatusResult> {
    return { kind: "Ready", remote_media_id: token };
  },
  async publish_part(ctx, part, prevPublishedId, remoteMediaIds): Promise<PublishPartResult> {
    const base = ctx.apiBaseUrl ?? "https://slack.com/api";
    const channel = String(part.provider_options?.channel ?? ctx.account.extra?.channel ?? "");
    const payload: Record<string, unknown> = { channel, text: part.text };
    if (prevPublishedId) payload.thread_ts = prevPublishedId.split(":")[1] ?? prevPublishedId;
    if (remoteMediaIds.length > 0) {
      payload.blocks = [
        { type: "section", text: { type: "mrkdwn", text: part.text } },
        ...remoteMediaIds.map((url) => ({ type: "image", image_url: url, alt_text: "attachment" })),
      ];
    }
    try {
      const res = await ctx.fetchFn(`${base}/chat.postMessage`, {
        method: "POST",
        headers: { Authorization: `Bearer ${ctx.account.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { ok: boolean; ts?: string; channel?: string; error?: string };
      if (!json.ok || !json.ts) return { kind: "TerminalFailure", detail: `Slack error: ${json.error ?? res.status}` };
      const ch = json.channel ?? channel;
      return { kind: "Published", remote_id: `${ch}:${json.ts}`, url: `https://slack.com/archives/${ch}/p${json.ts.replace(".", "")}` };
    } catch (err) {
      return { kind: "Unclear", detail: (err as Error).message };
    }
  },
  async take_down(ctx, remoteIds): Promise<RollbackReport> {
    const base = ctx.apiBaseUrl ?? "https://slack.com/api";
    const deleted: string[] = [];
    const failed: Array<{ remote_id: string; detail: string }> = [];
    for (let i = remoteIds.length - 1; i >= 0; i--) {
      const raw = remoteIds[i]!;
      const [channel, ts] = raw.split(":");
      const res = await ctx.fetchFn(`${base}/chat.delete`, {
        method: "POST",
        headers: { Authorization: `Bearer ${ctx.account.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ channel, ts }),
      });
      const json = (await res.json().catch(() => ({ ok: false }))) as { ok: boolean; error?: string };
      if (json.ok || json.error === "message_not_found") deleted.push(raw);
      else failed.push({ remote_id: raw, detail: json.error ?? `HTTP ${res.status}` });
    }
    return { deleted, failed };
  },
  async look_up(): Promise<LookUpResult> {
    return { status: "unknown", detail: "Slack lookup skipped" };
  },
  async results(): Promise<MetricReading[]> {
    return [];
  },
  async follower_count(): Promise<number | null> {
    return null;
  },
  async check(ctx): Promise<SignInStatus> {
    return { ok: Boolean(ctx.account.accessToken), needs_reconnect: !ctx.account.accessToken };
  },
};

// ============================================================================
// 7. Telegram Tier 1 Native Sender
// ============================================================================

export const telegramProvider: ProviderContract = {
  capabilities: () => ({
    id: "telegram",
    display_name: "Telegram",
    tier: 1,
    media_transport: "public_url",
    supports_threads: true,
    supports_delayed_parts: true,
    supports_take_down: true,
    supports_idempotency_key: false,
    max_concurrent_jobs: 1,
    max_chars: 4096,
    max_media: 1,
    options_json_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        chat_id: { type: "string" },
        parse_mode: { type: "string", enum: ["HTML", "MarkdownV2"] },
      },
    },
  }),
  validate(parts): ValidationError[] {
    const errors: ValidationError[] = [];
    for (const p of parts) {
      const limit = p.media_ids.length > 0 ? 1024 : 4096;
      if (p.text.length > limit) {
        errors.push({
          platform: "telegram",
          part_index: p.part_index,
          field: "text",
          code: "TEXT_TOO_LONG",
          message: `Telegram limit is ${limit} characters`,
        });
      }
    }
    return errors;
  },
  async prepare_media(_ctx, media): Promise<PrepareMediaResult> {
    return { kind: "Ready", remote_media_id: media.public_url };
  },
  async check_media_status(_ctx, token): Promise<MediaStatusResult> {
    return { kind: "Ready", remote_media_id: token };
  },
  async publish_part(ctx, part, prevPublishedId, remoteMediaIds, _idem, mediaAssets): Promise<PublishPartResult> {
    const base = ctx.apiBaseUrl ?? "https://api.telegram.org";
    const chatId = String(part.provider_options?.chat_id ?? ctx.account.extra?.chatId ?? "");
    const isMedia = remoteMediaIds.length > 0;
    const isVideo = mediaAssets?.[0]?.mime.startsWith("video/");
    const method = isMedia ? (isVideo ? "sendVideo" : "sendPhoto") : "sendMessage";
    const payload: Record<string, unknown> = { chat_id: chatId };
    if (isMedia) {
      payload[isVideo ? "video" : "photo"] = remoteMediaIds[0];
      payload.caption = part.text;
    } else {
      payload.text = part.text;
    }
    if (prevPublishedId) {
      payload.reply_to_message_id = Number.parseInt(prevPublishedId.split(":")[1] ?? prevPublishedId, 10);
    }
    if (part.provider_options?.parse_mode) payload.parse_mode = part.provider_options.parse_mode;
    try {
      const res = await ctx.fetchFn(`${base}/bot${ctx.account.accessToken}/${method}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { ok: boolean; result?: { message_id: number }; description?: string };
      if (!json.ok || !json.result) return { kind: "TerminalFailure", detail: `Telegram error: ${json.description ?? res.status}` };
      return {
        kind: "Published",
        remote_id: `${chatId}:${json.result.message_id}`,
        url: `https://t.me/${ctx.account.handle.replace(/^@/, "")}/${json.result.message_id}`,
      };
    } catch (err) {
      return { kind: "Unclear", detail: (err as Error).message };
    }
  },
  async take_down(ctx, remoteIds): Promise<RollbackReport> {
    const base = ctx.apiBaseUrl ?? "https://api.telegram.org";
    const deleted: string[] = [];
    const failed: Array<{ remote_id: string; detail: string }> = [];
    for (let i = remoteIds.length - 1; i >= 0; i--) {
      const raw = remoteIds[i]!;
      const [chatId, msgId] = raw.split(":");
      const res = await ctx.fetchFn(`${base}/bot${ctx.account.accessToken}/deleteMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, message_id: Number(msgId) }),
      });
      if (res.ok) deleted.push(raw);
      else failed.push({ remote_id: raw, detail: `HTTP ${res.status}` });
    }
    return { deleted, failed };
  },
  async look_up(): Promise<LookUpResult> {
    return { status: "unknown", detail: "Telegram lookup skipped" };
  },
  async results(): Promise<MetricReading[]> {
    return [];
  },
  async follower_count(): Promise<number | null> {
    return null;
  },
  async check(ctx): Promise<SignInStatus> {
    return { ok: Boolean(ctx.account.accessToken), needs_reconnect: !ctx.account.accessToken };
  },
};

// ============================================================================
// 8. Dev.to Tier 1 Native Sender
// ============================================================================

export const devtoProvider: ProviderContract = {
  capabilities: () => ({
    id: "devto",
    display_name: "Dev.to",
    tier: 1,
    media_transport: "public_url",
    supports_threads: false,
    supports_delayed_parts: false,
    supports_take_down: false,
    supports_idempotency_key: false,
    max_concurrent_jobs: 1,
    max_chars: 100_000,
    max_media: 1,
    options_json_schema: {
      type: "object",
      required: ["title"],
      additionalProperties: false,
      properties: {
        title: { type: "string", minLength: 1 },
        tags: { type: "array", items: { type: "string" }, maxItems: 4 },
        canonical_url: { type: "string", format: "uri" },
        published: { type: "boolean", default: true },
      },
    },
  }),
  validate(parts): ValidationError[] {
    const errors: ValidationError[] = [];
    for (const p of parts) {
      const title = String(p.provider_options?.title ?? "").trim();
      if (!title) {
        errors.push({
          platform: "devto",
          part_index: p.part_index,
          field: "provider_options.title",
          code: "MISSING_TITLE",
          message: "Dev.to articles require provider_options.title",
        });
      }
    }
    return errors;
  },
  async prepare_media(_ctx, media): Promise<PrepareMediaResult> {
    return { kind: "Ready", remote_media_id: media.public_url };
  },
  async check_media_status(_ctx, token): Promise<MediaStatusResult> {
    return { kind: "Ready", remote_media_id: token };
  },
  async publish_part(ctx, part, _prev, remoteMediaIds): Promise<PublishPartResult> {
    const base = ctx.apiBaseUrl ?? "https://dev.to/api";
    try {
      const res = await ctx.fetchFn(`${base}/articles`, {
        method: "POST",
        headers: { "api-key": ctx.account.accessToken, "Content-Type": "application/json" },
        body: JSON.stringify({
          article: {
            title: String(part.provider_options?.title ?? "Untitled"),
            body_markdown: part.text,
            published: part.provider_options?.published !== false,
            tags: part.provider_options?.tags ?? [],
            canonical_url: part.provider_options?.canonical_url,
            main_image: remoteMediaIds[0],
          },
        }),
      });
      if (!res.ok) return { kind: "TerminalFailure", detail: `Dev.to publish failed (${res.status})` };
      const json = (await res.json()) as { id: number; url: string };
      return { kind: "Published", remote_id: String(json.id), url: json.url };
    } catch (err) {
      return { kind: "Unclear", detail: (err as Error).message };
    }
  },
  async take_down(): Promise<RollbackReport> {
    return { deleted: [], failed: [] };
  },
  async look_up(): Promise<LookUpResult> {
    return { status: "unknown", detail: "Dev.to lookup skipped" };
  },
  async results(): Promise<MetricReading[]> {
    return [];
  },
  async follower_count(): Promise<number | null> {
    return null;
  },
  async check(ctx): Promise<SignInStatus> {
    return { ok: Boolean(ctx.account.accessToken), needs_reconnect: !ctx.account.accessToken };
  },
};

// ============================================================================
// 9. Hashnode Tier 1 Native Sender
// ============================================================================

export const hashnodeProvider: ProviderContract = {
  capabilities: () => ({
    id: "hashnode",
    display_name: "Hashnode",
    tier: 1,
    media_transport: "public_url",
    supports_threads: false,
    supports_delayed_parts: false,
    supports_take_down: false,
    supports_idempotency_key: false,
    max_concurrent_jobs: 1,
    max_chars: 100_000,
    max_media: 1,
    options_json_schema: {
      type: "object",
      required: ["title", "publicationId"],
      additionalProperties: false,
      properties: {
        title: { type: "string", minLength: 1 },
        publicationId: { type: "string", minLength: 1 },
        subtitle: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
      },
    },
  }),
  validate(parts): ValidationError[] {
    const errors: ValidationError[] = [];
    for (const p of parts) {
      if (!String(p.provider_options?.title ?? "").trim()) {
        errors.push({
          platform: "hashnode",
          part_index: p.part_index,
          field: "provider_options.title",
          code: "MISSING_TITLE",
          message: "Hashnode requires provider_options.title",
        });
      }
      if (!String(p.provider_options?.publicationId ?? "").trim()) {
        errors.push({
          platform: "hashnode",
          part_index: p.part_index,
          field: "provider_options.publicationId",
          code: "MISSING_PUBLICATION_ID",
          message: "Hashnode requires provider_options.publicationId",
        });
      }
    }
    return errors;
  },
  async prepare_media(_ctx, media): Promise<PrepareMediaResult> {
    return { kind: "Ready", remote_media_id: media.public_url };
  },
  async check_media_status(_ctx, token): Promise<MediaStatusResult> {
    return { kind: "Ready", remote_media_id: token };
  },
  async publish_part(ctx, part, _prev, remoteMediaIds): Promise<PublishPartResult> {
    const base = ctx.apiBaseUrl ?? "https://gql.hashnode.com";
    const mutation = `mutation PublishPost($input: PublishPostInput!) { publishPost(input: $input) { post { id url } } }`;
    try {
      const res = await ctx.fetchFn(base, {
        method: "POST",
        headers: { Authorization: ctx.account.accessToken, "Content-Type": "application/json" },
        body: JSON.stringify({
          query: mutation,
          variables: {
            input: {
              title: String(part.provider_options?.title ?? "Untitled"),
              publicationId: String(part.provider_options?.publicationId ?? ctx.account.extra?.publicationId ?? ""),
              contentMarkdown: part.text,
              coverImageOptions: remoteMediaIds[0] ? { coverImageURL: remoteMediaIds[0] } : undefined,
            },
          },
        }),
      });
      const json = (await res.json()) as {
        data?: { publishPost?: { post?: { id: string; url: string } } };
        errors?: Array<{ message: string }>;
      };
      const post = json.data?.publishPost?.post;
      if (!res.ok || !post) {
        return { kind: "TerminalFailure", detail: json.errors?.[0]?.message ?? `Hashnode failed (${res.status})` };
      }
      return { kind: "Published", remote_id: post.id, url: post.url };
    } catch (err) {
      return { kind: "Unclear", detail: (err as Error).message };
    }
  },
  async take_down(): Promise<RollbackReport> {
    return { deleted: [], failed: [] };
  },
  async look_up(): Promise<LookUpResult> {
    return { status: "unknown", detail: "Hashnode lookup skipped" };
  },
  async results(): Promise<MetricReading[]> {
    return [];
  },
  async follower_count(): Promise<number | null> {
    return null;
  },
  async check(ctx): Promise<SignInStatus> {
    return { ok: Boolean(ctx.account.accessToken), needs_reconnect: !ctx.account.accessToken };
  },
};

// ============================================================================
// 10. WordPress Tier 1 Native Sender
// ============================================================================

export const wordpressProvider: ProviderContract = {
  capabilities: () => ({
    id: "wordpress",
    display_name: "WordPress",
    tier: 1,
    media_transport: "public_url",
    supports_threads: false,
    supports_delayed_parts: false,
    supports_take_down: true,
    supports_idempotency_key: false,
    max_concurrent_jobs: 1,
    max_chars: 250_000,
    max_media: 1,
    options_json_schema: {
      type: "object",
      required: ["title"],
      additionalProperties: false,
      properties: {
        title: { type: "string", minLength: 1 },
        status: { type: "string", enum: ["publish", "draft", "future"], default: "publish" },
        slug: { type: "string" },
      },
    },
  }),
  validate(parts): ValidationError[] {
    const errors: ValidationError[] = [];
    for (const p of parts) {
      if (!String(p.provider_options?.title ?? "").trim()) {
        errors.push({
          platform: "wordpress",
          part_index: p.part_index,
          field: "provider_options.title",
          code: "MISSING_TITLE",
          message: "WordPress requires provider_options.title",
        });
      }
    }
    return errors;
  },
  async prepare_media(_ctx, media): Promise<PrepareMediaResult> {
    return { kind: "Ready", remote_media_id: media.public_url };
  },
  async check_media_status(_ctx, token): Promise<MediaStatusResult> {
    return { kind: "Ready", remote_media_id: token };
  },
  async publish_part(ctx, part): Promise<PublishPartResult> {
    const base = (ctx.apiBaseUrl ?? ctx.account.extra?.siteUrl ?? "https://example.com").replace(/\/+$/, "");
    const auth = ctx.account.extra?.username
      ? `Basic ${Buffer.from(`${ctx.account.extra.username}:${ctx.account.accessToken}`).toString("base64")}`
      : `Bearer ${ctx.account.accessToken}`;
    try {
      const res = await ctx.fetchFn(`${base}/wp-json/wp/v2/posts`, {
        method: "POST",
        headers: { Authorization: auth, "Content-Type": "application/json" },
        body: JSON.stringify({
          title: String(part.provider_options?.title ?? "Untitled"),
          content: part.text,
          status: String(part.provider_options?.status ?? "publish"),
          slug: part.provider_options?.slug,
        }),
      });
      if (!res.ok) return { kind: "TerminalFailure", detail: `WordPress publish failed (${res.status})` };
      const json = (await res.json()) as { id: number; link: string };
      return { kind: "Published", remote_id: String(json.id), url: json.link };
    } catch (err) {
      return { kind: "Unclear", detail: (err as Error).message };
    }
  },
  async take_down(ctx, remoteIds): Promise<RollbackReport> {
    const base = (ctx.apiBaseUrl ?? ctx.account.extra?.siteUrl ?? "https://example.com").replace(/\/+$/, "");
    const auth = ctx.account.extra?.username
      ? `Basic ${Buffer.from(`${ctx.account.extra.username}:${ctx.account.accessToken}`).toString("base64")}`
      : `Bearer ${ctx.account.accessToken}`;
    const deleted: string[] = [];
    const failed: Array<{ remote_id: string; detail: string }> = [];
    for (let i = remoteIds.length - 1; i >= 0; i--) {
      const id = remoteIds[i]!;
      const res = await ctx.fetchFn(`${base}/wp-json/wp/v2/posts/${encodeURIComponent(id)}?force=true`, {
        method: "DELETE",
        headers: { Authorization: auth },
      });
      if (res.ok || res.status === 404) deleted.push(id);
      else failed.push({ remote_id: id, detail: `HTTP ${res.status}` });
    }
    return { deleted, failed };
  },
  async look_up(): Promise<LookUpResult> {
    return { status: "unknown", detail: "WordPress lookup skipped" };
  },
  async results(): Promise<MetricReading[]> {
    return [];
  },
  async follower_count(): Promise<number | null> {
    return null;
  },
  async check(ctx): Promise<SignInStatus> {
    return { ok: Boolean(ctx.account.accessToken), needs_reconnect: !ctx.account.accessToken };
  },
};

// ============================================================================
// Registry + Dynamic Integration Schema + Authoritative validatePosts()
// ============================================================================

export class ProviderRegistry {
  private readonly providers = new Map<string, ProviderContract>();

  constructor(entries: ProviderContract[] = DEFAULT_TIER1_PROVIDERS) {
    for (const p of entries) {
      this.providers.set(p.capabilities().id, p);
    }
  }

  register(provider: ProviderContract): void {
    this.providers.set(provider.capabilities().id, provider);
  }

  get(platform: string): ProviderContract | undefined {
    return this.providers.get(platform);
  }

  list(): ProviderCapabilities[] {
    return Array.from(this.providers.values()).map((p) => p.capabilities());
  }

  getIntegrationSchema(platform: string): {
    platform: string;
    capabilities: ProviderCapabilities;
    part_schema: Record<string, unknown>;
  } | null {
    const p = this.providers.get(platform);
    if (!p) return null;
    const caps = p.capabilities();
    return {
      platform,
      capabilities: caps,
      part_schema: {
        type: "object",
        required: ["part_index", "text"],
        properties: {
          part_index: { type: "integer", minimum: 0, maximum: caps.supports_threads ? 49 : 0 },
          text: { type: "string", maxLength: caps.max_chars },
          delay_minutes: { type: "integer", minimum: 0 },
          media_ids: { type: "array", items: { type: "string" }, maxItems: caps.max_media },
          provider_options: caps.options_json_schema,
        },
      },
    };
  }
}

export const DEFAULT_TIER1_PROVIDERS: ProviderContract[] = [
  xProvider,
  linkedinProvider,
  blueskyProvider,
  mastodonProvider,
  discordProvider,
  slackProvider,
  telegramProvider,
  devtoProvider,
  hashnodeProvider,
  wordpressProvider,
];

/**
 * Single authoritative server-side validator shared across Studio UI, REST API, CLI, and MCP.
 */
export function validatePosts(
  registry: ProviderRegistry,
  platformParts: Array<{ platform: string; parts: PartToPublish[]; account?: Partial<ProviderAccountInfo> }>,
  mediaById: Map<string, MediaAssetForProvider> = new Map(),
): { valid: boolean; errors: ValidationError[] } {
  const errors: ValidationError[] = [];
  if (platformParts.length === 0) {
    errors.push({
      platform: "global",
      part_index: 0,
      field: "platforms",
      code: "NO_PLATFORMS",
      message: "At least one target platform is required",
    });
    return { valid: false, errors };
  }
  for (const item of platformParts) {
    const provider = registry.get(item.platform);
    if (!provider) {
      errors.push({
        platform: item.platform,
        part_index: 0,
        field: "platform",
        code: "UNKNOWN_PLATFORM",
        message: `Unsupported platform "${item.platform}"`,
      });
      continue;
    }
    errors.push(...provider.validate(item.parts, mediaById, item.account));
  }
  return { valid: errors.length === 0, errors };
}
