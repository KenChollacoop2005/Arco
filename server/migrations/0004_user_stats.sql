-- One stats row per player, kept up to date by each Daily submit
CREATE TABLE user_stats (
  user_id INTEGER PRIMARY KEY,
  played INTEGER NOT NULL,
  wins INTEGER NOT NULL,
  percent_sum INTEGER NOT NULL,
  average REAL NOT NULL,
  best INTEGER NOT NULL,
  streak INTEGER NOT NULL,
  best_streak INTEGER NOT NULL,
  last_date TEXT NOT NULL
);
-- All-time boards read these in order, ties to the lower id
CREATE INDEX user_stats_streak ON user_stats (best_streak DESC, user_id);
CREATE INDEX user_stats_wins ON user_stats (wins DESC, user_id);
CREATE INDEX user_stats_average ON user_stats (average DESC, user_id) WHERE played >= 10;

-- Backfill from every counted result (same SQL as rebuildStatsSql in src/stats.js)
WITH mine AS (
  SELECT user_id, puzzle_date, percent FROM results WHERE ranked = 1 AND verified >= 0
), days AS (
  SELECT user_id, puzzle_date, julianday(puzzle_date) - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY puzzle_date) AS run FROM mine
), runs AS (
  SELECT user_id, COUNT(*) AS length, MAX(puzzle_date) AS last FROM days GROUP BY user_id, run
), totals AS (
  SELECT user_id, COUNT(*) AS played, SUM(percent >= 100) AS wins, SUM(percent) AS percent_sum, MAX(percent) AS best, MAX(puzzle_date) AS last_date FROM mine GROUP BY user_id
)
INSERT INTO user_stats (user_id, played, wins, percent_sum, average, best, streak, best_streak, last_date)
SELECT totals.user_id, played, wins, percent_sum, CAST(percent_sum AS REAL) / played, best,
  (SELECT length FROM runs WHERE runs.user_id = totals.user_id AND runs.last = totals.last_date),
  (SELECT MAX(length) FROM runs WHERE runs.user_id = totals.user_id),
  last_date
FROM totals;
