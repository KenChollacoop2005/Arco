import { performance } from 'node:perf_hooks';
import worker from '../src/index.js';
import { readFileSync } from 'node:fs';
import { createD1 } from '../tests/d1shim.js';
import * as stats from '../src/stats.js';
import { tokenKey } from '../src/auth.js';

const PLAYERS = 500; // seeded players
const DAYS = 90; // days of history
const PLAY_SHARE = 0.6; // chance a player played a given day
const RUNS = 200; // timed requests per endpoint
const TODAY = '2026-11-29'; // pinned Eastern today
const PEPPER = 'bench pepper'; // never the production secret
const SUBMIT_DATE = '2026-11-30'; // submits land the day after the seeded history
const PUZZLES = new URL('../../puzzles/', import.meta.url); // committed daily files

// Worker JavaScript time only: request time less time spent inside SQLite (D1 runs that outside the Worker)
async function timed(env, make) {
  const times = [];
  const sql = [];
  for (let run = 0; run < RUNS; run++) {
    const request = make(run);
    env.DB.spent = 0;
    const started = performance.now();
    const response = await worker.fetch(request, env);
    await response.text();
    const total = performance.now() - started;
    if (!response.ok) throw new Error(`${request.method} ${request.url} ${response.status}`);
    times.push(total - env.DB.spent);
    sql.push(env.DB.spent);
  }
  const sorted = (list) => [...list].sort((first, second) => first - second);
  const at = (list, share) => sorted(list)[Math.floor(share * (list.length - 1))];
  return { median: at(times, 0.5), p95: at(times, 0.95), first: times[0], sqlMedian: at(sql, 0.5) };
}

const env = { DB: createD1(), PASSWORD_PEPPER: PEPPER, TEST_DATE: TODAY, PUZZLE_BASE: 'http://127.0.0.1:1/' };
const json = (method, path, token, body) => new Request(`http://worker${path}`, { method, headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.1', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });

// Seed: players, results with gaps, a few badges
const signup = await (await worker.fetch(json('POST', '/signup', null, { username: 'bench_me', password: 'bench password 1' }), env)).json();
const token = signup.token;
const db = env.DB.db;
const addUser = db.prepare("INSERT INTO users (username, username_key, salt, password_hash, created) VALUES (?, ?, '00', 'x', 0)");
for (let index = 0; index < PLAYERS - 1; index++) addUser.run(`player_${index}`, `player_${index}`);
let seed = 7;
const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const addResult = db.prepare("INSERT INTO results (user_id, puzzle_id, puzzle_date, points, percent, layout, submitted, verified, ranked) VALUES (?, ?, ?, ?, ?, '{}', 0, 0, 1)");
db.exec('BEGIN');
let rows = 0;
for (let user = 1; user <= PLAYERS; user++) {
  for (let day = 0; day < DAYS; day++) {
    if (random() > PLAY_SHARE) continue;
    const date = new Date(Date.parse(TODAY) - day * 86400000).toISOString().slice(0, 10);
    const percent = Math.round(40 + random() * 80);
    addResult.run(user, `arco-${date}`, date, percent, percent);
    rows++;
  }
}
db.exec('COMMIT');
if (stats.rebuildStatsSql) db.exec(stats.rebuildStatsSql());
db.exec("INSERT INTO user_badges (user_id, badge_id, granted) VALUES (1, 'creator', 1)");
const now = Date.now();
const collection = Array.from({ length: 200 }, (unused, index) => ({ id: `tower:1x1:2:${index}:0`, updated: now - index, data: { family: 'tower', fp: '1x1', h: 2, seed: index, mask: 0, roof: false, saved: now } }));
const residents = Array.from({ length: 100 }, (unused, index) => ({ id: `${index}:Name ${index}`, updated: now - index, data: { v: 1, id: `s${index}`, name: `Name ${index}`, looks: index, needs: ['water', 'power'], wants: [{ id: 'high', floor: 3 }, { id: 'amenity', type: 'clinic', steps: 6 }], hates: [{ id: 'noisy' }], dream: { id: 'bridge' }, start: null, home: null } }));
const fullSync = { collection, residents };
console.log(`${PLAYERS} players, ${rows} ranked results over ${DAYS} days; full sync body ${JSON.stringify(fullSync).length} bytes`);

const report = {};
report['GET /profile'] = await timed(env, () => json('GET', '/profile?id=000-001'));
for (const kind of ['streak', 'wins', 'average']) report[`GET /boards?kind=${kind}`] = await timed(env, () => json('GET', `/boards?kind=${kind}`, token));
report['POST /sync (200 + 100 items)'] = await timed(env, (run) => json('POST', '/sync', token, { collection: collection.map((item) => ({ ...item, updated: item.updated + run + 1 })), residents: residents.map((item) => ({ ...item, updated: item.updated + run + 1 })) }));
report['POST /sync (1 item)'] = await timed(env, (run) => json('POST', '/sync', token, { collection: [{ ...collection[0], updated: now + 1000 + run }] }));
report['GET /sync (300 items)'] = await timed(env, () => json('GET', '/sync', token));
report['POST /account/showcase'] = await timed(env, () => json('POST', '/account/showcase', token, { badges: ['creator'] }));
report['POST /account/username'] = await timed(env, (run) => {
  db.prepare('UPDATE users SET username_changed = NULL WHERE id = 1').run();
  return json('POST', '/account/username', token, { username: `bench:${run}` });
});
// One submit per seeded player, each with its own session; the daily file fetch is served locally
const puzzleText = readFileSync(new URL(`${SUBMIT_DATE}.json`, PUZZLES), 'utf8');
const puzzle = JSON.parse(puzzleText);
globalThis.fetch = async () => new Response(puzzleText, { status: 200 });
const tokens = [];
const addSession = db.prepare('INSERT INTO sessions (token, user_id, expires) VALUES (?, ?, ?)');
for (let run = 0; run < RUNS; run++) {
  tokens.push(`bench-token-${run}`);
  addSession.run(await tokenKey(tokens[run]), run + 2, Date.now() + 86400000);
}
env.TEST_DATE = SUBMIT_DATE;
report['POST /submit'] = await timed(env, (run) => json('POST', '/submit', tokens[run], { puzzleId: puzzle.id, layout: puzzle.par.layout, points: puzzle.par.points, percent: 100 }));
env.TEST_DATE = TODAY;
report['GET /leaderboard (for comparison)'] = await timed(env, () => json('GET', '/leaderboard?puzzle=arco-2026-11-29', token));
for (const [name, result] of Object.entries(report)) console.log(`${name.padEnd(34)} median ${result.median.toFixed(2)} ms, p95 ${result.p95.toFixed(2)} ms, first ${result.first.toFixed(2)} ms; local SQLite ${result.sqlMedian.toFixed(2)} ms`);

// Password change: two requests, one PBKDF2 each
const steps = { check: [], set: [] };
let password = 'bench password 1';
for (let run = 0; run < 40; run++) {
  env.DB.spent = 0;
  let started = performance.now();
  const checked = await (await worker.fetch(json('POST', '/account/password/check', token, { password }), env)).json();
  steps.check.push(performance.now() - started - env.DB.spent);
  db.exec('DELETE FROM rate_limits');
  const next = `bench password ${run + 2}`;
  env.DB.spent = 0;
  started = performance.now();
  const response = await worker.fetch(json('POST', '/account/password', token, { ticket: checked.ticket, next }), env);
  steps.set.push(performance.now() - started - env.DB.spent);
  if (!response.ok) throw new Error(`password ${response.status}`);
  password = next;
}
const median = (list) => [...list].sort((first, second) => first - second)[Math.floor(list.length / 2)];
console.log(`POST /account/password/check       median ${median(steps.check).toFixed(2)} ms`);
console.log(`POST /account/password             median ${median(steps.set).toFixed(2)} ms`);
