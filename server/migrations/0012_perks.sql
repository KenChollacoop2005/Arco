-- Perks rolled from the resident's seed when acquired; rows without them are rolled the same way on read and by tools/roll-perks.js
ALTER TABLE owned_residents ADD COLUMN perks TEXT;
-- Clinic grace spent until a happy filing, a Superintendent warning at the last filing, the temperament rule shown on the card
ALTER TABLE owned_residents ADD COLUMN grace_used INTEGER NOT NULL DEFAULT 0;
ALTER TABLE owned_residents ADD COLUMN warned INTEGER NOT NULL DEFAULT 0;
ALTER TABLE owned_residents ADD COLUMN revealed INTEGER NOT NULL DEFAULT 0;
