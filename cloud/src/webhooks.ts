import { createHmac, timingSafeEqual } from "node:crypto";
import { lookup as defaultDnsLookup } from "node:dns/promises";
import { isIP } from "node:net";
import { parseJsonColumn, toBool, toBytes, type Db } from "./db.ts";
import { canonicalJson } from "./seal.ts";
import type { TokenVault } from "./vault.ts";

export const WEBHOOK_EVENTS = [
  "draft.created",
  "draft.planned",
  "draft.scheduled",
  "draft.published",
  "draft.status_changed",
  "draft.tags_changed",
  "draft.deleted",
] as const;

export type WebhookEventName = (typeof WEBHOOK_EVENTS)[number];

// 5 retries spanning ~1 hour (60s, 5m, 15m, 20m, 20m = 3660s)
export const WEBHOOK_RETRY_DELAYS_SECONDS = [60, 300, 900, 1200, 1200] as const;
export const WEBHOOK_AUTO_DISABLE_THRESHOLD = 100;

export class WebhookSsrfError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "WebhookSsrfError";
    this.code = code;
  }
}

export type DnsLookupFn = (
  hostname: string,
) => Promise<Array<{ address: string; family: number }>>;

function parseIpv4(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return nums;
}

function isBlockedIpv4(ip: string): boolean {
  const o = parseIpv4(ip);
  if (!o) return true;
  const [a, b] = [o[0]!, o[1]!];
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 192 && b === 0 && o[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && o[2] === 2) return true; // TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a >= 224) return true; // Multicast + reserved
  return false;
}

function expandIpv6(raw: string): number[] | null {
  const ip = raw.toLowerCase().split("%")[0]!;
  // Handle IPv4-mapped suffix e.g. ::ffff:127.0.0.1
  const lastColon = ip.lastIndexOf(":");
  let normalized = ip;
  if (ip.includes(".")) {
    const v4Part = ip.slice(lastColon + 1);
    const v4 = parseIpv4(v4Part);
    if (!v4) return null;
    const hi = ((v4[0]! << 8) | v4[1]!).toString(16);
    const lo = ((v4[2]! << 8) | v4[3]!).toString(16);
    normalized = `${ip.slice(0, lastColon)}:${hi}:${lo}`;
  }
  const halves = normalized.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":").filter(Boolean) : [];
  const right = halves[1] ? halves[1].split(":").filter(Boolean) : [];
  const missing = 8 - (left.length + right.length);
  if (missing < 0) return null;
  const groups = [
    ...left,
    ...(halves.length === 2 ? Array<string>(missing).fill("0") : []),
    ...right,
  ];
  if (groups.length !== 8) return null;
  const out = groups.map((g) => Number.parseInt(g, 16));
  if (out.some((n) => !Number.isInteger(n) || n < 0 || n > 0xffff)) return null;
  return out;
}

export function isPrivateOrBlockedIp(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^\[|\]$/g, "");
  const kind = isIP(ip);
  if (kind === 4) {
    return isBlockedIpv4(ip);
  }
  if (kind === 6) {
    const groups = expandIpv6(ip);
    if (!groups) return true;
    const allZero = groups.every((g) => g === 0);
    if (allZero) return true; // ::
    if (groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1) return true; // ::1 loopback
    // IPv4-mapped IPv6 ::ffff:0:0/96
    if (
      groups[0] === 0 &&
      groups[1] === 0 &&
      groups[2] === 0 &&
      groups[3] === 0 &&
      groups[4] === 0 &&
      groups[5] === 0xffff
    ) {
      const a = (groups[6]! >> 8) & 0xff;
      const b = groups[6]! & 0xff;
      const c = (groups[7]! >> 8) & 0xff;
      const d = groups[7]! & 0xff;
      return isBlockedIpv4(`${a}.${b}.${c}.${d}`);
    }
    const first = groups[0]!;
    if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
    if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((first & 0xff00) === 0xff00) return true; // ff00::/8 multicast
    return false;
  }
  return true;
}

export function isOwnUrl(targetUrl: URL, publicUrl?: string): boolean {
  const host = targetUrl.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
    return true;
  }
  if (publicUrl) {
    try {
      const own = new URL(publicUrl);
      if (own.hostname.toLowerCase() === host) {
        return true;
      }
    } catch {
      // ignore invalid publicUrl
    }
  }
  return false;
}

export async function assertSafeWebhookUrl(
  rawUrl: string,
  options: {
    publicUrl?: string;
    allowHttp?: boolean;
    dnsLookup?: DnsLookupFn;
  } = {},
): Promise<{ url: URL; pinnedIp: string; family: number }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new WebhookSsrfError("INVALID_URL", `Invalid webhook URL: ${rawUrl}`);
  }
  if (parsed.protocol !== "https:" && !(options.allowHttp && parsed.protocol === "http:")) {
    throw new WebhookSsrfError(
      "UNSAFE_PROTOCOL",
      `Webhook URL must use https: (got ${parsed.protocol})`,
    );
  }
  if (isOwnUrl(parsed, options.publicUrl)) {
    throw new WebhookSsrfError(
      "OWN_URL_BLOCKED",
      `Webhook URL points to own host (${parsed.hostname})`,
    );
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  const literalKind = isIP(host);
  if (literalKind !== 0) {
    if (isPrivateOrBlockedIp(host)) {
      throw new WebhookSsrfError("BLOCKED_IP", `Webhook IP ${host} is in a blocked private/local range`);
    }
    return { url: parsed, pinnedIp: host, family: literalKind };
  }

  const lookupFn: DnsLookupFn =
    options.dnsLookup ??
    (async (h) => {
      const res = await defaultDnsLookup(h, { all: true });
      return res.map((r) => ({ address: r.address, family: r.family }));
    });

  const records = await lookupFn(host);
  if (records.length === 0) {
    throw new WebhookSsrfError("DNS_EMPTY", `DNS lookup returned no addresses for ${host}`);
  }
  for (const rec of records) {
    if (isPrivateOrBlockedIp(rec.address)) {
      throw new WebhookSsrfError(
        "BLOCKED_RESOLVED_IP",
        `Webhook host ${host} resolved to blocked IP ${rec.address}`,
      );
    }
  }
  return { url: parsed, pinnedIp: records[0]!.address, family: records[0]!.family };
}

/**
 * Signs a webhook event with HMAC-SHA256 over `${timestamp}.${canonicalJson(payload)}`.
 */
export function signWebhookPayload(
  secret: string,
  timestampSec: number,
  payload: unknown,
): { body: string; timestamp: string; signature: string } {
  const body = canonicalJson(payload);
  const timestamp = String(timestampSec);
  const digest = createHmac("sha256", secret)
    .update(`${timestamp}.${body}`, "utf8")
    .digest("hex");
  return {
    body,
    timestamp,
    signature: `sha256=${digest}`,
  };
}

export function verifyWebhookSignature(
  secret: string,
  timestamp: string,
  rawBody: string,
  signatureHeader: string,
): boolean {
  const expected = `sha256=${createHmac("sha256", secret).update(`${timestamp}.${rawBody}`, "utf8").digest("hex")}`;
  const a = Buffer.from(signatureHeader, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

interface WebhookDbRow {
  id: string;
  social_set_id: string;
  url: string;
  vault_key_version: number;
  secret_nonce: Uint8Array;
  secret_ciphertext: Uint8Array;
  events_json: unknown;
  enabled: unknown;
  consecutive_failures: number;
}

export interface WebhookDispatchOptions {
  fetchFn?: typeof fetch;
  dnsLookup?: DnsLookupFn;
  publicUrl?: string;
  allowHttp?: boolean;
  now?: () => Date;
}

export async function registerWebhook(
  db: Db,
  vault: TokenVault,
  params: {
    id: string;
    socialSetId: string;
    url: string;
    secret: string;
    events?: string[];
  },
  options: { publicUrl?: string; allowHttp?: boolean; dnsLookup?: DnsLookupFn } = {},
): Promise<void> {
  await assertSafeWebhookUrl(params.url, options);
  const enc = vault.encryptJson(
    { secret: params.secret },
    { accountId: params.id, platform: "webhook", socialSetId: params.socialSetId },
  );
  await db.execute(
    `INSERT INTO webhooks (
       id, social_set_id, url, vault_key_version, secret_nonce, secret_ciphertext,
       events_json, enabled, consecutive_failures, created_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0, $9)`,
    [
      params.id,
      params.socialSetId,
      params.url,
      enc.version,
      enc.nonce,
      enc.ciphertext,
      JSON.stringify(params.events ?? ["draft.published", "draft.status_changed"]),
      true,
      new Date().toISOString(),
    ],
  );
}

export async function deliverWebhookOnce(
  db: Db,
  vault: TokenVault,
  webhook: WebhookDbRow,
  event: string,
  payload: Record<string, unknown>,
  options: WebhookDispatchOptions = {},
): Promise<{
  delivered: boolean;
  statusCode: number | null;
  disabled: boolean;
  nextTryAt: string | null;
  error?: string;
}> {
  const now = (options.now ?? (() => new Date()))();
  const nowIso = now.toISOString();
  const fetchFn = options.fetchFn ?? fetch;

  const { secret } = vault.decryptJson<{ secret: string }>(
    {
      version: Number(webhook.vault_key_version),
      nonce: toBytes(webhook.secret_nonce),
      ciphertext: toBytes(webhook.secret_ciphertext),
    },
    { accountId: webhook.id, platform: "webhook", socialSetId: webhook.social_set_id },
  );

  const timestampSec = Math.floor(now.getTime() / 1000);
  const signed = signWebhookPayload(secret, timestampSec, payload);

  let statusCode: number | null = null;
  let errorMsg: string | undefined;

  try {
    const safe = await assertSafeWebhookUrl(webhook.url, {
      publicUrl: options.publicUrl,
      allowHttp: options.allowHttp,
      dnsLookup: options.dnsLookup,
    });
    const res = await fetchFn(safe.url.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Mktg-Event": event,
        "X-Mktg-Timestamp": signed.timestamp,
        "X-Mktg-Signature": signed.signature,
        "X-Mktg-Pinned-IP": safe.pinnedIp,
      },
      body: signed.body,
      redirect: "error",
    });
    statusCode = res.status;
    if (res.ok) {
      await db.execute(
        `UPDATE webhooks SET consecutive_failures = 0 WHERE id = $1`,
        [webhook.id],
      );
      await db.execute(
        `INSERT INTO webhook_deliveries (webhook_id, event, payload_json, attempts, last_status, delivered_at)
         VALUES ($1, $2, $3, 1, $4, $5)`,
        [webhook.id, event, signed.body, statusCode, nowIso],
      );
      return { delivered: true, statusCode, disabled: false, nextTryAt: null };
    }
    errorMsg = `HTTP ${res.status}`;
  } catch (err) {
    errorMsg = (err as Error).message;
  }

  // Delivery failed: increment consecutive_failures and auto-disable at 100!
  const nextFailures = Number(webhook.consecutive_failures) + 1;
  const shouldDisable = nextFailures >= WEBHOOK_AUTO_DISABLE_THRESHOLD;
  await db.execute(
    `UPDATE webhooks SET consecutive_failures = $1, enabled = $2 WHERE id = $3`,
    [nextFailures, !shouldDisable, webhook.id],
  );
  const retryDelaySec = WEBHOOK_RETRY_DELAYS_SECONDS[0];
  const nextTryAt = shouldDisable ? null : new Date(now.getTime() + retryDelaySec * 1000).toISOString();
  await db.execute(
    `INSERT INTO webhook_deliveries (webhook_id, event, payload_json, attempts, next_try_at, last_status)
     VALUES ($1, $2, $3, 1, $4, $5)`,
    [webhook.id, event, signed.body, nextTryAt, statusCode],
  );

  return {
    delivered: false,
    statusCode,
    disabled: shouldDisable,
    nextTryAt,
    error: errorMsg,
  };
}

export async function emitWebhookEvent(
  db: Db,
  vault: TokenVault,
  socialSetId: string,
  event: string,
  payload: Record<string, unknown>,
  options: WebhookDispatchOptions = {},
): Promise<Array<{ webhookId: string; delivered: boolean; disabled: boolean }>> {
  const rows = await db.query<WebhookDbRow>(
    `SELECT * FROM webhooks WHERE social_set_id = $1 AND enabled = $2`,
    [socialSetId, true],
  );
  const results: Array<{ webhookId: string; delivered: boolean; disabled: boolean }> = [];
  for (const hook of rows) {
    if (!toBool(hook.enabled)) continue;
    const events = parseJsonColumn<string[]>(hook.events_json, []);
    if (!events.includes(event) && !events.includes("*")) continue;
    const res = await deliverWebhookOnce(db, vault, hook, event, payload, options);
    results.push({ webhookId: hook.id, delivered: res.delivered, disabled: res.disabled });
  }
  return results;
}
