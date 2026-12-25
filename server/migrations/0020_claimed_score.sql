-- The score the browser sent, kept beside the Worker's own (null before re-scoring)
ALTER TABLE results ADD COLUMN claimed_points INTEGER;
ALTER TABLE results ADD COLUMN claimed_percent INTEGER;
