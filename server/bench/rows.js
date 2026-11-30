import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { unstable_dev } from 'wrangler';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rebuildStatsSql, STATS_SQL, RECENT_SQL, BADGES_SQL, ADD_RESULT_SQL, boardStatements, BOARD_TOP } from '../src/stats.js';

const SERVER = fileURLToPath(new URL('..', import.meta.url)); // wrangler project
const PLAYERS = 500; // seeded players, as in cpu.js
const DAYS = 90; // days of history
const PLAY_SHARE = 0.6; // chance a player played a given day
const TODAY = '2026-11-29'; // pinned Eastern today
const ME = 1; // player whose profile and place are read
const CHUNK = 200; // rows per insert statement (D1 caps statement length)
const OLD_STATS = process.argv[2] || null; // optional older stats.js to compare (results scans)

const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const dir = mkdtempSync(join(tmpdir(), 'arco-rows-'));
const wrangler = (args) => execFileSync(command, ['wrangler', ...args, '--local', '--persist-to', dir], { cwd: SERVER, encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 256 * 1024 * 1024, env: { ...process.env, CI: '1' } });

let bench = null;
// Rows read and written by each statement, through a local Worker's D1 binding (wrangler execute leaves them out)
async function measure(sql) {
  const statements = sql.split(/;\s*\n/).map((part) => part.trim().replace(/;$/, '')).filter(Boolean);
  const response = await bench.fetch('/', { method: 'POST', body: JSON.stringify({ statements }) });
  if (!response.ok) throw new Error(await response.text());
  return response.json();
}
const total = (metas) => metas.reduce((sum, meta) => ({ read: sum.read + meta.rows_read, written: sum.written + meta.rows_written }), { read: 0, written: 0 });
const bind = (sql, values) => sql.replace(/\?(\d)/g, (match, index) => String(values[Number(index) - 1]));

try {
  wrangler(['d1', 'migrations', 'apply', 'arco']);
  bench = await unstable_dev(join(SERVER, 'bench/rowsworker.js'), { config: join(SERVER, 'wrangler.toml'), persistTo: dir, logLevel: 'none', experimental: { disableExperimentalWarning: true } });
  let seed = 7;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const users = Array.from({ length: PLAYERS }, (unused, index) => `('player_${index}', 'player_${index}', '00', 'x', 0)`);
  const results = [];
  for (let user = 1; user <= PLAYERS; user++) {
    for (let day = 0; day < DAYS; day++) {
      if (random() > PLAY_SHARE) continue;
      const date = new Date(Date.parse(TODAY) - day * 86400000).toISOString().slice(0, 10);
      const percent = Math.round(40 + random() * 80);
      results.push(`(${user}, 'arco-${date}', '${date}', ${percent}, ${percent}, '{}', 0, 0, 1)`);
    }
  }
  const chunks = [];
  for (let start = 0; start < results.length; start += CHUNK) chunks.push(`INSERT INTO results (user_id, puzzle_id, puzzle_date, points, percent, layout, submitted, verified, ranked) VALUES ${results.slice(start, start + CHUNK).join(', ')};`);
  await measure(`INSERT INTO users (username, username_key, salt, password_hash, created) VALUES ${users.join(', ')};\nINSERT INTO user_badges (user_id, badge_id, granted) VALUES (1, 'creator', 1);\n${chunks.join('\n')}`);
  console.log(`${PLAYERS} players, ${results.length} ranked results over ${DAYS} days`);

  const report = {};
  report['backfill (migration 0004 body)'] = total(await measure(rebuildStatsSql()));
  report['GET /profile'] = total(await measure([
    `SELECT id, username, avatar, created, showcase FROM users WHERE id = ${ME};`,
    bind(STATS_SQL, [ME]) + ';', bind(BADGES_SQL, [ME]) + ';', bind(RECENT_SQL, [ME]) + ';',
  ].join('\n')));
  for (const kind of ['streak', 'wins', 'average']) {
    const sql = boardStatements(kind);
    report[`GET /boards?kind=${kind}`] = total(await measure([bind(sql.top, [BOARD_TOP]), bind(sql.you, [ME]), sql.total].join(';\n') + ';'));
  }
  const insert = (user) => `INSERT INTO results (user_id, puzzle_id, puzzle_date, points, percent, layout, submitted, verified, ranked) VALUES (${user}, 'arco-2026-11-30', '2026-11-30', 90, 90, '{}', 0, 0, 1)`;
  report['POST /submit, result only'] = total(await measure(insert(2) + ';'));
  report['POST /submit, result and stats'] = total(await measure(`${insert(3)};\n${bind(ADD_RESULT_SQL, [3, "'2026-11-30'", 90, "'2026-11-29'"])};`));
  if (OLD_STATS) {
    const old = await import(pathToFileURL(OLD_STATS));
    report['old GET /profile'] = total(await measure([
      `SELECT id, username, avatar, created, showcase FROM users WHERE id = ${ME};`,
      bind(old.PROFILE_STATS_SQL, [ME, "'2026-11-28'"]) + ';', bind(old.BADGES_SQL, [ME]) + ';', bind(old.RECENT_SQL, [ME]) + ';',
    ].join('\n')));
    for (const kind of ['streak', 'wins', 'average']) report[`old GET /boards?kind=${kind}`] = total(await measure(bind(old.boardSql(kind), [old.BOARD_TOP, ME]) + ';'));
  }
  for (const [name, counts] of Object.entries(report)) console.log(`${name.padEnd(32)} rows read ${counts.read}, rows written ${counts.written}`);
} finally {
  if (bench) await bench.stop();
  rmSync(dir, { recursive: true, force: true });
}
