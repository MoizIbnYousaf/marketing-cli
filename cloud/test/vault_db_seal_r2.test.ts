import { describe, expect, test } from "bun:test";
import { createHash, randomBytes } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { PostgresDb, SqliteDb, type PgPoolLike } from "../src/db.ts";
import {
  MediaValidationError,
  presignR2PutUrl,
  sniffMagicBytes,
  streamR2Chunks,
  verifyR2Object,
} from "../src/r2.ts";
import {
  computeApprovalSealV2,
  loadSealV2InputFromDb,
  sealV2Payload,
  verifyApprovalSealV2,
  type SealV2Input,
} from "../src/seal.ts";
import {
  buildVaultAad,
  TokenVault,
  VaultConfigurationError,
  VaultDecryptionError,
} from "../src/vault.ts";

const CLOUD_ROOT = resolve(import.meta.dir, "..");
const KEY_V1 = randomBytes(32).toString("base64");
const KEY_V2 = randomBytes(32).toString("base64");

function makeVault(activeVersion: number = 1, includeV2: boolean = false): TokenVault {
  const env: Record<string, string> = {
    MKTG_VAULT_ACTIVE_VERSION: String(activeVersion),
    MKTG_VAULT_KEY_V1: KEY_V1,
  };
  if (includeV2) env.MKTG_VAULT_KEY_V2 = KEY_V2;
  return TokenVault.fromEnv(env);
}

describe("Vault (AES-256-GCM)", () => {
  test("fails closed when master key is missing or wrong length", () => {
    expect(() => TokenVault.fromEnv({})).toThrow(VaultConfigurationError);
    expect(() =>
      TokenVault.fromEnv({ MKTG_VAULT_ACTIVE_VERSION: "1", MKTG_VAULT_KEY_V1: "too-short" }),
    ).toThrow(VaultConfigurationError);
    expect(() =>
      TokenVault.fromEnv({ MKTG_VAULT_ACTIVE_VERSION: "2", MKTG_VAULT_KEY_V1: KEY_V1 }),
    ).toThrow(VaultConfigurationError);
  });

  test("round-trips secrets with fresh 96-bit nonces and exact AAD format", () => {
    const vault = makeVault(1);
    const ctx = { accountId: "x:12345", platform: "x", socialSetId: "ss_brand1" };
    expect(buildVaultAad(1, ctx)).toBe("mktg-vault:v1|x:12345|x|ss_brand1");

    const secret = { access_token: "acc-1", refresh_token: "ref-1", client_secret: "sec-1" };
    const enc1 = vault.encryptJson(secret, ctx);
    const enc2 = vault.encryptJson(secret, ctx);

    expect(enc1.nonce.byteLength).toBe(12);
    expect(Buffer.from(enc1.nonce).equals(Buffer.from(enc2.nonce))).toBe(false);
    expect(vault.decryptJson(enc1, ctx)).toEqual(secret);
  });

  test("rejects AAD tamper and ciphertext tamper", () => {
    const vault = makeVault(1);
    const ctx = { accountId: "x:12345", platform: "x", socialSetId: "ss_brand1" };
    const enc = vault.encryptJson({ access_token: "tok" }, ctx);

    expect(() =>
      vault.decryptJson(enc, { ...ctx, socialSetId: "ss_other" }),
    ).toThrow(VaultDecryptionError);
    expect(() =>
      vault.decryptJson(enc, { ...ctx, accountId: "x:99999" }),
    ).toThrow(VaultDecryptionError);

    const flipped = new Uint8Array(enc.ciphertext);
    flipped[0] = flipped[0]! ^ 0xff;
    expect(() => vault.decryptJson({ ...enc, ciphertext: flipped }, ctx)).toThrow(
      VaultDecryptionError,
    );
  });

  test("rotates key versions in memory and across DB tables", async () => {
    const v1 = makeVault(1);
    const v2 = makeVault(2, true);
    const ctx = { accountId: "x:100", platform: "x", socialSetId: "ss_1" };
    const enc1 = v1.encryptJson({ access_token: "secret-abc" }, ctx);
    const rotated = v2.rotate(enc1, ctx, 2);

    expect(rotated.version).toBe(2);
    expect(v2.decryptJson(rotated, ctx)).toEqual({ access_token: "secret-abc" });
    expect(() => v1.decryptJson(rotated, ctx)).toThrow(VaultDecryptionError);

    const db = new SqliteDb(":memory:");
    await db.migrate();
    await db.execute(`INSERT INTO social_sets (id, slug, name) VALUES ('ss_1', 'brand', 'Brand')`);
    await db.execute(
      `INSERT INTO oauth_accounts (id, social_set_id, platform, handle, vault_key_version, secrets_nonce, secrets_ciphertext)
       VALUES ('x:100', 'ss_1', 'x', '@brand', $1, $2, $3)`,
      [enc1.version, enc1.nonce, enc1.ciphertext],
    );
    const counts = await v2.rotateDatabaseRows(db, 2);
    expect(counts.oauthAccounts).toBe(1);
    const row = await db.queryOne<{ vault_key_version: number; secrets_nonce: Uint8Array; secrets_ciphertext: Uint8Array }>(
      `SELECT vault_key_version, secrets_nonce, secrets_ciphertext FROM oauth_accounts WHERE id = 'x:100'`,
    );
    expect(row?.vault_key_version).toBe(2);
    expect(
      v2.decryptJson(
        { version: row!.vault_key_version, nonce: new Uint8Array(row!.secrets_nonce), ciphertext: new Uint8Array(row!.secrets_ciphertext) },
        ctx,
      ),
    ).toEqual({ access_token: "secret-abc" });
    await db.close();
  });
});

describe("Database Migrations (SQLite WAL + PostgreSQL 16)", () => {
  test("SQLite 001_mktg_cloud_sqlite.sql migrates all 20 tables cleanly with PRAGMA foreign_key_check = 0", async () => {
    const db = new SqliteDb(":memory:");
    const applied1 = await db.migrate();
    expect(applied1).toEqual(["001_mktg_cloud_sqlite"]);

    // Idempotent second run
    const applied2 = await db.migrate();
    expect(applied2).toEqual([]);

    const tables = await db.query<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`,
    );
    const names = tables.map((t) => t.name).filter((n) => n !== "schema_migrations");
    expect(names.length).toBe(20);
    expect(names).toEqual([
      "automation_opt_outs",
      "comment_messages",
      "comment_threads",
      "dispatch_jobs",
      "follower_snapshots",
      "media_assets",
      "oauth_accounts",
      "post_engagements",
      "post_parts",
      "post_results",
      "post_tags",
      "posts",
      "queue_schedule_rules",
      "social_set_accounts",
      "social_sets",
      "sync_devices",
      "tags",
      "webhook_deliveries",
      "webhooks",
      "x_articles",
    ]);

    const fkCheck = db.raw.query("PRAGMA foreign_key_check").all();
    expect(fkCheck).toEqual([]);
    await db.close();
  });

  test("Postgres 001_mktg_cloud.sql has exact 20 tables and PostgresDb uses FOR UPDATE SKIP LOCKED & pg_advisory_xact_lock", async () => {
    const pgSql = readFileSync(join(CLOUD_ROOT, "migrations/001_mktg_cloud.sql"), "utf8");
    const pgTables = [...pgSql.matchAll(/CREATE TABLE\s+([a-z_]+)\s*\(/g)].map((m) => m[1]!).sort();
    expect(pgTables.length).toBe(20);
    expect(pgSql).toContain("TIMESTAMPTZ");
    expect(pgSql).toContain("BYTEA");
    expect(pgSql).toContain("JSONB");
    expect(pgSql).toContain("BIGSERIAL");

    const executedSql: string[] = [];
    const mockPool: PgPoolLike = {
      async query<T>(text: string) {
        executedSql.push(text);
        return { rows: [] as T[], rowCount: 0 };
      },
      async connect() {
        return {
          async query<T>(text: string) {
            executedSql.push(text);
            return { rows: [] as T[], rowCount: 0 };
          },
          release() {},
        };
      },
    };
    const pgDb = new PostgresDb(mockPool);
    await pgDb.migrate();
    await pgDb.withAccountLock("x:123", async () => "locked");
    await pgDb.claimNextDispatchJob("worker-1", 180, new Date().toISOString());

    expect(executedSql.some((s) => s.includes("pg_advisory_xact_lock(hashtext($1))"))).toBe(true);
    expect(executedSql.some((s) => s.includes("FOR UPDATE SKIP LOCKED"))).toBe(true);
    expect(executedSql.some((s) => s.includes("CREATE TABLE social_sets"))).toBe(true);
  });
});

describe("approval_seal v2", () => {
  const baseInput: SealV2Input = {
    post_id: "post_01JABC",
    social_set_id: "ss_01",
    rev: 3,
    local_schedule_wall: "2027-03-14T09:00:00",
    schedule_tz: "America/New_York",
    due_at: "2027-03-14T13:00:00.000Z",
    approved_at: "2027-03-10T10:00:00.000Z",
    approved_by: "pwa:webauthn",
    platforms: [
      {
        platform: "x",
        account_id: "x:42",
        parts: [
          {
            part_index: 1,
            text: "Card 2",
            delay_minutes: 0,
            ordered_media_sha256s: [],
            quote_post_url: null,
            hide_link_preview: false,
            reply_settings: null,
            community_id: null,
            subscribers_only: false,
            paid_partnership: false,
            made_with_ai: false,
            linkedin_reshare_urn: null,
            provider_options: { b: 2, a: 1 },
          },
          {
            part_index: 0,
            text: "Card 1",
            delay_minutes: 0,
            ordered_media_sha256s: ["deadbeef"],
            quote_post_url: null,
            hide_link_preview: false,
            reply_settings: "everyone",
            community_id: null,
            subscribers_only: false,
            paid_partnership: false,
            made_with_ai: false,
            linkedin_reshare_urn: null,
            provider_options: { z: true, a: false },
          },
        ],
      },
      {
        platform: "bluesky",
        account_id: "bsky:1",
        parts: [
          {
            part_index: 0,
            text: "Hello bsky",
            delay_minutes: 0,
            ordered_media_sha256s: [],
            quote_post_url: null,
            hide_link_preview: false,
            reply_settings: null,
            community_id: null,
            subscribers_only: false,
            paid_partnership: false,
            made_with_ai: false,
            linkedin_reshare_urn: null,
            provider_options: {},
          },
        ],
      },
    ],
  };

  test("produces deterministic canonical JSON regardless of input platform/part/option key ordering", () => {
    const reordered: SealV2Input = {
      ...baseInput,
      platforms: [
        baseInput.platforms[1]!,
        {
          ...baseInput.platforms[0]!,
          parts: [
            { ...baseInput.platforms[0]!.parts[1]!, provider_options: { a: false, z: true } },
            { ...baseInput.platforms[0]!.parts[0]!, provider_options: { a: 1, b: 2 } },
          ],
        },
      ],
    };

    expect(sealV2Payload(baseInput)).toBe(sealV2Payload(reordered));
    const signingFixture = "fixture-seal-key-" + "0".repeat(16);
    const seal = computeApprovalSealV2(baseInput, signingFixture);
    expect(verifyApprovalSealV2(seal, reordered, signingFixture)).toBe(true);

    // Any single-field tamper aborts verification
    const tampered = structuredClone(baseInput);
    tampered.platforms[0]!.parts[1]!.text = "Card 1 edited!";
    expect(verifyApprovalSealV2(seal, tampered, signingFixture)).toBe(false);

    const mediaTampered = structuredClone(baseInput);
    mediaTampered.platforms[0]!.parts[1]!.ordered_media_sha256s = ["cafebabe"];
    expect(verifyApprovalSealV2(seal, mediaTampered, signingFixture)).toBe(false);
  });

  test("golden v2 seal vector matches Blood covered_v2() byte-for-byte (string post_ref, nullable social_set_id, global excluded, recursive lexicographic provider_options)", async () => {
    const goldenInput: SealV2Input = {
      post_id: "post_golden_01",
      social_set_id: "ss_brand_1",
      rev: 3,
      local_schedule_wall: "2027-03-14T09:00:00",
      schedule_tz: "America/New_York",
      due_at: "2027-03-14T13:00:00.000Z",
      approved_at: "2027-03-10T10:00:00.000Z",
      approved_by: "studio:local",
      platforms: [
        {
          platform: "global",
          account_id: null,
          parts: [
            {
              part_index: 0,
              text: "Template text that must NEVER enter seal v2",
              delay_minutes: 0,
              ordered_media_sha256s: [],
              quote_post_url: null,
              hide_link_preview: false,
              reply_settings: null,
              community_id: null,
              subscribers_only: false,
              paid_partnership: false,
              made_with_ai: false,
              linkedin_reshare_urn: null,
              provider_options: { ignored: true },
            },
          ],
        },
        {
          platform: "x",
          account_id: "x:42",
          parts: [
            {
              part_index: 1,
              text: "Part 2",
              delay_minutes: 5,
              ordered_media_sha256s: [],
              quote_post_url: "https://x.com/quote/1",
              hide_link_preview: true,
              reply_settings: null,
              community_id: "comm_9",
              subscribers_only: true,
              paid_partnership: true,
              made_with_ai: true,
              linkedin_reshare_urn: null,
              provider_options: { beta: 2, alpha: 1 },
            },
            {
              part_index: 0,
              text: "Part 1",
              delay_minutes: 0,
              ordered_media_sha256s: ["deadbeef"],
              quote_post_url: null,
              hide_link_preview: false,
              reply_settings: "everyone",
              community_id: null,
              subscribers_only: false,
              paid_partnership: false,
              made_with_ai: false,
              linkedin_reshare_urn: null,
              provider_options: {
                z: 1,
                "2": "two",
                "10": "ten",
                nested: {
                  b: true,
                  "2": "b",
                  "10": "a",
                  a: [{ d: 1, c: 2 }],
                },
              },
            },
          ],
        },
        {
          platform: "bluesky",
          account_id: "bsky:1",
          parts: [
            {
              part_index: 0,
              text: "Hello Bluesky",
              delay_minutes: 0,
              ordered_media_sha256s: [],
              quote_post_url: null,
              hide_link_preview: false,
              reply_settings: null,
              community_id: null,
              subscribers_only: false,
              paid_partnership: false,
              made_with_ai: false,
              linkedin_reshare_urn: null,
              provider_options: {},
            },
          ],
        },
      ],
    };

    const expectedPayload =
      '["studio-post-seal","approval-v2","post_golden_01","ss_brand_1",3,"2027-03-14T09:00:00","America/New_York","2027-03-14T13:00:00.000Z","2027-03-10T10:00:00.000Z","studio:local",[["bluesky","bsky:1",[[0,"Hello Bluesky",0,[],null,false,null,null,false,false,false,null,{}]]],["x","x:42",[[0,"Part 1",0,["deadbeef"],null,false,"everyone",null,false,false,false,null,{"10":"ten","2":"two","nested":{"10":"a","2":"b","a":[{"c":2,"d":1}],"b":true},"z":1}],[1,"Part 2",5,[],"https://x.com/quote/1",true,null,"comm_9",true,true,true,null,{"alpha":1,"beta":2}]]]]]';

    expect(sealV2Payload(goldenInput)).toBe(expectedPayload);

    const fixtureMaterial = "made up";
    const expectedHmac = "50bbc40d0abbb2c8384984d714b7d16ff6846b1c620f8395c967c6407171e475";
    expect(computeApprovalSealV2(goldenInput, fixtureMaterial)).toBe(expectedHmac);
    expect(verifyApprovalSealV2(expectedHmac, goldenInput, fixtureMaterial)).toBe(true);

    // Null or empty social_set_id serializes identically as JSON null, and local numeric post_ref is always a JSON string
    const nullSocialSetNull: SealV2Input = {
      ...goldenInput,
      post_id: "42",
      social_set_id: null,
      platforms: [goldenInput.platforms[2]!],
    };
    const nullSocialSetEmpty: SealV2Input = {
      ...nullSocialSetNull,
      social_set_id: "",
    };
    const expectedNullSetPayload =
      '["studio-post-seal","approval-v2","42",null,3,"2027-03-14T09:00:00","America/New_York","2027-03-14T13:00:00.000Z","2027-03-10T10:00:00.000Z","studio:local",[["bluesky","bsky:1",[[0,"Hello Bluesky",0,[],null,false,null,null,false,false,false,null,{}]]]]]';
    expect(sealV2Payload(nullSocialSetNull)).toBe(expectedNullSetPayload);
    expect(sealV2Payload(nullSocialSetEmpty)).toBe(expectedNullSetPayload);

    // Verify DB-loaded v2 payload matches golden vector identically and excludes stored 'global' parts
    const db = new SqliteDb(":memory:");
    await db.migrate();
    await db.execute(
      `INSERT INTO social_sets (id, slug, name) VALUES ('ss_brand_1', 'brand-1', 'Brand 1')`,
    );
    const vault = makeVault(1);
    const encX = vault.encryptJson(
      { access_token: "tok" },
      { accountId: "x:42", platform: "x", socialSetId: "ss_brand_1" },
    );
    const encBsky = vault.encryptJson(
      { access_token: "tok" },
      { accountId: "bsky:1", platform: "bluesky", socialSetId: "ss_brand_1" },
    );
    await db.execute(
      `INSERT INTO oauth_accounts (id, social_set_id, platform, handle, vault_key_version, secrets_nonce, secrets_ciphertext)
       VALUES ('x:42', 'ss_brand_1', 'x', '@brand', $1, $2, $3)`,
      [encX.version, encX.nonce, encX.ciphertext],
    );
    await db.execute(
      `INSERT INTO oauth_accounts (id, social_set_id, platform, handle, vault_key_version, secrets_nonce, secrets_ciphertext)
       VALUES ('bsky:1', 'ss_brand_1', 'bluesky', 'brand.bsky.social', $1, $2, $3)`,
      [encBsky.version, encBsky.nonce, encBsky.ciphertext],
    );
    await db.execute(
      `INSERT INTO posts (id, social_set_id, title, status, local_schedule_wall, schedule_tz, due_at, rev, approval_seal, seal_version, approved_by, approved_at, approved_rev, updated_by)
       VALUES ('post_golden_01', 'ss_brand_1', 'Golden', 'scheduled', '2027-03-14T09:00:00', 'America/New_York', '2027-03-14T13:00:00.000Z', 3, $1, 2, 'studio:local', '2027-03-10T10:00:00.000Z', 3, 'studio')`,
      [expectedHmac],
    );
    await db.execute(
      `INSERT INTO post_parts (post_id, platform, account_id, part_index, text, delay_minutes, media_json, quote_post_url, hide_link_preview, reply_settings, community_id, subscribers_only, paid_partnership, made_with_ai, linkedin_reshare_urn, provider_options_json)
       VALUES
         ('post_golden_01', 'global', NULL, 0, 'Global template', 0, '[]', NULL, 0, NULL, NULL, 0, 0, 0, NULL, '{"ignored":true}'),
         ('post_golden_01', 'x', 'x:42', 0, 'Part 1', 0, '["deadbeef"]', NULL, 0, 'everyone', NULL, 0, 0, 0, NULL, '{"z":1,"2":"two","10":"ten","nested":{"b":true,"2":"b","10":"a","a":[{"d":1,"c":2}]}}'),
         ('post_golden_01', 'x', 'x:42', 1, 'Part 2', 5, '[]', 'https://x.com/quote/1', 1, NULL, 'comm_9', 1, 1, 1, NULL, '{"beta":2,"alpha":1}'),
         ('post_golden_01', 'bluesky', 'bsky:1', 0, 'Hello Bluesky', 0, '[]', NULL, 0, NULL, NULL, 0, 0, 0, NULL, '{}')`,
    );
    const loaded = await loadSealV2InputFromDb(db, "post_golden_01");
    expect(loaded?.input).not.toBeNull();
    expect(sealV2Payload(loaded!.input!)).toBe(expectedPayload);
    expect(verifyApprovalSealV2(expectedHmac, loaded!.input!, fixtureMaterial)).toBe(true);
    await db.close();
  });
});

describe("Cloudflare R2 SigV4, Magic-Byte Sniffer & 206 Ranged Streaming", () => {
  test("mints clean SigV4 presigned PUT URL with 1h expiry and host-only signed headers", () => {
    const res = presignR2PutUrl(
      {
        endpoint: "https://acc123.r2.cloudflarestorage.com",
        bucket: "mktg-cloud-media",
        accessKeyId: "AKIAEXAMPLE",
        secretAccessKey: "secret-r2-key",
        publicBaseUrl: "https://media.example.com",
      },
      "staging/ss_1/abc/photo.png",
      { now: new Date("2026-12-29T12:00:00.000Z") },
    );

    const parsed = new URL(res.uploadUrl);
    expect(parsed.origin).toBe("https://acc123.r2.cloudflarestorage.com");
    expect(parsed.pathname).toBe("/mktg-cloud-media/staging/ss_1/abc/photo.png");
    expect(parsed.searchParams.get("X-Amz-Algorithm")).toBe("AWS4-HMAC-SHA256");
    expect(parsed.searchParams.get("X-Amz-Expires")).toBe("3600");
    expect(parsed.searchParams.get("X-Amz-SignedHeaders")).toBe("host");
    expect(parsed.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
    expect(res.publicUrl).toBe("https://media.example.com/staging/ss_1/abc/photo.png");
  });

  test("sniffs PNG/MP4 magic bytes and rejects fake .png containing HTML bytes", () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const mp4Bytes = new Uint8Array([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d,
    ]);
    const fakeHtml = new TextEncoder().encode("<!doctype html><script>alert(1)</script>");

    expect(sniffMagicBytes(pngBytes)).toBe("image/png");
    expect(sniffMagicBytes(mp4Bytes)).toBe("video/mp4");
    expect(sniffMagicBytes(fakeHtml)).toBeNull();
  });

  test("verifies object via Range 0-4100 sniff + sequential HTTP 206 ranged streaming", async () => {
    // Construct a 10 KB valid PNG byte buffer
    const payload = new Uint8Array(10_000);
    payload.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    for (let i = 8; i < payload.length; i++) payload[i] = i % 251;
    const expectedSha = createHash("sha256").update(payload).digest("hex");

    const observedRanges: string[] = [];
    const mockFetch: typeof fetch = (async (_input, init) => {
      const method = init?.method ?? "GET";
      if (method === "HEAD") {
        return new Response(null, {
          status: 200,
          headers: { "Content-Length": String(payload.byteLength), "Accept-Ranges": "bytes" },
        });
      }
      const range = new Headers(init?.headers).get("range") ?? "";
      observedRanges.push(range);
      const m = /bytes=(\d+)-(\d+)/.exec(range)!;
      const start = Number(m[1]);
      const end = Math.min(Number(m[2]), payload.byteLength - 1);
      return new Response(payload.slice(start, end + 1), {
        status: 206,
        headers: { "Content-Range": `bytes ${start}-${end}/${payload.byteLength}` },
      });
    }) as typeof fetch;

    const verified = await verifyR2Object("https://media.example.com/test.png", {
      expectedMime: "image/png",
      expectedSha256: expectedSha,
      chunkBytes: 4096,
      fetchFn: mockFetch,
    });
    expect(verified.detectedMime).toBe("image/png");
    expect(verified.sha256).toBe(expectedSha);
    expect(verified.bytes).toBe(10_000);
    expect(observedRanges).toEqual([
      "bytes=0-4100",
      "bytes=0-4095",
      "bytes=4096-8191",
      "bytes=8192-9999",
    ]);

    // Stream chunks directly and verify chunk bounds
    const sizes: number[] = [];
    for await (const c of streamR2Chunks("https://media.example.com/test.png", {
      chunkBytes: 4096,
      fetchFn: mockFetch,
    })) {
      sizes.push(c.chunk.byteLength);
    }
    expect(sizes).toEqual([4096, 4096, 1808]);

    // Spoofed HTML bytes declared as image/png must be rejected immediately
    const spoofFetch: typeof fetch = (async () =>
      new Response(new TextEncoder().encode("<html>bad</html>"), { status: 206 })) as typeof fetch;
    await expect(
      verifyR2Object("https://media.example.com/fake.png", {
        expectedMime: "image/png",
        fetchFn: spoofFetch,
      }),
    ).rejects.toThrow(MediaValidationError);
  });
});

describe("Render Blueprints & Clean-Room Hygiene Gate", () => {
  test("render-lean-founder.yaml (and render.yaml) default to Variant 1A SQLite WAL + Persistent Disk and render-scale-out.yaml satisfies Render constraints", () => {
    const leanText = readFileSync(join(CLOUD_ROOT, "render-lean-founder.yaml"), "utf8");
    const renderYamlText = readFileSync(join(CLOUD_ROOT, "render.yaml"), "utf8");
    const scaleText = readFileSync(join(CLOUD_ROOT, "render-scale-out.yaml"), "utf8");
    const dockerfileText = readFileSync(join(CLOUD_ROOT, "Dockerfile"), "utf8");

    expect(renderYamlText).toBe(leanText);

    const lean = Bun.YAML.parse(leanText) as {
      databases?: unknown[];
      services: Array<{
        type: string;
        name: string;
        plan: string;
        healthCheckPath: string;
        maxShutdownDelaySeconds: number;
        preDeployCommand?: string;
        disk?: { name: string; mountPath: string; sizeGB: number };
        envVars: Array<{ key?: string; value?: string; sync?: boolean }>;
      }>;
    };
    const scale = Bun.YAML.parse(scaleText) as {
      databases: Array<{ diskSizeGB: number; ipAllowList: unknown[] }>;
      services: Array<{ type: string; name: string; ipAllowList?: unknown[]; schedule?: string }>;
      envVarGroups: Array<{ name: string; envVars: Array<{ key: string; sync?: boolean }> }>;
    };

    // Variant 1A ($7.50/mo SQLite WAL on Render Persistent Disk) is the active default
    expect(lean.databases).toBeUndefined();
    const web = lean.services[0]!;
    expect(web.type).toBe("web");
    expect(web.plan).toBe("starter");
    expect(web.healthCheckPath).toBe("/healthz");
    expect(web.maxShutdownDelaySeconds).toBe(300);
    expect(web.preDeployCommand).toBe("/usr/local/bin/mktg-cloud migrate");
    expect(web.disk).toEqual({
      name: "mktg-cloud-data",
      mountPath: "/var/data",
      sizeGB: 2,
    });
    expect(web.envVars.find((e) => e.key === "STORAGE_BACKEND")?.value).toBe("sqlite");
    expect(web.envVars.find((e) => e.key === "SQLITE_PATH")?.value).toBe("/var/data/mktg-cloud.db");
    expect(web.envVars.find((e) => e.key === "MKTG_CLOUD_MODE")?.value).toBe("single-node");
    expect(web.envVars.find((e) => e.key === "MKTG_VAULT_KEY_V1")?.sync).toBe(false);

    // Variant 1B (Render Postgres diskSizeGB: 1) documented clearly as commented optional upgrade
    expect(leanText).toContain("# databases:");
    expect(leanText).toContain("#     diskSizeGB: 1");
    expect(leanText).toContain('#     postgresMajorVersion: "16"');
    expect(leanText).toContain("# - key: DATABASE_URL");

    // Dockerfile defaults to SQLite WAL Variant 1A
    expect(dockerfileText).toContain("ENV STORAGE_BACKEND=sqlite");
    expect(dockerfileText).toContain("ENV SQLITE_PATH=/var/data/mktg-cloud.db");

    // Architecture 2 Scale-Out blueprint remains valid
    expect(scale.databases[0]!.diskSizeGB).toBe(5);
    expect(scale.databases[0]!.ipAllowList).toEqual([]);
    expect(scale.services.map((s) => s.type).sort()).toEqual(["cron", "keyvalue", "web", "worker"]);
    expect(scale.services.find((s) => s.type === "cron")?.schedule).toBe("*/5 * * * *");
    expect(scale.services.find((s) => s.type === "keyvalue")?.ipAllowList).toEqual([]);
    expect(
      scale.envVarGroups[0]!.envVars.find((e) => e.key === "MKTG_VAULT_KEY_V1")?.sync,
    ).toBe(false);
  });

  test("zero em dashes (U+2014) and zero AGPL Postiz/Gitroom imports across cloud/", () => {
    const violations: string[] = [];
    const forbiddenPackages = [
      "@" + "postiz",
      "@" + "gitroom",
    ];
    function walk(dir: string) {
      for (const entry of readdirSync(dir)) {
        if (entry === "node_modules" || entry === ".git") continue;
        const full = join(dir, entry);
        const st = statSync(full);
        if (st.isDirectory()) {
          walk(full);
        } else {
          const content = readFileSync(full, "utf8");
          if (content.includes("\u2014")) {
            violations.push(`Em dash found in ${full}`);
          }
          for (const pkg of forbiddenPackages) {
            if (content.includes(pkg)) {
              violations.push(`Forbidden reference ${pkg} found in ${full}`);
            }
          }
        }
      }
    }
    walk(CLOUD_ROOT);
    expect(violations).toEqual([]);
  });
});
