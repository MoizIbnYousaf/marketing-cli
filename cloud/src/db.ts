import { Database, type SQLQueryBindings } from "bun:sqlite";
import { SQL } from "bun";
import { accessSync, constants, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type StorageBackend = "sqlite" | "postgres";

export const DEFAULT_STORAGE_BACKEND: StorageBackend = "sqlite";
export const DEFAULT_RENDER_SQLITE_PATH = "/var/data/mktg-cloud.db";
export const DEFAULT_LOCAL_SQLITE_PATH = "./data/mktg-cloud.db";

export interface SqlitePragmaSnapshot {
  journal_mode: string;
  synchronous: number;
  foreign_keys: number;
  busy_timeout: number;
  wal_autocheckpoint: number;
}

export interface DispatchJobRow {
  id: number;
  job_kind: string;
  social_set_id: string;
  account_id: string | null;
  post_id: string | null;
  part_index: number;
  idempotency_key: string;
  dispatch_phase: string;
  pending_data_json: unknown;
  pending_checks: number;
  run_at: string;
  attempts: number;
  max_attempts: number;
  leased_by: string | null;
  lease_until: string | null;
  heartbeat_at: string | null;
  last_error: string | null;
  payload_json: unknown;
  updated_at: string;
}

export interface DbClient {
  readonly backend: StorageBackend;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  execute(sql: string, params?: unknown[]): Promise<{ changes: number }>;
}

export interface Db extends DbClient {
  transaction<T>(
    fn: (tx: DbClient) => Promise<T>,
    options?: { immediate?: boolean },
  ): Promise<T>;
  withAccountLock<T>(accountId: string, fn: (tx: DbClient) => Promise<T>): Promise<T>;
  claimNextDispatchJob(
    workerId: string,
    leaseSeconds: number,
    nowIso: string,
  ): Promise<DispatchJobRow | null>;
  migrate(migrationsDir?: string): Promise<string[]>;
  healthCheck(): Promise<boolean>;
  close(): Promise<void>;
}

export interface PgClientLike {
  query<T = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<{ rows: T[]; rowCount?: number | null }>;
  release?: () => void;
}

export interface PgPoolLike {
  query<T = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<{ rows: T[]; rowCount?: number | null }>;
  connect(): Promise<PgClientLike>;
  end?: () => Promise<void>;
}

const DEFAULT_MIGRATIONS_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../migrations",
);

export function parseJsonColumn<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
}

export function toBool(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") return value === "true" || value === "1" || value === "t";
  return false;
}

export function toBytes(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) return value;
  if (Buffer.isBuffer(value)) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  throw new Error(`Expected binary column value, got ${typeof value}`);
}

export function translatePgToSqlite(
  sql: string,
  params: unknown[] = [],
): { sql: string; bindings: SQLQueryBindings[] } {
  const bindings: SQLQueryBindings[] = [];
  const translated = sql.replace(/\$(\d+)/g, (_match, rawIdx: string) => {
    const idx = Number.parseInt(rawIdx, 10) - 1;
    const raw = params[idx];
    if (raw === undefined || raw === null) {
      bindings.push(null);
    } else if (typeof raw === "boolean") {
      bindings.push(raw ? 1 : 0);
    } else if (raw instanceof Date) {
      bindings.push(raw.toISOString());
    } else if (raw instanceof Uint8Array || Buffer.isBuffer(raw)) {
      bindings.push(raw);
    } else if (typeof raw === "object") {
      bindings.push(JSON.stringify(raw));
    } else {
      bindings.push(raw as SQLQueryBindings);
    }
    return "?";
  });
  return { sql: translated, bindings };
}

class AsyncMutex {
  private tail: Promise<void> = Promise.resolve();

  async run<T>(fn: () => Promise<T>): Promise<T> {
    let release!: () => void;
    const gate = new Promise<void>((res) => {
      release = res;
    });
    const prev = this.tail;
    this.tail = prev.then(() => gate);
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

function splitSqlStatements(sql: string): string[] {
  const out: string[] = [];
  let current = "";
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i]!;
    const next = sql[i + 1];
    if (inLineComment) {
      if (ch === "\n") {
        inLineComment = false;
        current += ch;
      }
      continue;
    }
    if (!inSingle && !inDouble && ch === "-" && next === "-") {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      current += ch;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      current += ch;
      continue;
    }
    if (ch === ";" && !inSingle && !inDouble) {
      const trimmed = current.trim();
      if (trimmed.length > 0) out.push(trimmed);
      current = "";
      continue;
    }
    current += ch;
  }
  const rest = current.trim();
  if (rest.length > 0) out.push(rest);
  return out;
}

export class SqliteDb implements Db {
  readonly backend: StorageBackend = "sqlite";
  readonly path: string;
  readonly raw: Database;
  private readonly writeLock = new AsyncMutex();
  private readonly accountLocks = new Map<string, AsyncMutex>();
  private closed = false;

  constructor(path: string = ":memory:") {
    this.path = path;
    if (path !== ":memory:") {
      const parent = dirname(path);
      if (parent && parent !== ".") {
        mkdirSync(parent, { recursive: true });
      }
    }
    this.raw = new Database(path, { create: true });
    this.applyPragmas();
  }

  private applyPragmas(): void {
    this.raw.exec("PRAGMA busy_timeout = 5000;");
    this.raw.exec("PRAGMA journal_mode = WAL;");
    this.raw.exec("PRAGMA synchronous = NORMAL;");
    this.raw.exec("PRAGMA foreign_keys = ON;");
    this.raw.exec("PRAGMA wal_autocheckpoint = 1000;");
  }

  getPragmas(): SqlitePragmaSnapshot {
    const journalRow = this.raw.query("PRAGMA journal_mode").get() as { journal_mode: string };
    const syncRow = this.raw.query("PRAGMA synchronous").get() as { synchronous: number };
    const fkRow = this.raw.query("PRAGMA foreign_keys").get() as { foreign_keys: number };
    const busyRow = this.raw.query("PRAGMA busy_timeout").get() as {
      timeout?: number;
      busy_timeout?: number;
    };
    const walRow = this.raw.query("PRAGMA wal_autocheckpoint").get() as {
      wal_autocheckpoint: number;
    };
    return {
      journal_mode: String(journalRow?.journal_mode ?? "").toLowerCase(),
      synchronous: Number(syncRow?.synchronous ?? -1),
      foreign_keys: Number(fkRow?.foreign_keys ?? -1),
      busy_timeout: Number(busyRow?.timeout ?? busyRow?.busy_timeout ?? -1),
      wal_autocheckpoint: Number(walRow?.wal_autocheckpoint ?? -1),
    };
  }

  private getAccountMutex(accountId: string): AsyncMutex {
    let m = this.accountLocks.get(accountId);
    if (!m) {
      m = new AsyncMutex();
      this.accountLocks.set(accountId, m);
    }
    return m;
  }

  private rawQuery<T>(sql: string, params: unknown[] = []): T[] {
    const { sql: q, bindings } = translatePgToSqlite(sql, params);
    const stmt = this.raw.query(q);
    return stmt.all(...bindings) as T[];
  }

  private rawExecute(sql: string, params: unknown[] = []): { changes: number } {
    const { sql: q, bindings } = translatePgToSqlite(sql, params);
    const res = this.raw.query(q).run(...bindings);
    return { changes: Number(res.changes ?? 0) };
  }

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    return this.rawQuery<T>(sql, params);
  }

  async queryOne<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T | null> {
    const rows = this.rawQuery<T>(sql, params);
    return rows[0] ?? null;
  }

  async execute(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
    return this.writeLock.run(async () => this.rawExecute(sql, params));
  }

  async transaction<T>(
    fn: (tx: DbClient) => Promise<T>,
    options: { immediate?: boolean } = {},
  ): Promise<T> {
    return this.writeLock.run(async () => {
      const beginSql = options.immediate === false ? "BEGIN" : "BEGIN IMMEDIATE";
      this.raw.exec(beginSql);
      const txClient: DbClient = {
        backend: "sqlite",
        query: async <R>(s: string, p?: unknown[]) => this.rawQuery<R>(s, p),
        queryOne: async <R>(s: string, p?: unknown[]) => this.rawQuery<R>(s, p)[0] ?? null,
        execute: async (s: string, p?: unknown[]) => this.rawExecute(s, p),
      };
      try {
        const result = await fn(txClient);
        this.raw.exec("COMMIT");
        return result;
      } catch (err) {
        try {
          this.raw.exec("ROLLBACK");
        } catch {
          // ignore secondary rollback failure
        }
        throw err;
      }
    });
  }

  async withAccountLock<T>(
    accountId: string,
    fn: (tx: DbClient) => Promise<T>,
  ): Promise<T> {
    const mutex = this.getAccountMutex(accountId);
    return mutex.run(() => this.transaction(fn, { immediate: true }));
  }

  async claimNextDispatchJob(
    workerId: string,
    leaseSeconds: number,
    nowIso: string,
  ): Promise<DispatchJobRow | null> {
    const leaseUntilIso = new Date(Date.parse(nowIso) + leaseSeconds * 1000).toISOString();
    return this.transaction(
      async (tx) => {
        const candidate = await tx.queryOne<DispatchJobRow>(
          `SELECT * FROM dispatch_jobs
           WHERE dispatch_phase IN ('queued', 'pending_media')
             AND run_at <= $1
             AND (lease_until IS NULL OR lease_until <= $1)
           ORDER BY run_at ASC, id ASC
           LIMIT 1`,
          [nowIso],
        );
        if (!candidate) return null;
        const updated = await tx.execute(
          `UPDATE dispatch_jobs
           SET leased_by = $1, lease_until = $2, heartbeat_at = $3, updated_at = $3
           WHERE id = $4
             AND dispatch_phase IN ('queued', 'pending_media')
             AND (lease_until IS NULL OR lease_until <= $3)`,
          [workerId, leaseUntilIso, nowIso, candidate.id],
        );
        if (updated.changes !== 1) return null;
        return tx.queryOne<DispatchJobRow>(`SELECT * FROM dispatch_jobs WHERE id = $1`, [
          candidate.id,
        ]);
      },
      { immediate: true },
    );
  }

  async migrate(migrationsDir: string = DEFAULT_MIGRATIONS_DIR): Promise<string[]> {
    const applied: string[] = [];
    await this.transaction(
      async (tx) => {
        await tx.execute(
          `CREATE TABLE IF NOT EXISTS schema_migrations (
             id TEXT PRIMARY KEY,
             applied_at TEXT NOT NULL
           )`,
        );
        const migrationId = "001_mktg_cloud_sqlite";
        const existing = await tx.queryOne<{ id: string }>(
          `SELECT id FROM schema_migrations WHERE id = $1`,
          [migrationId],
        );
        if (!existing) {
          const ddl = readFileSync(join(migrationsDir, "001_mktg_cloud_sqlite.sql"), "utf8");
          for (const stmt of splitSqlStatements(ddl)) {
            this.raw.exec(stmt);
          }
          await tx.execute(
            `INSERT INTO schema_migrations (id, applied_at) VALUES ($1, $2)`,
            [migrationId, new Date().toISOString()],
          );
          applied.push(migrationId);
        }
        const fkIssues = this.raw.query("PRAGMA foreign_key_check").all();
        if (fkIssues.length > 0) {
          throw new Error(`SQLite foreign_key_check failed: ${JSON.stringify(fkIssues)}`);
        }
      },
      { immediate: true },
    );
    return applied;
  }

  async healthCheck(): Promise<boolean> {
    const row = await this.queryOne<{ ok: number }>(`SELECT 1 AS ok`);
    return row?.ok === 1;
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    if (this.path !== ":memory:") {
      try {
        this.raw.exec("PRAGMA wal_checkpoint(PASSIVE);");
      } catch {
        // ignore if another connection holds a lock during shutdown
      }
    }
    this.raw.close();
  }
}

export class PostgresDb implements Db {
  readonly backend: StorageBackend = "postgres";
  private readonly pool?: PgPoolLike;
  private readonly bunSql?: InstanceType<typeof SQL>;

  constructor(source: PgPoolLike | string) {
    if (typeof source === "string") {
      this.bunSql = new SQL(source);
    } else {
      this.pool = source;
    }
  }

  private async runQuery<T>(
    sql: string,
    params: unknown[] = [],
  ): Promise<{ rows: T[]; rowCount: number }> {
    if (this.pool) {
      const res = await this.pool.query<T>(sql, params);
      return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
    }
    const rows = (await this.bunSql!.unsafe(sql, params as never[])) as T[];
    return { rows: Array.from(rows), rowCount: rows.length };
  }

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const { rows } = await this.runQuery<T>(sql, params);
    return rows;
  }

  async queryOne<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T | null> {
    const { rows } = await this.runQuery<T>(sql, params);
    return rows[0] ?? null;
  }

  async execute(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
    const { rowCount } = await this.runQuery(sql, params);
    return { changes: rowCount };
  }

  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    if (this.pool) {
      const client = await this.pool.connect();
      const txClient: DbClient = {
        backend: "postgres",
        query: async <R>(s: string, p?: unknown[]) => (await client.query<R>(s, p)).rows,
        queryOne: async <R>(s: string, p?: unknown[]) =>
          (await client.query<R>(s, p)).rows[0] ?? null,
        execute: async (s: string, p?: unknown[]) => {
          const r = await client.query(s, p);
          return { changes: r.rowCount ?? r.rows.length };
        },
      };
      try {
        await client.query("BEGIN");
        const result = await fn(txClient);
        await client.query("COMMIT");
        return result;
      } catch (err) {
        try {
          await client.query("ROLLBACK");
        } catch {
          // ignore
        }
        throw err;
      } finally {
        client.release?.();
      }
    }
    return this.bunSql!.begin(async (txSql) => {
      const txClient: DbClient = {
        backend: "postgres",
        query: async <R>(s: string, p: unknown[] = []) =>
          Array.from((await txSql.unsafe(s, p as never[])) as R[]),
        queryOne: async <R>(s: string, p: unknown[] = []) => {
          const rows = Array.from((await txSql.unsafe(s, p as never[])) as R[]);
          return rows[0] ?? null;
        },
        execute: async (s: string, p: unknown[] = []) => {
          const rows = (await txSql.unsafe(s, p as never[])) as unknown[];
          return { changes: rows.length };
        },
      };
      return fn(txClient);
    });
  }

  async withAccountLock<T>(
    accountId: string,
    fn: (tx: DbClient) => Promise<T>,
  ): Promise<T> {
    return this.transaction(async (tx) => {
      await tx.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [accountId]);
      return fn(tx);
    });
  }

  async claimNextDispatchJob(
    workerId: string,
    leaseSeconds: number,
    nowIso: string,
  ): Promise<DispatchJobRow | null> {
    const leaseUntilIso = new Date(Date.parse(nowIso) + leaseSeconds * 1000).toISOString();
    return this.queryOne<DispatchJobRow>(
      `UPDATE dispatch_jobs
       SET leased_by = $1, lease_until = $2, heartbeat_at = $3, updated_at = $3
       WHERE id = (
         SELECT id FROM dispatch_jobs
         WHERE dispatch_phase IN ('queued', 'pending_media')
           AND run_at <= $3
           AND (lease_until IS NULL OR lease_until <= $3)
         ORDER BY run_at ASC, id ASC
         FOR UPDATE SKIP LOCKED
         LIMIT 1
       )
       RETURNING *`,
      [workerId, leaseUntilIso, nowIso],
    );
  }

  async migrate(migrationsDir: string = DEFAULT_MIGRATIONS_DIR): Promise<string[]> {
    const applied: string[] = [];
    await this.transaction(async (tx) => {
      await tx.execute(
        `CREATE TABLE IF NOT EXISTS schema_migrations (
           id TEXT PRIMARY KEY,
           applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
         )`,
      );
      const migrationId = "001_mktg_cloud";
      const existing = await tx.queryOne<{ id: string }>(
        `SELECT id FROM schema_migrations WHERE id = $1`,
        [migrationId],
      );
      if (!existing) {
        const ddl = readFileSync(join(migrationsDir, "001_mktg_cloud.sql"), "utf8");
        for (const stmt of splitSqlStatements(ddl)) {
          await tx.execute(stmt);
        }
        await tx.execute(
          `INSERT INTO schema_migrations (id, applied_at) VALUES ($1, $2)`,
          [migrationId, new Date().toISOString()],
        );
        applied.push(migrationId);
      }
    });
    return applied;
  }

  async healthCheck(): Promise<boolean> {
    const row = await this.queryOne<{ ok: number }>(`SELECT 1 AS ok`);
    return Number(row?.ok) === 1;
  }

  async close(): Promise<void> {
    if (this.pool?.end) {
      await this.pool.end();
    } else if (this.bunSql) {
      await this.bunSql.close();
    }
  }
}

function isWritableDirectory(dir: string): boolean {
  try {
    if (!existsSync(dir)) return false;
    if (!statSync(dir).isDirectory()) return false;
    accessSync(dir, constants.W_OK | constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function parseSqliteDatabaseUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^postgres(?:ql)?:\/\//i.test(trimmed)) return null;
  if (trimmed === ":memory:") return ":memory:";
  if (trimmed.startsWith("sqlite://")) {
    const rest = trimmed.slice("sqlite://".length);
    return rest || null;
  }
  if (trimmed.startsWith("sqlite:")) {
    const rest = trimmed.slice("sqlite:".length);
    return rest || null;
  }
  if (trimmed.startsWith("file:")) {
    const rest = trimmed.slice("file:".length);
    return rest || null;
  }
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export function resolveSqlitePath(
  env: Record<string, string | undefined> = process.env,
  options: { primaryPath?: string; fallbackPath?: string } = {},
): string {
  const explicitPath = env.SQLITE_PATH?.trim();
  if (explicitPath) {
    return explicitPath;
  }
  if (env.DATABASE_URL) {
    const fromUrl = parseSqliteDatabaseUrl(env.DATABASE_URL);
    if (fromUrl) {
      return fromUrl;
    }
  }
  const primaryPath = options.primaryPath ?? DEFAULT_RENDER_SQLITE_PATH;
  const fallbackPath = options.fallbackPath ?? DEFAULT_LOCAL_SQLITE_PATH;
  if (isWritableDirectory(dirname(primaryPath))) {
    return primaryPath;
  }
  return fallbackPath;
}

export function createDbFromEnv(env: Record<string, string | undefined> = process.env): Db {
  const rawBackend = env.STORAGE_BACKEND?.trim();
  const backend = (rawBackend && rawBackend.length > 0 ? rawBackend : DEFAULT_STORAGE_BACKEND).toLowerCase();
  if (backend === "sqlite") {
    const path = resolveSqlitePath(env);
    return new SqliteDb(path);
  }
  if (backend === "postgres") {
    const url = env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL is required when STORAGE_BACKEND=postgres");
    }
    return new PostgresDb(url);
  }
  throw new Error(`Unsupported STORAGE_BACKEND="${backend}" (expected "sqlite" or "postgres")`);
}
