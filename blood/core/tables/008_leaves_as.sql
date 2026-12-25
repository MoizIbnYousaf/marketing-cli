-- Migration 008: the yes covers in whose name a version leaves.

-- The id of the account, 'yours' when the person posts it, 'sign-in' when it waits for an account.
ALTER TABLE post_versions ADD COLUMN leaves_as TEXT;

INSERT INTO schema_version (version) VALUES (8);
