-- One Arcology per player: the starter seed and date, the draft and the last filed plans
CREATE TABLE arcologies (
  user_id INTEGER PRIMARY KEY,
  seed INTEGER NOT NULL,
  started TEXT NOT NULL,
  created INTEGER NOT NULL,
  draft TEXT,
  draft_saved INTEGER,
  filed TEXT,
  facts TEXT,
  filed_at INTEGER,
  verified INTEGER NOT NULL DEFAULT 0,
  help_seen INTEGER NOT NULL DEFAULT 0
);

-- A notice is permanent: when it was given and the midnight the resident leaves
ALTER TABLE owned_residents ADD COLUMN notice_at INTEGER;
ALTER TABLE owned_residents ADD COLUMN leaves_at INTEGER;
CREATE INDEX owned_residents_leaving ON owned_residents (user_id, leaves_at);
