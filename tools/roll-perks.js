import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { rollPerks } from '../js/core/perks.js';

const SERVER = fileURLToPath(new URL('../server/', import.meta.url)); // wrangler project
const DATABASE = 'arco'; // D1 database name
const SQL_DIR = fileURLToPath(new URL('../server/.wrangler/', import.meta.url)); // scratch SQL files, git ignored

// Perks for rows acquired before perks were stored: always one drawn, as before the perk chance
export const perkRows = (rows) => rows.map((row) => ({ id: row.id, name: row.name, rarity: row.rarity, perks: rollPerks(row.seed, row.rarity, row.exotic || null, { chance: false }) }));

// One UPDATE per row, only where perks are still empty
export const fillSql = (rolled) => rolled.map((row) => `UPDATE owned_residents SET perks = '${JSON.stringify(row.perks).replace(/'/g, "''")}' WHERE id = ${Number(row.id)} AND perks IS NULL;`).join('\n');

// Runs SQL through wrangler, local or remote; a read goes as one command so its rows come back
function d1(name, sql, where, persistTo, read = false) {
  mkdirSync(SQL_DIR, { recursive: true });
  const file = SQL_DIR + name;
  writeFileSync(file, sql);
  const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const source = read ? ['--command', `"${sql}"`] : ['--file', file];
  const args = ['wrangler', 'd1', 'execute', DATABASE, where, '--json', ...source, ...(persistTo ? ['--persist-to', persistTo] : [])];
  const output = execFileSync(command, args, { cwd: SERVER, encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 64 * 1024 * 1024 });
  // A remote file run prints its upload steps before the JSON
  const start = output.search(/^\[/m);
  return JSON.parse(start < 0 ? output : output.slice(start));
}

function run() {
  const flags = new Set(process.argv.slice(2).filter((arg) => !arg.includes('=')));
  const where = flags.has('--local') ? '--local' : '--remote';
  const persistTo = process.argv.find((arg) => arg.startsWith('--persist-to='))?.slice(13);
  const select = "SELECT id, seed, rarity, json_extract(data, '$.name') AS name, json_extract(data, '$.exotic') AS exotic FROM owned_residents WHERE perks IS NULL ORDER BY id;";
  const [rows] = d1('roll-perks-select.sql', select, where, persistTo, true).map((part) => part.results);
  const rolled = perkRows(rows);
  for (const row of rolled) console.log(`#${row.id} ${row.name} (${row.rarity}): ${row.perks.perks.map((perk) => `${perk.id} ${JSON.stringify(perk.values)}`).join(', ')}${row.perks.prefers ? `, prefers ${row.perks.prefers}` : ''}`);
  console.log(`${rolled.length} residents without perks`);
  if (rolled.length === 0 || flags.has('--dry')) return;
  d1('roll-perks-update.sql', fillSql(rolled), where, persistTo);
  console.log('Perks written.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
