-- Migration 018: a format tag on each post, and a backfill of untagged.
-- Safe on fresh databases and on existing v17 files. Existing posts keep every column.

ALTER TABLE posts ADD COLUMN format TEXT NOT NULL DEFAULT 'untagged';
UPDATE posts SET format = 'untagged' WHERE format IS NULL OR TRIM(format) = '';
CREATE INDEX IF NOT EXISTS idx_posts_format ON posts(format);

INSERT INTO schema_version (version) VALUES (18);
