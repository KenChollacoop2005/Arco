-- Results that count as exactly par in their player's stats; the stored result never changes
CREATE TABLE stats_overrides (
  result_id INTEGER PRIMARY KEY,
  added INTEGER NOT NULL
);
