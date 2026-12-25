-- Migration 011: whether a post was handed in again since the person asked for a
-- change to it. Until then a yes is to words without that change, and the person
-- says so (lib/posts/requests.ts).

ALTER TABLE agent_requests ADD COLUMN handed_in_at TEXT;

-- What is open from before: a post that changed after the message was handed in.
UPDATE agent_requests SET handed_in_at = (SELECT updated_at FROM posts WHERE posts.id = post_id)
  WHERE state <> 'done' AND EXISTS (
    SELECT 1 FROM posts WHERE posts.id = agent_requests.post_id AND posts.status <> 'working' AND posts.updated_at > agent_requests.created_at);

CREATE INDEX idx_agent_requests_change ON agent_requests(post_id) WHERE state <> 'done' AND handed_in_at IS NULL;

INSERT INTO schema_version (version) VALUES (11);
