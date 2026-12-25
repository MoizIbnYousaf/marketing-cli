-- Migration 014: what the person said and pressed, in the order it happened, for an agent that listens the
-- whole time (mktg cmo listen --follow). The database writes each line itself, so none is forgotten,
-- whichever program made the change. A number is never used again.

CREATE TABLE stream (
  n INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,                   -- message, or the kind of the post's event, or doubt
  request_id INTEGER REFERENCES agent_requests(id) ON DELETE CASCADE,
  event_id INTEGER REFERENCES post_events(id) ON DELETE CASCADE,
  doubt_id INTEGER REFERENCES doubts(id) ON DELETE CASCADE
);
CREATE INDEX idx_stream_request ON stream(request_id);
CREATE INDEX idx_stream_event ON stream(event_id);
CREATE INDEX idx_stream_doubt ON stream(doubt_id);

-- How far each agent has heard. offered: the last line it was about to get, heard: the last one it got.
CREATE TABLE heard (
  agent TEXT PRIMARY KEY COLLATE NOCASE,
  offered INTEGER NOT NULL,
  heard INTEGER NOT NULL
);

-- What the CMO is least sure of, at exact words of a post, of a file it made or of a move of the plan.
CREATE TABLE doubts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agent TEXT NOT NULL,
  post_id INTEGER REFERENCES posts(id) ON DELETE CASCADE,
  file TEXT,                            -- its path in the project
  plan TEXT,                            -- the id of a move of the plan
  words TEXT NOT NULL,
  why TEXT NOT NULL,
  answer TEXT CHECK (answer IN ('right','wrong','said')),
  said TEXT,                            -- the person's own words
  created_at TEXT NOT NULL,
  answered_at TEXT,
  CHECK ((post_id IS NOT NULL) + (file IS NOT NULL) + (plan IS NOT NULL) = 1),
  CHECK ((answer IS NULL) = (answered_at IS NULL))
);
CREATE INDEX idx_doubts_post ON doubts(post_id);

CREATE TRIGGER stream_message AFTER INSERT ON agent_requests WHEN NEW.who = 'you'
  BEGIN INSERT INTO stream (kind, request_id) VALUES ('message', NEW.id); END;
CREATE TRIGGER stream_press AFTER INSERT ON post_events
  WHEN NEW.who = 'you' AND NEW.kind IN ('approved','skipped','undone','edited','moved','delivered')
  BEGIN INSERT INTO stream (kind, event_id) VALUES (NEW.kind, NEW.id); END;
CREATE TRIGGER stream_doubt AFTER UPDATE OF answer ON doubts WHEN NEW.answer IS NOT NULL
  BEGIN INSERT INTO stream (kind, doubt_id) VALUES ('doubt', NEW.id); END;

-- What already waits is the start of it.
INSERT INTO stream (kind, request_id) SELECT 'message', id FROM agent_requests WHERE who = 'you' AND state <> 'done' ORDER BY id;

INSERT INTO schema_version (version) VALUES (14);
