import { describe, expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { SqliteDb } from "../src/db.ts";
import {
  computeUtcDueAt,
  Dispatcher,
  enqueuePublishJob,
} from "../src/dispatcher.ts";
import {
  AccountDisconnectedError,
  buildXAuthorizeUrl,
  generatePkcePair,
  getValidAccessToken,
  refreshRepeatInFinalize,
  runIdleKeepalive,
  X_OAUTH_SCOPES,
} from "../src/oauth.ts";
import {
  countXChars,
  ProviderRegistry,
  validatePosts,
  xProvider,
  type ProviderContract,
} from "../src/providers.ts";
import { computeApprovalSealV2, loadSealV2InputFromDb } from "../src/seal.ts";
import { TokenVault } from "../src/vault.ts";

const SEAL_KEY = "unit-test-seal-key-0123456789abcdef";

async function setupBaseDb() {
  const db = new SqliteDb(":memory:");
  await db.migrate();
  const vault = TokenVault.fromEnv({
    MKTG_VAULT_ACTIVE_VERSION: "1",
    MKTG_VAULT_KEY_V1: randomBytes(32).toString("base64"),
  });
  await db.execute(
    `INSERT INTO social_sets (id, slug, name, iana_timezone, expected_x_handle)
     VALUES ('ss_1', 'brand', 'Brand', 'America/New_York', '@brand')`,
  );
  return { db, vault };
}

async function seedXAccount(
  db: SqliteDb,
  vault: TokenVault,
  opts: {
    accountId?: string;
    handle?: string;
    accessToken?: string;
    refreshToken?: string;
    expiresAt: string;
    lastRefreshedAt?: string;
  },
) {
  const accountId = opts.accountId ?? "x:1001";
  const enc = vault.encryptJson(
    {
      access_token: opts.accessToken ?? "acc_initial",
      refresh_token: opts.refreshToken ?? "ref_initial",
    },
    { accountId, platform: "x", socialSetId: "ss_1" },
  );
  await db.execute(
    `INSERT INTO oauth_accounts (
       id, social_set_id, platform, handle, client_id, vault_key_version,
       secrets_nonce, secrets_ciphertext, scopes_json, token_expires_at,
       status, last_refreshed_at
     ) VALUES ($1, 'ss_1', 'x', $2, 'client_123', $3, $4, $5, $6, $7, 'active', $8)`,
    [
      accountId,
      opts.handle ?? "@brand",
      enc.version,
      enc.nonce,
      enc.ciphertext,
      JSON.stringify(X_OAUTH_SCOPES),
      opts.expiresAt,
      opts.lastRefreshedAt ?? "2026-12-29T00:00:00.000Z",
    ],
  );
}

async function seedSealedPost(
  db: SqliteDb,
  params: {
    postId: string;
    dueAt: string;
    parts: Array<{ part_index: number; text: string; delay_minutes?: number; media_ids?: string[] }>;
    accountId?: string;
    platform?: string;
  },
) {
  const approvedAt = "2026-12-29T10:00:00.000Z";
  const approvedBy = "pwa:webauthn";
  await db.execute(
    `INSERT INTO posts (
       id, social_set_id, title, status, schedule_tz, due_at, rev,
       approved_by, approved_at, approved_rev, updated_by
     ) VALUES ($1, 'ss_1', 'Test Post', 'scheduled', 'America/New_York', $2, 1, $3, $4, 1, 'studio')`,
    [params.postId, params.dueAt, approvedBy, approvedAt],
  );
  for (const p of params.parts) {
    await db.execute(
      `INSERT INTO post_parts (
         post_id, platform, account_id, part_index, text, delay_minutes, media_json
       ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        params.postId,
        params.platform ?? "x",
        params.accountId ?? "x:1001",
        p.part_index,
        p.text,
        p.delay_minutes ?? 0,
        JSON.stringify(p.media_ids ?? []),
      ],
    );
  }
  const loaded = await loadSealV2InputFromDb(db, params.postId);
  const seal = computeApprovalSealV2(loaded!.input!, SEAL_KEY);
  await db.execute(`UPDATE posts SET approval_seal = $1, seal_version = 2 WHERE id = $2`, [
    seal,
    params.postId,
  ]);
  return seal;
}

describe("OAuth 2.0 PKCE, Refresh Concurrency Lock & 3x Race Guard", () => {
  test("PKCE authorize URL includes media.write scope and S256 challenge", () => {
    const pkce = generatePkcePair();
    const url = new URL(
      buildXAuthorizeUrl({
        clientId: "cid_1",
        redirectUri: "https://cloud.example.com/oauth/x/callback",
        state: "st_1",
        codeChallenge: pkce.codeChallenge,
      }),
    );
    expect(url.searchParams.get("scope")).toBe(
      "tweet.read tweet.write users.read media.write offline.access",
    );
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
  });

  test("proactive refresh at expiry - 600s under lock + double-check sends only 1 refresh HTTP call for concurrent callers", async () => {
    const { db, vault } = await setupBaseDb();
    const now = new Date("2026-12-29T12:00:00.000Z");
    // Expires in 5 minutes (< 600s SPARE_MS)
    await seedXAccount(db, vault, { expiresAt: "2026-12-29T12:05:00.000Z" });

    let refreshCalls = 0;
    const mockFetch: typeof fetch = (async () => {
      refreshCalls++;
      await new Promise((r) => setTimeout(r, 20));
      return new Response(
        JSON.stringify({
          access_token: "acc_rotated_1",
          refresh_token: "ref_rotated_1",
          expires_in: 7200,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const [a, b, c] = await Promise.all([
      getValidAccessToken(db, vault, "x:1001", { fetchFn: mockFetch, now: () => now }),
      getValidAccessToken(db, vault, "x:1001", { fetchFn: mockFetch, now: () => now }),
      getValidAccessToken(db, vault, "x:1001", { fetchFn: mockFetch, now: () => now }),
    ]);

    expect(refreshCalls).toBe(1);
    expect(a.accessToken).toBe("acc_rotated_1");
    expect(b.accessToken).toBe("acc_rotated_1");
    expect(c.accessToken).toBe("acc_rotated_1");
    expect([a.refreshed, b.refreshed, c.refreshed].filter(Boolean).length).toBe(1);
    await db.close();
  });

  test("3x DB re-read backoff race guard (300/900/2100ms) recovers out-of-band rotation and marks needs_reconnect if genuinely revoked", async () => {
    const { db, vault } = await setupBaseDb();
    const now = new Date("2026-12-29T12:00:00.000Z");
    await seedXAccount(db, vault, { expiresAt: "2026-12-29T12:02:00.000Z" });

    const observedDelays: number[] = [];
    const raceFetch: typeof fetch = (async () =>
      new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 })) as typeof fetch;

    // Simulate another process updating DB on sleep #2 (900ms)
    const result = await getValidAccessToken(db, vault, "x:1001", {
      fetchFn: raceFetch,
      now: () => now,
      sleep: async (ms) => {
        observedDelays.push(ms);
        if (observedDelays.length === 2) {
          const enc = vault.encryptJson(
            { access_token: "acc_out_of_band", refresh_token: "ref_out_of_band" },
            { accountId: "x:1001", platform: "x", socialSetId: "ss_1" },
          );
          await db.execute(
            `UPDATE oauth_accounts
             SET secrets_nonce = $1, secrets_ciphertext = $2,
                 token_expires_at = '2026-12-29T14:00:00.000Z',
                 last_refreshed_at = '2026-12-29T12:00:01.000Z'
             WHERE id = 'x:1001'`,
            [enc.nonce, enc.ciphertext],
          );
        }
      },
    });

    expect(observedDelays).toEqual([300, 900]);
    expect(result.recoveredFromRace).toBe(true);
    expect(result.accessToken).toBe("acc_out_of_band");

    // Genuine invalid_grant (no out-of-band update) runs all 3 backoffs then marks needs_reconnect
    await seedXAccount(db, vault, {
      accountId: "x:revoked",
      handle: "@revoked",
      expiresAt: "2026-12-29T12:01:00.000Z",
    });
    const fullDelays: number[] = [];
    await expect(
      getValidAccessToken(db, vault, "x:revoked", {
        fetchFn: raceFetch,
        now: () => now,
        sleep: async (ms) => {
          fullDelays.push(ms);
        },
      }),
    ).rejects.toThrow(AccountDisconnectedError);
    expect(fullDelays).toEqual([300, 900, 2100]);
    const row = await db.queryOne<{ status: string }>(
      `SELECT status FROM oauth_accounts WHERE id = 'x:revoked'`,
    );
    expect(row?.status).toBe("needs_reconnect");
    await db.close();
  });

  test("refreshRepeatInFinalize rotates on AuthRefreshNeeded and 60-day idle keepalive refreshes dormant accounts", async () => {
    const { db, vault } = await setupBaseDb();
    const now = new Date("2026-12-29T12:00:00.000Z");
    await seedXAccount(db, vault, {
      expiresAt: "2026-12-29T14:00:00.000Z",
      lastRefreshedAt: "2026-10-01T00:00:00.000Z", // >60d idle
    });

    const mockFetch: typeof fetch = (async () =>
      new Response(
        JSON.stringify({ access_token: "acc_fresh_2", refresh_token: "ref_fresh_2", expires_in: 7200 }),
        { status: 200 },
      )) as typeof fetch;

    let attempts = 0;
    const fin = await refreshRepeatInFinalize(
      db,
      vault,
      "x:1001",
      async (tok) => {
        attempts++;
        if (attempts === 1) return { kind: "AuthRefreshNeeded" };
        return { kind: "Published", tokenUsed: tok.accessToken };
      },
      { fetchFn: mockFetch, now: () => now },
    );
    expect(fin.repeatedAfterRefresh).toBe(true);
    expect(fin.result).toEqual({ kind: "Published", tokenUsed: "acc_fresh_2" });

    // Seed another idle account for keepalive check
    await seedXAccount(db, vault, {
      accountId: "x:idle",
      handle: "@idle",
      expiresAt: "2026-12-29T14:00:00.000Z",
      lastRefreshedAt: "2026-09-01T00:00:00.000Z",
    });
    const ka = await runIdleKeepalive(db, vault, { fetchFn: mockFetch, now: () => now });
    expect(ka.refreshed).toEqual(["x:idle"]);
    await db.close();
  });
});

describe("Tier 1 Provider Registry, Validation & Lossless X Media", () => {
  test("exposes all 10 Tier 1 providers, dynamic integration_schema, and authoritative validatePosts()", () => {
    const reg = new ProviderRegistry();
    expect(reg.list().map((c) => c.id).sort()).toEqual([
      "bluesky",
      "devto",
      "discord",
      "hashnode",
      "linkedin",
      "mastodon",
      "slack",
      "telegram",
      "wordpress",
      "x",
    ]);

    const xSchema = reg.getIntegrationSchema("x");
    expect(xSchema?.capabilities.supports_take_down).toBe(true);
    expect(xSchema?.capabilities.supports_idempotency_key).toBe(true);

    // X weighted char counting: URL counts as 23, emoji counts as 2
    expect(countXChars("Hi https://example.com/very/long/path/here 🚀")).toBe(3 + 23 + 1 + 2);

    const invalid = validatePosts(reg, [
      {
        platform: "x",
        parts: [
          {
            part_index: 0,
            text: "a".repeat(281),
            delay_minutes: 0,
            media_ids: [],
            provider_options: {},
          },
        ],
      },
      {
        platform: "devto",
        parts: [{ part_index: 0, text: "body", delay_minutes: 0, media_ids: [], provider_options: {} }],
      },
    ]);
    expect(invalid.valid).toBe(false);
    expect(invalid.errors.some((e) => e.platform === "x" && e.code === "TEXT_TOO_LONG")).toBe(true);
    expect(invalid.errors.some((e) => e.platform === "devto" && e.code === "MISSING_TITLE")).toBe(true);
  });

  test("X uploads lossless PNG + /2/media/metadata alt text + SHA-256 Idempotency-Key", async () => {
    const calls: Array<{ url: string; method: string; body: string; headers: Headers }> = [];
    const mockFetch: typeof fetch = (async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const body = typeof init?.body === "string" ? init.body : "";
      calls.push({ url, method, body, headers: new Headers(init?.headers) });
      if (url.endsWith("/2/media/upload")) {
        return new Response(JSON.stringify({ data: { id: "media_999" } }), { status: 200 });
      }
      if (url.endsWith("/2/media/metadata")) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (url.endsWith("/2/tweets")) {
        return new Response(JSON.stringify({ data: { id: "tw_555" } }), { status: 201 });
      }
      return new Response("{}", { status: 200 });
    }) as typeof fetch;

    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    const ctx = {
      account: { accountId: "x:1", platform: "x", handle: "@brand", accessToken: "tok" },
      fetchFn: mockFetch,
    };

    const prep = await xProvider.prepare_media(
      ctx,
      {
        id: "m1",
        public_url: "https://media.example.com/a.png",
        mime: "image/png",
        bytes: pngBytes.byteLength,
        sha256: "abc",
        alt_text: "Lossless diagram",
      },
      async function* () {
        yield { chunk: pngBytes, index: 0, start: 0, end: pngBytes.byteLength - 1, totalBytes: pngBytes.byteLength };
      },
    );

    expect(prep).toMatchObject({ kind: "Ready", remote_media_id: "media_999" });
    const uploadBody = JSON.parse(calls[0]!.body);
    expect(uploadBody.media_type).toBe("image/png"); // Lossless PNG preserved (never converted to GIF!)
    expect(calls[1]!.url).toContain("/2/media/metadata");
    expect(JSON.parse(calls[1]!.body)).toEqual({
      id: "media_999",
      alt_text: { text: "Lossless diagram" },
    });

    const pub = await xProvider.publish_part(
      ctx,
      { part_index: 0, text: "Hello lossless", delay_minutes: 0, media_ids: ["m1"], provider_options: {} },
      null,
      ["media_999"],
      "job:key:1",
    );
    expect(pub).toEqual({
      kind: "Published",
      remote_id: "tw_555",
      url: "https://x.com/brand/status/tw_555",
    });
    expect(calls[2]!.headers.get("idempotency-key")).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("Dispatcher Anti-Duplicate, Rollback, PublishedWithError, LATE_AFTER & DST", () => {
  test("DST-safe computeUtcDueAt handles spring-forward gap and fall-back ambiguity", () => {
    // America/New_York spring forward: 2026-03-08 02:00 jumps to 03:00 EDT (UTC-4)
    expect(computeUtcDueAt("2026-03-08T02:30:00", "America/New_York")).toBe(
      "2026-03-08T07:00:00.000Z",
    );
    // America/New_York fall back: 2026-11-01 01:30 occurs twice -> picks FIRST occurrence (EDT = UTC-4 -> 05:30Z)
    expect(computeUtcDueAt("2026-11-01T01:30:00", "America/New_York")).toBe(
      "2026-11-01T05:30:00.000Z",
    );
  });

  test("maximum_attempts = 1: crash after arm flips post and job to unclear with zero retry; stale-lease reaper separates pre-arm vs post-arm", async () => {
    const { db, vault } = await setupBaseDb();
    const now = new Date("2026-12-29T12:00:00.000Z");
    await seedXAccount(db, vault, { expiresAt: "2026-12-29T14:00:00.000Z" });
    await seedSealedPost(db, {
      postId: "post_crash",
      dueAt: "2026-12-29T11:55:00.000Z",
      parts: [{ part_index: 0, text: "Irreversible tweet" }],
    });
    await enqueuePublishJob(db, {
      postId: "post_crash",
      socialSetId: "ss_1",
      accountId: "x:1001",
      platform: "x",
      rev: 1,
      runAtIso: "2026-12-29T11:55:00.000Z",
    });

    let publishCalls = 0;
    const crashingFetch: typeof fetch = (async () => {
      publishCalls++;
      throw new Error("ECONNRESET mid-response");
    }) as typeof fetch;

    const dispatcher = new Dispatcher({
      db,
      vault,
      sealKey: SEAL_KEY,
      fetchFn: crashingFetch,
      now: () => now,
    });

    const out = await dispatcher.runOnce("w1");
    expect(out?.status).toBe("unclear");
    expect(publishCalls).toBe(1);

    // Next tick MUST NOT retry an unclear job
    const second = await dispatcher.runOnce("w1");
    expect(second).toBeNull();
    expect(publishCalls).toBe(1);

    const post = await db.queryOne<{ status: string; may_be_out: number }>(
      `SELECT status, may_be_out FROM posts WHERE id = 'post_crash'`,
    );
    expect(post?.status).toBe("unclear");
    expect(post?.may_be_out).toBe(1);

    // Test stale lease reaper: pre-arm requeued, post-arm flipped to unclear
    await db.execute(
      `INSERT INTO dispatch_jobs (job_kind, social_set_id, post_id, idempotency_key, dispatch_phase, run_at, leased_by, lease_until)
       VALUES ('publish_post', 'ss_1', 'post_crash', 'stale_pre', 'queued', '2026-12-29T11:00:00.000Z', 'dead-w', '2026-12-29T11:50:00.000Z')`,
    );
    await db.execute(
      `INSERT INTO dispatch_jobs (job_kind, social_set_id, post_id, idempotency_key, dispatch_phase, run_at, leased_by, lease_until)
       VALUES ('publish_post', 'ss_1', 'post_crash', 'stale_post', 'confirmed', '2026-12-29T11:00:00.000Z', 'dead-w', '2026-12-29T11:50:00.000Z')`,
    );
    const reaped = await dispatcher.reapStaleLeases();
    expect(reaped).toEqual({ requeued: 1, markedUnclear: 1 });
    await db.close();
  });

  test("mid-thread card 2 failure triggers reverse-order take_down rollback of cards 1 and 0", async () => {
    const { db, vault } = await setupBaseDb();
    const now = new Date("2026-12-29T12:00:00.000Z");
    await seedXAccount(db, vault, { expiresAt: "2026-12-29T14:00:00.000Z" });
    await seedSealedPost(db, {
      postId: "post_thread",
      dueAt: "2026-12-29T11:59:00.000Z",
      parts: [
        { part_index: 0, text: "Card 0" },
        { part_index: 1, text: "Card 1" },
        { part_index: 2, text: "Card 2 fails" },
      ],
    });
    await enqueuePublishJob(db, {
      postId: "post_thread",
      socialSetId: "ss_1",
      accountId: "x:1001",
      platform: "x",
      rev: 1,
      runAtIso: "2026-12-29T11:59:00.000Z",
    });

    let tweetCount = 0;
    const deletedOrder: string[] = [];
    const threadFetch: typeof fetch = (async (input, init) => {
      const url = String(input);
      if (init?.method === "POST" && url.endsWith("/2/tweets")) {
        tweetCount++;
        if (tweetCount <= 2) {
          return new Response(JSON.stringify({ data: { id: `tw_${tweetCount}` } }), { status: 201 });
        }
        return new Response(JSON.stringify({ detail: "Duplicate content rejected" }), { status: 403 });
      }
      if (init?.method === "DELETE" && url.includes("/2/tweets/")) {
        deletedOrder.push(url.split("/").pop()!);
        return new Response(JSON.stringify({ data: { deleted: true } }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    }) as typeof fetch;

    const dispatcher = new Dispatcher({
      db,
      vault,
      sealKey: SEAL_KEY,
      fetchFn: threadFetch,
      now: () => now,
      atomicRollback: true,
    });
    const out = await dispatcher.runOnce("w1");
    expect(out?.status).toBe("rolled_back");
    // Reverse order: card 1 (tw_2) deleted BEFORE card 0 (tw_1)
    expect(deletedOrder).toEqual(["tw_2", "tw_1"]);

    const parts = await db.query<{ part_index: number; part_state: string }>(
      `SELECT part_index, part_state FROM post_parts WHERE post_id = 'post_thread' ORDER BY part_index ASC`,
    );
    expect(parts).toEqual([
      { part_index: 0, part_state: "rolled_back" },
      { part_index: 1, part_state: "rolled_back" },
      { part_index: 2, part_state: "failed" },
    ]);
    await db.close();
  });

  test("PublishedWithError preserves live published URL and LATE_AFTER (>3h) parks post in late", async () => {
    const { db, vault } = await setupBaseDb();
    const now = new Date("2026-12-29T12:00:00.000Z");
    await seedXAccount(db, vault, { expiresAt: "2026-12-29T14:00:00.000Z" });

    // 1. PublishedWithError
    await seedSealedPost(db, {
      postId: "post_partial",
      dueAt: "2026-12-29T11:55:00.000Z",
      parts: [{ part_index: 0, text: "Live with secondary warning" }],
    });
    await enqueuePublishJob(db, {
      postId: "post_partial",
      socialSetId: "ss_1",
      accountId: "x:1001",
      platform: "x",
      rev: 1,
      runAtIso: "2026-12-29T11:55:00.000Z",
    });

    const partialProvider: ProviderContract = {
      ...xProvider,
      async publish_part() {
        return {
          kind: "PublishedWithError",
          remote_id: "tw_live_77",
          url: "https://x.com/brand/status/tw_live_77",
          warning: "Optional cover thumbnail update failed",
        };
      },
    };
    const reg = new ProviderRegistry([partialProvider]);
    const dispatcher = new Dispatcher({
      db,
      vault,
      sealKey: SEAL_KEY,
      providers: reg,
      now: () => now,
    });
    const out1 = await dispatcher.runOnce("w1");
    expect(out1?.status).toBe("published_with_error");
    const partRow = await db.queryOne<{ part_state: string; published_url: string; error_detail: string }>(
      `SELECT part_state, published_url, error_detail FROM post_parts WHERE post_id = 'post_partial'`,
    );
    expect(partRow).toEqual({
      part_state: "published_with_error",
      published_url: "https://x.com/brand/status/tw_live_77",
      error_detail: "Optional cover thumbnail update failed",
    });

    // 2. LATE_AFTER (>3h = 10800s overdue) parks post in 'late'
    await seedSealedPost(db, {
      postId: "post_late",
      dueAt: "2026-12-29T08:00:00.000Z", // 4 hours overdue!
      parts: [{ part_index: 0, text: "Should not fire at 3 AM" }],
    });
    await enqueuePublishJob(db, {
      postId: "post_late",
      socialSetId: "ss_1",
      accountId: "x:1001",
      platform: "x",
      rev: 1,
      runAtIso: "2026-12-29T08:00:00.000Z",
    });

    const out2 = await dispatcher.runOnce("w1");
    expect(out2?.status).toBe("late");
    const latePost = await db.queryOne<{ status: string }>(`SELECT status FROM posts WHERE id = 'post_late'`);
    expect(latePost?.status).toBe("late");

    // 3. Drain stops claiming new leases
    await dispatcher.beginDrain();
    expect(dispatcher.draining).toBe(true);
    expect(await dispatcher.runOnce("w1")).toBeNull();
    await db.close();
  });

  test("2-phase async video media polling caches platform_media_id before arming publish", async () => {
    const { db, vault } = await setupBaseDb();
    let currentTime = new Date("2026-12-29T12:00:00.000Z");
    await seedXAccount(db, vault, { expiresAt: "2026-12-29T14:00:00.000Z" });

    await db.execute(
      `INSERT INTO media_assets (
         id, social_set_id, r2_key, public_url, mime, bytes, sha256, status, expires_at
       ) VALUES ('vid_1', 'ss_1', 'staging/v.mp4', 'https://media.example.com/v.mp4', 'video/mp4', 1024, 'sha1', 'ready', '2026-12-30T00:00:00.000Z')`,
    );
    await seedSealedPost(db, {
      postId: "post_vid",
      dueAt: "2026-12-29T11:59:00.000Z",
      parts: [{ part_index: 0, text: "Video launch", media_ids: ["vid_1"] }],
    });
    await enqueuePublishJob(db, {
      postId: "post_vid",
      socialSetId: "ss_1",
      accountId: "x:1001",
      platform: "x",
      rev: 1,
      runAtIso: "2026-12-29T11:59:00.000Z",
    });

    let statusChecks = 0;
    const videoProvider: ProviderContract = {
      ...xProvider,
      async prepare_media() {
        return { kind: "Pending", pending_token: "x_vid_88", check_after_secs: 20 };
      },
      async check_media_status() {
        statusChecks++;
        if (statusChecks === 1) return { kind: "Pending", check_after_secs: 20 };
        return { kind: "Ready", remote_media_id: "x_vid_88", expires_at: "2026-12-30T12:00:00.000Z" };
      },
      async publish_part(_ctx, _part, _prev, remoteMediaIds) {
        expect(remoteMediaIds).toEqual(["x_vid_88"]);
        return { kind: "Published", remote_id: "tw_vid_1", url: "https://x.com/brand/status/tw_vid_1" };
      },
    };

    const dispatcher = new Dispatcher({
      db,
      vault,
      sealKey: SEAL_KEY,
      providers: new ProviderRegistry([videoProvider]),
      now: () => currentTime,
    });

    // Tick 1: prepare_media -> pending_media
    expect((await dispatcher.runOnce("w1"))?.status).toBe("pending_media");
    // Advance 25s -> Tick 2: check_media_status -> still pending
    currentTime = new Date(currentTime.getTime() + 25_000);
    expect((await dispatcher.runOnce("w1"))?.status).toBe("pending_media");
    // Advance 25s -> Tick 3: check_media_status -> Ready -> publishes cleanly!
    currentTime = new Date(currentTime.getTime() + 25_000);
    expect((await dispatcher.runOnce("w1"))?.status).toBe("posted");
    expect(statusChecks).toBe(2);
    await db.close();
  });
});
