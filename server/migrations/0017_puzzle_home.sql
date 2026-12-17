-- The kind of home (family) each owned resident lived in in the Daily they came from
-- Filled at signing; older rows by tools/backfill-homes.js
ALTER TABLE owned_residents ADD COLUMN home_family TEXT;
