-- Migration 015: scalable SQLite WAL store for SEO site audits, internal link graph,
-- rank history, AEO visibility cells, and 90-day auto-pruned research log.
-- Additive only: safe on both fresh databases and existing v0.12.x databases.

CREATE TABLE IF NOT EXISTS seo_audits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  start_url TEXT NOT NULL,
  scope_key TEXT NOT NULL,
  pages_count INTEGER NOT NULL DEFAULT 0,
  stops INTEGER NOT NULL DEFAULT 0,
  hurts INTEGER NOT NULL DEFAULT 0,
  tidy INTEGER NOT NULL DEFAULT 0,
  rendered INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_seo_audits_scope_created
  ON seo_audits(scope_key, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_seo_audits_start_url
  ON seo_audits(start_url, created_at DESC);

CREATE TABLE IF NOT EXISTS seo_pages (
  audit_id INTEGER NOT NULL REFERENCES seo_audits(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  status INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL DEFAULT '',
  meta_desc TEXT NOT NULL DEFAULT '',
  canonical TEXT,
  word_count INTEGER NOT NULL DEFAULT 0,
  ttfb_ms INTEGER NOT NULL DEFAULT 0,
  depth INTEGER,
  indexable INTEGER NOT NULL DEFAULT 1,
  json_ld_types TEXT NOT NULL DEFAULT '[]',
  og_complete INTEGER NOT NULL DEFAULT 0,
  hreflang_count INTEGER NOT NULL DEFAULT 0,
  lcp_ms INTEGER,
  cls REAL,
  in_links INTEGER NOT NULL DEFAULT 0,
  out_links INTEGER NOT NULL DEFAULT 0,
  content_hash TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (audit_id, url)
);
CREATE INDEX IF NOT EXISTS idx_seo_pages_audit_status
  ON seo_pages(audit_id, status);
CREATE INDEX IF NOT EXISTS idx_seo_pages_audit_depth
  ON seo_pages(audit_id, depth);
CREATE INDEX IF NOT EXISTS idx_seo_pages_audit_indexable
  ON seo_pages(audit_id, indexable);
CREATE INDEX IF NOT EXISTS idx_seo_pages_audit_inlinks
  ON seo_pages(audit_id, in_links);
CREATE INDEX IF NOT EXISTS idx_seo_pages_audit_hash
  ON seo_pages(audit_id, content_hash);

CREATE TABLE IF NOT EXISTS seo_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  audit_id INTEGER NOT NULL REFERENCES seo_audits(id) ON DELETE CASCADE,
  from_url TEXT NOT NULL,
  to_url TEXT NOT NULL,
  anchor_text TEXT NOT NULL DEFAULT '',
  is_internal INTEGER NOT NULL DEFAULT 1,
  is_nofollow INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_seo_links_audit_from
  ON seo_links(audit_id, from_url);
CREATE INDEX IF NOT EXISTS idx_seo_links_audit_to
  ON seo_links(audit_id, to_url);
CREATE INDEX IF NOT EXISTS idx_seo_links_audit_internal
  ON seo_links(audit_id, is_internal, to_url);

CREATE TABLE IF NOT EXISTS seo_ranks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  checked_at TEXT NOT NULL,
  query TEXT NOT NULL,
  domain TEXT NOT NULL,
  market TEXT NOT NULL,
  device TEXT NOT NULL DEFAULT 'desktop',
  position REAL,
  url TEXT,
  serp_features TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS idx_seo_ranks_lookup
  ON seo_ranks(domain, market, device, query, checked_at DESC);
CREATE INDEX IF NOT EXISTS idx_seo_ranks_checked
  ON seo_ranks(checked_at DESC);

CREATE TABLE IF NOT EXISTS aeo_cells (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL,
  checked_at TEXT NOT NULL,
  question_id TEXT NOT NULL,
  engine TEXT NOT NULL,
  branded INTEGER NOT NULL DEFAULT 0,
  mentioned INTEGER NOT NULL DEFAULT 0,
  cited INTEGER NOT NULL DEFAULT 0,
  recommended INTEGER,
  first_mention INTEGER,
  citations_json TEXT NOT NULL DEFAULT '[]',
  UNIQUE (run_id, question_id, engine)
);
CREATE INDEX IF NOT EXISTS idx_aeo_cells_run
  ON aeo_cells(run_id);
CREATE INDEX IF NOT EXISTS idx_aeo_cells_question_engine
  ON aeo_cells(question_id, engine, checked_at DESC);
CREATE INDEX IF NOT EXISTS idx_aeo_cells_checked
  ON aeo_cells(checked_at DESC);

CREATE TABLE IF NOT EXISTS seo_research_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  target TEXT NOT NULL,
  market TEXT NOT NULL DEFAULT '',
  summary_json TEXT NOT NULL DEFAULT '{}',
  cost_cents INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_seo_research_lookup
  ON seo_research_log(kind, target, market, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_seo_research_created
  ON seo_research_log(created_at);

INSERT INTO schema_version (version) VALUES (15);
