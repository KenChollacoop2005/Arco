import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scorePuzzleLayout, movedSiteCount, demolishedCount } from '../js/core/puzzle.js';
import { parsePuzzle, dailyPath, dailyId } from '../js/core/daily.js';
import { rebuildStatsSql } from '../server/src/stats.js';
import { floorRuleOn } from '../js/core/residents.js';
import { parsePlayerId } from '../js/core/playerid.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url)); // repo root
const SERVER = fileURLToPath(new URL('../server/', import.meta.url)); // wrangler project
const DATABASE = 'arco'; // D1 database name
const SQL_DIR = fileURLToPath(new URL('../server/.wrangler/', import.meta.url)); // scratch SQL files, git ignored
const MATCH = 1; // verified: client score matches
const MISMATCH = -1; // verified: client score is wrong

// Puzzle a stored result was played on, or null
export function puzzleFor(row, readText = (path) => readFileSync(ROOT + path, 'utf8')) {
  if (row.puzzle_id !== dailyId(row.puzzle_date)) return null;
  try {
    const puzzle = parsePuzzle(readText(dailyPath(row.puzzle_date)));
    return puzzle && puzzle.id === row.puzzle_id ? puzzle : null;
  } catch {
    return null;
  }
}

// Re-scores one stored result: {id, verified, points, percent, reason}
// oldFloor: user ids kept on the old floor rule (--old-floor=#000-003,#000-007)
export function verifyRow(row, loadPuzzle = puzzleFor, oldFloor = new Set()) {
  const loaded = loadPuzzle(row);
  const puzzle = loaded ? { ...loaded, floorRule: floorRuleOn(oldFloor.has(row.user_id), row.puzzle_date) } : null;
  if (!puzzle) return { id: row.id, verified: MISMATCH, points: null, percent: null, reason: 'no-puzzle' };
  let layout = null;
  try {
    layout = JSON.parse(row.layout);
  } catch {
    return { id: row.id, verified: MISMATCH, points: null, percent: null, reason: 'bad-layout' };
  }
  const result = scorePuzzleLayout(puzzle, layout);
  if (!result.valid) return { id: row.id, verified: MISMATCH, points: null, percent: null, reason: result.problems[0] };
  const same = result.score.points === row.points && result.score.percent === row.percent;
  return { id: row.id, verified: same ? MATCH : MISMATCH, points: result.score.points, percent: result.score.percent, reason: same ? null : 'score-differs' };
}

// Site pieces a stored layout moved (-1 each) and returned (-3 each), for the report
export function siteNote(row, loadPuzzle = puzzleFor) {
  const puzzle = loadPuzzle(row);
  try {
    const layout = JSON.parse(row.layout);
    if (!puzzle || !layout) return '';
    const moved = movedSiteCount(puzzle, layout);
    const returned = demolishedCount(puzzle, layout);
    return moved + returned > 0 ? ` (site: ${moved} moved, ${returned} returned)` : '';
  } catch {
    return '';
  }
}

// SQL that stores the verdicts, then rebuilds the stats of players who lost a result
export function updateSql(verdicts, rows = []) {
  const flags = verdicts.map((verdict) => `UPDATE results SET verified = ${verdict.verified} WHERE id = ${Number(verdict.id)};`).join('\n');
  const owners = new Map(rows.map((row) => [row.id, row.user_id]));
  const lost = [...new Set(verdicts.filter((verdict) => verdict.verified === MISMATCH).map((verdict) => owners.get(verdict.id)).filter(Number.isInteger))];
  return lost.length > 0 ? `${flags}\n${rebuildStatsSql(lost)}` : flags;
}

// Runs a SQL file through wrangler, local or remote
function d1(name, sql, where, persistTo) {
  mkdirSync(SQL_DIR, { recursive: true });
  const file = SQL_DIR + name;
  writeFileSync(file, sql);
  const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const args = ['wrangler', 'd1', 'execute', DATABASE, where, '--json', '--file', file, ...(persistTo ? ['--persist-to', persistTo] : [])];
  return JSON.parse(execFileSync(command, args, { cwd: SERVER, encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 64 * 1024 * 1024 }));
}

function run() {
  const flags = new Set(process.argv.slice(2).filter((arg) => !arg.includes('=')));
  const where = flags.has('--local') ? '--local' : '--remote';
  const filter = flags.has('--all') ? '' : ' WHERE verified = 0';
  const persistTo = process.argv.find((arg) => arg.startsWith('--persist-to='))?.slice(13);
  const rows = d1('verify-select.sql', `SELECT id, user_id, puzzle_id, puzzle_date, points, percent, layout FROM results${filter} ORDER BY id;`, where, persistTo)[0].results;
  const oldFloor = new Set((process.argv.find((arg) => arg.startsWith('--old-floor='))?.slice(12) || '').split(',').map(parsePlayerId).filter(Number.isInteger));
  const verdicts = rows.map((row) => verifyRow(row, puzzleFor, oldFloor));
  for (const [index, verdict] of verdicts.entries()) {
    const row = rows[index];
    const mark = verdict.verified === MATCH ? 'ok      ' : 'MISMATCH';
    console.log(`${mark} result ${row.id} player ${row.user_id} ${row.puzzle_id}: sent ${row.points} (${row.percent}%), scored ${verdict.points ?? '-'}${verdict.reason ? ' ' + verdict.reason : ''}${siteNote(row)}`);
  }
  const bad = verdicts.filter((verdict) => verdict.verified === MISMATCH).length;
  console.log(`${rows.length} checked, ${rows.length - bad} match, ${bad} mismatch`);
  if (verdicts.length === 0 || flags.has('--dry')) return;
  d1('verify-update.sql', updateSql(verdicts, rows), where, persistTo);
  console.log('Verified flags written.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
