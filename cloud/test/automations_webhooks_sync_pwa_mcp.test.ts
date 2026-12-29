import { describe, expect, test } from "bun:test";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import {
  armEngagementsOnPublish,
  executeAutomationJob,
  isOptedOut,
  reanchorEvergreenInterval,
  recordOptOut,
} from "../src/automations.ts";
import { SqliteDb } from "../src/db.ts";
import {
  CommentMarkerError,
  parseAndValidateCommentMarkers,
  serializeCommentThreads,
} from "../src/mcp.ts";
import { ProviderRegistry } from "../src/providers.ts";
import {
  generateTotp,
  registerPwaTotpDevice,
  registerPwaWebAuthnDevice,
} from "../src/pwa.ts";
import { computeApprovalSealV2, loadSealV2InputFromDb, verifyApprovalSealV2 } from "../src/seal.ts";
import { createCloudApp } from "../src/server.ts";
import { registerStudioDevice, signSyncRequest } from "../src/sync.ts";
import { TokenVault } from "../src/vault.ts";
import {
  assertSafeWebhookUrl,
  deliverWebhookOnce,
  registerWebhook,
  signWebhookPayload,
  verifyWebhookSignature,
  WebhookSsrfError,
} from "../src/webhooks.ts";

const SEAL_KEY = "test-seal-key-for-cloud-suite-012345";
const R2_CONFIG = {
  endpoint: "https://acc.r2.cloudflarestorage.com",
  bucket: "mktg-cloud-media",
  accessKeyId: "AKIA_TEST",
  secretAccessKey: "SECRET_TEST",
  publicBaseUrl: "https://media.example.com",
};

async function createTestHarness(opts: { now?: () => Date; fetchFn?: typeof fetch } = {}) {
  const db = new SqliteDb(":memory:");
  await db.migrate();
  const vault = TokenVault.fromEnv({
    MKTG_VAULT_ACTIVE_VERSION: "1",
    MKTG_VAULT_KEY_V1: randomBytes(32).toString("base64"),
  });
  await db.execute(
    `INSERT INTO social_sets (id, slug, name, iana_timezone) VALUES ('ss_1', 'brand-a', 'Brand A', 'America/New_York')`,
  );
  await db.execute(
    `INSERT INTO social_sets (id, slug, name, iana_timezone) VALUES ('ss_2', 'brand-b', 'Brand B', 'America/New_York')`,
  );

  const enc = vault.encryptJson(
    { access_token: "x_tok", refresh_token: "x_ref" },
    { accountId: "x:100", platform: "x", socialSetId: "ss_1" },
  );
  await db.execute(
    `INSERT INTO oauth_accounts (id, social_set_id, platform, handle, client_id, vault_key_version, secrets_nonce, secrets_ciphertext, token_expires_at, status)
     VALUES ('x:100', 'ss_1', 'x', '@branda', 'cid', $1, $2, $3, '2027-01-01T00:00:00.000Z', 'active')`,
    [enc.version, enc.nonce, enc.ciphertext],
  );

  const app = createCloudApp({
    db,
    vault,
    sealKey: SEAL_KEY,
    r2Config: R2_CONFIG,
    publicUrl: "https://cloud.example.com",
    fetchFn: opts.fetchFn,
    now: opts.now,
    dnsLookup: async () => [{ address: "93.184.216.34", family: 4 }],
  });
  return { db, vault, app };
}

describe("Automations (Auto-Plug, Auto-RT + 12h Un-RT, follows_parent, Evergreen 2h Reanchor, Opt-Out)", () => {
  test("Evergreen 2-hour reanchor_interval prevents post-outage catch-up storms", () => {
    // Within 2h grace window (30 minutes past due) -> stays on cadence
    const within = reanchorEvergreenInterval(
      "2026-12-22T09:00:00.000Z",
      7,
      "2026-12-29T09:30:00.000Z",
    );
    expect(within.reanchored).toBe(false);
    expect(within.nextDueAt).toBe("2026-12-29T09:00:00.000Z");

    // 10 days of downtime (well past 2h grace) -> jumps cleanly to next future cadence
    const reanchored = reanchorEvergreenInterval(
      "2026-12-01T09:00:00.000Z",
      7,
      "2026-12-29T12:00:00.000Z",
    );
    expect(reanchored.reanchored).toBe(true);
    expect(reanchored.skippedIntervals).toBe(4);
    expect(reanchored.nextDueAt).toBe("2027-01-05T09:00:00.000Z");
  });

  test("Auto-Plug threshold, Auto-RT + 12h un-RT enqueue, follows_parent cross-social-set quote & STOP opt-out", async () => {
    const now = new Date("2026-12-29T12:00:00.000Z");
    const calls: string[] = [];
    const mockFetch: typeof fetch = (async (input, init) => {
      const url = String(input);
      calls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.includes("/2/tweets/tw_root")) {
        return new Response(
          JSON.stringify({ data: { public_metrics: { like_count: 75, retweet_count: 10, reply_count: 5 } } }),
          { status: 200 },
        );
      }
      if (url.endsWith("/2/tweets")) {
        return new Response(JSON.stringify({ data: { id: "tw_plug_1" } }), { status: 201 });
      }
      if (url.includes("/retweets")) {
        return new Response(JSON.stringify({ data: { retweeted: true } }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    }) as typeof fetch;

    const { db, vault } = await createTestHarness({ now: () => now, fetchFn: mockFetch });
    const providers = new ProviderRegistry();

    await db.execute(
      `INSERT INTO posts (id, social_set_id, title, status, updated_by) VALUES ('p_parent', 'ss_1', 'Parent', 'posted', 'worker')`,
    );
    await db.execute(
      `INSERT INTO posts (id, social_set_id, title, status, updated_by) VALUES ('p_quote', 'ss_2', 'Cross-brand quote', 'planned', 'studio')`,
    );
    await db.execute(
      `INSERT INTO post_parts (post_id, platform, part_index, text) VALUES ('p_quote', 'x', 0, 'Great thread from Brand A!')`,
    );

    // Seed engagements: auto_plug, auto_repost, follows_parent quote, and opted-out auto_plug
    await db.execute(
      `INSERT INTO post_engagements (id, parent_post_id, target_account_id, kind, offset_seconds, threshold_metric, threshold_value, config_json, state)
       VALUES ('eng_plug', 'p_parent', 'x:100', 'auto_plug', 3600, 'likes', 50, '{"text":"Try RiceApple!","platform":"x"}', 'waiting')`,
    );
    await db.execute(
      `INSERT INTO post_engagements (id, parent_post_id, target_account_id, kind, offset_seconds, unrepost_after_seconds, config_json, state)
       VALUES ('eng_rt', 'p_parent', 'x:100', 'auto_repost', 21600, 43200, '{"platform":"x"}', 'waiting')`,
    );
    await db.execute(
      `INSERT INTO post_engagements (id, parent_post_id, child_post_id, target_account_id, kind, offset_seconds, follows_parent, config_json, state)
       VALUES ('eng_quote', 'p_parent', 'p_quote', 'x:100', 'quote', 7200, 1, '{"platform":"x"}', 'waiting')`,
    );
    await db.execute(
      `INSERT INTO post_engagements (id, parent_post_id, target_account_id, kind, offset_seconds, threshold_metric, threshold_value, config_json, state)
       VALUES ('eng_optout', 'p_parent', 'x:100', 'auto_plug', 60, 'likes', 1, '{"text":"Hi","platform":"x","recipient_external_id":"user_stop_99"}', 'waiting')`,
    );

    await recordOptOut(db, {
      platform: "x",
      accountExternalId: "x:100",
      senderExternalId: "user_stop_99",
    });
    expect(await isOptedOut(db, "x", "x:100", "user_stop_99")).toBe(true);

    const armed = await armEngagementsOnPublish(db, {
      postId: "p_parent",
      socialSetId: "ss_1",
      platform: "x",
      accountId: "x:100",
      rootPublishedId: "tw_root",
      rootPublishedUrl: "https://x.com/branda/status/tw_root",
      publishedAtIso: now.toISOString(),
    });
    expect(armed.armedEngagementIds.length).toBe(4);

    // Verify cross-social-set follows_parent quote populated child's quote_post_url and due_at
    const childPart = await db.queryOne<{ quote_post_url: string }>(
      `SELECT quote_post_url FROM post_parts WHERE post_id = 'p_quote' AND part_index = 0`,
    );
    expect(childPart?.quote_post_url).toBe("https://x.com/branda/status/tw_root");

    // Execute Auto-Plug job -> threshold met (75 >= 50) -> fires plug reply
    const plugJob = await db.queryOne<any>(`SELECT * FROM dispatch_jobs WHERE idempotency_key = 'auto_plug:eng_plug:poll:0'`);
    const plugRes = await executeAutomationJob(db, vault, providers, plugJob!, { fetchFn: mockFetch, now: () => now });
    expect(plugRes.action).toBe("fired");
    expect(plugRes.remoteId).toBe("tw_plug_1");

    // Execute Auto-RT job -> fires retweet AND immediately enqueues 12h auto_unrepost!
    const rtJob = await db.queryOne<any>(`SELECT * FROM dispatch_jobs WHERE idempotency_key = 'auto_repost:eng_rt'`);
    const rtRes = await executeAutomationJob(db, vault, providers, rtJob!, { fetchFn: mockFetch, now: () => now });
    expect(rtRes.action).toBe("fired");
    expect(rtRes.enqueuedJobKey).toBe("auto_unrepost:eng_rt");
    expect(rtRes.nextDueAt).toBe("2026-12-30T00:00:00.000Z"); // exactly +12h (43200s)

    const unrtJob = await db.queryOne<any>(`SELECT * FROM dispatch_jobs WHERE idempotency_key = 'auto_unrepost:eng_rt'`);
    const unrtRes = await executeAutomationJob(db, vault, providers, unrtJob!, { fetchFn: mockFetch, now: () => now });
    expect(unrtRes.action).toBe("cleaned");

    // Execute Opted-Out engagement -> blocked immediately
    const optJob = await db.queryOne<any>(`SELECT * FROM dispatch_jobs WHERE idempotency_key = 'auto_plug:eng_optout:poll:0'`);
    const optRes = await executeAutomationJob(db, vault, providers, optJob!, { fetchFn: mockFetch, now: () => now });
    expect(optRes.action).toBe("blocked_opt_out");
    await db.close();
  });
});

describe("Webhooks (SSRF Guard, HMAC-SHA256 Signing & 100-Fail Auto-Disable)", () => {
  test("blocks loopback, metadata, RFC1918, IPv6 local/ULA, and own URLs", async () => {
    const blockedUrls = [
      "https://127.0.0.1/hook",
      "https://169.254.169.254/latest/meta-data",
      "https://10.0.0.1/internal",
      "https://172.16.0.5/internal",
      "https://192.168.1.10/internal",
      "https://[::1]/hook",
      "https://[fc00::1]/hook",
      "https://[fe80::1]/hook",
      "https://[::ffff:127.0.0.1]/hook",
      "https://cloud.example.com/v1/sync/push", // isOwnUrl
      "https://localhost/hook",
    ];
    for (const u of blockedUrls) {
      await expect(
        assertSafeWebhookUrl(u, { publicUrl: "https://cloud.example.com" }),
      ).rejects.toThrow(WebhookSsrfError);
    }

    // DNS rebinding / hostname resolving to RFC1918 must also be blocked
    await expect(
      assertSafeWebhookUrl("https://evil.example.net/hook", {
        dnsLookup: async () => [{ address: "10.0.0.42", family: 4 }],
      }),
    ).rejects.toThrow(WebhookSsrfError);

    // Public IP passes
    const ok = await assertSafeWebhookUrl("https://hooks.customer.com/events", {
      publicUrl: "https://cloud.example.com",
      dnsLookup: async () => [{ address: "93.184.216.34", family: 4 }],
    });
    expect(ok.pinnedIp).toBe("93.184.216.34");
  });

  test("signs sorted compact JSON {timestamp}.{body} and auto-disables webhook on 100th consecutive failure", async () => {
    const signed = signWebhookPayload("whsec_test", 1735473600, { z: 1, a: "ok" });
    expect(signed.body).toBe('{"a":"ok","z":1}');
    expect(verifyWebhookSignature("whsec_test", signed.timestamp, signed.body, signed.signature)).toBe(true);
    expect(verifyWebhookSignature("whsec_wrong", signed.timestamp, signed.body, signed.signature)).toBe(false);

    const { db, vault } = await createTestHarness();
    await registerWebhook(
      db,
      vault,
      { id: "wh_1", socialSetId: "ss_1", url: "https://hooks.customer.com/cb", secret: "whsec_test" },
      { dnsLookup: async () => [{ address: "93.184.216.34", family: 4 }] },
    );
    // Simulate 99 prior consecutive failures
    await db.execute(`UPDATE webhooks SET consecutive_failures = 99 WHERE id = 'wh_1'`);
    const hookRow = await db.queryOne<any>(`SELECT * FROM webhooks WHERE id = 'wh_1'`);
    const res = await deliverWebhookOnce(db, vault, hookRow!, "draft.published", { post_id: "p1" }, {
      dnsLookup: async () => [{ address: "93.184.216.34", family: 4 }],
      fetchFn: (async () => new Response("down", { status: 500 })) as typeof fetch,
    });
    expect(res.delivered).toBe(false);
    expect(res.disabled).toBe(true);

    const updated = await db.queryOne<{ enabled: number; consecutive_failures: number }>(
      `SELECT enabled, consecutive_failures FROM webhooks WHERE id = 'wh_1'`,
    );
    expect(updated?.enabled).toBe(0);
    expect(updated?.consecutive_failures).toBe(100);
    await db.close();
  });
});

describe("Local <-> Cloud Sync (HMAC Auth, Replay Guard, 409 ALREADY_DISPATCHED & conflict_copy)", () => {
  test("verifies HMAC signature, blocks replay nonce, returns 409 ALREADY_DISPATCHED, and creates conflict_copy stripping seal", async () => {
    const now = new Date("2026-12-29T12:00:00.000Z");
    const { db, vault, app } = await createTestHarness({ now: () => now });
    await registerStudioDevice(db, vault, {
      deviceId: "mac-studio-1",
      socialSetId: "ss_1",
      label: "Mac Studio",
      hmacSecret: "device-hmac-secret-xyz",
    });

    const pushBody = JSON.stringify({
      client_mutation_id: "mut_1",
      post: {
        id: "post_sync_1",
        title: "Launch thread",
        status: "working",
        parts: [{ platform: "x", account_id: "x:100", part_index: 0, text: "Draft v1" }],
      },
    });
    const ts = Math.floor(now.getTime() / 1000);
    const headers = signSyncRequest({
      deviceId: "mac-studio-1",
      secret: "device-hmac-secret-xyz",
      method: "POST",
      pathAndQuery: "/v1/sync/push",
      rawBody: pushBody,
      timestampSec: ts,
      nonce: "nonce-unique-1",
    });

    const r1 = await app.fetch(
      new Request("https://cloud.example.com/v1/sync/push", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: pushBody,
      }),
    );
    expect(r1.status).toBe(200);
    expect(await r1.json()).toMatchObject({ outcome: "SYNCED", cloud_id: "post_sync_1", rev: 1 });

    // Replaying exact same nonce -> 401 REPLAY_DETECTED
    const replay = await app.fetch(
      new Request("https://cloud.example.com/v1/sync/push", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: pushBody,
      }),
    );
    expect(replay.status).toBe(401);
    expect((await replay.json()).error).toBe("REPLAY_DETECTED");

    // Advance server rev to 2 with a scheduled seal, then push stale base_rev=1 -> CONFLICT_COPY
    await db.execute(
      `UPDATE posts SET rev = 2, status = 'scheduled', approval_seal = 'existing-seal' WHERE id = 'post_sync_1'`,
    );
    const conflictBody = JSON.stringify({
      client_mutation_id: "mut_2",
      base_rev: 1,
      post: {
        id: "post_sync_1",
        title: "Offline edit",
        status: "scheduled",
        approval_seal: "stale-client-seal",
        parts: [{ platform: "x", account_id: "x:100", part_index: 0, text: "Conflicting offline copy" }],
      },
    });
    const rConflict = await app.fetch(
      new Request("https://cloud.example.com/v1/sync/push", {
        method: "POST",
        headers: {
          ...signSyncRequest({
            deviceId: "mac-studio-1",
            secret: "device-hmac-secret-xyz",
            method: "POST",
            pathAndQuery: "/v1/sync/push",
            rawBody: conflictBody,
            timestampSec: ts,
            nonce: "nonce-unique-2",
          }),
          "Content-Type": "application/json",
        },
        body: conflictBody,
      }),
    );
    expect(rConflict.status).toBe(200);
    const conflictJson = await rConflict.json();
    expect(conflictJson).toMatchObject({
      outcome: "CONFLICT_COPY",
      conflict_of_id: "post_sync_1",
      status: "needs_you",
      approval_seal: null,
    });
    // Original scheduled post also stripped of seal and flipped to needs_you!
    const origAfter = await db.queryOne<{ status: string; approval_seal: string | null }>(
      `SELECT status, approval_seal FROM posts WHERE id = 'post_sync_1'`,
    );
    expect(origAfter).toEqual({ status: "needs_you", approval_seal: null });

    // Mark post as posted -> push returns 409 ALREADY_DISPATCHED
    await db.execute(`UPDATE posts SET status = 'posted' WHERE id = 'post_sync_1'`);
    await db.execute(
      `UPDATE post_parts SET published_id = 'tw_99', published_url = 'https://x.com/branda/status/tw_99' WHERE post_id = 'post_sync_1'`,
    );
    const lateEdit = JSON.stringify({
      client_mutation_id: "mut_3",
      base_rev: 2,
      post: { id: "post_sync_1", status: "working", parts: [{ platform: "x", part_index: 0, text: "Too late" }] },
    });
    const r409 = await app.fetch(
      new Request("https://cloud.example.com/v1/sync/push", {
        method: "POST",
        headers: {
          ...signSyncRequest({
            deviceId: "mac-studio-1",
            secret: "device-hmac-secret-xyz",
            method: "POST",
            pathAndQuery: "/v1/sync/push",
            rawBody: lateEdit,
            timestampSec: ts,
            nonce: "nonce-unique-3",
          }),
          "Content-Type": "application/json",
        },
        body: lateEdit,
      }),
    );
    expect(r409.status).toBe(409);
    expect(await r409.json()).toMatchObject({
      error: "ALREADY_DISPATCHED",
      published_url: "https://x.com/branda/status/tw_99",
      remote_ids: ["tw_99"],
    });

    // Pull deltas cleanly
    const pullRes = await app.fetch(
      new Request("https://cloud.example.com/v1/sync/pull?cursor=2020-01-01T00:00:00.000Z", {
        method: "GET",
        headers: signSyncRequest({
          deviceId: "mac-studio-1",
          secret: "device-hmac-secret-xyz",
          method: "GET",
          pathAndQuery: "/v1/sync/pull?cursor=2020-01-01T00:00:00.000Z",
          timestampSec: ts,
          nonce: "nonce-unique-4",
        }),
      }),
    );
    expect(pullRes.status).toBe(200);
    const pulled = await pullRes.json();
    expect(pulled.posts.length).toBeGreaterThanOrEqual(2);
    await db.close();
  });

  test("repeat identical push is idempotent (same rev, no false CONFLICT_COPY), ?cursor= and ?since= pagination both advance, and client-supplied cloud_id + v2 seal verify on first push", async () => {
    let clockMs = Date.parse("2026-12-29T12:00:00.000Z");
    const { db, vault, app } = await createTestHarness({ now: () => new Date(clockMs) });
    const deviceSecret = "device-sync-parity-" + "0".repeat(12);
    await registerStudioDevice(db, vault, {
      deviceId: "mac-studio-parity",
      socialSetId: "ss_1",
      label: "Mac Studio Parity",
      hmacSecret: deviceSecret,
    });

    let nonceSeq = 0;
    const signedPush = async (payload: Record<string, unknown>) => {
      const rawBody = JSON.stringify(payload);
      const ts = Math.floor(clockMs / 1000);
      const res = await app.fetch(
        new Request("https://cloud.example.com/v1/sync/push", {
          method: "POST",
          headers: {
            ...signSyncRequest({
              deviceId: "mac-studio-parity",
              secret: deviceSecret,
              method: "POST",
              pathAndQuery: "/v1/sync/push",
              rawBody,
              timestampSec: ts,
              nonce: `parity-push-${++nonceSeq}`,
            }),
            "Content-Type": "application/json",
          },
          body: rawBody,
        }),
      );
      return { status: res.status, json: (await res.json()) as Record<string, unknown> };
    };

    const signedPull = async (query: string = "") => {
      const pathAndQuery = `/v1/sync/pull${query}`;
      const ts = Math.floor(clockMs / 1000);
      const res = await app.fetch(
        new Request(`https://cloud.example.com${pathAndQuery}`, {
          method: "GET",
          headers: signSyncRequest({
            deviceId: "mac-studio-parity",
            secret: deviceSecret,
            method: "GET",
            pathAndQuery,
            timestampSec: ts,
            nonce: `parity-pull-${++nonceSeq}`,
          }),
        }),
      );
      return { status: res.status, json: (await res.json()) as { cursor: string; posts: Array<{ id: string }> } };
    };

    // (a) Repeat identical push stays SYNCED at rev 1 (no rev bump, no updated_at bump, no false CONFLICT_COPY)
    const draftPost = {
      id: "post_studio_idempotent_1",
      local_post_id: 101,
      title: "Idempotent Draft",
      status: "working",
      schedule_tz: "America/New_York",
      parts: [
        {
          platform: "x",
          account_id: "x:100",
          part_index: 0,
          text: "Unchanged copy",
          provider_options: { z: 1, a: 2 },
        },
      ],
    };

    const push1 = await signedPush({ client_mutation_id: "idem_1", base_rev: 1, post: draftPost });
    expect(push1.status).toBe(200);
    expect(push1.json).toEqual({
      outcome: "SYNCED",
      cloud_id: "post_studio_idempotent_1",
      rev: 1,
      status: "working",
    });
    const firstUpdatedAt = (
      await db.queryOne<{ updated_at: string }>(`SELECT updated_at FROM posts WHERE id = 'post_studio_idempotent_1'`)
    )?.updated_at;

    // Advance clock and push identical content (even with reordered provider_options keys) twice more
    clockMs += 30_000;
    const push2 = await signedPush({
      client_mutation_id: "idem_2",
      base_rev: 1,
      post: {
        ...draftPost,
        parts: [
          {
            platform: "x",
            account_id: "x:100",
            part_index: 0,
            text: "Unchanged copy",
            provider_options: { a: 2, z: 1 },
          },
        ],
      },
    });
    expect(push2.status).toBe(200);
    expect(push2.json).toEqual({
      outcome: "SYNCED",
      cloud_id: "post_studio_idempotent_1",
      rev: 1,
      status: "working",
    });

    clockMs += 30_000;
    const push3 = await signedPush({ client_mutation_id: "idem_3", base_rev: 1, post: draftPost });
    expect(push3.status).toBe(200);
    expect(push3.json).toEqual({
      outcome: "SYNCED",
      cloud_id: "post_studio_idempotent_1",
      rev: 1,
      status: "working",
    });
    const afterRepeatUpdatedAt = (
      await db.queryOne<{ updated_at: string; rev: number }>(
        `SELECT updated_at, rev FROM posts WHERE id = 'post_studio_idempotent_1'`,
      )
    );
    expect(afterRepeatUpdatedAt).toEqual({ updated_at: firstUpdatedAt!, rev: 1 });

    // An actual edit with base_rev=1 DOES increment rev to 2
    clockMs += 30_000;
    const pushEdit = await signedPush({
      client_mutation_id: "idem_4",
      base_rev: 1,
      post: {
        ...draftPost,
        parts: [{ ...draftPost.parts[0]!, text: "Edited copy v2" }],
      },
    });
    expect(pushEdit.status).toBe(200);
    expect(pushEdit.json).toEqual({
      outcome: "SYNCED",
      cloud_id: "post_studio_idempotent_1",
      rev: 2,
      status: "working",
    });

    // (b) Pull pagination advances properly for BOTH ?cursor= and legacy ?since=
    const pullAll = await signedPull("");
    expect(pullAll.status).toBe(200);
    expect(pullAll.json.posts.map((p) => p.id)).toEqual(["post_studio_idempotent_1"]);
    const cursorT1 = pullAll.json.cursor;

    const pullCursorCaughtUp = await signedPull(`?cursor=${encodeURIComponent(cursorT1)}`);
    expect(pullCursorCaughtUp.status).toBe(200);
    expect(pullCursorCaughtUp.json.posts).toEqual([]);

    const pullSinceCaughtUp = await signedPull(`?since=${encodeURIComponent(cursorT1)}`);
    expect(pullSinceCaughtUp.status).toBe(200);
    expect(pullSinceCaughtUp.json.posts).toEqual([]);

    // (c) Client-supplied cloud_id preserved on first push + v2 seal verifies identically (with global excluded & nested options)
    clockMs += 60_000;
    const clientCloudId = "post_studio_sealed_77";
    const approvedAt = "2026-12-29T12:02:00.000Z";
    const dueAt = "2026-12-30T15:00:00.000Z";
    const localSeal = computeApprovalSealV2(
      {
        post_id: clientCloudId,
        social_set_id: "ss_1",
        rev: 1,
        local_schedule_wall: "2026-12-30T10:00:00",
        schedule_tz: "America/New_York",
        due_at: dueAt,
        approved_at: approvedAt,
        approved_by: "studio:local",
        platforms: [
          {
            platform: "x",
            account_id: "x:100",
            parts: [
              {
                part_index: 0,
                text: "Sealed locally with matching cloud_id",
                delay_minutes: 0,
                ordered_media_sha256s: [],
                quote_post_url: null,
                hide_link_preview: false,
                reply_settings: "everyone",
                community_id: null,
                subscribers_only: false,
                paid_partnership: false,
                made_with_ai: false,
                linkedin_reshare_urn: null,
                provider_options: { "10": "ten", "2": "two", nested: { a: 1, b: 2 } },
              },
            ],
          },
        ],
      },
      SEAL_KEY,
    );

    const sealedPush = await signedPush({
      client_mutation_id: "sealed_1",
      base_rev: 1,
      post: {
        cloud_id: clientCloudId,
        local_post_id: 77,
        title: "Pre-sealed local post",
        status: "scheduled",
        local_schedule_wall: "2026-12-30T10:00:00",
        schedule_tz: "America/New_York",
        due_at: dueAt,
        approval_seal: localSeal,
        seal_version: 2,
        approved_by: "studio:local",
        approved_at: approvedAt,
        approved_rev: 1,
        parts: [
          {
            platform: "global",
            part_index: 0,
            text: "Global template ignored by seal v2",
          },
          {
            platform: "x",
            account_id: "x:100",
            part_index: 0,
            text: "Sealed locally with matching cloud_id",
            reply_settings: "everyone",
            provider_options: { nested: { b: 2, a: 1 }, "2": "two", "10": "ten" },
          },
        ],
      },
    });
    expect(sealedPush.status).toBe(200);
    expect(sealedPush.json).toEqual({
      outcome: "SYNCED",
      cloud_id: clientCloudId,
      rev: 1,
      status: "scheduled",
    });

    // Repeat identical push of sealed scheduled post stays idempotent at rev 1
    clockMs += 15_000;
    const sealedPushRepeat = await signedPush({
      client_mutation_id: "sealed_2",
      base_rev: 1,
      post: {
        id: clientCloudId,
        local_post_id: 77,
        title: "Pre-sealed local post",
        status: "scheduled",
        local_schedule_wall: "2026-12-30T10:00:00",
        schedule_tz: "America/New_York",
        due_at: dueAt,
        approval_seal: localSeal,
        seal_version: 2,
        approved_by: "studio:local",
        approved_at: approvedAt,
        approved_rev: 1,
        parts: [
          {
            platform: "x",
            account_id: "x:100",
            part_index: 0,
            text: "Sealed locally with matching cloud_id",
            reply_settings: "everyone",
            provider_options: { "10": "ten", "2": "two", nested: { a: 1, b: 2 } },
          },
          {
            platform: "global",
            part_index: 0,
            text: "Global template ignored by seal v2",
          },
        ],
      },
    });
    expect(sealedPushRepeat.status).toBe(200);
    expect(sealedPushRepeat.json).toEqual({
      outcome: "SYNCED",
      cloud_id: clientCloudId,
      rev: 1,
      status: "scheduled",
    });

    // Both ?cursor=T1 and ?since=T1 now return ONLY the newly added sealed post (not post_studio_idempotent_1)
    const pullCursorDelta = await signedPull(`?cursor=${encodeURIComponent(cursorT1)}`);
    expect(pullCursorDelta.status).toBe(200);
    expect(pullCursorDelta.json.posts.map((p) => p.id)).toEqual([clientCloudId]);

    const pullSinceDelta = await signedPull(`?since=${encodeURIComponent(cursorT1)}`);
    expect(pullSinceDelta.status).toBe(200);
    expect(pullSinceDelta.json.posts.map((p) => p.id)).toEqual([clientCloudId]);

    const pullSinceDone = await signedPull(`?since=${encodeURIComponent(pullSinceDelta.json.cursor)}`);
    expect(pullSinceDone.status).toBe(200);
    expect(pullSinceDone.json.posts).toEqual([]);

    await db.close();
  });
});

describe("Mobile Approval PWA (TOTP & WebAuthn Passkey Seal v2 Gate)", () => {
  test("rejects unverified approvals and stamps cryptographic approval_seal v2 on verified TOTP and WebAuthn assertions", async () => {
    const now = new Date("2026-12-29T12:00:00.000Z");
    const { db, vault, app } = await createTestHarness({ now: () => now });

    // Manifest & PWA shell
    const manifestRes = await app.fetch(new Request("https://cloud.example.com/pwa/manifest.json"));
    expect((await manifestRes.json()).display).toBe("standalone");

    // Seed two pending posts
    for (const pid of ["p_totp", "p_webauthn"]) {
      await db.execute(
        `INSERT INTO posts (id, social_set_id, title, status, schedule_tz, due_at, rev, updated_by)
         VALUES ($1, 'ss_1', 'Review Me', 'needs_you', 'America/New_York', '2026-12-29T15:00:00.000Z', 1, 'mcp')`,
        [pid],
      );
      await db.execute(
        `INSERT INTO post_parts (post_id, platform, account_id, part_index, text)
         VALUES ($1, 'x', 'x:100', 0, 'Ship it!')`,
        [pid],
      );
    }

    // 1. TOTP device
    const totpSecret = "JBSWY3DPEHPK3PXP";
    await registerPwaTotpDevice(db, vault, {
      deviceId: "iphone-totp",
      socialSetId: "ss_1",
      label: "iPhone TOTP",
      totpSecretBase32: totpSecret,
    });

    // Wrong code -> 401 and seal remains NULL
    const badTotp = await app.fetch(
      new Request("https://cloud.example.com/pwa/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ device_id: "iphone-totp", post_id: "p_totp", rev: 1, totp_code: "000000" }),
      }),
    );
    expect(badTotp.status).toBe(401);
    expect(
      (await db.queryOne<{ approval_seal: string | null }>(`SELECT approval_seal FROM posts WHERE id = 'p_totp'`))
        ?.approval_seal,
    ).toBeNull();

    // Valid TOTP -> stamps approval_seal v2 with approved_by = 'pwa:totp'
    const validCode = generateTotp(totpSecret, now.getTime());
    const okTotp = await app.fetch(
      new Request("https://cloud.example.com/pwa/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ device_id: "iphone-totp", post_id: "p_totp", rev: 1, totp_code: validCode }),
      }),
    );
    expect(okTotp.status).toBe(200);
    const totpOut = await okTotp.json();
    expect(totpOut.approved_by).toBe("pwa:totp");
    const loadedTotp = await loadSealV2InputFromDb(db, "p_totp");
    expect(verifyApprovalSealV2(totpOut.approval_seal, loadedTotp!.input!, SEAL_KEY)).toBe(true);

    // 2. WebAuthn ES256 passkey assertion
    const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    await registerPwaWebAuthnDevice(db, vault, {
      deviceId: "iphone-passkey",
      socialSetId: "ss_1",
      label: "iPhone Face ID",
      credential: {
        public_key_pem: publicKey.export({ type: "spki", format: "pem" }).toString(),
        rp_id: "cloud.example.com",
        expected_origin: "https://cloud.example.com",
        sign_count: 1,
        alg: "ES256",
      },
    });

    const chRes = await app.fetch(
      new Request("https://cloud.example.com/pwa/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ device_id: "iphone-passkey", post_id: "p_webauthn" }),
      }),
    );
    const ch = (await chRes.json()) as { challenge_id: string; challenge: string };

    const clientDataBuf = Buffer.from(
      JSON.stringify({
        type: "webauthn.get",
        challenge: ch.challenge,
        origin: "https://cloud.example.com",
      }),
      "utf8",
    );
    const rpIdHash = createHash("sha256").update("cloud.example.com").digest();
    const authData = Buffer.alloc(37);
    rpIdHash.copy(authData, 0);
    authData[32] = 0x05; // UP (0x01) + UV (0x04)
    authData.writeUInt32BE(2, 33); // signCount = 2 > 1
    const sig = sign(
      "sha256",
      Buffer.concat([authData, createHash("sha256").update(clientDataBuf).digest()]),
      privateKey,
    );

    const okPasskey = await app.fetch(
      new Request("https://cloud.example.com/pwa/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          device_id: "iphone-passkey",
          post_id: "p_webauthn",
          rev: 1,
          webauthn: {
            challenge_id: ch.challenge_id,
            clientDataJSON: clientDataBuf.toString("base64url"),
            authenticatorData: authData.toString("base64url"),
            signature: sig.toString("base64url"),
          },
        }),
      }),
    );
    expect(okPasskey.status).toBe(200);
    const passkeyOut = await okPasskey.json();
    expect(passkeyOut.approved_by).toBe("pwa:webauthn");
    const loadedPk = await loadSealV2InputFromDb(db, "p_webauthn");
    expect(verifyApprovalSealV2(passkeyOut.approval_seal, loadedPk!.input!, SEAL_KEY)).toBe(true);
    await db.close();
  });
});

describe("MCP Server (RFC 9728/8414/7591, <typ:comment-thread> 8 Subcodes & Approval Boundary)", () => {
  test("comment thread round-trip and ALL 8 malformed subcodes + 409 COMMENTS_MARKER_MISMATCH", () => {
    const id1 = "11111111-1111-4111-8111-111111111111";
    const id2 = "22222222-2222-4222-8222-222222222222";
    const serialized = serializeCommentThreads("Hello world from Studio", [
      { id: id1, anchor_start: 6, anchor_end: 11, selected_text: "world", anchor_detached: false, status: "unresolved" },
    ]);
    expect(serialized).toBe(`Hello <typ:comment-thread id="${id1}">world</typ:comment-thread> from Studio`);

    const parsed = parseAndValidateCommentMarkers(serialized, [
      { id: id1, anchor_start: 6, anchor_end: 11, selected_text: "world", anchor_detached: false, status: "unresolved" },
    ]);
    expect(parsed.cleanText).toBe("Hello world from Studio");
    expect(parsed.spans[0]).toEqual({ id: id1, anchor_start: 6, anchor_end: 11, selected_text: "world" });

    const expectSubcode = (input: string, subcode: string) => {
      try {
        parseAndValidateCommentMarkers(input);
        throw new Error(`Expected subcode ${subcode} but passed`);
      } catch (err) {
        expect(err).toBeInstanceOf(CommentMarkerError);
        expect((err as CommentMarkerError).subcode).toBe(subcode);
      }
    };

    // 1. unbalanced
    expectSubcode(`Hello <typ:comment-thread id="${id1}">world`, "unbalanced");
    // 2. bad_uuid
    expectSubcode(`Hello <typ:comment-thread id="not-a-uuid">world</typ:comment-thread>`, "bad_uuid");
    // 3. bad_attr
    expectSubcode(`Hello <typ:comment-thread id="${id1}" extra="1">world</typ:comment-thread>`, "bad_attr");
    // 4. bad_position
    expectSubcode(`Hello <typ:comment-thread id="${id1}" broken`, "bad_position");
    // 5. empty_span
    expectSubcode(`Hello <typ:comment-thread id="${id1}"></typ:comment-thread> world`, "empty_span");
    // 6. mid_mention (splitting @handle or LinkedIn @[Name](urn:li:person:1))
    expectSubcode(`Ping @al<typ:comment-thread id="${id1}">ice</typ:comment-thread>!`, "mid_mention");
    // 7. depth_exceeded (> 3 levels)
    const id3 = "33333333-3333-4333-8333-333333333333";
    const id4 = "44444444-4444-4444-8444-444444444444";
    expectSubcode(
      `<typ:comment-thread id="${id1}"><typ:comment-thread id="${id2}"><typ:comment-thread id="${id3}"><typ:comment-thread id="${id4}">x</typ:comment-thread></typ:comment-thread></typ:comment-thread></typ:comment-thread>`,
      "depth_exceeded",
    );
    // 8. count_exceeded (> 50 markers)
    const fiftyOne = Array.from({ length: 51 }, (_, idx) => {
      const hex = idx.toString(16).padStart(12, "0");
      return `<typ:comment-thread id="11111111-1111-4111-8111-${hex}">a</typ:comment-thread>`;
    }).join(" ");
    expectSubcode(fiftyOne, "count_exceeded");

    // 409 COMMENTS_MARKER_MISMATCH when unresolved thread dropped without forceOverwriteComments
    expect(() =>
      parseAndValidateCommentMarkers("Hello world from Studio", [
        { id: id1, anchor_start: 6, anchor_end: 11, selected_text: "world", anchor_detached: false, status: "unresolved" },
      ]),
    ).toThrow(/Missing unresolved comment thread/);

    const forced = parseAndValidateCommentMarkers(
      "Hello world from Studio",
      [{ id: id1, anchor_start: 6, anchor_end: 11, selected_text: "world", anchor_detached: false, status: "unresolved" }],
      { forceOverwriteComments: true },
    );
    expect(forced.detachedIds).toEqual([id1]);
  });

  test("RFC 9728/8414/7591 discovery, integration_schema, and strict human-approval boundary", async () => {
    const { db, app } = await createTestHarness();

    // RFC 9728
    const prRes = await app.fetch(new Request("https://cloud.example.com/.well-known/oauth-protected-resource"));
    expect(prRes.status).toBe(200);
    expect(await prRes.json()).toMatchObject({
      resource: "https://cloud.example.com/mcp",
      authorization_servers: ["https://cloud.example.com"],
    });

    // RFC 8414
    const asRes = await app.fetch(new Request("https://cloud.example.com/.well-known/oauth-authorization-server"));
    expect(asRes.status).toBe(200);
    expect((await asRes.json()).code_challenge_methods_supported).toEqual(["S256"]);

    // RFC 7591 DCR
    const dcrRes = await app.fetch(
      new Request("https://cloud.example.com/oauth2/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_name: "Codex", redirect_uris: ["http://localhost:9999/cb"] }),
      }),
    );
    expect(dcrRes.status).toBe(201);
    expect((await dcrRes.json()).client_id).toMatch(/^mcp_cli_/);

    // Unauthenticated /mcp returns 401 with RFC 9728 WWW-Authenticate header
    const unauth = await app.fetch(
      new Request("https://cloud.example.com/mcp", {
        method: "POST",
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      }),
    );
    expect(unauth.status).toBe(401);
    expect(unauth.headers.get("www-authenticate")).toContain(
      'resource_metadata="https://cloud.example.com/.well-known/oauth-protected-resource"',
    );

    // Issue token and test integration_schema + approval boundary enforcement
    app.oauthStore.issueBearerToken("tok_mcp_1", "ss_1");
    const mcpCall = async (name: string, args: Record<string, unknown> = {}) => {
      const res = await app.fetch(
        new Request("https://cloud.example.com/mcp", {
          method: "POST",
          headers: { Authorization: "Bearer tok_mcp_1", "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
        }),
      );
      return res.json();
    };

    const schemaOut = await mcpCall("integration_schema", { platform: "x" });
    expect(schemaOut.result.structuredContent.capabilities.id).toBe("x");

    // Refuses direct approve / publish tools
    const forbiddenTool = await mcpCall("posts.approve", { post_id: "p1" });
    expect(forbiddenTool.error.data.code).toBe("APPROVAL_BOUNDARY_VIOLATION");

    // Refuses minting approval_seal or status='scheduled' in posts.create
    const forbiddenStatus = await mcpCall("posts.create", {
      title: "Sneaky",
      status: "scheduled",
      approval_seal: "forged",
    });
    expect(forbiddenStatus.error.data.code).toBe("APPROVAL_BOUNDARY_VIOLATION");

    // Allows drafting + posts.request_approval -> needs_you (no seal)
    const created = await mcpCall("posts.create", {
      title: "Draft from Agent",
      parts: [{ platform: "x", part_index: 0, text: "Ready for human review" }],
    });
    const postId = created.result.structuredContent.id;
    const reqApproval = await mcpCall("posts.request_approval", { post_id: postId });
    expect(reqApproval.result.structuredContent.status).toBe("needs_you");

    const row = await db.queryOne<{ status: string; approval_seal: string | null }>(
      `SELECT status, approval_seal FROM posts WHERE id = $1`,
      [postId],
    );
    expect(row).toEqual({ status: "needs_you", approval_seal: null });
    await db.close();
  });

  test("Server /healthz drain, /v1/media/init + complete + get, and watchdog sweep work end-to-end", async () => {
    const now = new Date("2026-12-29T12:00:00.000Z");
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const pngSha = createHash("sha256").update(pngBytes).digest("hex");
    let hcPinged = false;

    const mockFetch: typeof fetch = (async (input, init) => {
      const url = String(input);
      if (url.includes("hc-ping.com")) {
        hcPinged = true;
        return new Response("OK", { status: 200 });
      }
      if (init?.method === "HEAD") {
        return new Response(null, {
          status: 200,
          headers: { "Content-Length": String(pngBytes.byteLength), "Accept-Ranges": "bytes" },
        });
      }
      return new Response(pngBytes, { status: 206 });
    }) as typeof fetch;

    const { db, vault } = await createTestHarness({ now: () => now, fetchFn: mockFetch });
    const app = createCloudApp({
      db,
      vault,
      sealKey: SEAL_KEY,
      r2Config: R2_CONFIG,
      publicUrl: "https://cloud.example.com",
      healthchecksPingUrl: "https://hc-ping.com/test-uuid",
      fetchFn: mockFetch,
      now: () => now,
    });

    await registerStudioDevice(db, vault, {
      deviceId: "studio-media-1",
      socialSetId: "ss_1",
      label: "Studio",
      hmacSecret: "media-secret",
    });

    // /healthz healthy
    const h1 = await app.fetch(new Request("https://cloud.example.com/healthz"));
    expect(h1.status).toBe(200);
    expect((await h1.json()).ok).toBe(true);

    // /v1/media/init -> /v1/media/:id/complete -> /v1/media/:id
    const ts = Math.floor(now.getTime() / 1000);
    const initBody = JSON.stringify({
      file_name: "launch.png",
      mime: "image/png",
      bytes: pngBytes.byteLength,
      sha256: pngSha,
      alt_text: "Launch chart",
    });
    const initRes = await app.fetch(
      new Request("https://cloud.example.com/v1/media/init", {
        method: "POST",
        headers: {
          ...signSyncRequest({
            deviceId: "studio-media-1",
            secret: "media-secret",
            method: "POST",
            pathAndQuery: "/v1/media/init",
            rawBody: initBody,
            timestampSec: ts,
            nonce: "m-nonce-1",
          }),
          "Content-Type": "application/json",
        },
        body: initBody,
      }),
    );
    expect(initRes.status).toBe(201);
    const initJson = (await initRes.json()) as { media_id: string; upload_url: string };
    expect(initJson.upload_url).toContain("X-Amz-SignedHeaders=host");

    const compPath = `/v1/media/${initJson.media_id}/complete`;
    const compRes = await app.fetch(
      new Request(`https://cloud.example.com${compPath}`, {
        method: "POST",
        headers: signSyncRequest({
          deviceId: "studio-media-1",
          secret: "media-secret",
          method: "POST",
          pathAndQuery: compPath,
          rawBody: "",
          timestampSec: ts,
          nonce: "m-nonce-2",
        }),
      }),
    );
    expect(compRes.status).toBe(200);
    expect((await compRes.json()).status).toBe("ready");

    const getPath = `/v1/media/${initJson.media_id}`;
    const getRes = await app.fetch(
      new Request(`https://cloud.example.com${getPath}`, {
        method: "GET",
        headers: signSyncRequest({
          deviceId: "studio-media-1",
          secret: "media-secret",
          method: "GET",
          pathAndQuery: getPath,
          timestampSec: ts,
          nonce: "m-nonce-3",
        }),
      }),
    );
    expect(getRes.status).toBe(200);
    expect((await getRes.json()).status).toBe("ready");

    // Watchdog pings Healthchecks.io and cleans expired/late rows
    const wd = await app.runWatchdog();
    expect(wd.healthcheckPinged).toBe(true);
    expect(hcPinged).toBe(true);

    // Graceful drain switches /healthz to 503
    await app.beginDrain();
    const h2 = await app.fetch(new Request("https://cloud.example.com/healthz"));
    expect(h2.status).toBe(503);
    await db.close();
  });
});
