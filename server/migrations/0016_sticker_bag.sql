-- The sticker bag: a clear bag of three leaf stickers, for the accounts that existed on Dec 16 2026
-- Its shown name comes from BADGE_NAMES in server/src/config.js
INSERT INTO badges (id, name, description, art, colour, created, style)
VALUES ('sticker-bag', 'sticker-bag', 'Was there for beta 0.4.20.', 'sticker-bag', '#3b6fd1', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'bag');

-- Only players #000-001 to #000-004 may hold it
CREATE TRIGGER sticker_bag_insert BEFORE INSERT ON user_badges
WHEN NEW.badge_id = 'sticker-bag' AND NEW.user_id NOT IN (1, 2, 3, 4)
BEGIN
  SELECT RAISE(ABORT, 'exclusive-badge');
END;

CREATE TRIGGER sticker_bag_update BEFORE UPDATE OF user_id, badge_id ON user_badges
WHEN NEW.badge_id = 'sticker-bag' AND NEW.user_id NOT IN (1, 2, 3, 4)
BEGIN
  SELECT RAISE(ABORT, 'exclusive-badge');
END;
