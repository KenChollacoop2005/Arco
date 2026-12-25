import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { residentKey } from '../js/core/arcology.js';
import { parsePlayerId, formatPlayerId } from '../js/core/playerid.js';

const SERVER = fileURLToPath(new URL('../server/', import.meta.url)); // wrangler project
const DATABASE = 'arco'; // D1 database name
const SQL_DIR = fileURLToPath(new URL('../server/.wrangler/', import.meta.url)); // scratch SQL files, git ignored

// Back to the Collection, unhoused, notice cleared; rarity, perks, rolls and dates stay
export function restoreSql(id, userId) {
  const key = residentKey(id);
  return [
    `UPDATE owned_residents SET status = 'collection', notice_at = NULL, leaves_at = NULL, left_at = NULL, warned = 0 WHERE id = ${Number(id)} AND user_id = ${Number(userId)};`,
    `UPDATE arcologies SET filed = json_remove(filed, '$.residents.${key}'), draft = json_remove(draft, '$.residents.${key}'), facts = json_remove(facts, '$.${key}') WHERE user_id = ${Number(userId)};`,
  ].join('\n');
}

// Still living there: the notice lifted, home, plan, facts and everything else kept (Run M12)
export function liftNoticeSql(id, userId) {
  return `UPDATE owned_residents SET notice_at = NULL, leaves_at = NULL WHERE id = ${Number(id)} AND user_id = ${Number(userId)} AND status <> 'former';`;
}

// The restore a resident needs: a notice lifted while they live there, or back unhoused once they left
export const restoreFor = (row) => (row.status === 'former' ? restoreSql(row.id, row.user_id) : liftNoticeSql(row.id, row.user_id));

// Runs SQL through wrangler, local or remote; a read goes as one command so its rows come back
function d1(name, sql, where, read = false) {
  mkdirSync(SQL_DIR, { recursive: true });
  const file = SQL_DIR + name;
  writeFileSync(file, sql);
  const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const source = read ? ['--command', `"${sql}"`] : ['--file', file];
  const output = execFileSync(command, ['wrangler', 'd1', 'execute', DATABASE, where, '--json', ...source], { cwd: SERVER, encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 64 * 1024 * 1024 });
  const start = output.search(/^\[/m);
  return JSON.parse(start < 0 ? output : output.slice(start));
}

function run() {
  const args = process.argv.slice(2);
  const flags = new Set(args.filter((arg) => !arg.includes('=')));
  const id = Number((args.find((arg) => arg.startsWith('--id=')) || '').slice(5));
  const player = args.find((arg) => arg.startsWith('--player='));
  const playerId = player ? parsePlayerId(player.slice(9)) : null;
  if (!Number.isInteger(id) || id <= 0 || (player && !Number.isInteger(playerId))) {
    console.log('Usage: node tools/restore-resident.js --id=N [--player=#000-003] [--dry] [--local]');
    return;
  }
  const where = flags.has('--local') ? '--local' : '--remote';
  const select = `SELECT id, user_id, rarity, status, notice_at, leaves_at, left_at, perks, json_extract(data, '$.name') AS name FROM owned_residents WHERE id = ${id};`;
  const [rows] = d1('restore-select.sql', select, where, true).map((part) => part.results);
  const row = rows[0];
  if (!row) {
    console.log(`No resident #${id}.`);
    return;
  }
  if (player && row.user_id !== playerId) {
    console.log(`#${row.id} belongs to ${formatPlayerId(row.user_id)}, not ${formatPlayerId(playerId)}. Nothing changed.`);
    return;
  }
  console.log(`#${row.id} ${row.name} (${row.rarity}), player ${row.user_id}: status ${row.status}, notice ${row.notice_at}, leaves ${row.leaves_at}, left ${row.left_at}, perks ${row.perks}`);
  if (row.status !== 'former' && row.notice_at === null && row.leaves_at === null) {
    console.log('No notice and not left. Nothing to restore.');
    return;
  }
  const sql = restoreFor(row);
  console.log(row.status === 'former' ? 'Left: back to the Collection, unhoused.' : 'Still housed: notice lifted, home kept.');
  console.log(sql);
  if (flags.has('--dry')) return;
  d1('restore-update.sql', sql, where);
  console.log(row.status === 'former' ? 'Restored to the Collection.' : 'Notice lifted.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
