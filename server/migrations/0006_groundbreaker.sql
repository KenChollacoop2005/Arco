-- Groundbreaker: a wax seal for players who were here at release
INSERT INTO badges (id, name, description, art, colour, created, style)
VALUES ('groundbreaker', 'Groundbreaker', 'Broke ground with Arco at release.', 'groundbreaker', '#6e1b24', CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'seal');
