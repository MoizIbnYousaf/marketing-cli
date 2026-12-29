import { describe, expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  createDbFromEnv,
  DEFAULT_LOCAL_SQLITE_PATH,
  DEFAULT_STORAGE_BACKEND,
  PostgresDb,
  resolveSqlitePath,
  SqliteDb,
} from "../src/db.ts";
import { Dispatcher, enqueuePublishJob } from "../src/dispatcher.ts";
import { getValidAccessToken, X_OAUTH_SCOPES } from "../src/oauth.ts";
import { ProviderRegistry, xProvider, type ProviderContract } from "../src/providers.ts";
import { computeApprovalSealV2, loadSealV2InputFromDb } from "../src/seal.ts";
import { createCloudApp } from "../src/server.ts";
import { TokenVault } from "../src/vault.ts";

const CLOUD_ROOT = resolve(import.meta.dir, "..");
const SEAL_KEY = "sqlite-variant-1a-seal-key-0123456789";

function withTempDir<T>(fn: (dir: string) => Promise<T> | T): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "mktg-cloud-sqlite-"));
  return Promise.resolve()
    .then(() => fn(dir))
    .finally(() => {
      rmSync(dir, { recursive: true, force: true });
    });
}

describe("Variant 1A SQLite WAL Primary Default", () => {
  test("STORAGE_BACKEND defaults to sqlite with /var/data -> ./data fallback while keeping explicit postgres working", async () => {
    expect(DEFAULT_STORAGE_BACKEND).toBe("sqlite");

    await withTempDir(async (dir) => {
      // 1. Primary dir exists and is writable (models Render Persistent Disk at /var/data)
      const writableDir = join(dir, "var-data");
      mkdirSync(writableDir, { recursive: true });
      const primaryPath = join(writableDir, "mktg-cloud.db");
      expect(resolveSqlitePath({}, { primaryPath })).toBe(primaryPath);

      // 2. Primary dir missing -> clean local fallback to ./data/mktg-cloud.db
      const missingPrimary = join(dir, "missing", "mktg-cloud.db");
      expect(resolveSqlitePath({}, { primaryPath: missingPrimary })).toBe(DEFAULT_LOCAL_SQLITE_PATH);

      // 3. Primary dir exists but is read-only -> clean local fallback to ./data/mktg-cloud.db
      const roDir = join(dir, "readonly-data");
      mkdirSync(roDir, { recursive: true });
      chmodSync(roDir, 0o555);
      try {
        expect(resolveSqlitePath({}, { primaryPath: join(roDir, "mktg-cloud.db") })).toBe(
          DEFAULT_LOCAL_SQLITE_PATH,
        );
      } finally {
        chmodSync(roDir, 0o755);
      }

      // 4. Explicit SQLITE_PATH and sqlite DATABASE_URL override default; postgres URL is ignored unless STORAGE_BACKEND=postgres
      expect(resolveSqlitePath({ SQLITE_PATH: "/tmp/override.db" })).toBe("/tmp/override.db");
      expect(resolveSqlitePath({ DATABASE_URL: "sqlite:///tmp/url-backed.db" })).toBe(
        "/tmp/url-backed.db",
      );
      expect(
        resolveSqlitePath(
          { DATABASE_URL: "postgres://user:pass@localhost:5432/mktg" },
          { primaryPath: missingPrimary },
        ),
      ).toBe(DEFAULT_LOCAL_SQLITE_PATH);

      // 5. createDbFromEnv({}) defaults to SqliteDb when STORAGE_BACKEND is unset
      const prevCwd = process.cwd();
      process.chdir(dir);
      let defaultDb: SqliteDb | null = null;
      try {
        const db = createDbFromEnv({});
        expect(db.backend).toBe("sqlite");
        expect(db).toBeInstanceOf(SqliteDb);
        defaultDb = db as SqliteDb;
        expect(defaultDb.path).toBe(DEFAULT_LOCAL_SQLITE_PATH);
        expect(existsSync(join(dir, "data", "mktg-cloud.db"))).toBe(true);
      } finally {
        await defaultDb?.close();
        process.chdir(prevCwd);
      }

      // 6. Explicit STORAGE_BACKEND=postgres stays supported and fails closed without DATABASE_URL
      expect(() => createDbFromEnv({ STORAGE_BACKEND: "postgres" })).toThrow(
        /DATABASE_URL is required/,
      );
      const pgDb = createDbFromEnv({
        STORAGE_BACKEND: "postgres",
        DATABASE_URL: "postgres://user:pass@127.0.0.1:5432/mktg_cloud",
      });
      expect(pgDb.backend).toBe("postgres");
      expect(pgDb).toBeInstanceOf(PostgresDb);
      await pgDb.close();

      expect(() => createDbFromEnv({ STORAGE_BACKEND: "invalid" })).toThrow(
        /Unsupported STORAGE_BACKEND/,
      );
    });
  });

  test("sets all 5 WAL PRAGMAs on every open, enforces foreign keys, and persists state cleanly across DB reopen", async () => {
    await withTempDir(async (dir) => {
      const dbPath = join(dir, "nested", "mktg-cloud.db");
      const db1 = createDbFromEnv({ SQLITE_PATH: dbPath }) as SqliteDb;
      expect(db1.backend).toBe("sqlite");
      expect(db1.path).toBe(dbPath);

      // Verify all 5 PRAGMAs on initial open
      expect(db1.getPragmas()).toEqual({
        journal_mode: "wal",
        synchronous: 1,
        foreign_keys: 1,
        busy_timeout: 5000,
        wal_autocheckpoint: 1000,
      });

      expect(await db1.migrate()).toEqual(["001_mktg_cloud_sqlite"]);

      // PRAGMA foreign_keys = ON rejects orphan post referencing missing social_set
      await expect(
        db1.execute(
          `INSERT INTO posts (id, social_set_id, title, status, updated_by)
           VALUES ('orphan_1', 'missing_ss', 'Orphan', 'idea', 'test')`,
        ),
      ).rejects.toThrow();

      // Seed realistic state across linked tables
      await db1.execute(
        `INSERT INTO social_sets (id, slug, name, iana_timezone)
         VALUES ('ss_persist', 'brand-persist', 'Persist Brand', 'America/New_York')`,
      );
      await db1.execute(
        `INSERT INTO posts (id, social_set_id, title, status, rev, updated_by)
         VALUES ('post_persist_1', 'ss_persist', 'Survives Reopen', 'working', 2, 'studio')`,
      );
      await db1.execute(
        `INSERT INTO post_parts (post_id, platform, part_index, text)
         VALUES ('post_persist_1', 'x', 0, 'Persisted WAL payload')`,
      );
      await enqueuePublishJob(db1, {
        postId: "post_persist_1",
        socialSetId: "ss_persist",
        accountId: null,
        platform: "x",
        rev: 2,
        runAtIso: "2026-12-29T12:00:00.000Z",
      });

      await db1.close();

      // Reopen fresh connection and verify PRAGMAs, idempotent migrate, persisted rows, and FK check
      const db2 = createDbFromEnv({ SQLITE_PATH: dbPath }) as SqliteDb;
      expect(db2.getPragmas()).toEqual({
        journal_mode: "wal",
        synchronous: 1,
        foreign_keys: 1,
        busy_timeout: 5000,
        wal_autocheckpoint: 1000,
      });
      expect(await db2.migrate()).toEqual([]);

      const post = await db2.queryOne<{ id: string; title: string; rev: number }>(
        `SELECT id, title, rev FROM posts WHERE id = 'post_persist_1'`,
      );
      expect(post).toEqual({ id: "post_persist_1", title: "Survives Reopen", rev: 2 });

      const part = await db2.queryOne<{ text: string }>(
        `SELECT text FROM post_parts WHERE post_id = 'post_persist_1' AND part_index = 0`,
      );
      expect(part?.text).toBe("Persisted WAL payload");

      const job = await db2.queryOne<{ idempotency_key: string; dispatch_phase: string }>(
        `SELECT idempotency_key, dispatch_phase FROM dispatch_jobs WHERE post_id = 'post_persist_1'`,
      );
      expect(job).toEqual({
        idempotency_key: "pub:post_persist_1:rev:2:x",
        dispatch_phase: "queued",
      });

      expect(db2.raw.query("PRAGMA foreign_key_check").all()).toEqual([]);
      await db2.close();
    });
  });

  test("BEGIN IMMEDIATE guarantees engine-level write-lock exclusivity for OAuth token refresh and dispatch job leasing", async () => {
    await withTempDir(async (dir) => {
      const dbPath = join(dir, "locks.db");
      const db1 = new SqliteDb(dbPath);
      await db1.migrate();

      const vault = TokenVault.fromEnv({
        MKTG_VAULT_ACTIVE_VERSION: "1",
        MKTG_VAULT_KEY_V1: randomBytes(32).toString("base64"),
      });

      await db1.execute(
        `INSERT INTO social_sets (id, slug, name, iana_timezone)
         VALUES ('ss_lock', 'lock-brand', 'Lock Brand', 'America/New_York')`,
      );
      const enc = vault.encryptJson(
        { access_token: "acc_old", refresh_token: "ref_old" },
        { accountId: "x:lock1", platform: "x", socialSetId: "ss_lock" },
      );
      await db1.execute(
        `INSERT INTO oauth_accounts (
           id, social_set_id, platform, handle, client_id, vault_key_version,
           secrets_nonce, secrets_ciphertext, scopes_json, token_expires_at,
           status, last_refreshed_at
         ) VALUES (
           'x:lock1', 'ss_lock', 'x', '@lockbrand', 'cid_1', $1, $2, $3, $4,
           '2026-12-29T12:03:00.000Z', 'active', '2026-12-29T10:00:00.000Z'
         )`,
        [enc.version, enc.nonce, enc.ciphertext, JSON.stringify(X_OAUTH_SCOPES)],
      );

      // Open second SQLite connection to the same WAL DB with a short busy_timeout
      // to prove BEGIN IMMEDIATE acquires SQLite's RESERVED write lock BEFORE any write statement.
      const db2 = new SqliteDb(dbPath);
      db2.raw.exec("PRAGMA busy_timeout = 25;");

      let enteredLock!: () => void;
      const enteredPromise = new Promise<void>((r) => {
        enteredLock = r;
      });
      let releaseLock!: () => void;
      const releasePromise = new Promise<void>((r) => {
        releaseLock = r;
      });

      // 1. OAuth withAccountLock acquires BEGIN IMMEDIATE immediately (before any UPDATE!)
      const now = new Date("2026-12-29T12:00:00.000Z");
      let refreshHttpCalls = 0;
      const controlledFetch: typeof fetch = (async () => {
        refreshHttpCalls++;
        enteredLock();
        await releasePromise;
        return new Response(
          JSON.stringify({
            access_token: "acc_new_locked",
            refresh_token: "ref_new_locked",
            expires_in: 7200,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }) as typeof fetch;

      const refreshP1 = getValidAccessToken(db1, vault, "x:lock1", {
        fetchFn: controlledFetch,
        now: () => now,
      });
      const refreshP2 = getValidAccessToken(db1, vault, "x:lock1", {
        fetchFn: controlledFetch,
        now: () => now,
      });

      await enteredPromise;

      // While db1 is inside withAccountLock (having only run SELECT so far), db2's BEGIN IMMEDIATE
      // MUST fail with SQLITE_BUSY ("database is locked"), proving BEGIN IMMEDIATE, not deferred BEGIN!
      expect(() => db2.raw.exec("BEGIN IMMEDIATE")).toThrow(/database is locked/i);

      // Release db1 so it writes the rotated token and commits
      releaseLock();
      const [r1, r2] = await Promise.all([refreshP1, refreshP2]);
      expect(refreshHttpCalls).toBe(1);
      expect(r1.accessToken).toBe("acc_new_locked");
      expect(r2.accessToken).toBe("acc_new_locked");

      // After commit, db2 can immediately acquire BEGIN IMMEDIATE and read the rotated token
      const rFromDb2 = await getValidAccessToken(db2, vault, "x:lock1", {
        fetchFn: controlledFetch,
        now: () => now,
      });
      expect(rFromDb2.accessToken).toBe("acc_new_locked");
      expect(rFromDb2.refreshed).toBe(false);
      expect(refreshHttpCalls).toBe(1);

      // 2. Dispatch job leasing via claimNextDispatchJob uses BEGIN IMMEDIATE and prevents double-claims
      await db1.execute(
        `INSERT INTO posts (id, social_set_id, title, status, updated_by)
         VALUES ('p_lease_1', 'ss_lock', 'Job 1', 'scheduled', 'studio'),
                ('p_lease_2', 'ss_lock', 'Job 2', 'scheduled', 'studio')`,
      );
      await enqueuePublishJob(db1, {
        postId: "p_lease_1",
        socialSetId: "ss_lock",
        accountId: "x:lock1",
        platform: "x",
        rev: 1,
        runAtIso: "2026-12-29T11:55:00.000Z",
      });
      await enqueuePublishJob(db1, {
        postId: "p_lease_2",
        socialSetId: "ss_lock",
        accountId: "x:lock1",
        platform: "x",
        rev: 1,
        runAtIso: "2026-12-29T11:56:00.000Z",
      });

      // Verify BEGIN IMMEDIATE is explicitly executed by claimNextDispatchJob
      const seenBeginSql: string[] = [];
      const origExec = db1.raw.exec.bind(db1.raw);
      db1.raw.exec = ((sql: string) => {
        if (sql.startsWith("BEGIN")) seenBeginSql.push(sql);
        return origExec(sql);
      }) as typeof db1.raw.exec;

      const claims = await Promise.all([
        db1.claimNextDispatchJob("worker-1", 180, "2026-12-29T12:00:00.000Z"),
        db1.claimNextDispatchJob("worker-2", 180, "2026-12-29T12:00:00.000Z"),
        db1.claimNextDispatchJob("worker-3", 180, "2026-12-29T12:00:00.000Z"),
        db1.claimNextDispatchJob("worker-4", 180, "2026-12-29T12:00:00.000Z"),
        db1.claimNextDispatchJob("worker-5", 180, "2026-12-29T12:00:00.000Z"),
      ]);
      db1.raw.exec = origExec;

      expect(seenBeginSql.length).toBe(5);
      expect(seenBeginSql.every((s) => s === "BEGIN IMMEDIATE")).toBe(true);

      const claimed = claims.filter((c) => c !== null);
      expect(claimed.length).toBe(2);
      expect(new Set(claimed.map((c) => c!.id)).size).toBe(2);
      expect(new Set(claimed.map((c) => c!.leased_by)).size).toBe(2);

      // Cross-connection db2 cannot lease already-claimed jobs
      expect(
        await db2.claimNextDispatchJob("worker-db2", 180, "2026-12-29T12:00:00.000Z"),
      ).toBeNull();

      await db2.close();
      await db1.close();
    });
  });

  test("graceful SIGTERM drain waits for in-flight work, flips /healthz to 503, and exits cleanly with persisted SQLite WAL state", async () => {
    await withTempDir(async (dir) => {
      const dbPath = join(dir, "drain.db");
      const db = new SqliteDb(dbPath);
      await db.migrate();

      const vaultKey = randomBytes(32).toString("base64");
      const vault = TokenVault.fromEnv({
        MKTG_VAULT_ACTIVE_VERSION: "1",
        MKTG_VAULT_KEY_V1: vaultKey,
      });

      await db.execute(
        `INSERT INTO social_sets (id, slug, name, iana_timezone, expected_x_handle)
         VALUES ('ss_drain', 'drain-brand', 'Drain Brand', 'America/New_York', '@drain')`,
      );
      const enc = vault.encryptJson(
        { access_token: "acc_drain", refresh_token: "ref_drain" },
        { accountId: "x:drain", platform: "x", socialSetId: "ss_drain" },
      );
      await db.execute(
        `INSERT INTO oauth_accounts (
           id, social_set_id, platform, handle, client_id, vault_key_version,
           secrets_nonce, secrets_ciphertext, token_expires_at, status
         ) VALUES (
           'x:drain', 'ss_drain', 'x', '@drain', 'cid', $1, $2, $3,
           '2027-01-01T00:00:00.000Z', 'active'
         )`,
        [enc.version, enc.nonce, enc.ciphertext],
      );
      await db.execute(
        `INSERT INTO posts (
           id, social_set_id, title, status, schedule_tz, due_at, rev,
           approved_by, approved_at, approved_rev, updated_by
         ) VALUES (
           'post_drain', 'ss_drain', 'In-Flight Post', 'scheduled', 'America/New_York',
           '2026-12-29T11:59:00.000Z', 1, 'pwa:webauthn', '2026-12-29T10:00:00.000Z', 1, 'studio'
         )`,
      );
      await db.execute(
        `INSERT INTO post_parts (post_id, platform, account_id, part_index, text)
         VALUES ('post_drain', 'x', 'x:drain', 0, 'Must finish before SIGTERM exit')`,
      );
      const loaded = await loadSealV2InputFromDb(db, "post_drain");
      const seal = computeApprovalSealV2(loaded!.input!, SEAL_KEY);
      await db.execute(`UPDATE posts SET approval_seal = $1, seal_version = 2 WHERE id = 'post_drain'`, [
        seal,
      ]);
      await enqueuePublishJob(db, {
        postId: "post_drain",
        socialSetId: "ss_drain",
        accountId: "x:drain",
        platform: "x",
        rev: 1,
        runAtIso: "2026-12-29T11:59:00.000Z",
      });

      let inFlightStarted!: () => void;
      const inFlightStartedPromise = new Promise<void>((r) => {
        inFlightStarted = r;
      });
      let allowFinish!: () => void;
      const allowFinishPromise = new Promise<void>((r) => {
        allowFinish = r;
      });
      let publishCompleted = false;

      const slowProvider: ProviderContract = {
        ...xProvider,
        async publish_part() {
          inFlightStarted();
          await allowFinishPromise;
          publishCompleted = true;
          return {
            kind: "Published",
            remote_id: "tw_drain_ok",
            url: "https://x.com/drain/status/tw_drain_ok",
          };
        },
      };

      const app = createCloudApp({
        db,
        vault,
        sealKey: SEAL_KEY,
        providers: new ProviderRegistry([slowProvider]),
        now: () => new Date("2026-12-29T12:00:00.000Z"),
      });

      // Before drain: /healthz returns 200 with backend: "sqlite"
      const hBefore = await app.fetch(new Request("https://cloud.example.com/healthz"));
      expect(hBefore.status).toBe(200);
      expect(await hBefore.json()).toMatchObject({ ok: true, backend: "sqlite" });

      // Start an in-flight publish job, then initiate drain
      const runPromise = app.dispatcher.runOnce("w-drain");
      await inFlightStartedPromise;

      let drainResolved = false;
      const drainPromise = app.beginDrain().then(() => {
        drainResolved = true;
      });

      // Immediately after drain begins: /healthz returns 503 draining and drain waits for active job
      const hDraining = await app.fetch(new Request("https://cloud.example.com/healthz"));
      expect(hDraining.status).toBe(503);
      expect(await hDraining.json()).toEqual({ ok: false, status: "draining" });
      await new Promise((r) => setTimeout(r, 20));
      expect(drainResolved).toBe(false);

      // Finish the in-flight publish -> drain resolves cleanly!
      allowFinish();
      const [outcome] = await Promise.all([runPromise, drainPromise]);
      expect(publishCompleted).toBe(true);
      expect(drainResolved).toBe(true);
      expect(outcome?.status).toBe("posted");
      await db.close();

      // Now test real CLI subprocess SIGTERM graceful drain (migrate -> serve worker -> SIGTERM -> exit 0)
      const cliDbPath = join(dir, "cli-sigterm.db");
      const env: Record<string, string | undefined> = {
        ...process.env,
        SQLITE_PATH: cliDbPath,
        MKTG_CLOUD_MODE: "worker",
        MKTG_VAULT_ACTIVE_VERSION: "1",
        MKTG_VAULT_KEY_V1: vaultKey,
        MKTG_SEAL_KEY: SEAL_KEY,
      };
      delete env.STORAGE_BACKEND;
      delete env.DATABASE_URL;

      const migrateProc = Bun.spawnSync(["bun", "src/index.ts", "migrate"], {
        cwd: CLOUD_ROOT,
        env,
      });
      expect(migrateProc.exitCode).toBe(0);
      const migrateJson = JSON.parse(migrateProc.stdout.toString().trim());
      expect(migrateJson).toMatchObject({
        ok: true,
        command: "migrate",
        backend: "sqlite",
        sqlite_path: cliDbPath,
        applied: ["001_mktg_cloud_sqlite"],
      });

      const serveProc = Bun.spawn(["bun", "src/index.ts", "serve"], {
        cwd: CLOUD_ROOT,
        env,
        stdout: "pipe",
        stderr: "pipe",
      });

      const reader = serveProc.stdout.getReader();
      const decoder = new TextDecoder();
      let stdoutBuf = "";
      while (!stdoutBuf.includes('"command":"serve"')) {
        const chunk = await reader.read();
        if (chunk.done) break;
        stdoutBuf += decoder.decode(chunk.value, { stream: true });
      }
      expect(stdoutBuf).toContain('"backend":"sqlite"');

      serveProc.kill("SIGTERM");
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        stdoutBuf += decoder.decode(chunk.value, { stream: true });
      }
      const exitCode = await serveProc.exited;
      expect(exitCode).toBe(0);
      expect(stdoutBuf).toContain('"event":"drain_start","signal":"SIGTERM"');
      expect(stdoutBuf).toContain('"event":"drain_complete","signal":"SIGTERM"');

      // Reopen CLI DB and verify WAL pragmas + schema_migrations + foreign_key_check == 0
      const reopened = new SqliteDb(cliDbPath);
      expect(reopened.getPragmas()).toEqual({
        journal_mode: "wal",
        synchronous: 1,
        foreign_keys: 1,
        busy_timeout: 5000,
        wal_autocheckpoint: 1000,
      });
      expect(reopened.raw.query("PRAGMA foreign_key_check").all()).toEqual([]);
      await reopened.close();
    });
  });
});
