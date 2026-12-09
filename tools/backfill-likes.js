import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { rollLike } from '../js/core/likes.js';

const SERVER = fileURLToPath(new URL('../server/', import.meta.url)); // wrangler project
const DATABASE = 'arco'; // D1 database name
const SQL_DIR = fileURLToPath(new URL('../server/.wrangler/', import.meta.url)); // scratch SQL files, git ignored

// Likes for residents owned before likes were stored, from the same looks seed a new one rolls from; '' is none
export const likeRows = (rows) => rows.map((row) => ({ id: row.id, name: row.name, likes: rollLike(row.seed) }));

// One UPDATE per row, only where the like is still unrolled
export const fillSql = (rolled) => rolled.map((row) => `UPDATE owned_residents SET likes = '${row.likes.replace(/'/g, "''")}' WHERE id = ${Number(row.id)} AND likes IS NULL;`).join('\n');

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
  const select = "SELECT id, seed, json_extract(data, '$.name') AS name FROM owned_residents WHERE likes IS NULL ORDER BY id;";
  const [rows] = d1('backfill-likes-select.sql', select, where, persistTo, true).map((part) => part.results);
  const rolled = likeRows(rows);
  for (const row of rolled) console.log(`#${row.id} ${row.name}: ${row.likes || 'no like'}`);
  console.log(`${rolled.length} residents without a rolled like, ${rolled.filter((row) => row.likes).length} of them like a crop`);
  if (rolled.length === 0 || flags.has('--dry')) return;
  d1('backfill-likes-update.sql', fillSql(rolled), where, persistTo);
  console.log('Likes written.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
