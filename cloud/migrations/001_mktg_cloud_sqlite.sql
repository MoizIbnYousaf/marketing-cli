-- 001_mktg_cloud_sqlite.sql
-- Clean-room mktg-cloud Variant 1A SQLite WAL schema (exact 20-table equivalent of 001_mktg_cloud.sql).
-- Uses BEGIN IMMEDIATE single-writer transactions for leasing and per-account OAuth locks.

CREATE TABLE social_sets (
  id                     TEXT PRIMARY KEY,
  slug                   TEXT UNIQUE NOT NULL,
  name                   TEXT NOT NULL,
  iana_timezone          TEXT NOT NULL DEFAULT 'America/New_York',
  expected_x_handle      TEXT,
  natural_jitter_minutes INTEGER NOT NULL DEFAULT 0 CHECK (natural_jitter_minutes BETWEEN 0 AND 15),
  monthly_quota          INTEGER,
  quota_reset_day        INTEGER NOT NULL DEFAULT 1 CHECK (quota_reset_day BETWEEN 1 AND 28),
  created_at             TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at             TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE oauth_accounts (
  id                  TEXT PRIMARY KEY,
  social_set_id       TEXT NOT NULL REFERENCES social_sets(id) ON DELETE CASCADE,
  platform            TEXT NOT NULL,
  handle              TEXT NOT NULL,
  profile_url         TEXT NOT NULL DEFAULT '',
  client_id           TEXT NOT NULL DEFAULT '',
  vault_key_version   INTEGER NOT NULL DEFAULT 1,
  secrets_nonce       BLOB NOT NULL,
  secrets_ciphertext  BLOB NOT NULL,
  scopes_json         TEXT NOT NULL DEFAULT '[]',
  token_expires_at    TEXT,
  refresh_expires_at  TEXT,
  refresh_needed      INTEGER NOT NULL DEFAULT 0,
  status              TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','needs_reconnect','revoked')),
  last_refreshed_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (social_set_id, platform, handle)
);

CREATE TABLE social_set_accounts (
  social_set_id   TEXT NOT NULL REFERENCES social_sets(id) ON DELETE CASCADE,
  platform        TEXT NOT NULL,
  account_id      TEXT NOT NULL REFERENCES oauth_accounts(id) ON DELETE CASCADE,
  handle          TEXT NOT NULL DEFAULT '',
  profile_url     TEXT NOT NULL DEFAULT '',
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (social_set_id, platform, account_id)
);

CREATE TABLE sync_devices (
  device_id           TEXT PRIMARY KEY,
  social_set_id       TEXT NOT NULL REFERENCES social_sets(id) ON DELETE CASCADE,
  kind                TEXT NOT NULL CHECK (kind IN ('studio_hmac','pwa_webauthn','pwa_totp')),
  label               TEXT NOT NULL,
  vault_key_version   INTEGER NOT NULL DEFAULT 1,
  credential_nonce    BLOB NOT NULL,
  credential_blob     BLOB NOT NULL,
  can_approve         INTEGER NOT NULL DEFAULT 1,
  last_seen_at        TEXT,
  revoked_at          TEXT,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE posts (
  id                  TEXT PRIMARY KEY,
  social_set_id       TEXT NOT NULL REFERENCES social_sets(id) ON DELETE CASCADE,
  local_post_id       INTEGER,
  global_group_id     TEXT,
  conflict_of_id      TEXT REFERENCES posts(id) ON DELETE SET NULL,
  title               TEXT NOT NULL DEFAULT '',
  status              TEXT NOT NULL CHECK (status IN (
                        'idea','working','needs_you','planned','scheduled','publishing','posted','failed','late','unclear'
                      )),
  publish_state       TEXT CHECK (publish_state IN ('in_progress','finished')),
  local_schedule_wall TEXT,
  schedule_tz         TEXT NOT NULL DEFAULT 'America/New_York',
  due_at              TEXT,
  interval_in_days    INTEGER CHECK (interval_in_days IS NULL OR interval_in_days >= 1),
  last_reanchored_at  TEXT,
  rev                 INTEGER NOT NULL DEFAULT 1,
  approval_seal       TEXT,
  seal_version        INTEGER NOT NULL DEFAULT 2,
  approved_by         TEXT,
  approved_at         TEXT,
  approved_rev        INTEGER,
  scratchpad          TEXT NOT NULL DEFAULT '',
  share_slug          TEXT UNIQUE,
  may_be_out          INTEGER NOT NULL DEFAULT 0,
  detail              TEXT,
  updated_by          TEXT NOT NULL,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_cloud_posts_due ON posts(status, due_at) WHERE status IN ('scheduled','publishing');
CREATE INDEX idx_cloud_posts_social_set ON posts(social_set_id, status, due_at);

CREATE TABLE post_parts (
  post_id               TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  platform              TEXT NOT NULL,
  account_id            TEXT REFERENCES oauth_accounts(id) ON DELETE SET NULL,
  part_index            INTEGER NOT NULL CHECK (part_index >= 0 AND part_index < 50),
  text                  TEXT NOT NULL DEFAULT '',
  delay_minutes         INTEGER NOT NULL DEFAULT 0 CHECK (delay_minutes >= 0),
  media_json            TEXT NOT NULL DEFAULT '[]',
  quote_post_url        TEXT,
  hide_link_preview     INTEGER NOT NULL DEFAULT 0,
  reply_settings        TEXT,
  community_id          TEXT,
  share_with_followers  INTEGER NOT NULL DEFAULT 1,
  subscribers_only      INTEGER NOT NULL DEFAULT 0,
  paid_partnership      INTEGER NOT NULL DEFAULT 0,
  made_with_ai          INTEGER NOT NULL DEFAULT 0,
  linkedin_reshare_urn  TEXT,
  provider_options_json TEXT NOT NULL DEFAULT '{}',
  part_state            TEXT NOT NULL DEFAULT 'pending' CHECK (part_state IN (
                          'pending','armed','confirmed','published','published_with_error','failed','rolled_back'
                        )),
  published_id          TEXT,
  published_url         TEXT,
  error_detail          TEXT,
  updated_at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (post_id, platform, part_index)
);

CREATE TABLE media_assets (
  id                      TEXT PRIMARY KEY,
  social_set_id           TEXT NOT NULL REFERENCES social_sets(id) ON DELETE CASCADE,
  post_id                 TEXT REFERENCES posts(id) ON DELETE SET NULL,
  platform                TEXT,
  part_index              INTEGER NOT NULL DEFAULT 0,
  sort_order              INTEGER NOT NULL DEFAULT 0,
  r2_key                  TEXT NOT NULL,
  public_url              TEXT NOT NULL,
  mime                    TEXT NOT NULL,
  bytes                   INTEGER NOT NULL CHECK (bytes > 0),
  sha256                  TEXT NOT NULL,
  width                   INTEGER,
  height                  INTEGER,
  duration_ms             INTEGER,
  alt_text                TEXT NOT NULL DEFAULT '',
  status                  TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','ready','failed','deleted')),
  error_reason            TEXT,
  platform_media_ids_json TEXT NOT NULL DEFAULT '{}',
  expires_at              TEXT NOT NULL,
  created_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_cloud_media_post ON media_assets(post_id, platform, part_index, sort_order);

CREATE TABLE x_articles (
  post_id              TEXT PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
  content_markdown     TEXT NOT NULL,
  cover_media_id       TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  cover_media_alt      TEXT NOT NULL DEFAULT '',
  published_article_id TEXT,
  published_url        TEXT,
  updated_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE queue_schedule_rules (
  id             TEXT PRIMARY KEY,
  social_set_id  TEXT NOT NULL REFERENCES social_sets(id) ON DELETE CASCADE,
  platform       TEXT,
  weekday        TEXT NOT NULL CHECK (weekday IN ('mon','tue','wed','thu','fri','sat','sun')),
  hour           INTEGER NOT NULL CHECK (hour BETWEEN 0 AND 23),
  minute         INTEGER NOT NULL CHECK (minute BETWEEN 0 AND 59),
  jitter_minutes INTEGER NOT NULL DEFAULT 0 CHECK (jitter_minutes BETWEEN 0 AND 15),
  tag_filter     TEXT,
  enabled        INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX idx_cloud_queue_rules_set ON queue_schedule_rules(social_set_id, enabled, weekday, hour, minute);

CREATE TABLE tags (
  social_set_id TEXT NOT NULL REFERENCES social_sets(id) ON DELETE CASCADE,
  slug          TEXT NOT NULL,
  name          TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (social_set_id, slug)
);

CREATE TABLE post_tags (
  post_id       TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  social_set_id TEXT NOT NULL,
  slug          TEXT NOT NULL,
  PRIMARY KEY (post_id, slug),
  FOREIGN KEY (social_set_id, slug) REFERENCES tags(social_set_id, slug) ON DELETE CASCADE
);

CREATE TABLE post_engagements (
  id                     TEXT PRIMARY KEY,
  parent_post_id         TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  child_post_id          TEXT REFERENCES posts(id) ON DELETE SET NULL,
  target_account_id      TEXT REFERENCES oauth_accounts(id) ON DELETE SET NULL,
  kind                   TEXT NOT NULL CHECK (kind IN ('quote','auto_plug','auto_repost','first_comment','evergreen')),
  offset_seconds         INTEGER NOT NULL DEFAULT 0 CHECK (offset_seconds BETWEEN 0 AND 31536000),
  threshold_metric       TEXT,
  threshold_value        INTEGER,
  max_polls              INTEGER NOT NULL DEFAULT 3,
  polls_done             INTEGER NOT NULL DEFAULT 0,
  unrepost_after_seconds INTEGER,
  follows_parent         INTEGER NOT NULL DEFAULT 1,
  config_json            TEXT NOT NULL DEFAULT '{}',
  state                  TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting','armed','fired','cleaned','cancelled','failed')),
  armed_at               TEXT,
  executed_at            TEXT,
  remote_id              TEXT,
  updated_at             TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_cloud_engagements_parent ON post_engagements(parent_post_id, state);

CREATE TABLE automation_opt_outs (
  platform            TEXT NOT NULL,
  account_external_id TEXT NOT NULL,
  sender_external_id  TEXT NOT NULL,
  reason              TEXT NOT NULL DEFAULT 'STOP',
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (platform, account_external_id, sender_external_id)
);

CREATE TABLE comment_threads (
  id              TEXT PRIMARY KEY,
  post_id         TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  platform        TEXT NOT NULL,
  part_index      INTEGER NOT NULL DEFAULT 0,
  anchor_start    INTEGER,
  anchor_end      INTEGER,
  selected_text   TEXT,
  occurrence      INTEGER NOT NULL DEFAULT 0,
  anchor_detached INTEGER NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'unresolved' CHECK (status IN ('unresolved','resolved')),
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  resolved_at     TEXT
);
CREATE INDEX idx_cloud_comment_threads_post ON comment_threads(post_id, platform, status);

CREATE TABLE comment_messages (
  id         TEXT PRIMARY KEY,
  thread_id  TEXT NOT NULL REFERENCES comment_threads(id) ON DELETE CASCADE,
  author     TEXT NOT NULL,
  text       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE dispatch_jobs (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  job_kind          TEXT NOT NULL CHECK (job_kind IN (
                      'publish_post','publish_part','auto_plug_check','auto_repost',
                      'auto_unrepost','follows_parent_quote','evergreen_spawn',
                      'metrics_poll','follower_sync','oauth_keepalive','webhook_deliver'
                    )),
  social_set_id     TEXT NOT NULL REFERENCES social_sets(id) ON DELETE CASCADE,
  account_id        TEXT REFERENCES oauth_accounts(id) ON DELETE SET NULL,
  post_id           TEXT REFERENCES posts(id) ON DELETE CASCADE,
  part_index        INTEGER NOT NULL DEFAULT 0,
  idempotency_key   TEXT UNIQUE NOT NULL,
  dispatch_phase    TEXT NOT NULL DEFAULT 'queued' CHECK (dispatch_phase IN (
                      'queued','armed','confirmed','pending_media','finalizing','done','unclear','late','dead'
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
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_cloud_dispatch_runnable
  ON dispatch_jobs(dispatch_phase, run_at)
  WHERE dispatch_phase IN ('queued','pending_media');

CREATE TABLE webhooks (
  id                   TEXT PRIMARY KEY,
  social_set_id        TEXT NOT NULL REFERENCES social_sets(id) ON DELETE CASCADE,
  url                  TEXT NOT NULL,
  vault_key_version    INTEGER NOT NULL DEFAULT 1,
  secret_nonce         BLOB NOT NULL,
  secret_ciphertext    BLOB NOT NULL,
  events_json          TEXT NOT NULL DEFAULT '["draft.published","draft.status_changed"]',
  enabled              INTEGER NOT NULL DEFAULT 1,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE webhook_deliveries (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  webhook_id   TEXT NOT NULL REFERENCES webhooks(id) ON DELETE CASCADE,
  event        TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  attempts     INTEGER NOT NULL DEFAULT 0,
  next_try_at  TEXT,
  last_status  INTEGER,
  delivered_at TEXT
);

CREATE TABLE post_results (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id     TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  platform    TEXT NOT NULL,
  part_index  INTEGER NOT NULL DEFAULT 0,
  metric      TEXT NOT NULL,
  value       REAL NOT NULL,
  measured_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  source      TEXT NOT NULL DEFAULT 'cloud'
);
CREATE INDEX idx_cloud_results_series ON post_results(post_id, platform, part_index, metric, measured_at ASC);

CREATE TABLE follower_snapshots (
  social_set_id TEXT NOT NULL REFERENCES social_sets(id) ON DELETE CASCADE,
  platform      TEXT NOT NULL,
  account_id    TEXT NOT NULL REFERENCES oauth_accounts(id) ON DELETE CASCADE,
  day           TEXT NOT NULL,
  followers     INTEGER NOT NULL,
  observed_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  source        TEXT NOT NULL DEFAULT 'cloud',
  PRIMARY KEY (account_id, day)
);
