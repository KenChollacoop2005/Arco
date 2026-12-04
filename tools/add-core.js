import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { migratePlan } from '../js/core/arcology.js';

const SERVER = fileURLToPath(new URL('../server/', import.meta.url)); // wrangler project
const DATABASE = 'arco'; // D1 database name
const SQL_DIR = fileURLToPath(new URL('../server/.wrangler/', import.meta.url)); // scratch SQL files, git ignored
const PLAN_COLUMNS = ['draft', 'filed']; // stored plans that get the Core

// Arcologies with a stored plan from before the Core
export const SELECT_SQL = "SELECT user_id, seed, draft, filed FROM arcologies WHERE (draft IS NOT NULL AND json_extract(draft, '$.core') IS NULL) OR (filed IS NOT NULL AND json_extract(filed, '$.core') IS NULL) ORDER BY user_id;";

export const parsed = (text) => {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
};

// Each row's plans with the Core added; a plan that already has it, or none, is left alone
export function coreRows(rows) {
  return rows.map((row) => {
    const plans = {};
    for (const column of PLAN_COLUMNS) {
      const plan = parsed(row[column]);
      if (!plan || plan.core) continue;
      plans[column] = migratePlan(plan, row.seed);
    }
    return { userId: row.user_id, plans };
  });
}

// One UPDATE per migrated plan, only while it still has no Core
export const coreSql = (migrated) => migrated.flatMap((row) => Object.entries(row.plans).filter(([, result]) => result).map(([column, result]) => `UPDATE arcologies SET ${column} = '${JSON.stringify(result.plan).replace(/'/g, "''")}' WHERE user_id = ${Number(row.userId)} AND json_extract(${column}, '$.core') IS NULL;`)).join('\n');

// One line per plan: what was taken out, where the Core went, the lines redrawn and any missed
export function describe(row, column, result, before) {
  if (!result) return `#${row.userId} ${column}: no free cell for the Core, left as it was`;
  const removed = result.removed.map((index) => `${before.pieces[index].key.split(':')[0]} at ${before.pieces[index].cell.join(',')}`).join(' and ') || 'nothing';
  const missed = result.missed.length > 0 ? `, not redrawn: ${result.missed.map((target) => `${target.type} to ${target.module}`).join(', ')}` : '';
  return `#${row.userId} ${column}: removed ${removed}; Core at ${result.cell.join(',')}; ${result.redrawn} lines from the Core${missed}`;
}

// Runs SQL through wrangler, local or remote; a read goes as one command so its rows come back
export function d1(name, sql, where, persistTo, read = false) {
  mkdirSync(SQL_DIR, { recursive: true });
  const file = SQL_DIR + name;
  writeFileSync(file, sql);
  const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const source = read ? ['--command', `"${sql}"`] : ['--file', file];
  const args = ['wrangler', 'd1', 'execute', DATABASE, where, '--json', ...source, ...(persistTo ? ['--persist-to', persistTo] : [])];
  const output = execFileSync(command, args, { cwd: SERVER, encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 64 * 1024 * 1024 });
  return jsonOf(output);
}

// The JSON part of wrangler's output; a remote file run prints its upload steps first
export function jsonOf(output) {
  const start = output.search(/^\[/m);
  return JSON.parse(start < 0 ? output : output.slice(start));
}

function run() {
  const flags = new Set(process.argv.slice(2).filter((arg) => !arg.includes('=')));
  const where = flags.has('--local') ? '--local' : '--remote';
  const persistTo = process.argv.find((arg) => arg.startsWith('--persist-to='))?.slice(13);
  const [rows] = d1('add-core-select.sql', SELECT_SQL, where, persistTo, true).map((part) => part.results);
  const migrated = coreRows(rows);
  for (const [index, row] of migrated.entries()) for (const [column, result] of Object.entries(row.plans)) console.log(describe(row, column, result, parsed(rows[index][column])));
  console.log(`${rows.length} Arcologies without the Core`);
  const sql = coreSql(migrated);
  if (!sql || flags.has('--dry')) return;
  d1('add-core-update.sql', sql, where, persistTo);
  console.log('Core added.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
