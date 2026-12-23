-- The signature a player picked, as JSON (template, seed, letters); set once
ALTER TABLE users ADD COLUMN signature TEXT;
