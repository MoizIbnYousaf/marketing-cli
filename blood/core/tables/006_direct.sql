-- Migration 006: posts this computer sends by itself.

-- What the agent chose for this platform: JSON { account?, title?, ...settings }.
ALTER TABLE post_versions ADD COLUMN options TEXT NOT NULL DEFAULT '{}';
-- For a failed version: 'retry' (it is not out) or 'look' (it may be, and only a person can say).
ALTER TABLE post_versions ADD COLUMN delivery_needs TEXT;
-- How many of its result times have passed: an hour, a day, three days and a week.
ALTER TABLE post_versions ADD COLUMN delivery_readings INTEGER NOT NULL DEFAULT 0;

-- 1 for a number Studio read itself. One that an agent or the person reported is never replaced by it.
ALTER TABLE post_results ADD COLUMN auto INTEGER NOT NULL DEFAULT 0;

INSERT INTO schema_version (version) VALUES (6);
