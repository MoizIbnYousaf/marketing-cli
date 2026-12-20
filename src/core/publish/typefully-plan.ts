import { type PublishItem, type AdapterResultItem } from "./types";

const DEFAULT_API_BASE = "https://api.typefully.com/v2";
export const REQUEST_TIMEOUT_MS = 10_000;
/** Split threads on `\n---\n` (preferred) or four newlines (legacy v1 convention). */
const THREAD_SEPARATOR = /\r?\n---+\r?\n|\n{4,}/;
const DEFAULT_PLATFORMS: readonly string[] = ["x"];
const PASSTHROUGH_FIELDS: readonly string[] = ["publish_at", "plan_at", "draft_title"];
/** Platforms whose v2 body is `{ enabled, posts: [{ text }] }`. `x_article` has its own schema. */
const POST_PLATFORMS: ReadonlySet<string> = new Set(["x", "linkedin", "mastodon", "threads", "bluesky"]);

type Metadata = NonNullable<PublishItem["metadata"]>;

export const typefullyApiBase = (): string =>
  (process.env.TYPEFULLY_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, "");

export const authHeaders = (apiKey: string): Record<string, string> => ({
  Authorization: `Bearer ${apiKey}`,
  "Content-Type": "application/json",
});

const setId = (metadata: Metadata): string | undefined => {
  const value = metadata.social_set_id;
  if (value === undefined) return process.env.TYPEFULLY_SOCIAL_SET_ID;
  if (typeof value === "string") return value;
  return Number.isSafeInteger(value) && Number(value) > 0 ? String(value) : "";
};

const firstString = (value: Metadata[string]): string | undefined =>
  typeof value === "string" && value.length > 0 ? value : undefined;

export const platformsFor = (metadata: Metadata): readonly string[] => {
  const raw = metadata.platforms;
  if (Array.isArray(raw) && raw.length > 0) return raw as readonly string[];
  if (typeof raw === "string" && raw.length > 0) {
    return raw
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
  }
  return DEFAULT_PLATFORMS;
};

/** Build the v2 draft body for one manifest item. */
export const buildTypefullyDraft = (item: PublishItem): Record<string, unknown> => {
  const metadata: Metadata = item.metadata ?? {};
  const mediaIds = Array.isArray(metadata.media_ids)
    ? metadata.media_ids.filter((id): id is string => typeof id === "string" && id.length > 0)
    : [];
  const posts = item.content
    .split(THREAD_SEPARATOR)
    .map((text) => text.trim())
    .filter((text) => text.length > 0)
    .map((text, idx) => (idx === 0 && mediaIds.length > 0 ? { text, media_ids: mediaIds } : { text }));
  const platforms: Record<string, unknown> = {};
  for (const platform of platformsFor(metadata)) {
    platforms[platform] = { enabled: true, posts };
  }
  const body: Record<string, unknown> = { platforms };
  for (const field of PASSTHROUGH_FIELDS) {
    const value = firstString(metadata[field]);
    if (value !== undefined) body[field] = value;
  }
  // `share` is a boolean in the API. Manifests are JSON, so it can arrive as
  // a real boolean as well as the string "true".
  const share: unknown = metadata.share;
  if (share === true || share === "true") body.share = true;
  return body;
};

type SocialSetResolution =
  { readonly ok: true; readonly id: string } | { readonly ok: false; readonly detail: string };

/**
 * Pick the social set to post under: explicit item metadata first, then
 * TYPEFULLY_SOCIAL_SET_ID, then the account's only social set. With several
 * sets and no explicit choice we refuse rather than guess an account.
 */
export const resolveSocialSet = async (apiKey: string, metadata: Metadata): Promise<SocialSetResolution> => {
  const explicit = setId(metadata);
  if (explicit) {
    return /^[A-Za-z0-9_-]+$/.test(explicit)
      ? { ok: true, id: explicit }
      : { ok: false, detail: "social_set_id must contain only letters, digits, '-' or '_'" };
  }
  const resp = await fetch(`${typefullyApiBase()}/social-sets`, {
    headers: authHeaders(apiKey),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!resp.ok) return { ok: false, detail: `Could not list social sets: HTTP ${resp.status}` };
  const payload = (await resp.json()) as { results?: readonly { id?: string | number }[] };
  const sets = payload.results ?? [];
  if (sets.length === 1 && sets[0]?.id !== undefined && /^[A-Za-z0-9_-]+$/.test(String(sets[0].id)))
    return { ok: true, id: String(sets[0].id) };
  if (sets.length === 0) return { ok: false, detail: "No Typefully social sets found for this API key" };
  return {
    ok: false,
    detail: `Account has ${sets.length} social sets; set TYPEFULLY_SOCIAL_SET_ID or metadata.social_set_id`,
  };
};

/** Platforms in the item this adapter cannot build a body for, if any. */
export const unsupportedTypefullyPlatforms = (item: PublishItem): readonly string[] =>
  platformsFor(item.metadata ?? {}).filter((platform) => !POST_PLATFORMS.has(platform));

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})$/;

/** Typefully requires a timezone. Reject rollover dates such as February 30. */
const validTime = (s: string) =>
  ISO_TIME.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  Number.isFinite(Date.parse(s.slice(0, 10))) &&
  new Date(s.slice(0, 10)).toISOString().startsWith(s.slice(0, 10));

const profileUrl = (value: unknown) => {
  if (typeof value !== "string") return null;
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash || u.pathname === "/")
      return null;
    return u.origin + u.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
};

export async function checkTypefullyProfile(key: string, id: string, metadata: Metadata): Promise<string | null> {
  if (metadata.expected_profile_url === undefined) return null;
  const platform = platformsFor(metadata)[0]!;
  const expected = profileUrl(metadata.expected_profile_url);
  if (!expected) return "Invalid expected profile URL.";
  const res = await fetch(typefullyApiBase() + "/social-sets/" + id, {
    headers: authHeaders(key),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) return "Could not confirm the Typefully account (HTTP " + res.status + ").";
  const set = (await res.json()) as { id?: unknown; platforms?: Record<string, { profile_url?: unknown } | null> };
  if (String(set.id) !== id || profileUrl(set.platforms?.[platform]?.profile_url) !== expected) {
    return (
      "Typefully profile mismatch for " +
      platform +
      ". Check the social set and the profile or company URL before continuing."
    );
  }
  return null;
}

export const requestedPublishAt = (item: PublishItem): string | undefined =>
  firstString((item.metadata ?? {}).publish_at);

/**
 * Checks that need no request: why the item cannot be sent, or null. They run
 * in the dry run too, so a preview fails the items a confirmed run would.
 */
export const planProblem = (item: PublishItem): string | null => {
  const raw = item.metadata?.platforms;
  if (
    raw !== undefined &&
    !(typeof raw === "string" && raw.trim() && raw.split(",").every((p) => p.trim())) &&
    !(Array.isArray(raw) && raw.length && raw.every((p) => typeof p === "string" && p.trim()))
  ) {
    return "Explicit platforms must list at least one valid destination.";
  }
  if (!item.content.split(THREAD_SEPARATOR).some((x) => x.trim())) return "Supply non-empty post text.";
  const unsupported = unsupportedTypefullyPlatforms(item);
  if (unsupported.length > 0) {
    return `Unsupported Typefully platform(s): ${unsupported.join(", ")}. Supported: ${Array.from(POST_PLATFORMS).join(", ")}`;
  }
  const metadata: Metadata = item.metadata ?? {};
  for (const field of ["media_ids", "media_paths"]) {
    const values = metadata[field];
    if (values === undefined) continue;
    if (field === "media_paths" && typeof values === "string" && values.trim()) continue;
    if (!Array.isArray(values) || !values.every((x) => typeof x === "string" && x.trim())) {
      return "Invalid metadata." + field + ". Specify non-empty media references.";
    }
  }
  const explicit = setId(metadata);
  if (explicit !== undefined && !/^[A-Za-z0-9_-]+$/.test(explicit))
    return "social_set_id must contain only letters, digits, '-' or '_'";
  if (
    metadata.expected_profile_url !== undefined &&
    (platformsFor(metadata).length !== 1 || !profileUrl(metadata.expected_profile_url))
  ) {
    return "metadata.expected_profile_url requires one platform and an exact HTTPS profile URL.";
  }
  if (metadata.plan_at !== undefined) {
    if (metadata.publish_at !== undefined) return "Use either metadata.plan_at or metadata.publish_at.";
    const plan = metadata.plan_at;
    if (!(plan === "next-free-slot" || (typeof plan === "string" && validTime(plan)))) {
      return "metadata.plan_at must be next-free-slot or an ISO 8601 datetime with timezone.";
    }
  }
  const publishAt: unknown = metadata.publish_at;
  if (publishAt === undefined || publishAt === null || publishAt === "") return null;
  const valid =
    typeof publishAt === "string" &&
    (publishAt === "now" || publishAt === "next-free-slot" || validTime(publishAt));
  return valid
    ? null
    : `metadata.publish_at must be "now", "next-free-slot" or an ISO 8601 time (got ${JSON.stringify(publishAt)})`;
};

type DraftAnswer = {
  readonly publish_state?: unknown;
  readonly id?: unknown;
  readonly status?: unknown;
  readonly scheduled_date?: unknown;
};

/** A 2xx answer that confirms a draft: an object with an id. Anything else is not a confirmation. */
export const readAnswer = async (
  resp: Response,
): Promise<{ ok: true; answer: DraftAnswer } | { ok: false; detail: string }> => {
  const text = await resp.text().catch(() => "");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {
      ok: false,
      detail: `Invalid JSON response from Typefully (HTTP ${resp.status}); the draft is not confirmed — check Typefully before re-sending`,
    };
  }
  const answer = parsed as DraftAnswer | null;
  if (
    !answer ||
    typeof answer !== "object" ||
    Array.isArray(answer) ||
    !(
      (typeof answer.id === "string" && answer.id.trim()) ||
      (Number.isSafeInteger(answer.id) && Number(answer.id) > 0)
    )
  ) {
    return {
      ok: false,
      detail: `Typefully answered HTTP ${resp.status} without a draft id; the draft is not confirmed — check Typefully before re-sending`,
    };
  }
  return { ok: true, answer };
};

/** Report what Typefully says it did, not what was asked. */
export const outcome = (item: PublishItem, answer: DraftAnswer): Pick<AdapterResultItem, "status" | "detail"> => {
  const id = String(answer.id);
  const requested = requestedPublishAt(item);
  const state = typeof answer.status === "string" ? answer.status : undefined;
  if (state === "published") return { status: "sent", detail: `Published on Typefully (draft ${id})` };
  if (state === "publishing" || (state === "draft" && answer.publish_state === "in_progress"))
    return {
      status: "sent",
      detail: `Typefully accepted it and is publishing it now (draft ${id}); publishing is asynchronous`,
    };
  if (state === "scheduled") {
    const when =
      typeof answer.scheduled_date === "string"
        ? answer.scheduled_date
        : requested === "next-free-slot"
          ? "the next free slot"
          : requested;
    return {
      status: "sent",
      detail: `Scheduled on Typefully for ${when ?? "a time Typefully chose"} (draft ${id})`,
    };
  }
  if (state === "error")
    return {
      status: "failed",
      detail: `Typefully reported status "error" for draft ${id} — check it in Typefully before re-sending`,
    };
  if (state === "planned")
    return {
      status: "draft-external",
      detail: "Planned on Typefully without automatic publishing (draft " + id + ")",
    };
  if (requested === undefined)
    return {
      status: "draft-external",
      detail: `Draft created on Typefully (not scheduled, not sent; draft ${id})`,
    };
  if (state === "draft") {
    return {
      status: "draft-external",
      detail: `Draft ${id} created on Typefully but NOT scheduled (Typefully answered status "draft" although publish_at ${requested} was asked for). Schedule it in Typefully; re-sending creates another draft`,
    };
  }
  return {
    status: "failed",
    detail: `Typefully created draft ${id} but its answer does not say it was scheduled or published (status ${state ?? "missing"}), so publish_at ${requested} is not confirmed — check Typefully before re-sending`,
  };
};

export const failureDetail = async (resp: Response): Promise<string> => {
  const text = (await resp.text().catch(() => "")).trim().slice(0, 200);
  return text.length > 0 ? `HTTP ${resp.status}: ${text}` : `HTTP ${resp.status}`;
};
