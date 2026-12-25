import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { aimNextTo, neighbourPool, puzzleTarget } from '../js/core/nextto.js';

const SERVER = fileURLToPath(new URL('../server/', import.meta.url)); // wrangler project
const DATABASE = 'arco'; // D1 database name
const SQL_DIR = fileURLToPath(new URL('../server/.wrangler/', import.meta.url)); // scratch SQL files, git ignored

const parsed = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

// Residents whose next-to want still names a Daily neighbour, each aimed at the player's own residents now
// rows: owned residents {id, user_id, status, data}
export function aimedRows(rows) {
  const out = [];
  for (const row of rows) {
    const record = parsed(row.data);
    if (row.status === 'former' || !record || !Array.isArray(record.wants) || !record.wants.some(puzzleTarget)) continue;
    const pool = neighbourPool(rows.filter((entry) => entry.user_id === row.user_id), row.id);
    const aimed = aimNextTo(record, pool);
    out.push({ id: row.id, userId: row.user_id, name: record.name, before: record.wants, after: aimed.wants, data: JSON.stringify(aimed), old: row.data });
  }
  return out;
}

const quoted = (text) => `'${String(text).replace(/'/g, "''")}'`;

// One UPDATE per row, only while its data is still what was read
export const aimSql = (aimed) => aimed.map((row) => `UPDATE owned_residents SET data = ${quoted(row.data)} WHERE id = ${Number(row.id)} AND data = ${quoted(row.old)};`).join('\n');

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
  const [rows] = d1('aim-nextto-select.sql', 'SELECT id, user_id, status, data FROM owned_residents ORDER BY id;', where, persistTo, true).map((part) => part.results);
  const aimed = aimedRows(rows);
  const target = (trait) => (trait.id === 'nextto' ? `next to ${trait.resident}` : trait.id);
  for (const row of aimed) console.log(`#${row.id} ${row.name} (player ${row.userId}): ${row.before.map(target).join(', ')} -> ${row.after.map(target).join(', ')}`);
  console.log(`${aimed.length} residents with a Daily neighbour in a want`);
  if (aimed.length === 0 || flags.has('--dry')) return;
  d1('aim-nextto-update.sql', aimSql(aimed), where, persistTo);
  console.log('Wants written.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
