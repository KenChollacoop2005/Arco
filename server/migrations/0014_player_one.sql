-- PLAYER ONE: an enamel pin badge for player #000-001 only
INSERT INTO badges (id, name, description, art, colour, created, style)
VALUES ('player-one', 'PLAYER ONE', 'Girlfriend', 'player-one', '#e0a91f', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'pin');

-- Exclusive badges: Creator only for #000-002, PLAYER ONE only for #000-001
CREATE TRIGGER exclusive_badges_insert BEFORE INSERT ON user_badges
WHEN (NEW.badge_id = 'creator' AND NEW.user_id != 2) OR (NEW.badge_id = 'player-one' AND NEW.user_id != 1)
BEGIN
  SELECT RAISE(ABORT, 'exclusive-badge');
END;

CREATE TRIGGER exclusive_badges_update BEFORE UPDATE OF user_id, badge_id ON user_badges
WHEN (NEW.badge_id = 'creator' AND NEW.user_id != 2) OR (NEW.badge_id = 'player-one' AND NEW.user_id != 1)
BEGIN
  SELECT RAISE(ABORT, 'exclusive-badge');
END;
