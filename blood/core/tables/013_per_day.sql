-- Migration 013: how many posts a day the person lets go out by themselves at a
-- place. 0: they want to be asked each time. NULL: they were not asked yet.

ALTER TABLE post_rules ADD COLUMN per_day INTEGER;

-- Each post that went out by itself, and for when. It stays when the post is
-- deleted, so that the day does not get a place back.
CREATE TABLE post_rule_uses (
  platform TEXT NOT NULL,
  post_id INTEGER NOT NULL,
  due_at TEXT NOT NULL,
  PRIMARY KEY (platform, post_id)
);

INSERT INTO schema_version (version) VALUES (13);
