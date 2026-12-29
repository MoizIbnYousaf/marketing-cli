import { createHash, createHmac } from "node:crypto";

export interface R2Config {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl?: string;
  region?: string;
}

export type AllowedMediaMime =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "image/gif"
  | "video/mp4"
  | "video/quicktime"
  | "application/pdf";

export class MediaValidationError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "MediaValidationError";
    this.code = code;
  }
}

export const DEFAULT_PRESIGN_EXPIRY_SECONDS = 3600;
export const DEFAULT_R2_CHUNK_BYTES = 4 * 1024 * 1024;
export const MAX_R2_CHUNK_BYTES = 16 * 1024 * 1024;

function sha256Hex(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

function hmac(key: string | Buffer, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  return { amzDate: iso, dateStamp: iso.slice(0, 8) };
}

function uriEncode(str: string, encodeSlash: boolean): string {
  return encodeURIComponent(str)
    .replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%2F/g, encodeSlash ? "%2F" : "/");
}

function deriveSigningKey(
  secretAccessKey: string,
  dateStamp: string,
  region: string,
  service: string,
): Buffer {
  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  return hmac(kService, "aws4_request");
}

/**
 * Clean-room AWS SigV4 presigner for Cloudflare R2 PUT uploads.
 * Signs strictly `host` with `UNSIGNED-PAYLOAD` so clients PUT raw bytes with zero extra headers.
 */
export function presignR2PutUrl(
  config: R2Config,
  key: string,
  options: { expiresSeconds?: number; now?: Date } = {},
): { uploadUrl: string; expiresAt: string; r2Key: string; publicUrl: string } {
  const expiresSeconds = options.expiresSeconds ?? DEFAULT_PRESIGN_EXPIRY_SECONDS;
  if (expiresSeconds < 1 || expiresSeconds > 604800) {
    throw new Error(`Invalid presign expiresSeconds: ${expiresSeconds}`);
  }
  const now = options.now ?? new Date();
  const region = config.region ?? "auto";
  const service = "s3";
  const cleanKey = key.replace(/^\/+/, "");
  const endpointUrl = new URL(config.endpoint);
  const host = endpointUrl.host;
  const canonicalUri = `/${uriEncode(config.bucket, true)}/${uriEncode(cleanKey, false)}`;
  const { amzDate, dateStamp } = formatAmzDate(now);
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

  const queryParams: Array<[string, string]> = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${config.accessKeyId}/${credentialScope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(expiresSeconds)],
    ["X-Amz-SignedHeaders", "host"],
  ];
  queryParams.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const canonicalQuery = queryParams
    .map(([k, v]) => `${uriEncode(k, true)}=${uriEncode(v, true)}`)
    .join("&");

  const canonicalHeaders = `host:${host}\n`;
  const canonicalRequest = [
    "PUT",
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = deriveSigningKey(config.secretAccessKey, dateStamp, region, service);
  const signature = createHmac("sha256", signingKey).update(stringToSign, "utf8").digest("hex");

  const uploadUrl = `${endpointUrl.origin}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
  const publicBase = (config.publicBaseUrl ?? `${endpointUrl.origin}/${config.bucket}`).replace(/\/+$/, "");
  const publicUrl = `${publicBase}/${cleanKey}`;
  const expiresAt = new Date(now.getTime() + expiresSeconds * 1000).toISOString();

  return { uploadUrl, expiresAt, r2Key: cleanKey, publicUrl };
}

/**
 * Sniffs true media MIME type from the first 0..4100 bytes.
 * Never trusts file extensions or client-supplied Content-Type headers.
 */
export function sniffMagicBytes(bytes: Uint8Array): AllowedMediaMime | null {
  if (bytes.byteLength < 4) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.byteLength >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // GIF87a / GIF89a
  if (
    bytes.byteLength >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return "image/gif";
  }

  // WEBP: RIFF....WEBP
  if (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  // PDF: %PDF-
  if (
    bytes.byteLength >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return "application/pdf";
  }

  // ISO BMFF (MP4 / MOV): offset 4..8 == 'ftyp'
  if (
    bytes.byteLength >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8]!, bytes[9]!, bytes[10]!, bytes[11]!);
    if (brand === "qt  ") {
      return "video/quicktime";
    }
    const mp4Brands = new Set([
      "isom",
      "iso2",
      "iso3",
      "iso4",
      "iso5",
      "iso6",
      "mp41",
      "mp42",
      "avc1",
      "M4V ",
      "M4A ",
      "f4v ",
      "dash",
      "msnv",
      "mp71",
    ]);
    if (mp4Brands.has(brand)) {
      return "video/mp4";
    }
  }

  return null;
}

export interface R2Chunk {
  chunk: Uint8Array<ArrayBuffer>;
  index: number;
  start: number;
  end: number;
  totalBytes: number;
}

export interface R2StreamOptions {
  chunkBytes?: number;
  fetchFn?: typeof fetch;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

/**
 * Constant-memory R2 object reader: HEAD for Content-Length, then sequential
 * HTTP 206 Range: bytes=start-end requests capped at <=16 MiB peak RAM.
 */
export async function* streamR2Chunks(
  url: string,
  options: R2StreamOptions = {},
): AsyncGenerator<R2Chunk, void, unknown> {
  const fetchFn = options.fetchFn ?? fetch;
  const chunkBytes = Math.min(
    Math.max(1, options.chunkBytes ?? DEFAULT_R2_CHUNK_BYTES),
    MAX_R2_CHUNK_BYTES,
  );
  const baseHeaders: Record<string, string> = {
    "Accept-Encoding": "identity",
    ...(options.headers ?? {}),
  };

  const headRes = await fetchFn(url, {
    method: "HEAD",
    headers: baseHeaders,
  });
  if (!headRes.ok) {
    throw new MediaValidationError(
      "R2_HEAD_FAILED",
      `HEAD ${url} failed with HTTP ${headRes.status}`,
    );
  }
  const lenHeader = headRes.headers.get("content-length");
  const totalBytes = lenHeader ? Number.parseInt(lenHeader, 10) : NaN;
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) {
    throw new MediaValidationError(
      "R2_INVALID_LENGTH",
      `Missing or invalid Content-Length on HEAD ${url}`,
    );
  }

  let index = 0;
  for (let start = 0; start < totalBytes; start += chunkBytes) {
    const end = Math.min(start + chunkBytes - 1, totalBytes - 1);
    let lastErr: Error | null = null;
    let buf: Uint8Array<ArrayBuffer> | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetchFn(url, {
          method: "GET",
          headers: {
            ...baseHeaders,
            Range: `bytes=${start}-${end}`,
          },
        });
        if (res.status !== 206 && !(res.status === 200 && start === 0 && end === totalBytes - 1)) {
          throw new MediaValidationError(
            "R2_RANGE_FAILED",
            `Expected 206 Partial Content for bytes=${start}-${end}, got HTTP ${res.status}`,
          );
        }
        buf = new Uint8Array(await res.arrayBuffer());
        break;
      } catch (err) {
        lastErr = err as Error;
      }
    }
    if (!buf) {
      throw lastErr ?? new MediaValidationError("R2_RANGE_FAILED", "Failed reading R2 range");
    }
    yield { chunk: buf, index, start, end, totalBytes };
    index++;
  }
}

export interface VerifyR2Result {
  detectedMime: AllowedMediaMime;
  sha256: string;
  bytes: number;
}

/**
 * Fetches Range: bytes=0-4100 first to sniff magic bytes (rejecting spoofed extensions),
 * then streams chunks to verify exact SHA-256 digest in constant memory.
 */
export async function verifyR2Object(
  url: string,
  options: {
    expectedMime?: string;
    expectedSha256?: string;
    chunkBytes?: number;
    fetchFn?: typeof fetch;
    headers?: Record<string, string>;
  } = {},
): Promise<VerifyR2Result> {
  const fetchFn = options.fetchFn ?? fetch;
  const sniffRes = await fetchFn(url, {
    method: "GET",
    headers: {
      "Accept-Encoding": "identity",
      Range: "bytes=0-4100",
      ...(options.headers ?? {}),
    },
  });
  if (sniffRes.status !== 206 && sniffRes.status !== 200) {
    throw new MediaValidationError(
      "R2_SNIFF_FAILED",
      `Failed fetching magic-byte prefix from ${url}: HTTP ${sniffRes.status}`,
    );
  }
  const prefix = new Uint8Array(await sniffRes.arrayBuffer());
  const detectedMime = sniffMagicBytes(prefix);
  if (!detectedMime) {
    throw new MediaValidationError(
      "UNSUPPORTED_MEDIA_MAGIC",
      "File magic bytes do not match an allowed media format (JPEG/PNG/WEBP/GIF/MP4/MOV/PDF)",
    );
  }
  if (options.expectedMime && options.expectedMime.toLowerCase() !== detectedMime) {
    throw new MediaValidationError(
      "MIME_MISMATCH",
      `Declared MIME ${options.expectedMime} does not match sniffed magic bytes (${detectedMime})`,
    );
  }

  const hash = createHash("sha256");
  let bytes = 0;
  for await (const part of streamR2Chunks(url, {
    chunkBytes: options.chunkBytes,
    fetchFn,
    headers: options.headers,
  })) {
    hash.update(part.chunk);
    bytes += part.chunk.byteLength;
  }
  const actualSha256 = hash.digest("hex");
  if (options.expectedSha256 && actualSha256 !== options.expectedSha256.toLowerCase()) {
    throw new MediaValidationError(
      "SHA256_MISMATCH",
      `Expected SHA-256 ${options.expectedSha256}, computed ${actualSha256}`,
    );
  }
  return { detectedMime, sha256: actualSha256, bytes };
}

export function r2ConfigFromEnv(env: Record<string, string | undefined> = process.env): R2Config {
  return {
    endpoint: env.R2_ENDPOINT ?? "https://example.r2.cloudflarestorage.com",
    bucket: env.R2_BUCKET ?? "mktg-cloud-media",
    accessKeyId: env.R2_ACCESS_KEY_ID ?? "",
    secretAccessKey: env.R2_SECRET_ACCESS_KEY ?? "",
    publicBaseUrl: env.R2_PUBLIC_BASE_URL,
    region: env.R2_REGION ?? "auto",
  };
}
