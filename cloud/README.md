# mktg-cloud

Clean-room, MIT-licensed self-hosted cloud relay for Marketing Studio running on Render.com + Cloudflare R2 + Standalone Mobile Approval PWA. Zero AGPL dependencies, zero external runtime dependencies beyond Bun's built-in standard library (`Bun.serve`, `bun:sqlite`, `Bun.SQL`, `node:crypto`).

## Supported Render.com Topologies

1. **Variant 1A: Ultra-Lean Founder Stack (Primary Default, `$7.50/mo`, SQLite WAL on Render Persistent Disk)**
   - Blueprint: [`render-lean-founder.yaml`](./render-lean-founder.yaml) (also mirrored at [`render.yaml`](./render.yaml))
   - Starter Web Service (`$7/mo`, `0.5c-512mb`) + `2 GB` Render Persistent Disk mounted at `/var/data` (`$0.50/mo`).
   - Defaults to `STORAGE_BACKEND=sqlite` and `SQLITE_PATH=/var/data/mktg-cloud.db` (automatically falling back to `./data/mktg-cloud.db` in local dev when `/var/data` is not writable).
   - Configures every SQLite connection with `PRAGMA journal_mode = WAL`, `PRAGMA synchronous = NORMAL`, `PRAGMA foreign_keys = ON`, `PRAGMA busy_timeout = 5000`, and `PRAGMA wal_autocheckpoint = 1000`, with `BEGIN IMMEDIATE` serialization for OAuth token refresh locks and dispatch job leasing.
   - Deploys safely via `preDeployCommand: /usr/local/bin/mktg-cloud migrate` and `maxShutdownDelaySeconds: 300` for graceful `SIGTERM` drain (~5-15s restart blip per push when a Persistent Disk is attached).
2. **Variant 1B: Zero-Downtime Founder Stack (Optional Upgrade, `$13.30/mo` at 1 GB PG or `$14.50/mo` at 5 GB PG)**
   - Same codebase with `STORAGE_BACKEND=postgres` and `DATABASE_URL`.
   - In [`render-lean-founder.yaml`](./render-lean-founder.yaml), uncomment the `databases:` block (Render Postgres 16 `basic-256mb`, `diskSizeGB: 1`, `ipAllowList: []`), remove `disk:` and `SQLITE_PATH`, switch `STORAGE_BACKEND` to `postgres`, and uncomment `DATABASE_URL`.
   - Restores stateless true zero-downtime deploys, 3-day PITR, PostgreSQL `FOR UPDATE SKIP LOCKED` dispatch leasing, and `pg_advisory_xact_lock` OAuth locks.
3. **Architecture 2: Multi-Brand Scale-Out (Optional Upgrade, `$32.50/mo` to `$70.50/mo`)**
   - Blueprint: [`render-scale-out.yaml`](./render-scale-out.yaml)
   - Dedicated API service + dedicated Worker service + Render Postgres 16 (`diskSizeGB: 5`) + Render Key Value (`256mb`) + 5-minute Watchdog Cron.

## Required Secrets (Set in Render Dashboard)

Generate 32-byte random base64 secrets locally:

```sh
openssl rand -base64 32
```

- `MKTG_VAULT_KEY_V1`: 32-byte base64 AES-256-GCM master key (mandatory; service fails closed if missing).
- `MKTG_VAULT_ACTIVE_VERSION`: `"1"` (bump to `"2"` alongside `MKTG_VAULT_KEY_V2` for zero-downtime key rotation).
- `MKTG_SEAL_KEY`: 32-byte base64 HMAC key used to compute and verify `approval_seal` v2.
- `MKTG_PUBLIC_URL`: Public HTTPS origin (for example `https://cloud.yourdomain.com`).
- `R2_ENDPOINT`: `https://<cloudflare-account-id>.r2.cloudflarestorage.com`
- `R2_BUCKET`: Cloudflare R2 bucket name (default `mktg-cloud-media`).
- `R2_PUBLIC_BASE_URL`: Public bucket or custom domain URL (for example `https://media.yourdomain.com`).
- `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`: Cloudflare R2 S3 API token with read/write scope on `R2_BUCKET`.
- `HEALTHCHECKS_PING_URL`: Optional Healthchecks.io ping URL (`$0` free tier dead-man's switch).

## Cloudflare R2 Setup ($0/mo Free Tier)

1. Create a Cloudflare R2 bucket (`mktg-cloud-media`) and attach a custom domain (`media.yourdomain.com`) with `Accept-Ranges: bytes` enabled.
2. Add a 30-day object lifecycle rule on staging prefixes to keep usage well inside the 10 GB free tier ($0 egress).
3. Create an R2 API token scoped to the bucket and copy `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_ENDPOINT` into Render secrets.

## CLI Subcommands

- `mktg-cloud migrate`: Runs transactional SQL migrations (`001_mktg_cloud_sqlite.sql` by default for SQLite WAL, or `001_mktg_cloud.sql` when `STORAGE_BACKEND=postgres`) tracked in `schema_migrations`.
- `mktg-cloud serve`: Starts the HTTP server (`/healthz`, `/v1/sync/*`, `/v1/media/*`, `/pwa/*`, `/mcp`, `/.well-known/*`) using SQLite WAL by default, and in `single-node` or `worker` mode runs the 10-second scheduler loop plus graceful `SIGTERM` drain.
- `mktg-cloud watchdog`: Reaps stale leases (re-queuing pre-arm crashes and parking post-arm crashes in `unclear` with zero retry), runs 60-day idle OAuth keepalive, marks overdue posts (>3h `LATE_AFTER`) as `late`, and pings Healthchecks.io.

## Local Development and Tests

When `STORAGE_BACKEND` and `SQLITE_PATH` are unset in local development, `mktg-cloud` defaults to SQLite WAL and falls back from `/var/data/mktg-cloud.db` to `./data/mktg-cloud.db` automatically.

```sh
cd cloud
bun run migrate
bun test
```
