-- Migration 007: who runs the marketing. One agent at a time, and everyone who did before.

CREATE TABLE cmo_terms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agent TEXT NOT NULL COLLATE NOCASE,
  app TEXT,                             -- the program it runs in, as the person knows it
  because TEXT,
  given INTEGER NOT NULL DEFAULT 0,     -- 1 when the person handed it over in the app
  since TEXT NOT NULL,
  until TEXT,                           -- null while it lasts
  ended TEXT CHECK (ended IN ('replaced','left')),
  CHECK ((until IS NULL) = (ended IS NULL))
);
CREATE UNIQUE INDEX one_cmo ON cmo_terms ((until IS NULL)) WHERE until IS NULL;

ALTER TABLE agent_presence ADD COLUMN app TEXT;
-- Who had this request before the role changed hands, so the next one knows it was begun.
ALTER TABLE agent_requests ADD COLUMN begun_by TEXT;

INSERT INTO schema_version (version) VALUES (7);
