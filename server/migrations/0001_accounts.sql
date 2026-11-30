-- Players: AUTOINCREMENT so a deleted id is never handed out again
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL,
  username_key TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  avatar TEXT,
  created INTEGER NOT NULL
);

-- Sessions keep the SHA-256 of the token, never the token
CREATE TABLE sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);

-- Submitted layouts; verified 0 unchecked, 1 match, -1 mismatch
CREATE TABLE results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  puzzle_id TEXT NOT NULL,
  puzzle_date TEXT NOT NULL,
  points INTEGER NOT NULL,
  percent INTEGER NOT NULL,
  layout TEXT NOT NULL,
  submitted INTEGER NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0,
  ranked INTEGER NOT NULL
);
CREATE UNIQUE INDEX results_one_ranked ON results (user_id, puzzle_id) WHERE ranked = 1;
CREATE INDEX results_board ON results (puzzle_id, ranked, percent DESC, submitted);

-- Saved modules and residents, one JSON document per player
CREATE TABLE collections (
  user_id INTEGER PRIMARY KEY,
  data TEXT NOT NULL,
  updated INTEGER NOT NULL
);
CREATE TABLE residents (
  user_id INTEGER PRIMARY KEY,
  data TEXT NOT NULL,
  updated INTEGER NOT NULL
);

-- Sign up and sign in attempts per address
CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);
