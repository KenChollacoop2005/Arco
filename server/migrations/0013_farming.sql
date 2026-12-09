-- Crop discoveries: one row per player per crop; found_at stays NULL while only failed tries are counted
CREATE TABLE crop_discoveries (
  user_id INTEGER NOT NULL,
  crop TEXT NOT NULL,
  found_at INTEGER,
  tries INTEGER NOT NULL DEFAULT 0,
  last_try TEXT,
  PRIMARY KEY (user_id, crop)
);

-- A liked crop rolled by the server when a resident becomes owned; NULL until rolled, '' for no like
ALTER TABLE owned_residents ADD COLUMN likes TEXT;
