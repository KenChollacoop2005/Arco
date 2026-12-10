import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parsePlayerId, formatPlayerId } from '../js/core/playerid.js';
import { EXCLUSIVE_BADGES } from '../server/src/config.js';

const SERVER = fileURLToPath(new URL('../server/', import.meta.url)); // wrangler project
const DATABASE = 'arco'; // D1 database name
const SQL_DIR = fileURLToPath(new URL('../server/.wrangler/', import.meta.url)); // scratch SQL files, git ignored
const BADGE_ID = /^[a-z0-9-]{1,40}$/; // badge ids are short slugs
const NOTE_MAX = 200; // longest grant note

const quoted = (text) => `'${String(text).replace(/'/g, "''")}'`;

// SQL that grants or removes one badge; checks the player and badge exist
export function badgeSql({ player, badge, note = null, remove = false, now = Date.now() }) {
  const id = parsePlayerId(player);
  if (!id) throw new Error(`bad player id: ${player}`);
  if (!BADGE_ID.test(badge)) throw new Error(`bad badge id: ${badge}`);
  if (note !== null && note.length > NOTE_MAX) throw new Error(`note longer than ${NOTE_MAX}`);
  if (!remove && Object.hasOwn(EXCLUSIVE_BADGES, badge) && EXCLUSIVE_BADGES[badge] !== id) throw new Error(`${badge} belongs to ${formatPlayerId(EXCLUSIVE_BADGES[badge])} only`);
  if (remove) return `DELETE FROM user_badges WHERE user_id = ${id} AND badge_id = ${quoted(badge)} RETURNING user_id;`;
  return `INSERT INTO user_badges (user_id, badge_id, granted, note)
SELECT users.id, badges.id, ${Number(now)}, ${note === null ? 'NULL' : quoted(note)} FROM users, badges WHERE users.id = ${id} AND badges.id = ${quoted(badge)}
ON CONFLICT (user_id, badge_id) DO UPDATE SET note = excluded.note RETURNING user_id;`;
}

// Runs SQL through wrangler, remote unless local
function d1(sql, where, persistTo) {
  mkdirSync(SQL_DIR, { recursive: true });
  const file = SQL_DIR + 'grant-badge.sql';
  writeFileSync(file, sql);
  const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const args = ['wrangler', 'd1', 'execute', DATABASE, where, '--json', '--file', file, ...(persistTo ? ['--persist-to', persistTo] : [])];
  return JSON.parse(execFileSync(command, args, { cwd: SERVER, encoding: 'utf8', shell: process.platform === 'win32' }));
}

// node tools/grant-badge.js --player 000-002 --badge creator [--note text] [--remove] [--local] [--persist-to=dir]
function run() {
  const args = process.argv.slice(2);
  const value = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : null);
  const player = value('--player');
  const badge = value('--badge');
  if (!player || !badge) throw new Error('usage: node tools/grant-badge.js --player 000-002 --badge creator [--note text] [--remove] [--local]');
  const remove = args.includes('--remove');
  const where = args.includes('--local') ? '--local' : '--remote';
  const persistTo = args.find((arg) => arg.startsWith('--persist-to='))?.slice(13);
  const result = d1(badgeSql({ player, badge, note: value('--note'), remove }), where, persistTo);
  const changed = result.at(-1).results.length;
  const who = formatPlayerId(parsePlayerId(player));
  if (changed === 0) console.log(remove ? `${who} did not hold ${badge}.` : `Nothing granted: check that ${who} and the badge ${badge} exist.`);
  else console.log(remove ? `Removed ${badge} from ${who}.` : `Granted ${badge} to ${who}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
