import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';
import { createD1, applyMigration, MIGRATION_FILES } from './d1shim.js';
import { rebuildStatsSql } from '../src/stats.js';
import { updateSql } from '../../tools/verify-scores.js';
const RELEASE_SHUT = '2026-01-01'; // release window closed, so badge tests start empty

const PEPPER = 'local test pepper'; // never the production secret
const PASSWORD = 'concrete slab 9'; // shared test password
const PUZZLE_DIR = new URL('../../puzzles/', import.meta.url); // committed daily files

const makeEnv = () => ({ DB: createD1(), PASSWORD_PEPPER: PEPPER, TEST_DATE: '2026-11-29', TEST_RELEASE_UNTIL: RELEASE_SHUT, PUZZLE_BASE: 'http://puzzles/', RESCORE_SUBMITS: 'off' });

let addressCount = 0;
async function call(env, method, path, { body, token } = {}) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': `10.2.0.${++addressCount % 250}` };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await worker.fetch(new Request(`http://worker${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: response.status, body: await response.json() };
}

const signUp = async (env, username) => (await call(env, 'POST', '/signup', { body: { username, password: PASSWORD } })).body;
const puzzleOn = (date) => JSON.parse(readFileSync(new URL(`${date}.json`, PUZZLE_DIR), 'utf8'));
const statsRow = (env, userId) => ({ ...env.DB.db.prepare('SELECT * FROM user_stats WHERE user_id = ?').get(userId) });

// Results straight into the table, then the stats rebuilt as verify does: [date, percent, verified, ranked]
function addResults(env, userId, rows) {
  const insert = env.DB.db.prepare('INSERT INTO results (user_id, puzzle_id, puzzle_date, points, percent, layout, submitted, verified, ranked) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  for (const [date, percent, verified = 0, ranked = 1] of rows) insert.run(userId, `arco-${date}`, date, percent, percent, '{}', Date.parse(date), verified, ranked);
  env.DB.db.exec(rebuildStatsSql([userId]));
}

// The Worker's daily file fetch served from the repo
async function servePuzzles(work) {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => {
    try {
      return new Response(readFileSync(new URL(String(url).split('/').pop(), PUZZLE_DIR), 'utf8'), { status: 200 });
    } catch {
      return new Response('', { status: 404 });
    }
  };
  try {
    return await work();
  } finally {
    globalThis.fetch = real;
  }
}

test('user_stats: each submit updates the row in the same request and matches a rebuild', async () => {
  const env = makeEnv();
  const player = await signUp(env, 'daily_player');
  const id = player.user.id;
  // [date, share of par]: two days, a gap, then three days
  const plays = [['2026-11-20', 1], ['2026-11-21', 0.5], ['2026-11-23', 1.2], ['2026-11-24', 1], ['2026-11-25', 0.75]];
  const percents = [];
  await servePuzzles(async () => {
    for (const [date, share] of plays) {
      env.TEST_DATE = date;
      const puzzle = puzzleOn(date);
      const points = Math.round(puzzle.par.points * share);
      const percent = Math.round((points / puzzle.par.points) * 100);
      percents.push(percent);
      const sent = await call(env, 'POST', '/submit', { token: player.token, body: { puzzleId: puzzle.id, layout: puzzle.par.layout, points, percent } });
      assert.equal(sent.status, 201, date);
      const live = statsRow(env, id);
      env.DB.db.exec(rebuildStatsSql([id]));
      assert.deepEqual(live, statsRow(env, id), `incremental row equals a rebuild on ${date}`);
    }
    const last = puzzleOn('2026-11-25');
    const again = await call(env, 'POST', '/submit', { token: player.token, body: { puzzleId: last.id, layout: last.par.layout, points: last.par.points, percent: 100 } });
    assert.equal(again.body.error, 'already-submitted');
  });
  const row = statsRow(env, id);
  const wins = percents.filter((percent) => percent >= 100).length;
  const sum = percents.reduce((total, percent) => total + percent, 0);
  assert.deepEqual([row.played, row.wins, row.percent_sum, row.best, row.streak, row.best_streak, row.last_date], [5, wins, sum, Math.max(...percents), 3, 3, '2026-11-25'], 'a refused second submit changes nothing');
  env.TEST_DATE = '2026-11-26';
  const shown = (await call(env, 'GET', '/profile?id=000-001')).body;
  assert.deepEqual(shown.stats, { streak: 3, bestStreak: 3, wins, played: 5, average: Math.round((sum / 5) * 10) / 10, best: Math.max(...percents) }, 'alive the day after');
  assert.equal(shown.lastDaily, '2026-11-25');
  env.TEST_DATE = '2026-11-27';
  assert.equal((await call(env, 'GET', '/profile?id=000-001')).body.stats.streak, 0, 'gone after a missed day');
});

test('user_stats: the migration backfills every player from counted results only', () => {
  const db = createD1({ before: '0004' }).db;
  const addUser = db.prepare("INSERT INTO users (username, username_key, salt, password_hash, created) VALUES (?, ?, '00', 'x', 0)");
  for (const name of ['a', 'b', 'c']) addUser.run(name, name);
  const insert = db.prepare("INSERT INTO results (user_id, puzzle_id, puzzle_date, points, percent, layout, submitted, verified, ranked) VALUES (?, ?, ?, ?, ?, '{}', 0, ?, ?)");
  const rows = [
    [1, '2026-11-01', 100], [1, '2026-11-02', 80], [1, '2026-11-03', 120], [1, '2026-11-05', 100], [1, '2026-11-06', 90],
    [1, '2026-11-04', 300, -1], [1, '2026-11-07', 300, 0, 0],
    [2, '2026-11-10', 50, -1],
    [3, '2026-11-20', 100, 1],
  ];
  for (const [user, date, percent, verified = 0, ranked = 1] of rows) insert.run(user, `arco-${date}`, date, percent, percent, verified, ranked);
  applyMigration(db, '0004_user_stats.sql');
  const all = () => db.prepare('SELECT * FROM user_stats ORDER BY user_id').all().map((row) => ({ ...row }));
  const backfilled = all();
  assert.deepEqual(backfilled, [
    { user_id: 1, played: 5, wins: 3, percent_sum: 490, average: 98, best: 120, streak: 2, best_streak: 3, last_date: '2026-11-06' },
    { user_id: 3, played: 1, wins: 1, percent_sum: 100, average: 100, best: 100, streak: 1, best_streak: 1, last_date: '2026-11-20' },
  ], 'a player with only refused results gets no row');
  for (const file of MIGRATION_FILES.filter((name) => name > '0004_user_stats.sql')) applyMigration(db, file);
  db.exec(rebuildStatsSql());
  assert.deepEqual(all(), backfilled, 'migration and rebuild agree');
});

test('a verify mismatch rebuilds that player\'s stats', async () => {
  const env = makeEnv();
  const player = await signUp(env, 'checked');
  addResults(env, player.user.id, [['2026-11-27', 100], ['2026-11-28', 100], ['2026-11-29', 100]]);
  const rows = env.DB.db.prepare('SELECT id, user_id FROM results ORDER BY puzzle_date').all();
  env.DB.db.exec(updateSql([{ id: rows[0].id, verified: 1 }, { id: rows[1].id, verified: -1 }, { id: rows[2].id, verified: 1 }], rows));
  const after = statsRow(env, player.user.id);
  assert.deepEqual([after.played, after.wins, after.streak, after.best_streak], [2, 2, 1, 1]);
});

test('all-time boards read user_stats: order, ties, your place, and the first showcase badge beside a name', async () => {
  const env = makeEnv();
  const players = [];
  for (const name of ['p1', 'p2', 'p3', 'p4']) players.push(await signUp(env, name));
  const days = (count) => Array.from({ length: count }, (unused, index) => [new Date(Date.parse('2026-11-01') + index * 86400000).toISOString().slice(0, 10), 100]);
  addResults(env, players[0].user.id, days(3));
  addResults(env, players[1].user.id, days(5));
  addResults(env, players[2].user.id, days(5));
  addResults(env, players[3].user.id, days(1));
  env.DB.db.prepare("INSERT INTO badges (id, name, description, art, colour, created) VALUES ('early', 'Early', 'd', 'early', '#000000', 0), ('tester', 'Tester', 'd', 'tester', '#000000', 0)").run();
  const grant = env.DB.db.prepare('INSERT INTO user_badges (user_id, badge_id, granted) VALUES (?, ?, ?)');
  grant.run(players[2].user.id, 'tester', 1);
  grant.run(players[2].user.id, 'early', 2);
  const board = async (token) => (await call(env, 'GET', '/boards?kind=streak', { token })).body;
  let shown = await board(players[3].token);
  assert.deepEqual(shown.top.map((row) => [row.rank, row.username, row.value]), [[1, 'p2', 5], [2, 'p3', 5], [3, 'p1', 3], [4, 'p4', 1]], 'ties go to the lower id');
  assert.deepEqual(shown.you, { rank: 4, total: 4, value: 1 });
  assert.deepEqual(shown.top[1].badge, { id: 'early', name: 'Early', art: 'early', colour: '#000000' }, 'newest badge when nothing is pinned');
  assert.equal(shown.top[0].badge, null);
  await call(env, 'POST', '/account/showcase', { token: players[2].token, body: { badges: ['tester'] } });
  shown = await board();
  assert.equal(shown.top[1].badge.id, 'tester', 'a pinned badge comes first');
  assert.equal(shown.you, null);
  const daily = await call(env, 'GET', '/leaderboard?puzzle=arco-2026-11-01');
  assert.deepEqual(daily.body.top.map((row) => [row.username, row.badge && row.badge.id]), [['p1', null], ['p2', null], ['p3', 'tester'], ['p4', null]]);
});

test('avatar: a saved resident\'s looks and name, or back to the grey peg', async () => {
  const env = makeEnv();
  const player = await signUp(env, 'portrait');
  const set = (avatar, token = player.token) => call(env, 'POST', '/account/avatar', { token, body: { avatar } });
  assert.equal((await set({ looks: 1234, name: 'Ada Vance', rarity: 'legendary' })).status, 200);
  assert.deepEqual((await call(env, 'GET', '/profile?id=000-001')).body.avatar, { looks: 1234, name: 'Ada Vance' }, 'rarity is the server\'s to grant');
  for (const bad of [{ looks: -1, name: 'x' }, { looks: 1.5, name: 'x' }, { looks: 1, name: '' }, { looks: 1, name: 'x'.repeat(41) }, 'peg']) {
    assert.equal((await set(bad)).body.error, 'bad-avatar', JSON.stringify(bad));
  }
  assert.equal((await set(null)).status, 200);
  assert.equal((await call(env, 'GET', '/profile?id=000-001')).body.avatar, null);
  assert.equal((await set(null, '')).status, 401);
});

// Ken, Run F4C: rarity frames on the profile picture and board rows, from an owned resident the server holds
test('avatar: an owned resident brings its rarity for the frame; a Common, a stranger\'s row or a looks mismatch brings none', async () => {
  const env = makeEnv();
  const player = await signUp(env, 'framed');
  const other = await signUp(env, 'stranger');
  const add = (userId, rarity, looks = 1234, status = 'collection') => env.DB.db.prepare("INSERT INTO owned_residents (user_id, data, seed, rarity, source, temperament, status, acquired, origin) VALUES (?, ?, 1, ?, 'daily', 'threshold', ?, 1, ?) RETURNING id")
    .get(userId, JSON.stringify({ v: 1, id: 'r1', name: 'Ada Vance', looks }), rarity, status, `test:${rarity}:${looks}:${status}:${userId}`).id;
  const set = (avatar) => call(env, 'POST', '/account/avatar', { token: player.token, body: { avatar } });
  const shown = async () => (await call(env, 'GET', `/profile?id=${player.user.playerId.replace('#', '')}`)).body.avatar;
  await set({ looks: 1234, name: 'Ada Vance', owned: add(player.user.id, 'landmark') });
  assert.deepEqual(await shown(), { looks: 1234, name: 'Ada Vance', rarity: 'landmark' });
  await set({ looks: 1234, name: 'Ada Vance', owned: add(player.user.id, 'common') });
  assert.deepEqual(await shown(), { looks: 1234, name: 'Ada Vance' }, 'Common keeps the plain frame');
  for (const owned of [add(other.user.id, 'exotic'), add(player.user.id, 'exotic', 99), add(player.user.id, 'rare', 1234, 'former')]) {
    await set({ looks: 1234, name: 'Ada Vance', owned });
    assert.deepEqual(await shown(), { looks: 1234, name: 'Ada Vance' }, String(owned));
  }
});

// Ken, Run T6C: the avatar keeps the resident's whole look, so an Exotic's design and an event mark come along from the owned row
test('avatar: an owned Exotic brings its Exotic and event from the row; a stranger\'s row brings neither', async () => {
  const env = makeEnv();
  const player = await signUp(env, 'exotic_owner');
  const other = await signUp(env, 'other_owner');
  const add = (userId, rarity, data) => env.DB.db.prepare("INSERT INTO owned_residents (user_id, data, seed, rarity, source, temperament, status, acquired, origin) VALUES (?, ?, 1, ?, 'daily', 'threshold', 'collection', 1, ?) RETURNING id")
    .get(userId, JSON.stringify({ v: 1, id: 'r1', name: 'Ada Vance', looks: 1234, ...data }), rarity, `test:${rarity}:${userId}:${JSON.stringify(data)}`).id;
  const set = (avatar) => call(env, 'POST', '/account/avatar', { token: player.token, body: { avatar } });
  const shown = async () => (await call(env, 'GET', `/profile?id=${player.user.playerId.replace('#', '')}`)).body.avatar;
  await set({ looks: 1234, name: 'Ada Vance', owned: add(player.user.id, 'exotic', { exotic: 'mentor', event: 'winter' }) });
  assert.deepEqual(await shown(), { looks: 1234, name: 'Ada Vance', rarity: 'exotic', exotic: 'mentor', event: 'winter' });
  await set({ looks: 1234, name: 'Ada Vance', owned: add(player.user.id, 'common', { exotic: 'mentor' }) });
  assert.deepEqual(await shown(), { looks: 1234, name: 'Ada Vance' }, 'only an Exotic carries an Exotic design');
  await set({ looks: 1234, name: 'Ada Vance', owned: add(other.user.id, 'exotic', { exotic: 'mentor', event: 'winter' }) });
  assert.deepEqual(await shown(), { looks: 1234, name: 'Ada Vance' }, 'a stranger\'s row');
});

test('midnight: yesterday\'s Daily is still ranked within the grace, then refused; a late result keeps the streak in order', async () => {
  const env = makeEnv();
  delete env.TEST_DATE;
  const player = await signUp(env, 'night_owl');
  const id = player.user.id;
  const send = (date, share = 1) => {
    const puzzle = puzzleOn(date);
    const points = Math.round(puzzle.par.points * share);
    return call(env, 'POST', '/submit', { token: player.token, body: { puzzleId: puzzle.id, layout: puzzle.par.layout, points, percent: Math.round((points / puzzle.par.points) * 100) } });
  };
  await servePuzzles(async () => {
    env.TEST_NOW = String(Date.parse('2026-11-28T17:00:00Z'));
    assert.equal((await send('2026-11-28')).status, 201);
    // 00:20 Eastern on Nov 30: today's first, then yesterday's late
    env.TEST_NOW = String(Date.parse('2026-11-30T05:20:00Z'));
    assert.equal((await send('2026-11-30')).status, 201);
    assert.deepEqual([statsRow(env, id).streak, statsRow(env, id).last_date], [1, '2026-11-30']);
    const late = await send('2026-11-29');
    assert.equal(late.status, 201, 'within the grace');
    const stored = env.DB.db.prepare('SELECT puzzle_date FROM results WHERE user_id = ? ORDER BY id').all(id).map((row) => row.puzzle_date);
    assert.deepEqual(stored, ['2026-11-28', '2026-11-30', '2026-11-29'], 'stored under the puzzle\'s own date');
    const row = statsRow(env, id);
    assert.deepEqual([row.played, row.streak, row.best_streak, row.last_date], [3, 3, 3, '2026-11-30']);
    env.DB.db.exec(rebuildStatsSql([id]));
    assert.deepEqual(row, statsRow(env, id), 'equals a rebuild');
    // 01:20 Eastern: past the grace
    env.TEST_NOW = String(Date.parse('2026-12-01T06:20:00Z'));
    assert.equal((await send('2026-11-30')).body.error, 'not-today');
  });
});
