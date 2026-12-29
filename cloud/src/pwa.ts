import { createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify } from "node:crypto";
import { toBool, toBytes, type Db } from "./db.ts";
import { enqueuePublishJob } from "./dispatcher.ts";
import { computeApprovalSealV2, loadSealV2InputFromDb } from "./seal.ts";
import type { TokenVault } from "./vault.ts";

// ============================================================================
// Pure RFC 6238 TOTP (Base32 secret, HMAC-SHA1, 30s period, 6 digits, +/-1 step)
// ============================================================================

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function decodeBase32(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[\s=-]+/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error(`Invalid Base32 character: ${ch}`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotp(
  base32Secret: string,
  timestampMs: number = Date.now(),
  stepSeconds: number = 30,
  digits: number = 6,
): string {
  const key = decodeBase32(base32Secret);
  const counter = Math.floor(timestampMs / 1000 / stepSeconds);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter), 0);
  const hmac = createHmac("sha1", key).update(buf).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const binCode =
    ((hmac[offset]! & 0x7f) << 24) |
    ((hmac[offset + 1]! & 0xff) << 16) |
    ((hmac[offset + 2]! & 0xff) << 8) |
    (hmac[offset + 3]! & 0xff);
  return String(binCode % 10 ** digits).padStart(digits, "0");
}

export function verifyTotp(
  base32Secret: string,
  code: string,
  timestampMs: number = Date.now(),
  windowSteps: number = 1,
): boolean {
  const trimmed = code.trim();
  if (!/^\d{6}$/.test(trimmed)) return false;
  for (let delta = -windowSteps; delta <= windowSteps; delta++) {
    const expected = generateTotp(base32Secret, timestampMs + delta * 30_000);
    const a = Buffer.from(trimmed, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length === b.length && timingSafeEqual(a, b)) {
      return true;
    }
  }
  return false;
}

// ============================================================================
// Pure WebAuthn Passkey Assertion Verification (ES256 / Ed25519)
// ============================================================================

export interface WebAuthnAssertionInput {
  challenge_id: string;
  clientDataJSON: string; // base64url
  authenticatorData: string; // base64url
  signature: string; // base64url (DER for ECDSA P-256, raw for Ed25519)
}

export interface StoredWebAuthnCredential {
  public_key_pem: string;
  rp_id: string;
  expected_origin: string;
  sign_count: number;
  alg: "ES256" | "EdDSA";
}

export class WebAuthnChallengeStore {
  private readonly pending = new Map<
    string,
    { challenge: string; deviceId: string; postId: string; expiresAtMs: number }
  >();

  issue(deviceId: string, postId: string, nowMs: number = Date.now()): {
    challenge_id: string;
    challenge: string;
    expires_at: string;
  } {
    const challenge_id = randomBytes(12).toString("base64url");
    const challenge = randomBytes(32).toString("base64url");
    const expiresAtMs = nowMs + 5 * 60_000;
    this.pending.set(challenge_id, { challenge, deviceId, postId, expiresAtMs });
    return { challenge_id, challenge, expires_at: new Date(expiresAtMs).toISOString() };
  }

  consume(
    challengeId: string,
    deviceId: string,
    postId: string,
    nowMs: number = Date.now(),
  ): string | null {
    const item = this.pending.get(challengeId);
    if (!item) return null;
    this.pending.delete(challengeId); // single-use
    if (item.expiresAtMs < nowMs) return null;
    if (item.deviceId !== deviceId || item.postId !== postId) return null;
    return item.challenge;
  }
}

export function verifyWebAuthnAssertion(
  assertion: WebAuthnAssertionInput,
  expectedChallenge: string,
  cred: StoredWebAuthnCredential,
): { ok: true; newSignCount: number } | { ok: false; reason: string } {
  let clientDataBytes: Buffer;
  let authDataBytes: Buffer;
  let signatureBytes: Buffer;
  try {
    clientDataBytes = Buffer.from(assertion.clientDataJSON, "base64url");
    authDataBytes = Buffer.from(assertion.authenticatorData, "base64url");
    signatureBytes = Buffer.from(assertion.signature, "base64url");
  } catch {
    return { ok: false, reason: "Invalid base64url WebAuthn fields" };
  }

  if (authDataBytes.length < 37) {
    return { ok: false, reason: "authenticatorData shorter than 37 bytes" };
  }

  let clientData: { type?: string; challenge?: string; origin?: string };
  try {
    clientData = JSON.parse(clientDataBytes.toString("utf8"));
  } catch {
    return { ok: false, reason: "Invalid clientDataJSON" };
  }

  if (clientData.type !== "webauthn.get") {
    return { ok: false, reason: `Unexpected WebAuthn type: ${clientData.type}` };
  }
  if (clientData.challenge !== expectedChallenge) {
    return { ok: false, reason: "WebAuthn challenge mismatch" };
  }
  if (clientData.origin !== cred.expected_origin) {
    return { ok: false, reason: `WebAuthn origin mismatch (${clientData.origin})` };
  }

  const expectedRpIdHash = createHash("sha256").update(cred.rp_id, "utf8").digest();
  const actualRpIdHash = authDataBytes.subarray(0, 32);
  if (!timingSafeEqual(expectedRpIdHash, actualRpIdHash)) {
    return { ok: false, reason: "WebAuthn rpIdHash mismatch" };
  }

  const flags = authDataBytes[32]!;
  const userPresent = (flags & 0x01) !== 0;
  const userVerified = (flags & 0x04) !== 0;
  if (!userPresent || !userVerified) {
    return { ok: false, reason: "WebAuthn requires both User Presence (UP) and User Verification (UV)" };
  }

  const signCount = authDataBytes.readUInt32BE(33);
  if (cred.sign_count > 0 && signCount > 0 && signCount <= cred.sign_count) {
    return { ok: false, reason: "WebAuthn signCount did not advance (possible cloned authenticator)" };
  }

  const clientDataHash = createHash("sha256").update(clientDataBytes).digest();
  const signedBytes = Buffer.concat([authDataBytes, clientDataHash]);
  const pubKey = createPublicKey(cred.public_key_pem);

  const ok =
    cred.alg === "EdDSA"
      ? verify(null, signedBytes, pubKey, signatureBytes)
      : verify("sha256", signedBytes, pubKey, signatureBytes);

  if (!ok) {
    return { ok: false, reason: "WebAuthn cryptographic signature invalid" };
  }
  return { ok: true, newSignCount: signCount };
}

// ============================================================================
// Device Enrollment Helpers & SSE Event Bus
// ============================================================================

export async function registerPwaTotpDevice(
  db: Db,
  vault: TokenVault,
  params: {
    deviceId: string;
    socialSetId: string;
    label: string;
    totpSecretBase32: string;
    canApprove?: boolean;
  },
): Promise<void> {
  const enc = vault.encryptJson(
    { totp_secret: params.totpSecretBase32 },
    { accountId: params.deviceId, platform: "pwa_totp", socialSetId: params.socialSetId },
  );
  await db.execute(
    `INSERT INTO sync_devices (
       device_id, social_set_id, kind, label, vault_key_version,
       credential_nonce, credential_blob, can_approve, created_at
     ) VALUES ($1,$2,'pwa_totp',$3,$4,$5,$6,$7,$8)`,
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

export async function registerPwaWebAuthnDevice(
  db: Db,
  vault: TokenVault,
  params: {
    deviceId: string;
    socialSetId: string;
    label: string;
    credential: StoredWebAuthnCredential;
    canApprove?: boolean;
  },
): Promise<void> {
  const enc = vault.encryptJson(params.credential, {
    accountId: params.deviceId,
    platform: "pwa_webauthn",
    socialSetId: params.socialSetId,
  });
  await db.execute(
    `INSERT INTO sync_devices (
       device_id, social_set_id, kind, label, vault_key_version,
       credential_nonce, credential_blob, can_approve, created_at
     ) VALUES ($1,$2,'pwa_webauthn',$3,$4,$5,$6,$7,$8)`,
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

export class PwaEventBus {
  private readonly listeners = new Set<(event: string, data: Record<string, unknown>) => void>();

  subscribe(listener: (event: string, data: Record<string, unknown>) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(event: string, data: Record<string, unknown>): void {
    for (const fn of this.listeners) {
      try {
        fn(event, data);
      } catch {
        // ignore closed listener
      }
    }
  }
}

export interface PwaContext {
  db: Db;
  vault: TokenVault;
  sealKey: string | Buffer;
  challenges: WebAuthnChallengeStore;
  events: PwaEventBus;
  now?: () => Date;
  onWebhookEvent?: (socialSetId: string, event: string, payload: Record<string, unknown>) => Promise<void>;
}

export interface PwaApproveRequest {
  device_id: string;
  post_id: string;
  rev: number;
  totp_code?: string;
  webauthn?: WebAuthnAssertionInput;
}

export async function handlePwaApprove(
  ctx: PwaContext,
  body: PwaApproveRequest,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const now = (ctx.now ?? (() => new Date()))();
  const nowIso = now.toISOString();

  if (!body.device_id || !body.post_id || !Number.isInteger(body.rev)) {
    return { status: 400, body: { error: "INVALID_REQUEST", message: "device_id, post_id, and integer rev are required" } };
  }

  const device = await ctx.db.queryOne<{
    device_id: string;
    social_set_id: string;
    kind: string;
    vault_key_version: number;
    credential_nonce: Uint8Array;
    credential_blob: Uint8Array;
    can_approve: unknown;
    revoked_at: string | null;
  }>(
    `SELECT device_id, social_set_id, kind, vault_key_version,
            credential_nonce, credential_blob, can_approve, revoked_at
     FROM sync_devices WHERE device_id = $1`,
    [body.device_id],
  );
  if (!device || device.revoked_at || !toBool(device.can_approve)) {
    return { status: 403, body: { error: "DEVICE_FORBIDDEN", message: "Device is unknown, revoked, or cannot approve" } };
  }

  let approvedBy: "pwa:webauthn" | "pwa:totp";

  if (device.kind === "pwa_totp") {
    if (!body.totp_code) {
      return { status: 401, body: { error: "TOTP_REQUIRED", message: "6-digit TOTP verification code is required" } };
    }
    const { totp_secret } = ctx.vault.decryptJson<{ totp_secret: string }>(
      {
        version: Number(device.vault_key_version),
        nonce: toBytes(device.credential_nonce),
        ciphertext: toBytes(device.credential_blob),
      },
      { accountId: device.device_id, platform: "pwa_totp", socialSetId: device.social_set_id },
    );
    if (!verifyTotp(totp_secret, body.totp_code, now.getTime())) {
      return { status: 401, body: { error: "INVALID_TOTP", message: "TOTP verification failed" } };
    }
    approvedBy = "pwa:totp";
  } else if (device.kind === "pwa_webauthn") {
    if (!body.webauthn) {
      return { status: 401, body: { error: "WEBAUTHN_REQUIRED", message: "WebAuthn passkey assertion is required" } };
    }
    const expectedChallenge = ctx.challenges.consume(
      body.webauthn.challenge_id,
      device.device_id,
      body.post_id,
      now.getTime(),
    );
    if (!expectedChallenge) {
      return { status: 401, body: { error: "INVALID_CHALLENGE", message: "WebAuthn challenge expired or invalid" } };
    }
    const cred = ctx.vault.decryptJson<StoredWebAuthnCredential>(
      {
        version: Number(device.vault_key_version),
        nonce: toBytes(device.credential_nonce),
        ciphertext: toBytes(device.credential_blob),
      },
      { accountId: device.device_id, platform: "pwa_webauthn", socialSetId: device.social_set_id },
    );
    const ver = verifyWebAuthnAssertion(body.webauthn, expectedChallenge, cred);
    if (!ver.ok) {
      return { status: 401, body: { error: "INVALID_WEBAUTHN", message: ver.reason } };
    }
    if (ver.newSignCount > cred.sign_count) {
      const updatedCred: StoredWebAuthnCredential = { ...cred, sign_count: ver.newSignCount };
      const reenc = ctx.vault.encryptJson(updatedCred, {
        accountId: device.device_id,
        platform: "pwa_webauthn",
        socialSetId: device.social_set_id,
      });
      await ctx.db.execute(
        `UPDATE sync_devices SET vault_key_version = $1, credential_nonce = $2, credential_blob = $3 WHERE device_id = $4`,
        [reenc.version, reenc.nonce, reenc.ciphertext, device.device_id],
      );
    }
    approvedBy = "pwa:webauthn";
  } else {
    return { status: 403, body: { error: "UNSUPPORTED_APPROVER_KIND", message: `Device kind ${device.kind} cannot approve via PWA` } };
  }

  const loaded = await loadSealV2InputFromDb(ctx.db, body.post_id, {
    approved_at: nowIso,
    approved_by: approvedBy,
  });
  if (!loaded || !loaded.input) {
    return { status: 404, body: { error: "POST_NOT_FOUND", message: "Post not found" } };
  }
  if (loaded.post.social_set_id !== device.social_set_id) {
    return { status: 403, body: { error: "SOCIAL_SET_MISMATCH", message: "Post belongs to another social set" } };
  }
  if (Number(loaded.post.rev) !== Number(body.rev)) {
    return {
      status: 409,
      body: {
        error: "REV_MISMATCH",
        message: `Post changed after preview (expected rev ${loaded.post.rev}, got ${body.rev})`,
      },
    };
  }
  if (loaded.post.status === "publishing" || loaded.post.status === "posted") {
    return { status: 409, body: { error: "ALREADY_DISPATCHED", message: "Post is already publishing or posted" } };
  }

  const seal = computeApprovalSealV2(loaded.input, ctx.sealKey);

  await ctx.db.execute(
    `UPDATE posts
     SET status = 'scheduled', approval_seal = $1, seal_version = 2,
         approved_by = $2, approved_at = $3, approved_rev = $4,
         updated_by = $2, updated_at = $3
     WHERE id = $5`,
    [seal, approvedBy, nowIso, loaded.post.rev, body.post_id],
  );
  await ctx.db.execute(`UPDATE sync_devices SET last_seen_at = $1 WHERE device_id = $2`, [
    nowIso,
    device.device_id,
  ]);

  const runAt = loaded.post.due_at ?? nowIso;
  for (const plat of loaded.input.platforms) {
    await enqueuePublishJob(ctx.db, {
      postId: body.post_id,
      socialSetId: loaded.post.social_set_id,
      accountId: plat.account_id,
      platform: plat.platform,
      rev: Number(loaded.post.rev),
      runAtIso: runAt,
    });
  }

  const eventPayload = {
    post_id: body.post_id,
    status: "scheduled",
    approved_by: approvedBy,
    approved_at: nowIso,
    approved_rev: Number(loaded.post.rev),
    approval_seal: seal,
  };
  ctx.events.emit("post.approved", eventPayload);
  await ctx.onWebhookEvent?.(loaded.post.social_set_id, "draft.scheduled", eventPayload);

  return {
    status: 200,
    body: {
      ok: true,
      seal_version: 2,
      ...eventPayload,
    },
  };
}

export function renderPwaManifest(): Record<string, unknown> {
  return {
    name: "Marketing Studio Approvals",
    short_name: "MKTG Approve",
    start_url: "/pwa",
    scope: "/pwa",
    display: "standalone",
    background_color: "#0b0f14",
    theme_color: "#0b0f14",
    description: "Standalone WebAuthn and TOTP approval surface for Marketing Studio cloud posts.",
    icons: [],
  };
}

export function renderPwaServiceWorker(): string {
  return `const CACHE = "mktg-pwa-v1";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/pwa", "/pwa/manifest.json"])));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => { e.waitUntil(self.clients.claim()); });
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || e.request.url.includes("/pwa/events")) return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
`;
}

export function renderPwaHtml(posts: Array<Record<string, unknown>>): string {
  const safeJson = JSON.stringify(posts).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <link rel="manifest" href="/pwa/manifest.json" />
  <title>Marketing Studio Approvals</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; background: #0b0f14; color: #e8eef5; margin: 0; padding: 16px; }
    header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
    .card { background: #141b24; border: 1px solid #263242; border-radius: 12px; padding: 14px; margin-bottom: 12px; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 12px; background: #223044; }
    .controls { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
    input, button { padding: 8px 12px; border-radius: 8px; border: 1px solid #304156; background: #0e141c; color: #e8eef5; }
    button.approve { background: #2f7d4d; border-color: #3f9e63; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <header>
    <h1>Approvals</h1>
    <span id="live" class="badge">Live SSE</span>
  </header>
  <div class="card">
    <label>Device ID <input id="deviceId" placeholder="iphone-moiz" /></label>
    <label>TOTP Code <input id="totpCode" inputmode="numeric" maxlength="6" placeholder="123456" /></label>
  </div>
  <main id="list"></main>
  <script>
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/pwa/sw.js").catch(() => {});
    const initial = ${safeJson};
    const list = document.getElementById("list");
    function render(items) {
      list.innerHTML = items.map(p =>
        '<div class="card">' +
          '<div><strong>' + (p.title || p.id) + '</strong> <span class="badge">' + p.status + ' (rev ' + p.rev + ')</span></div>' +
          '<div class="controls"><button class="approve" onclick="approve(\\'' + p.id + '\\',' + p.rev + ')">Approve &amp; Seal</button></div>' +
        '</div>'
      ).join("") || '<p>No pending posts.</p>';
    }
    async function approve(postId, rev) {
      const res = await fetch("/pwa/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          device_id: document.getElementById("deviceId").value,
          post_id: postId,
          rev,
          totp_code: document.getElementById("totpCode").value || undefined
        })
      });
      const out = await res.json();
      alert(res.ok ? "Approved & sealed: " + out.approved_by : "Blocked: " + (out.message || out.error));
    }
    render(initial);
    const es = new EventSource("/pwa/events");
    es.addEventListener("post.approved", () => location.reload());
  </script>
</body>
</html>`;
}

export function createPwaSseResponse(events: PwaEventBus): Response {
  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(`event: ready\ndata: {"ok":true}\n\n`));
      unsubscribe = events.subscribe((event, data) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      });
      timer = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: keepalive\n\n`));
        } catch {
          if (timer) clearInterval(timer);
        }
      }, 25_000);
    },
    cancel() {
      if (timer) clearInterval(timer);
      unsubscribe?.();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
