import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parsePuzzle } from '../js/core/daily.js';
import { layoutHomeFamily, fallbackHome } from '../js/core/puzzlehome.js';

const SERVER = fileURLToPath(new URL('../server/', import.meta.url)); // wrangler project
const PUZZLES = fileURLToPath(new URL('../puzzles/', import.meta.url)); // Daily files by date
const DATABASE = 'arco'; // D1 database name
const SQL_DIR = fileURLToPath(new URL('../server/.wrangler/', import.meta.url)); // scratch SQL files, git ignored
const DAILY_ORIGIN = /^daily:(\d{4}-\d{2}-\d{2})$/; // origin of a resident signed from a Daily

// Daily file of a date from the site's puzzles folder, or null
function dailyOf(date) {
  const file = `${PUZZLES}${date}.json`;
  return existsSync(file) ? parsePuzzle(readFileSync(file, 'utf8')) : null;
}

// Puzzle home per resident: the filed layout's home, else their start home, else the seeded coin flip
// layoutOf(userId, date) gives the parsed layout or null; puzzleOf(date) the Daily or null
export function homeRows(rows, layoutOf, puzzleOf = dailyOf) {
  return rows.map((row) => {
    const data = JSON.parse(row.data);
    const date = (DAILY_ORIGIN.exec(row.origin) || [])[1];
    const puzzle = date ? puzzleOf(date) : null;
    const known = puzzle ? layoutHomeFamily(puzzle, layoutOf(row.user_id, date), data.id) : null;
    return { id: row.id, name: data.name, family: known || fallbackHome(row.seed), how: known ? 'puzzle' : 'coin flip' };
  });
}

// One UPDATE per row, only where the home is still unknown
export const fillSql = (rows) => rows.map((row) => `UPDATE owned_residents SET home_family = '${row.family.replace(/'/g, "''")}' WHERE id = ${Number(row.id)} AND home_family IS NULL;`).join('\n');

// Runs SQL through wrangler, local or remote; a read goes as one command so its rows come back
function d1(name, sql, where, persistTo, read = false) {
  mkdirSync(SQL_DIR, { recursive: true });
  const file = SQL_DIR + name;
  writeFileSync(file, sql);
  const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const source = read ? ['--command', `"${sql}"`] : ['--file', file];
  const args = ['wrangler', 'd1', 'execute', DATABASE, where, '--json', ...source, ...(persistTo ? ['--persist-to', persistTo] : [])];
  const output = execFileSync(command, args, { cwd: SERVER, encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 64 * 1024 * 1024 });
  const start = output.search(/^\[/m);
  return JSON.parse(start < 0 ? output : output.slice(start));
}

function run() {
  const flags = new Set(process.argv.slice(2).filter((arg) => !arg.includes('=')));
  const where = flags.has('--local') ? '--local' : '--remote';
  const persistTo = process.argv.find((arg) => arg.startsWith('--persist-to='))?.slice(13);
  const residents = 'SELECT id, user_id, seed, origin, data FROM owned_residents WHERE home_family IS NULL ORDER BY id;';
  const results = 'SELECT user_id, puzzle_date, layout FROM results WHERE ranked = 1 AND user_id IN (SELECT user_id FROM owned_residents WHERE home_family IS NULL);';
  const [rows] = d1('backfill-homes-residents.sql', residents, where, persistTo, true).map((part) => part.results);
  const [filed] = d1('backfill-homes-results.sql', results, where, persistTo, true).map((part) => part.results);
  const layouts = new Map(filed.map((entry) => [`${entry.user_id}|${entry.puzzle_date}`, entry.layout]));
  const layoutOf = (userId, date) => {
    try {
      return JSON.parse(layouts.get(`${userId}|${date}`) || 'null');
    } catch {
      return null;
    }
  };
  const homes = homeRows(rows, layoutOf);
  for (const row of homes) console.log(`#${row.id} ${row.name}: ${row.family} (${row.how})`);
  console.log(`${homes.length} residents without a puzzle home, ${homes.filter((row) => row.how === 'puzzle').length} of them read from their Daily`);
  if (homes.length === 0 || flags.has('--dry')) return;
  d1('backfill-homes-update.sql', fillSql(homes), where, persistTo);
  console.log('Puzzle homes written.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
