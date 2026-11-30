-- One-way friends: a player follows another, no request to accept
CREATE TABLE friends (
  user_id INTEGER NOT NULL,
  friend_id INTEGER NOT NULL,
  added INTEGER NOT NULL,
  PRIMARY KEY (user_id, friend_id)
) WITHOUT ROWID;
-- Deleting an account removes it from other lists too
CREATE INDEX friends_friend ON friends (friend_id);

-- Badge look: a rubber stamp or a sticker
ALTER TABLE badges ADD COLUMN style TEXT NOT NULL DEFAULT 'stamp';

