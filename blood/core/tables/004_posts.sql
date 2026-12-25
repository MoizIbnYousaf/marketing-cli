-- Migration 004: posts, moved along by agents and approved by the person.

CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('idea','working','needs_you','scheduled','posted','failed')),
  due_at TEXT,                          -- ISO 8601, UTC
  rev INTEGER NOT NULL DEFAULT 1,
  agent TEXT NOT NULL,
  skill TEXT,
  doing TEXT,
  why TEXT,
  say TEXT,                             -- the agent's last sentence to the person
  question TEXT,
  choices TEXT NOT NULL DEFAULT '[]',   -- JSON string[]
  checks TEXT NOT NULL DEFAULT '[]',    -- JSON string[]
  media TEXT NOT NULL DEFAULT '[]',     -- JSON PostMedia[]
  approved_at TEXT,
  approved_rev INTEGER,
  leaves_at TEXT,
  undo TEXT,                            -- JSON snapshot from before the person's last change
  seal TEXT,                            -- proof that the yes was given on this computer (lib/posts/seal.ts)
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_posts_status_due ON posts(status, due_at);

CREATE TABLE IF NOT EXISTS post_versions (
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  text TEXT NOT NULL,
  edited_by TEXT NOT NULL CHECK (edited_by IN ('agent','you')),
  delivery_state TEXT NOT NULL DEFAULT 'none',
  delivery_adapter TEXT,
  delivery_detail TEXT,
  delivery_url TEXT,
  delivery_at TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (post_id, platform)
);

CREATE TABLE IF NOT EXISTS post_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  who TEXT NOT NULL,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  change TEXT,                          -- JSON { platform, before, after }
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_post_events_post ON post_events(post_id, id);

CREATE TABLE IF NOT EXISTS agent_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER REFERENCES posts(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open','taken','done')),
  agent TEXT,
  reply TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_agent_requests_state ON agent_requests(state, id);

CREATE TABLE IF NOT EXISTS agent_presence (
  agent TEXT PRIMARY KEY,
  doing TEXT NOT NULL,
  post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,
  listening INTEGER NOT NULL DEFAULT 0,
  last_seen_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS post_rules (
  platform TEXT PRIMARY KEY,
  mode TEXT NOT NULL DEFAULT 'ask' CHECK (mode IN ('ask','auto')),
  adapter TEXT,
  seal TEXT,                            -- as on posts
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS post_results (
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  metric TEXT NOT NULL,
  value REAL NOT NULL,
  measured_at TEXT NOT NULL,
  PRIMARY KEY (post_id, platform, metric)
);

CREATE TABLE IF NOT EXISTS learnings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  headline TEXT NOT NULL,
  changes TEXT NOT NULL DEFAULT '[]',   -- JSON string[]
  created_at TEXT NOT NULL
);

INSERT INTO schema_version (version) VALUES (4);
