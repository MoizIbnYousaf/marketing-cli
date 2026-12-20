// mktg: Typefully v2 3-step media upload helper
// Step 1: POST /v2/social-sets/{id}/media/upload -> { media_id, upload_url }
// Step 2: PUT {upload_url} (raw bytes, no Bearer auth)
// Step 3: GET /v2/social-sets/{id}/media/{media_id} until ready

import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { basename, extname, isAbsolute, resolve } from "node:path";
import { sandboxPath } from "../errors";

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_MEDIA_BYTES = 50 * 1024 * 1024; // 50 MiB
const DEFAULT_POLL_INTERVAL_MS = 1500;
const DEFAULT_MAX_POLLS = 40;

const MIME_BY_EXT: Readonly<Record<string, string>> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
};

export type TypefullyMediaUploadResult =
  | { readonly ok: true; readonly mediaId: string; readonly sha256: string; readonly bytes: number }
  | { readonly ok: false; readonly detail: string };

export type UploadTypefullyMediaOptions = {
  readonly apiBase: string;
  readonly apiKey: string;
  readonly socialSetId: string;
  readonly filePath: string;
  readonly cwd?: string;
  readonly timeoutMs?: number;
  readonly pollIntervalMs?: number;
  readonly maxPolls?: number;
};

function mimeTypeFor(fileName: string): string | null {
  return MIME_BY_EXT[extname(fileName).toLowerCase()] ?? null;
}

type Prepared =
  | { readonly ok: true; readonly fileName: string; readonly digest: string; readonly bytes: Buffer<ArrayBuffer> }
  | { readonly ok: false; readonly detail: string };

export async function prepareMedia(opts: Pick<UploadTypefullyMediaOptions, "cwd" | "filePath">): Promise<Prepared> {
  let resolvedPath: string;
  if (opts.cwd && !isAbsolute(opts.filePath)) {
    const check = sandboxPath(opts.cwd, opts.filePath);
    if (!check.ok) return { ok: false, detail: `Invalid media path '${opts.filePath}': ${check.message}` };
    resolvedPath = check.path;
  } else {
    resolvedPath = resolve(opts.filePath);
  }

  let info;
  try {
    info = await stat(resolvedPath);
  } catch (e) {
    return {
      ok: false,
      detail: `Media file not readable '${opts.filePath}': ${e instanceof Error ? e.message : String(e)}`,
    };
  }
  if (!info.isFile()) return { ok: false, detail: `Media path is not a regular file: ${opts.filePath}` };
  if (info.size === 0) return { ok: false, detail: `Media file is empty: ${opts.filePath}` };
  if (info.size > MAX_MEDIA_BYTES) {
    return { ok: false, detail: `Media file exceeds 50 MiB limit (${info.size} bytes): ${opts.filePath}` };
  }

  const fileName = basename(resolvedPath).replace(/[^a-zA-Z0-9_.()-]/g, "_");
  const contentType = mimeTypeFor(fileName);
  if (!contentType) {
    return {
      ok: false,
      detail: `Unsupported media extension '${extname(fileName)}' (supported: ${Object.keys(MIME_BY_EXT).join(", ")})`,
    };
  }

  const bytes = await readFile(resolvedPath);
  if (bytes.length !== info.size)
    return { ok: false, detail: "The attachment changed while reading. Recheck it before uploading." };
  const digest = createHash("sha256").update(bytes).digest("hex");
  return { ok: true, bytes, digest, fileName };
}

export async function uploadTypefullyMedia(opts: UploadTypefullyMediaOptions): Promise<TypefullyMediaUploadResult> {
  if (!/^[A-Za-z0-9_-]+$/.test(opts.socialSetId)) {
    return { ok: false, detail: "socialSetId must contain only letters, digits, '-' or '_'" };
  }

  const prepared = await prepareMedia(opts);
  if (!prepared.ok) return prepared;
  return uploadPreparedMedia(opts, prepared);
}

export async function uploadPreparedMedia(
  opts: Omit<UploadTypefullyMediaOptions, "filePath" | "cwd">,
  { fileName, digest, bytes }: Extract<Prepared, { ok: true }>,
): Promise<TypefullyMediaUploadResult> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const pollIntervalMs = opts.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
  const maxPolls = opts.maxPolls ?? DEFAULT_MAX_POLLS;
  const base = opts.apiBase.replace(/\/+$/, "");

  // Step 1: request presigned upload URL
  const initResp = await fetch(`${base}/social-sets/${opts.socialSetId}/media/upload`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${opts.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ file_name: fileName }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!initResp.ok) {
    return { ok: false, detail: `Typefully media upload init failed (HTTP ${initResp.status})` };
  }
  const initPayload = (await initResp.json().catch(() => null)) as { media_id?: unknown; upload_url?: unknown } | null;
  const mediaId =
    typeof initPayload?.media_id === "string" || typeof initPayload?.media_id === "number"
      ? String(initPayload.media_id)
      : "";
  const uploadUrl = typeof initPayload?.upload_url === "string" ? initPayload.upload_url : "";
  if (!mediaId || !uploadUrl || !/^https?:\/\//i.test(uploadUrl)) {
    return { ok: false, detail: "Typefully media upload init response missing media_id or valid upload_url" };
  }
  if (!/^[A-Za-z0-9_-]+$/.test(mediaId)) {
    return { ok: false, detail: "Typefully media_id contains invalid characters" };
  }

  // Step 2: PUT raw bytes to presigned URL (without Authorization header)
  const putResp = await fetch(uploadUrl, {
    method: "PUT",
    // The presigned URL expects only raw bytes. Sending a MIME header can invalidate its signature.
    redirect: "error",
    body: bytes,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!putResp.ok) {
    return { ok: false, detail: `Typefully media PUT failed (HTTP ${putResp.status})` };
  }

  // Step 3: poll status until ready
  for (let attempt = 0; attempt < maxPolls; attempt++) {
    const statusResp = await fetch(`${base}/social-sets/${opts.socialSetId}/media/${mediaId}`, {
      headers: { Authorization: `Bearer ${opts.apiKey}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!statusResp.ok) {
      return { ok: false, detail: `Typefully media status check failed (HTTP ${statusResp.status})` };
    }
    const statusPayload = (await statusResp.json().catch(() => null)) as { status?: unknown; error?: unknown } | null;
    const state = typeof statusPayload?.status === "string" ? statusPayload.status : "";
    if (state === "ready") {
      return { ok: true, mediaId, sha256: digest, bytes: bytes.byteLength };
    }
    if (state === "failed" || state === "error") {
      const msg = typeof statusPayload?.error === "string" ? `: ${statusPayload.error}` : "";
      return { ok: false, detail: `Typefully media processing failed (${mediaId})${msg}` };
    }
    if (pollIntervalMs > 0 && attempt < maxPolls - 1) {
      await new Promise((r) => setTimeout(r, pollIntervalMs));
    }
  }

  return { ok: false, detail: `Typefully media processing timed out for ${mediaId}` };
}
