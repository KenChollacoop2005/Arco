import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { createD1 } from './d1shim.js';
import { rebuildStatsSql } from '../src/stats.js';
import { FRIENDS_MAX } from '../src/config.js';
const RELEASE_SHUT = '2026-01-01'; // release window closed, so badge tests start empty

const TEST_DATE = '2026-11-30'; // pinned Eastern today
const PEPPER = 'local test pepper'; // never the production secret
const PASSWORD = 'concrete slab 9'; // shared test password

const makeEnv = () => ({ DB: createD1(), PASSWORD_PEPPER: PEPPER, TEST_DATE, TEST_RELEASE_UNTIL: RELEASE_SHUT, PUZZLE_BASE: 'http://127.0.0.1:1/' });

let addressCount = 0;
async function call(env, method, path, { body, token } = {}) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': `10.2.${Math.floor(++addressCount / 250)}.${addressCount % 250}` };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await worker.fetch(new Request(`http://worker${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: response.status, body: await response.json() };
}

const signUp = async (env, username) => (await call(env, 'POST', '/signup', { body: { username, password: PASSWORD } })).body;

// Straight into the results table; stats rebuilt as verify does
function addResult(env, userId, date, percent, submitted = Date.parse(date)) {
  env.DB.db.prepare('INSERT INTO results (user_id, puzzle_id, puzzle_date, points, percent, layout, submitted, verified, ranked) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1)')
    .run(userId, `arco-${date}`, date, percent, percent, '{}', submitted);
  env.DB.db.exec(rebuildStatsSql([userId]));
}

test('friends are one-way: add at once, list with today, remove, no self, no strangers, capped', async () => {
  const env = makeEnv();
  const ken = await signUp(env, 'ken');
  const ana = await signUp(env, 'ana');
  const bo = await signUp(env, 'bo');
  addResult(env, ana.user.id, TEST_DATE, 120);
  addResult(env, bo.user.id, '2026-11-29', 90);
  assert.equal((await call(env, 'POST', '/friends/add', { token: ken.token, body: { id: '000-002' } })).body.count, 1);
  assert.equal((await call(env, 'POST', '/friends/add', { token: ken.token, body: { id: bo.user.playerId } })).body.count, 2);
  assert.equal((await call(env, 'POST', '/friends/add', { token: ken.token, body: { id: '000-002' } })).body.count, 2, 'adding twice keeps one row');
  const list = (await call(env, 'GET', '/friends', { token: ken.token })).body;
  assert.equal(list.max, FRIENDS_MAX);
  assert.deepEqual(list.friends.map((row) => [row.username, row.playerId, row.today]), [['ana', '#000-002', 120], ['bo', '#000-003', null]]);
  assert.deepEqual((await call(env, 'GET', '/friends', { token: ana.token })).body.friends, [], 'no request lands on the other side');
  const profile = async (id, token) => (await call(env, 'GET', `/profile?id=${id}`, { token })).body;
  assert.equal((await profile('000-002', ken.token)).following, true);
  assert.equal((await profile('000-001', ana.token)).following, false);
  assert.equal((await profile('000-002')).following, false, 'signed out');
  assert.equal((await call(env, 'POST', '/friends/remove', { token: ken.token, body: { id: '000-003' } })).status, 200);
  assert.deepEqual((await call(env, 'GET', '/friends', { token: ken.token })).body.friends.map((row) => row.username), ['ana']);
  assert.equal((await call(env, 'POST', '/friends/add', { token: ken.token, body: { id: '000-001' } })).body.error, 'friend-self');
  assert.equal((await call(env, 'POST', '/friends/add', { token: ken.token, body: { id: '000-099' } })).body.error, 'no-player');
  assert.equal((await call(env, 'POST', '/friends/add', { token: ken.token, body: { id: 'x' } })).body.error, 'bad-player-id');
  assert.equal((await call(env, 'GET', '/friends')).status, 401);
  // The cap: fill the list straight in the table, then one more is refused
  const insert = env.DB.db.prepare('INSERT INTO users (username, username_key, password_hash, salt, created) VALUES (?, ?, ?, ?, ?)');
  const follow = env.DB.db.prepare('INSERT INTO friends (user_id, friend_id, added) VALUES (?, ?, 0)');
  for (let index = 0; index < FRIENDS_MAX; index++) {
    const id = Number(insert.run(`f${index}`, `f${index}`, 'x', 'x', 0).lastInsertRowid);
    if (index < FRIENDS_MAX - 1) follow.run(ken.user.id, id);
  }
  assert.equal((await call(env, 'POST', '/friends/add', { token: ken.token, body: { id: '000-003' } })).body.error, 'friends-full');
  // Deleting an account takes it off every list
  assert.equal((await call(env, 'POST', '/account/delete', { token: ana.token, body: { password: PASSWORD } })).status, 200);
  assert.equal(env.DB.db.prepare('SELECT COUNT(*) AS count FROM friends WHERE friend_id = ?').get(ana.user.id).count, 0);
});

test('today board pages ten at a time with your own row, and the friends scope keeps only you and your list', async () => {
  const env = makeEnv();
  const players = [];
  for (let index = 0; index < 25; index++) players.push(await signUp(env, `p${String(index).padStart(2, '0')}`));
  players.forEach((player, index) => addResult(env, player.user.id, TEST_DATE, 200 - index, Date.parse(TEST_DATE) + index));
  const me = players[3];
  const page = async (query, token) => (await call(env, 'GET', `/leaderboard?puzzle=arco-${TEST_DATE}${query}`, { token })).body;
  const first = await page('', me.token);
  assert.deepEqual(first.top.map((row) => row.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(first.total, 25);
  assert.deepEqual([first.you, first.mine.rank, first.mine.username], [{ rank: 4, total: 25 }, 4, 'p03']);
  const second = await page('&offset=10', me.token);
  assert.deepEqual(second.top.map((row) => row.rank), [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  assert.equal(second.mine.rank, 4, 'your row comes with every page');
  assert.deepEqual((await page('&offset=20')).top.map((row) => row.rank), [21, 22, 23, 24, 25]);
  assert.deepEqual((await page('&offset=-4')).offset, 0);
  await call(env, 'POST', '/friends/add', { token: me.token, body: { id: players[20].user.playerId } });
  await call(env, 'POST', '/friends/add', { token: me.token, body: { id: players[0].user.playerId } });
  const friends = await page('&scope=friends', me.token);
  assert.deepEqual(friends.top.map((row) => [row.rank, row.username]), [[1, 'p00'], [2, 'p03'], [3, 'p20']]);
  assert.deepEqual([friends.scope, friends.total, friends.you.rank], ['friends', 3, 2]);
  assert.equal((await call(env, 'GET', `/leaderboard?scope=friends`)).status, 401);
});

test('all-time boards page with offset; rows carry the avatar and up to three showcase badges with their style', async () => {
  const env = makeEnv();
  const players = [];
  for (let index = 0; index < 14; index++) players.push(await signUp(env, `w${String(index).padStart(2, '0')}`));
  players.forEach((player, index) => {
    for (let day = 0; day <= 14 - index; day++) addResult(env, player.user.id, `2026-11-${String(day + 1).padStart(2, '0')}`, 100);
  });
  await call(env, 'POST', '/account/avatar', { token: players[0].token, body: { avatar: { looks: 99, name: 'Ada' } } });
  const badge = env.DB.db.prepare("INSERT INTO badges (id, name, description, art, colour, created, style) VALUES (?, ?, 'd', ?, '#000000', 0, ?)");
  for (const [id, style] of [['one', 'sticker'], ['two', 'stamp'], ['three', 'odd'], ['four', 'stamp']]) badge.run(id, id, id, style);
  const grant = env.DB.db.prepare('INSERT INTO user_badges (user_id, badge_id, granted) VALUES (?, ?, ?)');
  ['one', 'two', 'three', 'four'].forEach((id, index) => grant.run(players[0].user.id, id, 10 + index));
  const board = async (query, token) => (await call(env, 'GET', `/boards?kind=wins${query}`, { token })).body;
  const first = await board('', players[12].token);
  assert.deepEqual(first.top.map((row) => row.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(first.top[0].avatar, { looks: 99, name: 'Ada' });
  assert.deepEqual(first.top[0].badges.map((entry) => [entry.id, entry.style]), [['four', 'stamp'], ['three', 'stamp'], ['two', 'stamp']]);
  assert.deepEqual(first.top[0].badge, { id: 'four', name: 'four', art: 'four', colour: '#000000' });
  assert.deepEqual([first.mine.rank, first.mine.username, first.you.rank], [13, 'w12', 13]);
  const second = await board('&offset=10');
  assert.deepEqual(second.top.map((row) => [row.rank, row.username]), [[11, 'w10'], [12, 'w11'], [13, 'w12'], [14, 'w13']]);
  assert.equal(second.mine, null);
  const badges = (await call(env, 'GET', '/profile?id=000-001')).body.badges;
  assert.deepEqual(badges.map((entry) => entry.style), ['stamp', 'stamp', 'stamp', 'sticker'], 'unknown styles read as stamp');
});
