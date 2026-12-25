-- Migration 005: the service's own id of a scheduled post, so it can be taken back.

ALTER TABLE post_versions ADD COLUMN delivery_ref TEXT;

INSERT INTO schema_version (version) VALUES (5);
