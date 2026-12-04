import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SERVER = fileURLToPath(new URL('../server/', import.meta.url)); // wrangler project
const DATABASE = 'arco'; // D1 database name
const SQL_DIR = fileURLToPath(new URL('../server/.wrangler/', import.meta.url)); // scratch SQL files, git ignored

// Player number from a #000-001 style id or a plain number
export function playerNumber(text) {
  const digits = String(text || '').replace(/[#-]/g, '');
  return /^\d{1,6}$/.test(digits) && Number(digits) > 0 ? Number(digits) : null;
}

// Rows of the target that share kind and id with the source
const matchWhere = (from, into) => `WHERE user_id = ${into} AND deleted = 0 AND EXISTS (SELECT 1 FROM sync_items source WHERE source.user_id = ${from} AND source.kind = sync_items.kind AND source.item_id = sync_items.item_id)`;

// Read only: everything the target holds, marked when the source has it too
export const listSql = (from, into) => `SELECT kind, item_id, updated, deleted, EXISTS (SELECT 1 FROM sync_items source WHERE source.user_id = ${from} AND source.kind = sync_items.kind AND source.item_id = sync_items.item_id) AS copied FROM sync_items WHERE user_id = ${into} ORDER BY kind, item_id;`;

// Copies become deletions, so the target's devices drop them on their next sync
export const cleanSql = (from, into, now) => `UPDATE sync_items SET deleted = 1, data = NULL, updated = ${now} ${matchWhere(from, into)};`;

// Runs a SQL file through wrangler, local or remote
function d1(name, sql, where) {
  mkdirSync(SQL_DIR, { recursive: true });
  const file = SQL_DIR + name;
  writeFileSync(file, sql);
  const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const args = ['wrangler', 'd1', 'execute', DATABASE, where, '--json', '--file', file];
  return JSON.parse(execFileSync(command, args, { cwd: SERVER, encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 64 * 1024 * 1024 }));
}

function run() {
  const args = process.argv.slice(2);
  const value = (name) => (args.find((arg) => arg.startsWith(`--${name}=`)) || '').slice(name.length + 3);
  const from = playerNumber(value('from'));
  const into = playerNumber(value('into'));
  if (!from || !into || from === into) {
    console.log('Usage: node tools/clean-copied-sync.js --from=000-002 --into=000-001 [--dry] [--local]');
    process.exitCode = 1;
    return;
  }
  const where = args.includes('--local') ? '--local' : '--remote';
  const [rows] = d1('clean-copied-list.sql', listSql(from, into), where).map((part) => part.results);
  for (const row of rows) console.log(`${row.kind} ${row.item_id}${row.deleted ? ' (already deleted)' : ''}${row.copied ? ' : also held by the source' : ''}`);
  const copies = rows.filter((row) => row.copied && !row.deleted);
  console.log(`${rows.length} rows held, ${copies.length} live copies of the source's items`);
  if (copies.length === 0 || args.includes('--dry')) return;
  d1('clean-copied-update.sql', cleanSql(from, into, Date.now()), where);
  console.log('Copies marked deleted. The source account was not touched.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
