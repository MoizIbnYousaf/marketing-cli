-- Migration 016: keep every post reading and every web analytics / Search Console observation.
-- Safe on both fresh databases and existing v0.14.0 (schema v15) databases with zero data loss.

-- 1. Rebuild post_results as an append-only table preserving every existing row.
CREATE TABLE post_results_v16 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  metric TEXT NOT NULL,
  value REAL NOT NULL,
  measured_at TEXT NOT NULL,
  auto INTEGER NOT NULL DEFAULT 0
);
INSERT INTO post_results_v16 (post_id, platform, metric, value, measured_at, auto)
  SELECT post_id, platform, metric, value, measured_at, auto FROM post_results;
DROP TABLE post_results;
ALTER TABLE post_results_v16 RENAME TO post_results;
CREATE INDEX idx_post_results_series
  ON post_results(post_id, platform, metric, measured_at ASC, id ASC);
CREATE INDEX idx_post_results_measured
  ON post_results(measured_at ASC, id ASC);

-- 2. Raw web analytics and Search Console answers as returned by each source, with observed_at.
CREATE TABLE IF NOT EXISTS analytics_raw_readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  query_kind TEXT NOT NULL,
  target TEXT NOT NULL,
  start_day TEXT NOT NULL DEFAULT '',
  end_day TEXT NOT NULL DEFAULT '',
  observed_at TEXT NOT NULL,
  raw_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_analytics_raw_lookup
  ON analytics_raw_readings(source, query_kind, target, observed_at DESC, id DESC);

-- 3. Per-day web analytics and Search Console observations derived from raw answers.
-- Stores both measured_day (day measured) and observed_at (time seen); newer observation counts.
CREATE TABLE IF NOT EXISTS analytics_day_readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  raw_id INTEGER NOT NULL REFERENCES analytics_raw_readings(id) ON DELETE CASCADE,
  source TEXT NOT NULL,
  target TEXT NOT NULL,
  measured_day TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  metric TEXT NOT NULL,
  value REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_analytics_day_latest
  ON analytics_day_readings(source, target, measured_day, metric, observed_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_day_raw
  ON analytics_day_readings(raw_id);

INSERT INTO schema_version (version) VALUES (16);
