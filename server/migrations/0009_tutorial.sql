-- How to play: finished or skipped once on the account
ALTER TABLE users ADD COLUMN tutorial_seen INTEGER NOT NULL DEFAULT 0;
