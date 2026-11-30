-- Last username change, for the once a day limit
ALTER TABLE users ADD COLUMN username_changed INTEGER;
-- Pinned showcase badge ids as JSON, null for the newest three
ALTER TABLE users ADD COLUMN showcase TEXT;

-- Profile stats and recent dailies per player
CREATE INDEX results_user ON results (user_id, ranked, puzzle_date);

-- Synced Collection and residents, one row per item; deleted rows carry the deletion to other devices
DROP TABLE collections;
DROP TABLE residents;
CREATE TABLE sync_items (
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  item_id TEXT NOT NULL,
  updated INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  data TEXT,
  PRIMARY KEY (user_id, kind, item_id)
) WITHOUT ROWID;

-- Badges and who holds them
CREATE TABLE badges (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  art TEXT NOT NULL,
  colour TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE user_badges (
  user_id INTEGER NOT NULL,
  badge_id TEXT NOT NULL,
  granted INTEGER NOT NULL,
  note TEXT,
  PRIMARY KEY (user_id, badge_id)
);
CREATE INDEX user_badges_badge ON user_badges (badge_id);

INSERT INTO badges (id, name, description, art, colour, created)
VALUES ('creator', 'Creator', 'Made Arco.', 'creator', '#2b2b2b', CAST(strftime('%s', 'now') AS INTEGER) * 1000);
