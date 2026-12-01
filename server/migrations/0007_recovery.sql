-- Recovery codes: salted and hashed like passwords, never readable
ALTER TABLE users ADD COLUMN recovery_salt TEXT;
ALTER TABLE users ADD COLUMN recovery_hash TEXT;
