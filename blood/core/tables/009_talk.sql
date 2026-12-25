-- Migration 009: the talk with the CMO. What the person says is a request, as
-- before. The CMO's lines stand in the same table, always done, so both sides
-- have one order.

ALTER TABLE agent_requests ADD COLUMN who TEXT NOT NULL DEFAULT 'you' CHECK (who IN ('you','cmo'));
ALTER TABLE agent_requests ADD COLUMN passed_on_by TEXT;  -- the agent that passed it on. Null when the person wrote it in Studio
ALTER TABLE agent_requests ADD COLUMN about TEXT;         -- JSON: what the person pointed at
ALTER TABLE agent_requests ADD COLUMN choices TEXT;       -- JSON: the answers to tap under a question of the CMO
ALTER TABLE agent_requests ADD COLUMN answers INTEGER REFERENCES agent_requests(id) ON DELETE SET NULL;
ALTER TABLE agent_requests ADD COLUMN seen_by TEXT;       -- the CMO that got it. Null again when the role changes hands
ALTER TABLE agent_requests ADD COLUMN begun_at TEXT;      -- when that CMO first did something after it
CREATE INDEX idx_agent_requests_answers ON agent_requests(answers) WHERE answers IS NOT NULL;

-- An answer is a line of the CMO now, and stands nowhere else.
INSERT INTO agent_requests (who, state, agent, post_id, text, answers, created_at, updated_at)
  SELECT 'cmo', 'done', agent, post_id, reply, id, updated_at, updated_at FROM agent_requests WHERE reply <> '' ORDER BY updated_at, id;
ALTER TABLE agent_requests DROP COLUMN reply;

INSERT INTO schema_version (version) VALUES (9);
