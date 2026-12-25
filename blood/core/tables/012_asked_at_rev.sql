-- Migration 012: which rev a post had when the person asked for a change to it.
-- While it still has that one, no agent can hand it in as changed
-- (lib/posts/requests.ts). Of what was asked before this, nobody knows.

ALTER TABLE agent_requests ADD COLUMN rev INTEGER;

INSERT INTO schema_version (version) VALUES (12);
