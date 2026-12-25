import { fileURLToPath } from 'node:url';
import { d1 } from './verify-scores.js';
import { rebuildStatsSql, statsPreviewSql } from '../server/src/stats.js';
import { parsePlayerId, formatPlayerId } from '../js/core/playerid.js';

// SQL that marks one result as par for stats, then rebuilds its player's stats
export const overrideSql = (resultId, userId, now = Date.now()) =>
  `INSERT OR IGNORE INTO stats_overrides (result_id, added) VALUES (${Number(resultId)}, ${Number(now)});\n${rebuildStatsSql([userId])}`;

// One stats row as a report line
export const statsLine = (row) => (row
  ? `played ${row.played}, wins ${row.wins}, average ${Math.round((row.percent_sum / row.played) * 10) / 10}%, best ${row.best}%, streak ${row.streak}, best streak ${row.best_streak}`
  : 'no stats');

const oneLine = (sql) => sql.replace(/\s+/g, ' ').trim();

async function run() {
  const arg = (name) => process.argv.find((text) => text.startsWith(`--${name}=`))?.slice(name.length + 3);
  const dry = process.argv.includes('--dry');
  const where = process.argv.includes('--local') ? '--local' : '--remote';
  const persistTo = arg('persist-to');
  const userId = parsePlayerId(arg('player') || '');
  const date = arg('date') || '';
  if (!Number.isInteger(userId) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    console.log('Usage: node tools/stats-override.js --player=#000-003 --date=2026-12-24 [--dry] [--local]');
    process.exitCode = 1;
    return;
  }
  const read = (name, sql) => d1(name, oneLine(sql), where, persistTo, true)[0].results;
  const rows = read('override-result.sql', `SELECT id, puzzle_id, points, percent, verified FROM results WHERE user_id = ${userId} AND puzzle_date = '${date}' AND ranked = 1 ORDER BY id;`);
  if (rows.length !== 1) {
    console.log(`Expected one ranked result for ${formatPlayerId(userId)} on ${date}, found ${rows.length}.`);
    process.exitCode = 1;
    return;
  }
  const [result] = rows;
  console.log(`Result ${result.id} ${result.puzzle_id}: stored ${result.points} points (${result.percent}%), verified ${result.verified}; stays as stored.`);
  const [before] = read('override-before.sql', `SELECT * FROM user_stats WHERE user_id = ${userId};`);
  const [after] = read('override-after.sql', statsPreviewSql(userId, [result.id]));
  console.log(`Before: ${statsLine(before)}`);
  console.log(`After:  ${statsLine(after)}`);
  if (dry) return;
  d1('override-write.sql', overrideSql(result.id, userId), where, persistTo);
  console.log(`Result ${result.id} now counts as par in ${formatPlayerId(userId)}'s stats.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await run();
