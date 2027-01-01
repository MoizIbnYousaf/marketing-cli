-- Migration 019: past posts and media, with metrics captured over time, so a clip can be ranked for reuse.
-- Safe on fresh databases and on existing v18 files. Unknown metrics are not stored as 0.

CREATE TABLE IF NOT EXISTS inventory_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform TEXT NOT NULL,
  remote_id TEXT NOT NULL,
  url TEXT NOT NULL DEFAULT '',
  posted_at TEXT NOT NULL DEFAULT '',
  text TEXT NOT NULL DEFAULT '',
  account TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  UNIQUE(platform, remote_id)
);
CREATE INDEX IF NOT EXISTS idx_inventory_posts_platform ON inventory_posts(platform, posted_at);

CREATE TABLE IF NOT EXISTS inventory_media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES inventory_posts(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL DEFAULT '',
  filename TEXT NOT NULL DEFAULT '',
  sha256 TEXT NOT NULL DEFAULT '',
  local_path TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_inventory_media_post ON inventory_media(post_id);
CREATE INDEX IF NOT EXISTS idx_inventory_media_hash ON inventory_media(sha256);
CREATE INDEX IF NOT EXISTS idx_inventory_media_name ON inventory_media(filename);

CREATE TABLE IF NOT EXISTS inventory_metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES inventory_posts(id) ON DELETE CASCADE,
  metric TEXT NOT NULL,
  value REAL NOT NULL,
  captured_at TEXT NOT NULL,
  source TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_inventory_metrics_latest
  ON inventory_metrics(post_id, metric, captured_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS inventory_published (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sha256 TEXT NOT NULL DEFAULT '',
  filename TEXT NOT NULL DEFAULT '',
  media_id TEXT NOT NULL DEFAULT '',
  platform TEXT NOT NULL,
  remote_id TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  noted_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_inventory_published_hash ON inventory_published(sha256, platform);
CREATE INDEX IF NOT EXISTS idx_inventory_published_name ON inventory_published(filename, platform);

INSERT INTO schema_version (version) VALUES (19);
