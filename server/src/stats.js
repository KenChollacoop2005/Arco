import { WIN_PERCENT, AVERAGE_BOARD_MIN, RECENT_DAILIES, SHOWCASE_MAX, LEADERBOARD_TOP } from './config.js';
import { formatPlayerId } from '../../js/core/playerid.js';

const COUNTED = 'ranked = 1 AND verified >= 0'; // results that count toward stats

// One player's stats in one statement; ?1 player, ?2 yesterday (a streak still alive)
export const PROFILE_STATS_SQL = `
WITH mine AS (
  SELECT puzzle_date, percent FROM results WHERE user_id = ?1 AND ${COUNTED}
), days AS (
  SELECT puzzle_date, julianday(puzzle_date) - ROW_NUMBER() OVER (ORDER BY puzzle_date) AS run FROM mine
), runs AS (
  SELECT COUNT(*) AS length, MAX(puzzle_date) AS last FROM days GROUP BY run
)
SELECT
  (SELECT COUNT(*) FROM mine) AS played,
  (SELECT COALESCE(SUM(percent >= ${WIN_PERCENT}), 0) FROM mine) AS wins,
  (SELECT AVG(percent) FROM mine) AS average,
  (SELECT MAX(percent) FROM mine) AS best,
  (SELECT COALESCE(MAX(length), 0) FROM runs) AS best_streak,
  (SELECT COALESCE(MAX(length), 0) FROM runs WHERE last >= ?2) AS streak`;

export const RECENT_SQL = `SELECT puzzle_id, puzzle_date, points, percent FROM results WHERE user_id = ?1 AND ${COUNTED} ORDER BY puzzle_date DESC LIMIT ${RECENT_DAILIES}`;

export const BADGES_SQL = 'SELECT badges.id, badges.name, badges.description, badges.art, badges.colour, user_badges.granted FROM user_badges JOIN badges ON badges.id = user_badges.badge_id WHERE user_badges.user_id = ?1 ORDER BY user_badges.granted DESC, badges.id';

// Per player value for each all-time board; ties go to the earlier player id
const BOARD_VALUES = {
  streak: `WITH days AS (
      SELECT user_id, julianday(puzzle_date) - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY puzzle_date) AS run FROM results WHERE ${COUNTED}
    ), runs AS (SELECT user_id, COUNT(*) AS length FROM days GROUP BY user_id, run)
    SELECT user_id, MAX(length) AS value, NULL AS played FROM runs GROUP BY user_id`,
  wins: `SELECT user_id, SUM(percent >= ${WIN_PERCENT}) AS value, NULL AS played FROM results WHERE ${COUNTED} GROUP BY user_id HAVING value > 0`,
  average: `SELECT user_id, AVG(percent) AS value, COUNT(*) AS played FROM results WHERE ${COUNTED} GROUP BY user_id HAVING COUNT(*) >= ${AVERAGE_BOARD_MIN}`,
};

// Top rows of an all-time board and your own place; ?1 top size, ?2 your id
export const boardSql = (kind) => `
WITH value AS (${BOARD_VALUES[kind]}),
board AS (SELECT user_id, value, played, ROW_NUMBER() OVER (ORDER BY value DESC, user_id ASC) AS place, COUNT(*) OVER () AS total FROM value)
SELECT board.place, board.total, board.value, board.played, board.user_id, users.username
FROM board JOIN users ON users.id = board.user_id
WHERE board.place <= ?1 OR board.user_id = ?2 ORDER BY board.place`;

export const BOARD_TOP = LEADERBOARD_TOP; // rows shown on an all-time board

const tenth = (value) => Math.round(value * 10) / 10;

// Stats row as sent
export function statsView(row) {
  return {
    streak: row.streak, bestStreak: row.best_streak, wins: row.wins, played: row.played,
    average: row.average === null ? null : tenth(row.average), best: row.best,
  };
}

// Badges with the showcase first: pinned ids in order, else the newest three
export function orderBadges(badges, pinned) {
  const owned = new Map(badges.map((badge) => [badge.id, badge]));
  const pins = Array.isArray(pinned) ? pinned.filter((id) => owned.has(id)).slice(0, SHOWCASE_MAX) : [];
  const showcase = pins.length > 0 ? pins : badges.slice(0, SHOWCASE_MAX).map((badge) => badge.id);
  const first = showcase.map((id) => ({ ...owned.get(id), showcase: true }));
  const rest = badges.filter((badge) => !showcase.includes(badge.id)).map((badge) => ({ ...badge, showcase: false }));
  return [...first, ...rest];
}

// All-time board rows as sent
export function boardView(kind, rows, userId) {
  const row = (entry) => ({
    rank: entry.place, username: entry.username, playerId: formatPlayerId(entry.user_id),
    value: kind === 'average' ? tenth(entry.value) : entry.value, ...(kind === 'average' ? { played: entry.played } : {}), you: !!userId && entry.user_id === userId,
  });
  const total = rows.length > 0 ? rows[0].total : 0;
  const own = userId ? rows.find((entry) => entry.user_id === userId) : null;
  return { kind, total, top: rows.filter((entry) => entry.place <= BOARD_TOP).map(row), you: own ? { rank: own.place, total, value: row(own).value } : null };
}
