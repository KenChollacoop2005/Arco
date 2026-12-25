import { WIN_PERCENT, PAR_PERCENT, AVERAGE_BOARD_MIN, RECENT_DAILIES, SHOWCASE_MAX, LEADERBOARD_TOP, BADGE_STYLES, EXCLUSIVE_BADGES, BADGE_NAMES } from './config.js';
import { formatPlayerId } from '../../js/core/playerid.js';

const OVERRIDDEN = 'id IN (SELECT result_id FROM stats_overrides)'; // results counted as par in stats
const COUNTED = `ranked = 1 AND (verified >= 0 OR ${OVERRIDDEN})`; // results that count toward stats
const STATS_COLUMNS = 'user_id, played, wins, percent_sum, average, best, streak, best_streak, last_date'; // user_stats columns
const idList = (ids) => ids.map((id) => Number(id)).join(', ');

// A result's percent as stats count it; extra: result ids treated as overridden (dry runs)
const statsPercent = (extra = []) => `CASE WHEN ${OVERRIDDEN}${extra.length > 0 ? ` OR id IN (${idList(extra)})` : ''} THEN ${PAR_PERCENT} ELSE percent END`;

// One result folded into a player's row
export const ADD_RESULT_SQL = `
INSERT INTO user_stats (${STATS_COLUMNS}) VALUES (?1, 1, ?3 >= ${WIN_PERCENT}, ?3, ?3, ?3, 1, 1, ?2)
ON CONFLICT (user_id) DO UPDATE SET
  played = played + 1,
  wins = wins + excluded.wins,
  percent_sum = percent_sum + excluded.percent_sum,
  average = CAST(percent_sum + excluded.percent_sum AS REAL) / (played + 1),
  best = MAX(best, excluded.best),
  streak = CASE WHEN last_date = ?4 THEN streak + 1 ELSE 1 END,
  best_streak = MAX(best_streak, CASE WHEN last_date = ?4 THEN streak + 1 ELSE 1 END),
  last_date = excluded.last_date`;

// Stats rows built from results, as a query ending in its SELECT
function statsQuery(userIds, extra = [], insert = '') {
  const only = userIds === null ? '' : ` AND user_id IN (${idList(userIds)})`;
  return `WITH mine AS (
  SELECT user_id, puzzle_date, ${statsPercent(extra)} AS percent FROM results WHERE (${COUNTED}${extra.length > 0 ? ` OR id IN (${idList(extra)})` : ''})${only}
), days AS (
  SELECT user_id, puzzle_date, julianday(puzzle_date) - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY puzzle_date) AS run FROM mine
), runs AS (
  SELECT user_id, COUNT(*) AS length, MAX(puzzle_date) AS last FROM days GROUP BY user_id, run
), totals AS (
  SELECT user_id, COUNT(*) AS played, SUM(percent >= ${WIN_PERCENT}) AS wins, SUM(percent) AS percent_sum, MAX(percent) AS best, MAX(puzzle_date) AS last_date FROM mine GROUP BY user_id
)
${insert}SELECT totals.user_id, played, wins, percent_sum, CAST(percent_sum AS REAL) / played AS average, best,
  (SELECT length FROM runs WHERE runs.user_id = totals.user_id AND runs.last = totals.last_date) AS streak,
  (SELECT MAX(length) FROM runs WHERE runs.user_id = totals.user_id) AS best_streak,
  last_date
FROM totals`;
}

// Rows rebuilt from results, for every player or a list of ids (backfill and verify)
export function rebuildStatsSql(userIds = null) {
  const only = userIds === null ? '' : ` AND user_id IN (${idList(userIds)})`;
  return `DELETE FROM user_stats WHERE true${only};
${statsQuery(userIds, [], `INSERT INTO user_stats (${STATS_COLUMNS})\n`)};`;
}

// One player's stats as a rebuild would make them, with extra result ids counted as par (override dry run)
export const statsPreviewSql = (userId, extra = []) => `${statsQuery([userId], extra)};`;

export const STATS_SQL = `SELECT ${STATS_COLUMNS} FROM user_stats WHERE user_id = ?1`;

export const RECENT_SQL = `SELECT puzzle_id, puzzle_date, points, ${statsPercent()} AS percent FROM results WHERE user_id = ?1 AND ${COUNTED} ORDER BY puzzle_date DESC LIMIT ${RECENT_DAILIES}`;

// True when a player may hold a badge: an exclusive badge belongs to one player only
export const badgeAllowed = (badgeId, userId) => !Object.hasOwn(EXCLUSIVE_BADGES, badgeId) || EXCLUSIVE_BADGES[badgeId].includes(userId);

// SQL test of the same rule on user_badges rows
export const exclusiveSql = `CASE user_badges.badge_id ${Object.entries(EXCLUSIVE_BADGES).map(([id, owners]) => `WHEN '${id}' THEN user_badges.user_id IN (${owners.map(Number).join(', ')})`).join(' ')} ELSE 1 END`;

// A badge's shown name: the config name when it has one, else the table's
const quoted = (text) => `'${String(text).replace(/'/g, "''")}'`;
export const badgeNameSql = `CASE badges.id ${Object.entries(BADGE_NAMES).map(([id, name]) => `WHEN ${quoted(id)} THEN ${quoted(name)}`).join(' ')} ELSE badges.name END`;

export const BADGES_SQL = `SELECT badges.id, ${badgeNameSql} AS name, badges.description, badges.art, badges.colour, badges.style, user_badges.granted FROM user_badges JOIN badges ON badges.id = user_badges.badge_id WHERE user_badges.user_id = ?1 AND ${exclusiveSql} ORDER BY user_badges.granted DESC, badges.id`;

// A player's badges as JSON, for the small badge beside a board name
export const badgesJsonSql = (userColumn) => `(SELECT json_group_array(json_object('id', badges.id, 'name', ${badgeNameSql}, 'art', badges.art, 'colour', badges.colour, 'style', badges.style, 'granted', user_badges.granted))
  FROM user_badges JOIN badges ON badges.id = user_badges.badge_id WHERE user_badges.user_id = ${userColumn} AND ${exclusiveSql}) AS badges_json`;

// Column and filter of each all-time board; ties go to the lower player id
export const BOARDS = {
  streak: { column: 'best_streak', where: (table) => `${table}.best_streak > 0` },
  wins: { column: 'wins', where: (table) => `${table}.wins > 0` },
  average: { column: 'average', where: (table) => `${table}.played >= ${AVERAGE_BOARD_MIN}` },
};

export const BOARD_TOP = LEADERBOARD_TOP; // rows shown on an all-time board

// One board page, your row and the total
export function boardStatements(kind) {
  const { column, where } = BOARDS[kind];
  return {
    top: `SELECT user_stats.user_id, user_stats.${column} AS value, user_stats.played, users.username, users.avatar, users.showcase, ${badgesJsonSql('user_stats.user_id')}
      FROM user_stats JOIN users ON users.id = user_stats.user_id WHERE ${where('user_stats')} ORDER BY user_stats.${column} DESC, user_stats.user_id ASC LIMIT ?1 OFFSET ?2`,
    you: `SELECT me.user_id, me.${column} AS value, me.played, users.username, users.avatar, users.showcase, ${badgesJsonSql('me.user_id')}, 1 + (SELECT COUNT(*) FROM user_stats AS other WHERE ${where('other')}
        AND (other.${column} > me.${column} OR (other.${column} = me.${column} AND other.user_id < me.user_id))) AS place
      FROM user_stats AS me JOIN users ON users.id = me.user_id WHERE me.user_id = ?1 AND ${where('me')}`,
    total: `SELECT COUNT(*) AS total FROM user_stats WHERE ${where('user_stats')}`,
  };
}

const tenth = (value) => Math.round(value * 10) / 10;

// Stats row as sent; the streak is alive while the last daily is today or yesterday
export function statsView(row, yesterday) {
  if (!row) return { streak: 0, bestStreak: 0, wins: 0, played: 0, average: null, best: null };
  return {
    streak: row.last_date >= yesterday ? row.streak : 0, bestStreak: row.best_streak, wins: row.wins, played: row.played,
    average: tenth(row.percent_sum / row.played), best: row.best,
  };
}

// Showcase first: picks in pick order; newest three only when none picked (Run M8)
export function orderBadges(badges, pinned) {
  const owned = new Map(badges.map((badge) => [badge.id, badge]));
  const picked = Array.isArray(pinned) && pinned.length > 0;
  const pins = picked ? pinned.filter((id) => owned.has(id)).slice(0, SHOWCASE_MAX) : [];
  const showcase = picked ? pins : badges.slice(0, SHOWCASE_MAX).map((badge) => badge.id);
  const first = showcase.map((id, index) => ({ ...owned.get(id), showcase: true, ...(picked ? { pick: index + 1 } : {}) }));
  const rest = badges.filter((badge) => !showcase.includes(badge.id)).map((badge) => ({ ...badge, showcase: false }));
  return [...first, ...rest];
}

const newestFirst = (first, second) => second.granted - first.granted || (first.id < second.id ? -1 : first.id > second.id ? 1 : 0);

// Release window: open while empty or until its last Eastern date
export const releaseOpen = (until, today) => !until || today <= until;
export const GRANT_BADGE_SQL = 'INSERT OR IGNORE INTO user_badges (user_id, badge_id, granted) SELECT ?1, badges.id, ?2 FROM badges WHERE badges.id = ?3';

export const badgeStyle = (style) => (BADGE_STYLES.includes(style) ? style : BADGE_STYLES[0]);

// Showcase badges from a board row's badge JSON and pins, up to three
export function showcaseBadges(badgesJson, showcaseJson) {
  const badges = JSON.parse(badgesJson || '[]').sort(newestFirst);
  return orderBadges(badges, showcaseJson ? JSON.parse(showcaseJson) : null).filter((badge) => badge.showcase)
    .map((badge) => ({ id: badge.id, name: badge.name, art: badge.art, colour: badge.colour, style: badgeStyle(badge.style) }));
}

// First showcase badge from a board row's badge JSON and pins, or null
export function firstBadge(badgesJson, showcaseJson) {
  const [top] = showcaseBadges(badgesJson, showcaseJson);
  return top ? { id: top.id, name: top.name, art: top.art, colour: top.colour } : null;
}

// Avatar column as sent
export const avatarOf = (text) => (text ? JSON.parse(text) : null);

// All-time board rows as sent; mine is your full row for the pinned line
export function boardView(kind, top, mine, total, userId, offset = 0) {
  const shown = (value) => (kind === 'average' ? tenth(value) : value);
  const row = (entry, place) => ({
    rank: place, username: entry.username, playerId: formatPlayerId(entry.user_id), avatar: avatarOf(entry.avatar),
    badge: firstBadge(entry.badges_json, entry.showcase), badges: showcaseBadges(entry.badges_json, entry.showcase),
    value: shown(entry.value), ...(kind === 'average' ? { played: entry.played } : {}), you: !!userId && entry.user_id === userId,
  });
  return {
    kind, total, offset, top: top.map((entry, index) => row(entry, offset + index + 1)),
    you: mine ? { rank: mine.place, total, value: shown(mine.value) } : null,
    mine: mine ? row(mine, mine.place) : null,
  };
}
