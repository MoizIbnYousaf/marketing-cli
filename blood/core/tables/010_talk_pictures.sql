-- Migration 010: a message to the CMO can have pictures.

ALTER TABLE agent_requests ADD COLUMN pictures TEXT;  -- JSON: their names. The files are in ~/.mktg/talk (lib/posts/pictures.ts)

INSERT INTO schema_version (version) VALUES (10);
