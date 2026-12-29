-- Migration 017: Unified Typefully + Postiz clean-room publishing parity & mktg-cloud sync.
-- Builds cleanly on 016_keep_numbers.sql with zero data loss on existing marketing.db files.
-- Note: PRAGMA foreign_keys = OFF/ON, BEGIN IMMEDIATE, PRAGMA foreign_key_check, and COMMIT
-- are owned by core/tables.blood::one() so table rebuilds stay FK-safe and atomic.

-- 1. Brand / Workspace Social Sets & Account Bindings
CREATE TABLE IF NOT EXISTS social_sets (
  id                     INTEGER PRIMARY KEY AUTOINCREMENT,
  cloud_id               TEXT UNIQUE,
  slug                   TEXT UNIQUE NOT NULL,
  name                   TEXT NOT NULL,
  iana_timezone          TEXT NOT NULL DEFAULT 'America/New_York',
  expected_x_handle      TEXT,                         -- profile-pinning guard
  natural_jitter_minutes INTEGER NOT NULL DEFAULT 0 CHECK (natural_jitter_minutes BETWEEN 0 AND 15),
  monthly_quota          INTEGER,
  quota_reset_day        INTEGER NOT NULL DEFAULT 1 CHECK (quota_reset_day BETWEEN 1 AND 28),
  created_at             TEXT NOT NULL,
  updated_at             TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS social_set_accounts (
  social_set_id   INTEGER NOT NULL REFERENCES social_sets(id) ON DELETE CASCADE,
  platform        TEXT NOT NULL,
  account_id      TEXT NOT NULL,                       -- e.g. 'x:123456789'
  handle          TEXT NOT NULL DEFAULT '',
  profile_url     TEXT NOT NULL DEFAULT '',
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','needs_reconnect','revoked')),
  refresh_needed  INTEGER NOT NULL DEFAULT 0,
  updated_at      TEXT NOT NULL,
  PRIMARY KEY (social_set_id, platform, account_id)
);

-- 2. Rebuild posts preserving every existing 004..016 column + adding unified publishing & sync columns.
-- conflict_of_id references posts(id) (NOT posts_v17) so macOS legacy_alter_table = 1 keeps all FKs
-- and 014_stream triggers valid after RENAME TO posts.
CREATE TABLE posts_v17 (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  cloud_id            TEXT UNIQUE,                     -- ULID shared with mktg-cloud
  social_set_id       INTEGER REFERENCES social_sets(id) ON DELETE SET NULL,
  global_group_id     TEXT,                            -- UUID tying sibling channels forked from Global master
  conflict_of_id      INTEGER REFERENCES posts(id) ON DELETE SET NULL,
  title               TEXT NOT NULL,
  status              TEXT NOT NULL CHECK (status IN (
                        'idea','working','needs_you','planned','scheduled','publishing','posted','failed'
                      )),
  publish_state       TEXT CHECK (publish_state IN ('in_progress','finished')),
  local_schedule_wall TEXT,                            -- 'YYYY-MM-DDTHH:MM:SS' in schedule_tz (DST-safe)
  schedule_tz         TEXT NOT NULL DEFAULT 'UTC',
  due_at              TEXT,                            -- Computed UTC RFC 3339 fire instant
  interval_in_days    INTEGER CHECK (interval_in_days IS NULL OR interval_in_days >= 1),
  last_reanchored_at  TEXT,                            -- Prevents evergreen machine-gunning (2h grace)
  rev                 INTEGER NOT NULL DEFAULT 1,
  agent               TEXT NOT NULL,
  skill               TEXT,
  doing               TEXT,
  why                 TEXT,
  say                 TEXT,
  question            TEXT,
  choices             TEXT NOT NULL DEFAULT '[]',
  checks              TEXT NOT NULL DEFAULT '[]',
  media               TEXT NOT NULL DEFAULT '[]',      -- Legacy post-level media; new writes use media_assets + post_parts
  scratchpad          TEXT NOT NULL DEFAULT '',
  share_slug          TEXT UNIQUE,
  approved_at         TEXT,
  approved_by         TEXT,                            -- 'studio:local' | 'pwa:webauthn'
  approved_rev        INTEGER,
  leaves_at           TEXT,
  undo                TEXT,
  seal                TEXT,                            -- v1 or v2 canonical cryptographic approval_seal
  seal_version        INTEGER NOT NULL DEFAULT 1,
  synced_rev          INTEGER NOT NULL DEFAULT 0,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);

INSERT INTO posts_v17 (
  id, title, status, due_at, rev, agent, skill, doing, why, say, question,
  choices, checks, media, approved_at, approved_rev, leaves_at, undo, seal, created_at, updated_at
)
SELECT
  id, title, status, due_at, rev, agent, skill, doing, why, say, question,
  choices, checks, media, approved_at, approved_rev, leaves_at, undo, seal, created_at, updated_at
FROM posts;

DROP TABLE posts;
ALTER TABLE posts_v17 RENAME TO posts;
CREATE INDEX idx_posts_status_due ON posts(status, due_at);
CREATE INDEX idx_posts_social_set ON posts(social_set_id, status, due_at);
CREATE INDEX idx_posts_global_group ON posts(global_group_id);

-- 3. Ordered Per-Channel Thread & Delayed-Comment Cards
CREATE TABLE IF NOT EXISTS post_parts (
  post_id               INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  platform              TEXT NOT NULL,                 -- 'global' for master tab, or concrete platform id
  part_index            INTEGER NOT NULL CHECK (part_index >= 0 AND part_index < 50),
  text                  TEXT NOT NULL DEFAULT '',
  delay_minutes         INTEGER NOT NULL DEFAULT 0 CHECK (delay_minutes >= 0),
  media_json            TEXT NOT NULL DEFAULT '[]',    -- JSON array of media_assets.id ordered for this card
  quote_post_url        TEXT,
  hide_link_preview     INTEGER NOT NULL DEFAULT 0,
  reply_settings        TEXT CHECK (reply_settings IN ('everyone','following','mentionedUsers','subscribers','verified')),
  community_id          TEXT,
  share_with_followers  INTEGER NOT NULL DEFAULT 1,
  subscribers_only      INTEGER NOT NULL DEFAULT 0,
  paid_partnership      INTEGER NOT NULL DEFAULT 0,
  made_with_ai          INTEGER NOT NULL DEFAULT 0,
  linkedin_reshare_urn  TEXT,
  provider_options_json TEXT NOT NULL DEFAULT '{}',    -- Platform-specific validated DTO fields
  part_state            TEXT NOT NULL DEFAULT 'pending' CHECK (part_state IN (
                          'pending','armed','confirmed','published','published_with_error','failed','rolled_back'
                        )),
  published_id          TEXT,                          -- Persisted immediately after EACH card succeeds
  published_url         TEXT,
  error_detail          TEXT,
  updated_at            TEXT NOT NULL,
  PRIMARY KEY (post_id, platform, part_index)
);

-- 4. Media Assets (Local + R2 Staged + Platform Media ID Cache)
CREATE TABLE IF NOT EXISTS media_assets (
  id                      TEXT PRIMARY KEY,            -- UUID v4
  social_set_id           INTEGER REFERENCES social_sets(id) ON DELETE SET NULL,
  post_id                 INTEGER REFERENCES posts(id) ON DELETE SET NULL,
  platform                TEXT,
  part_index              INTEGER NOT NULL DEFAULT 0,
  sort_order              INTEGER NOT NULL DEFAULT 0,
  local_path              TEXT,                        -- Relative path strictly inside project root
  r2_key                  TEXT,
  public_url              TEXT,
  mime                    TEXT NOT NULL,
  bytes                   INTEGER NOT NULL CHECK (bytes > 0),
  sha256                  TEXT NOT NULL,
  width                   INTEGER,
  height                  INTEGER,
  duration_ms             INTEGER,
  alt_text                TEXT NOT NULL DEFAULT '',
  status                  TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('pending','processing','ready','failed','deleted')),
  error_reason            TEXT,
  platform_media_ids_json TEXT NOT NULL DEFAULT '{}',  -- {"x":{"id":"...","expiresAt":"..."}}
  expires_at              TEXT,
  created_at              TEXT NOT NULL,
  updated_at              TEXT NOT NULL
);
CREATE INDEX idx_media_assets_post ON media_assets(post_id, platform, part_index, sort_order);

-- 5. Standalone X Articles (references media_assets)
CREATE TABLE IF NOT EXISTS x_articles (
  post_id              INTEGER PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
  content_markdown     TEXT NOT NULL,
  cover_media_id       TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  cover_media_alt      TEXT NOT NULL DEFAULT '',
  published_article_id TEXT,
  published_url        TEXT,
  updated_at           TEXT NOT NULL
);

-- 6. Weekly Queue Rules & Tags
CREATE TABLE IF NOT EXISTS queue_schedule_rules (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  social_set_id  INTEGER NOT NULL REFERENCES social_sets(id) ON DELETE CASCADE,
  platform       TEXT,                                 -- NULL applies to entire social set
  weekday        TEXT NOT NULL CHECK (weekday IN ('mon','tue','wed','thu','fri','sat','sun')),
  hour           INTEGER NOT NULL CHECK (hour BETWEEN 0 AND 23),
  minute         INTEGER NOT NULL CHECK (minute BETWEEN 0 AND 59),
  jitter_minutes INTEGER NOT NULL DEFAULT 0 CHECK (jitter_minutes BETWEEN 0 AND 15),
  tag_filter     TEXT,
  enabled        INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX idx_queue_rules_set ON queue_schedule_rules(social_set_id, enabled, weekday, hour, minute);

CREATE TABLE IF NOT EXISTS tags (
  slug       TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  color      TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS post_tags (
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  slug    TEXT NOT NULL REFERENCES tags(slug) ON DELETE CASCADE,
  PRIMARY KEY (post_id, slug)
);

-- 7. Growth Automations & Account-Level Opt-Out Registry
CREATE TABLE IF NOT EXISTS post_engagements (
  id                     INTEGER PRIMARY KEY AUTOINCREMENT,
  cloud_id               TEXT UNIQUE,
  parent_post_id         INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  child_post_id          INTEGER REFERENCES posts(id) ON DELETE SET NULL,
  target_account_id      TEXT,                         -- Allows cross-social-set quotes/reposts
  kind                   TEXT NOT NULL CHECK (kind IN ('quote','auto_plug','auto_repost','first_comment','evergreen')),
  offset_seconds         INTEGER NOT NULL DEFAULT 0 CHECK (offset_seconds BETWEEN 0 AND 31536000),
  threshold_metric       TEXT CHECK (threshold_metric IN ('likes','reposts','replies')),
  threshold_value        INTEGER CHECK (threshold_value IS NULL OR threshold_value >= 1),
  max_polls              INTEGER NOT NULL DEFAULT 3,
  polls_done             INTEGER NOT NULL DEFAULT 0,
  unrepost_after_seconds INTEGER,                      -- Default 43200 (12h) for auto_repost
  follows_parent         INTEGER NOT NULL DEFAULT 1,
  config_json            TEXT NOT NULL DEFAULT '{}',
  state                  TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN (
                           'waiting','armed','fired','cleaned','cancelled','failed'
                         )),
  armed_at               TEXT,
  executed_at            TEXT,
  remote_id              TEXT,
  updated_at             TEXT NOT NULL
);
CREATE INDEX idx_engagements_parent ON post_engagements(parent_post_id, state);

CREATE TABLE IF NOT EXISTS automation_opt_outs (
  platform            TEXT NOT NULL,
  account_external_id TEXT NOT NULL,                   -- Survives OAuth reconnects
  sender_external_id  TEXT NOT NULL,
  reason              TEXT NOT NULL DEFAULT 'STOP',
  created_at          TEXT NOT NULL,
  PRIMARY KEY (platform, account_external_id, sender_external_id)
);

-- 8. Offset-Anchored Review Comment Threads (serialized to <typ:comment-thread> at API/MCP boundary)
CREATE TABLE IF NOT EXISTS comment_threads (
  id              TEXT PRIMARY KEY,                    -- lowercase UUID v4
  post_id         INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  platform        TEXT NOT NULL,
  part_index      INTEGER NOT NULL DEFAULT 0,
  anchor_start    INTEGER,                             -- Unicode codepoint start offset
  anchor_end      INTEGER,                             -- Unicode codepoint end offset
  selected_text   TEXT,
  occurrence      INTEGER NOT NULL DEFAULT 0,
  anchor_detached INTEGER NOT NULL DEFAULT 0,          -- Set to 1 if text edit invalidates anchor
  status          TEXT NOT NULL DEFAULT 'unresolved' CHECK (status IN ('unresolved','resolved')),
  created_at      TEXT NOT NULL,
  resolved_at     TEXT
);
CREATE INDEX idx_comment_threads_post ON comment_threads(post_id, platform, status);

CREATE TABLE IF NOT EXISTS comment_messages (
  id         TEXT PRIMARY KEY,
  thread_id  TEXT NOT NULL REFERENCES comment_threads(id) ON DELETE CASCADE,
  author     TEXT NOT NULL,
  text       TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 9. Durable Dispatch Queue & HMAC-SHA256 Webhooks
CREATE TABLE IF NOT EXISTS dispatch_jobs (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  job_kind          TEXT NOT NULL CHECK (job_kind IN (
                      'publish_post','publish_part','auto_plug_check','auto_repost',
                      'auto_unrepost','follows_parent_quote','evergreen_spawn',
                      'metrics_poll','follower_sync','oauth_keepalive','webhook_deliver'
                    )),
  social_set_id     INTEGER REFERENCES social_sets(id) ON DELETE CASCADE,
  account_id        TEXT,
  post_id           INTEGER REFERENCES posts(id) ON DELETE CASCADE,
  part_index        INTEGER NOT NULL DEFAULT 0,
  idempotency_key   TEXT UNIQUE NOT NULL,
  dispatch_phase    TEXT NOT NULL DEFAULT 'queued' CHECK (dispatch_phase IN (
                      'queued','armed','confirmed','pending_media','finalizing','done','unclear','dead'
                    )),
  pending_data_json TEXT NOT NULL DEFAULT '{}',
  pending_checks    INTEGER NOT NULL DEFAULT 0,
  run_at            TEXT NOT NULL,
  attempts          INTEGER NOT NULL DEFAULT 0,
  max_attempts      INTEGER NOT NULL DEFAULT 8,
  leased_by         TEXT,
  lease_until       TEXT,
  heartbeat_at      TEXT,
  last_error        TEXT,
  payload_json      TEXT NOT NULL DEFAULT '{}',
  updated_at        TEXT NOT NULL
);
CREATE INDEX idx_dispatch_jobs_due ON dispatch_jobs(dispatch_phase, run_at);

CREATE TABLE IF NOT EXISTS webhooks (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  social_set_id        INTEGER REFERENCES social_sets(id) ON DELETE CASCADE,
  url                  TEXT NOT NULL,
  secret_ref           TEXT NOT NULL,                  -- Local keychain ref or encrypted blob
  events_json          TEXT NOT NULL DEFAULT '["draft.published","draft.status_changed"]',
  enabled              INTEGER NOT NULL DEFAULT 1,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  created_at           TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  webhook_id   INTEGER NOT NULL REFERENCES webhooks(id) ON DELETE CASCADE,
  event        TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  attempts     INTEGER NOT NULL DEFAULT 0,
  next_try_at  TEXT,
  last_status  INTEGER,
  delivered_at TEXT
);

-- 10. Enriched Append-Only Analytics (extends 016_keep_numbers.sql)
ALTER TABLE post_results ADD COLUMN part_index INTEGER NOT NULL DEFAULT 0;
ALTER TABLE post_results ADD COLUMN source TEXT NOT NULL DEFAULT 'direct';
CREATE INDEX IF NOT EXISTS idx_post_results_part
  ON post_results(post_id, platform, part_index, metric, measured_at ASC, id ASC);

CREATE TABLE IF NOT EXISTS follower_snapshots (
  social_set_id INTEGER REFERENCES social_sets(id) ON DELETE SET NULL,
  platform      TEXT NOT NULL,
  account_id    TEXT NOT NULL,
  day           TEXT NOT NULL,                         -- 'YYYY-MM-DD' UTC
  followers     INTEGER NOT NULL,
  observed_at   TEXT NOT NULL,
  source        TEXT NOT NULL DEFAULT 'direct',
  PRIMARY KEY (account_id, day)
);

-- 11. Local Sync State Bookkeeping
CREATE TABLE IF NOT EXISTS cloud_sync_state (
  key        TEXT PRIMARY KEY,                         -- 'cloud_url', 'device_id', 'last_cursor'
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT INTO schema_version (version) VALUES (17);
