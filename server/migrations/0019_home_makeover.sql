-- Home Makeover: a rubber stamp for accounts from before the Home and Studio makeover (Run M7)
INSERT OR IGNORE INTO badges (id, name, description, art, colour, created, style)
VALUES ('home-makeover', 'Home Makeover', 'Was here before the great Home and Studio makeover: can still use the legacy Home and Studio skins.', 'home-makeover', '#7a4b2a', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'stamp');

-- Every account that exists when this ships; later ones earn it in the Worker while MAKEOVER_BADGE is open
INSERT OR IGNORE INTO user_badges (user_id, badge_id, granted)
SELECT id, 'home-makeover', CAST(strftime('%s', 'now') AS INTEGER) * 1000 FROM users;
