-- Owned residents: only the server adds rows; temperament is never sent to the browser
CREATE TABLE owned_residents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  data TEXT NOT NULL,
  seed INTEGER NOT NULL,
  rarity TEXT NOT NULL DEFAULT 'common',
  source TEXT NOT NULL,
  perk TEXT,
  temperament TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'collection',
  acquired INTEGER NOT NULL,
  left_at INTEGER,
  origin TEXT NOT NULL,
  legacy INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX owned_residents_user ON owned_residents (user_id, status);
CREATE UNIQUE INDEX owned_residents_origin ON owned_residents (user_id, origin);

-- Owned pieces, one row per copy; a Delivery opens into at most one
CREATE TABLE owned_pieces (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  family TEXT NOT NULL,
  fp TEXT NOT NULL,
  rarity TEXT NOT NULL,
  seed INTEGER NOT NULL,
  quirk TEXT,
  skin_id TEXT,
  acquired INTEGER NOT NULL,
  delivery_id INTEGER UNIQUE
);
CREATE INDEX owned_pieces_user ON owned_pieces (user_id);

-- Deliveries: contents rolled at grant, hidden until opened
CREATE TABLE deliveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  contents TEXT NOT NULL,
  granted INTEGER NOT NULL,
  opened INTEGER,
  origin TEXT NOT NULL
);
CREATE INDEX deliveries_user ON deliveries (user_id, opened);
CREATE UNIQUE INDEX deliveries_origin ON deliveries (user_id, origin);

-- One reward per player per Daily: the seed and every roll, kept for audits
CREATE TABLE daily_rewards (
  user_id INTEGER NOT NULL,
  puzzle_date TEXT NOT NULL,
  puzzle_id TEXT NOT NULL,
  seed INTEGER NOT NULL,
  percent INTEGER NOT NULL,
  happiness TEXT NOT NULL,
  rolls TEXT NOT NULL,
  offers TEXT NOT NULL,
  granted INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  PRIMARY KEY (user_id, puzzle_date)
) WITHOUT ROWID;

-- The one choice made from a reward; the key stops a second pick
CREATE TABLE reward_picks (
  user_id INTEGER NOT NULL,
  puzzle_date TEXT NOT NULL,
  choice TEXT NOT NULL,
  picked INTEGER NOT NULL,
  PRIMARY KEY (user_id, puzzle_date)
) WITHOUT ROWID;

-- Saved Daily residents become owned Commons; founders keep their dates; the synced rows stay as they are
INSERT INTO owned_residents (user_id, data, seed, rarity, source, perk, temperament, status, acquired, origin, legacy)
SELECT user_id,
  json_set(data, '$.source', 'daily', '$.collected', COALESCE(json_extract(data, '$.collected'), 1796020860000)),
  json_extract(data, '$.looks'), 'common', 'daily', NULL, 'threshold', 'collection',
  COALESCE(json_extract(data, '$.collected'), 1796020860000), 'sync:' || item_id, 1
FROM sync_items
WHERE kind = 'residents' AND deleted = 0 AND COALESCE(json_extract(data, '$.source'), 'daily') = 'daily';
