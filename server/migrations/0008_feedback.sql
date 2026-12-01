-- Bug reports and ideas from players, signed in or not
CREATE TABLE feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  kind TEXT NOT NULL,
  body TEXT NOT NULL,
  tab TEXT NOT NULL,
  version TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX feedback_created ON feedback (created DESC);
