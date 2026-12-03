import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { formatPlayerId } from '../js/core/playerid.js';

const SERVER = fileURLToPath(new URL('../server/', import.meta.url)); // wrangler project
const DATABASE = 'arco'; // D1 database name
const SQL_DIR = fileURLToPath(new URL('../server/.wrangler/', import.meta.url)); // scratch SQL files, git ignored
const DEFAULT_LIMIT = 20; // reports listed when no --limit is given
const MAX_LIMIT = 500; // most reports listed at once
export const FEEDBACK_TYPES = ['bug', 'idea', 'error']; // types a listing can filter by

// Newest reports first, with the sender's name when signed in
export function feedbackSql(limit = DEFAULT_LIMIT, kind = null) {
  const count = Math.min(Math.max(1, Math.floor(Number(limit)) || DEFAULT_LIMIT), MAX_LIMIT);
  if (kind !== null && !FEEDBACK_TYPES.includes(kind)) throw new Error(`bad type: ${kind} (${FEEDBACK_TYPES.join(', ')})`);
  const where = kind ? `WHERE feedback.kind = '${kind}'` : '';
  return `SELECT feedback.id, feedback.user_id, users.username, feedback.kind, feedback.body, feedback.tab, feedback.version, feedback.created FROM feedback LEFT JOIN users ON users.id = feedback.user_id ${where} ORDER BY feedback.created DESC, feedback.id DESC LIMIT ${count};`;
}

// One report as plain text
export function feedbackText(row) {
  const when = new Date(row.created).toISOString().replace('T', ' ').slice(0, 16);
  const who = row.user_id ? `${row.username || 'deleted'} ${formatPlayerId(row.user_id)}` : 'signed out';
  return `#${row.id}  ${when} UTC  ${row.kind.toUpperCase()}  ${who}  tab ${row.tab}  v${row.version}\n${row.body}\n`;
}

// node tools/read-feedback.js [--limit 20] [--type bug|idea|error] [--local]; --kind is the same as --type
function run() {
  const args = process.argv.slice(2);
  const value = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : null);
  const where = args.includes('--local') ? '--local' : '--remote';
  const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const type = value('--type') ?? value('--kind');
  const sql = feedbackSql(value('--limit') ?? DEFAULT_LIMIT, type === null ? null : type.toLowerCase());
  mkdirSync(SQL_DIR, { recursive: true });
  const file = SQL_DIR + 'read-feedback.sql';
  writeFileSync(file, sql);
  const output = execFileSync(command, ['wrangler', 'd1', 'execute', DATABASE, where, '--json', '--file', file], { cwd: SERVER, encoding: 'utf8', shell: process.platform === 'win32' });
  const rows = JSON.parse(output).at(-1).results;
  if (rows.length === 0) console.log('No feedback yet.');
  for (const row of rows) console.log(feedbackText(row));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
