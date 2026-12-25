import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { scorePuzzleLayout, movedSiteCount, demolishedCount } from '../js/core/puzzle.js';
import { parsePuzzle, dailyPath, dailyId } from '../js/core/daily.js';
import { rebuildStatsSql } from '../server/src/stats.js';
import { scoreRulesOn, SCORE_RULES } from '../js/core/scorerules.js';
import { parsePlayerId } from '../js/core/playerid.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url)); // repo root
const SERVER = fileURLToPath(new URL('../server/', import.meta.url)); // wrangler project
const DATABASE = 'arco'; // D1 database name
const SQL_DIR = fileURLToPath(new URL('../server/.wrangler/', import.meta.url)); // scratch SQL files, git ignored
const MATCH = 1; // verified: client score matches
const MISMATCH = -1; // verified: client score is wrong
const UNCHECKED = 0; // left unverified: its rules' code is not at hand

// Puzzle a stored result was played on, or null
export function puzzleFor(row, readText = (path) => readFileSync(ROOT + path, 'utf8'), daily = { parsePuzzle, dailyPath, dailyId }) {
  if (row.puzzle_id !== daily.dailyId(row.puzzle_date)) return null;
  try {
    const puzzle = daily.parsePuzzle(readText(daily.dailyPath(row.puzzle_date)));
    return puzzle && puzzle.id === row.puzzle_id ? puzzle : null;
  } catch {
    return null;
  }
}

// Re-scores one stored result under the rules live on its date: {id, verified, points, percent, reason}
// oldFloor: user ids kept on the old floor rule (--old-floor=#000-003,#000-007)
// oldCode: commit to {puzzleFor, score} for rule rows only older code can score; null scores every day with this code
export function verifyRow(row, loadPuzzle = puzzleFor, oldFloor = new Set(), oldCode = null) {
  const rules = scoreRulesOn(row.puzzle_date, oldFloor.has(row.user_id));
  const scorer = rules.code && oldCode ? oldCode.get(rules.code) : { puzzleFor: loadPuzzle, score: scorePuzzleLayout };
  if (!scorer) return { id: row.id, verified: UNCHECKED, points: null, percent: null, reason: 'old-rules' };
  const verdict = scoreUnder(row, scorer, rules.floorRule);
  // Deploy days: a result sent before the deploy used the earlier floor rule
  for (const earlier of [rules.alsoFloor, rules.storedFloor]) {
    if (verdict.verified === MATCH || !earlier) continue;
    const before = scoreUnder(row, scorer, earlier);
    if (before.verified === MATCH) return before;
  }
  return verdict;
}

// Scores one row with one scorer and floor rule
function scoreUnder(row, scorer, floorRule) {
  const loaded = scorer.puzzleFor(row);
  const puzzle = loaded ? { ...loaded, floorRule } : null;
  if (!puzzle) return { id: row.id, verified: MISMATCH, points: null, percent: null, reason: 'no-puzzle' };
  let layout = null;
  try {
    layout = JSON.parse(row.layout);
  } catch {
    return { id: row.id, verified: MISMATCH, points: null, percent: null, reason: 'bad-layout' };
  }
  const result = scorer.score(puzzle, layout);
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
  const flags = verdicts.filter((verdict) => verdict.verified !== UNCHECKED).map((verdict) => `UPDATE results SET verified = ${verdict.verified} WHERE id = ${Number(verdict.id)};`).join('\n');
  const owners = new Map(rows.map((row) => [row.id, row.user_id]));
  const lost = [...new Set(verdicts.filter((verdict) => verdict.verified === MISMATCH).map((verdict) => owners.get(verdict.id)).filter(Number.isInteger))];
  return lost.length > 0 ? `${flags}\n${rebuildStatsSql(lost)}` : flags;
}

// Runs SQL through wrangler, local or remote; a read goes as a command, since a remote file runs as an import and returns no rows
export function d1(name, sql, where, persistTo, read = false) {
  mkdirSync(SQL_DIR, { recursive: true });
  const file = SQL_DIR + name;
  writeFileSync(file, sql);
  const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const source = read ? ['--command', process.platform === 'win32' ? `"${sql}"` : sql] : ['--file', file];
  const args = ['wrangler', 'd1', 'execute', DATABASE, where, '--json', ...source, ...(persistTo ? ['--persist-to', persistTo] : [])];
  const text = execFileSync(command, args, { cwd: SERVER, encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 64 * 1024 * 1024 });
  // Remote runs print upload progress before the JSON
  return JSON.parse(text.slice(text.search(/^\[/m)));
}

// Code of an older commit, read from git into a scratch folder; null when git cannot give it
export async function loadOldCode(commit) {
  const dir = SQL_DIR + 'rules-' + commit + '/';
  try {
    if (!existsSync(dir + 'js/core/puzzle.js')) {
      mkdirSync(dir, { recursive: true });
      writeFileSync(dir + 'code.tar', execFileSync('git', ['archive', '--format=tar', commit, 'js', 'puzzles'], { cwd: ROOT, maxBuffer: 256 * 1024 * 1024 }));
      execFileSync('tar', ['-xf', 'code.tar'], { cwd: dir });
    }
    const puzzle = await import(pathToFileURL(dir + 'js/core/puzzle.js').href);
    const daily = await import(pathToFileURL(dir + 'js/core/daily.js').href);
    const read = (path) => readFileSync(dir + path, 'utf8');
    return { puzzleFor: (row) => puzzleFor(row, read, daily), score: puzzle.scorePuzzleLayout };
  } catch {
    return null;
  }
}

async function run() {
  const flags = new Set(process.argv.slice(2).filter((arg) => !arg.includes('=')));
  const where = flags.has('--local') ? '--local' : '--remote';
  const filter = flags.has('--all') ? '' : ' WHERE verified = 0';
  const persistTo = process.argv.find((arg) => arg.startsWith('--persist-to='))?.slice(13);
  const rows = d1('verify-select.sql', `SELECT id, user_id, puzzle_id, puzzle_date, points, percent, layout FROM results${filter} ORDER BY id;`, where, persistTo, true)[0].results;
  const oldFloor = new Set((process.argv.find((arg) => arg.startsWith('--old-floor='))?.slice(12) || '').split(',').map(parsePlayerId).filter(Number.isInteger));
  const oldCode = new Map();
  for (const commit of new Set(SCORE_RULES.map((rules) => rules.code).filter(Boolean))) {
    const code = await loadOldCode(commit);
    if (code) oldCode.set(commit, code);
  }
  const verdicts = rows.map((row) => verifyRow(row, puzzleFor, oldFloor, oldCode));
  for (const [index, verdict] of verdicts.entries()) {
    const row = rows[index];
    const mark = verdict.verified === MATCH ? 'ok      ' : verdict.verified === UNCHECKED ? 'skipped ' : 'MISMATCH';
    console.log(`${mark} result ${row.id} player ${row.user_id} ${row.puzzle_id}: sent ${row.points} (${row.percent}%), scored ${verdict.points ?? '-'}${verdict.reason ? ' ' + verdict.reason : ''} [${scoreRulesOn(row.puzzle_date, oldFloor.has(row.user_id)).name}]${siteNote(row)}`);
  }
  const bad = verdicts.filter((verdict) => verdict.verified === MISMATCH).length;
  const skipped = verdicts.filter((verdict) => verdict.verified === UNCHECKED).length;
  console.log(`${rows.length} checked, ${rows.length - bad - skipped} match, ${bad} mismatch, ${skipped} skipped`);
  if (verdicts.length === 0 || flags.has('--dry')) return;
  d1('verify-update.sql', updateSql(verdicts, rows), where, persistTo);
  console.log('Verified flags written.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await run();
