import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { createD1 } from './d1shim.js';
import { SYNC_KINDS } from '../src/config.js';
import { badgeSql, dryRunSql } from '../../tools/grant-badge.js';
import { rebuildStatsSql } from '../src/stats.js';
const RELEASE_SHUT = '2026-01-01'; // release window closed, so badge tests start empty

const TEST_DATE = '2026-11-29'; // pinned Eastern today
const PEPPER = 'local test pepper'; // never the production secret
const PASSWORD = 'concrete slab 9'; // shared test password

// Worker fetch in Node against an in-memory D1
function makeEnv() {
  return { DB: createD1(), PASSWORD_PEPPER: PEPPER, TEST_DATE, TEST_RELEASE_UNTIL: RELEASE_SHUT, PUZZLE_BASE: 'http://127.0.0.1:1/' };
}

let addressCount = 0;
async function call(env, method, path, { body, token } = {}) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': `10.1.0.${++addressCount % 250}` };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await worker.fetch(new Request(`http://worker${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: response.status, body: await response.json() };
}

const signUp = async (env, username, password = PASSWORD) => (await call(env, 'POST', '/signup', { body: { username, password } })).body;

// Results straight into the table: [date, percent, verified, ranked]; the stats row is rebuilt as verify does
function addResults(env, userId, rows) {
  const insert = env.DB.db.prepare('INSERT INTO results (user_id, puzzle_id, puzzle_date, points, percent, layout, submitted, verified, ranked) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  for (const [date, percent, verified = 0, ranked = 1] of rows) insert.run(userId, `arco-${date}`, date, percent, percent, '{}', Date.parse(date), verified, ranked);
  env.DB.db.exec(rebuildStatsSql([userId]));
}

test('usernames: punctuation and short faces are fine, shown back exactly as typed', async () => {
  const env = makeEnv();
  for (const name of [':D', '<3', '<img>', 'a.b-c', "o'neil", '[x]']) {
    const made = await call(env, 'POST', '/signup', { body: { username: name, password: PASSWORD } });
    assert.equal(made.status, 201, name);
    assert.equal(made.body.user.username, name);
  }
  for (const name of ['a', 'has space', 'a#b', 'a@b', 'a/b', 'a\\b', 'a`b', 'a"b', 'émile', 'x😀', '::', '!!!', 'x'.repeat(21)]) {
    assert.equal((await call(env, 'POST', '/signup', { body: { username: name, password: PASSWORD } })).body.error, 'bad-username', name);
  }
  assert.equal((await call(env, 'POST', '/signup', { body: { username: '<IMG>', password: PASSWORD } })).body.error, 'username-taken', 'unique ignoring case');
  for (const name of ['f.u.c.k', 'a-s-s', 'sh!t', 'D.I.C.K']) assert.equal((await call(env, 'POST', '/signup', { body: { username: name, password: PASSWORD } })).body.error, 'blocked-username', name);
});

test('a username changes once a day and the old one is free at once', async () => {
  const env = makeEnv();
  const ana = await signUp(env, 'ana_b');
  assert.equal(ana.user.renameAfter, 0);
  const renamed = await call(env, 'POST', '/account/username', { token: ana.token, body: { username: 'Ana:)' } });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.user.username, 'Ana:)');
  assert.ok(renamed.body.user.renameAfter > Date.now() + 23 * 3600000);
  assert.equal((await call(env, 'POST', '/account/username', { token: ana.token, body: { username: 'ana_c' } })).body.error, 'rename-too-soon');
  assert.equal((await call(env, 'POST', '/signup', { body: { username: 'ANA_B', password: PASSWORD } })).status, 201, 'old name free');
  env.DB.db.prepare('UPDATE users SET username_changed = ? WHERE id = ?').run(Date.now() - 86400001, ana.user.id);
  assert.equal((await call(env, 'POST', '/account/username', { token: ana.token, body: { username: 'ana_b' } })).body.error, 'username-taken');
  assert.equal((await call(env, 'POST', '/account/username', { token: ana.token, body: { username: 'ANA:)' } })).status, 200, 'a case change of your own name');
  assert.equal((await call(env, 'POST', '/account/username', { body: { username: 'ghost' } })).status, 401);
});

test('a password change needs the current one and signs out every other session', async () => {
  const env = makeEnv();
  const here = await signUp(env, 'pw_user');
  const there = (await call(env, 'POST', '/signin', { body: { username: 'pw_user', password: PASSWORD } })).body;
  assert.equal((await call(env, 'POST', '/account/password/check', { token: here.token, body: { password: 'not it' } })).body.error, 'wrong-password');
  const { ticket } = (await call(env, 'POST', '/account/password/check', { token: here.token, body: { password: PASSWORD } })).body;
  assert.equal((await call(env, 'POST', '/account/password', { token: here.token, body: { ticket: ticket.slice(0, -1) + (ticket.endsWith('0') ? '1' : '0'), next: 'new slab 10' } })).body.error, 'bad-ticket');
  assert.equal((await call(env, 'POST', '/account/password', { token: here.token, body: { ticket, next: 'short' } })).body.error, 'bad-password');
  assert.equal((await call(env, 'POST', '/account/password', { token: here.token, body: { ticket, next: 'new slab 10' } })).status, 200);
  assert.equal((await call(env, 'GET', '/me', { token: there.token })).status, 401, 'other session ended');
  assert.equal((await call(env, 'GET', '/me', { token: here.token })).status, 200, 'this session stays');
  assert.equal((await call(env, 'POST', '/account/password', { token: here.token, body: { ticket, next: 'third slab 11' } })).body.error, 'bad-ticket', 'a used ticket dies with the old hash');
  assert.equal((await call(env, 'POST', '/signin', { body: { username: 'pw_user', password: PASSWORD } })).status, 401);
  assert.equal((await call(env, 'POST', '/signin', { body: { username: 'pw_user', password: 'new slab 10' } })).status, 200);
});

test('profile stats: streaks by Eastern date, wins at par, verified and ranked results only', async () => {
  const env = makeEnv();
  await signUp(env, 'first');
  const player = await signUp(env, 'second');
  const id = player.user.id;
  addResults(env, id, [
    ['2026-11-15', 120], ['2026-11-16', 100], ['2026-11-17', 80], ['2026-11-18', 99], ['2026-11-19', 101],
    ['2026-11-21', 60],
    ['2026-11-26', 100], ['2026-11-27', 90], ['2026-11-28', 70],
    ['2026-11-20', 200, -1], ['2026-11-22', 150, 0, 0],
  ]);
  for (const text of ['000-002', '000002', '%23000-002', '%23000002']) {
    const { status, body } = await call(env, 'GET', `/profile?id=${text}`);
    assert.equal(status, 200, text);
    assert.equal(body.playerId, '#000-002');
  }
  const { body } = await call(env, 'GET', '/profile?id=000-002');
  assert.equal(body.username, 'second');
  assert.equal(body.joined, TEST_DATE);
  assert.equal(body.avatar, null);
  assert.deepEqual(body.stats, { streak: 3, bestStreak: 5, wins: 4, played: 9, average: 91.1, best: 120 });
  assert.deepEqual(body.recent.map((entry) => entry.date), ['2026-11-28', '2026-11-27', '2026-11-26', '2026-11-21', '2026-11-19', '2026-11-18', '2026-11-17']);
  assert.deepEqual(body.recent[0], { puzzleId: 'arco-2026-11-28', date: '2026-11-28', points: 70, percent: 70 });
  // Played today keeps the streak counting; a gap of a day ends it
  addResults(env, id, [['2026-11-29', 100]]);
  assert.equal((await call(env, 'GET', '/profile?id=2')).status, 400, 'ids need all six digits');
  assert.deepEqual(((await call(env, 'GET', '/profile?id=000-002')).body.stats).streak, 4);
  const lapsed = await signUp(env, 'lapsed');
  addResults(env, lapsed.user.id, [['2026-11-25', 100], ['2026-11-26', 100], ['2026-11-27', 100]]);
  assert.deepEqual((await call(env, 'GET', `/profile?id=00000${lapsed.user.id}`)).body.stats, { streak: 0, bestStreak: 3, wins: 3, played: 3, average: 100, best: 100 });
  const none = (await call(env, 'GET', '/profile?id=000-001')).body;
  assert.deepEqual([none.stats, none.recent, none.badges], [{ streak: 0, bestStreak: 0, wins: 0, played: 0, average: null, best: null }, [], []]);
  assert.equal((await call(env, 'GET', '/profile?id=999-999')).body.error, 'no-player');
  assert.equal((await call(env, 'GET', '/profile?id=abc')).body.error, 'bad-player-id');
});

test('badges: Creator exists, the showcase is the newest three until pinned, pins must be owned', async () => {
  const env = makeEnv();
  const player = await signUp(env, 'collector');
  const creator = env.DB.db.prepare("SELECT * FROM badges WHERE id = 'creator'").get();
  assert.deepEqual([creator.name, creator.art], ['Creator', 'creator']);
  const badge = env.DB.db.prepare("INSERT INTO badges (id, name, description, art, colour, created) VALUES (?, ?, 'd', ?, '#000000', 0)");
  for (const name of ['tester', 'one', 'two', 'three', 'four']) badge.run(name, name, name);
  const grant = env.DB.db.prepare('INSERT INTO user_badges (user_id, badge_id, granted, note) VALUES (?, ?, ?, ?)');
  ['tester', 'one', 'two', 'three', 'four'].forEach((badgeId, index) => grant.run(player.user.id, badgeId, 1000 + index, 'private note'));
  const shown = async () => (await call(env, 'GET', '/profile?id=000-001')).body.badges;
  assert.deepEqual((await shown()).map((entry) => [entry.id, entry.showcase]), [['four', true], ['three', true], ['two', true], ['one', false], ['tester', false]]);
  assert.ok((await shown()).every((entry) => entry.note === undefined), 'grant notes stay private');
  assert.equal((await call(env, 'POST', '/account/showcase', { token: player.token, body: { badges: ['tester', 'one'] } })).status, 200);
  assert.deepEqual((await shown()).map((entry) => [entry.id, entry.showcase]), [['tester', true], ['one', true], ['four', false], ['three', false], ['two', false]]);
  assert.equal((await call(env, 'POST', '/account/showcase', { token: player.token, body: { badges: ['one', 'two', 'three', 'four'] } })).body.error, 'bad-showcase');
  assert.equal((await call(env, 'POST', '/account/showcase', { token: player.token, body: { badges: ['nope'] } })).body.error, 'not-owned');
  assert.equal((await call(env, 'POST', '/account/showcase', { token: player.token, body: { badges: [] } })).status, 200);
  assert.equal((await shown())[0].id, 'four', 'empty list goes back to the newest three');
});

test('all-time boards: best streak, wins, and average over 10 or more dailies', async () => {
  const env = makeEnv();
  const days = (from, count) => Array.from({ length: count }, (unused, index) => new Date(Date.parse(from) + index * 86400000).toISOString().slice(0, 10));
  const one = await signUp(env, 'one');
  const two = await signUp(env, 'two');
  const three = await signUp(env, 'three');
  addResults(env, one.user.id, days('2026-11-01', 12).map((date, index) => [date, index % 2 ? 100 : 80]));
  addResults(env, two.user.id, [...days('2026-11-01', 4), ...days('2026-11-10', 6)].map((date) => [date, 100]));
  addResults(env, three.user.id, [...days('2026-11-01', 12).map((date) => [date, 95]), ['2026-11-20', 300, -1]]);
  const board = async (kind, token) => (await call(env, 'GET', `/boards?kind=${kind}`, { token })).body;
  const streak = await board('streak', two.token);
  assert.deepEqual(streak.top.map((row) => [row.username, row.value]), [['one', 12], ['three', 12], ['two', 6]], 'ties go to the earlier player');
  assert.deepEqual(streak.you, { rank: 3, total: 3, value: 6 });
  assert.deepEqual((await board('wins')).top.map((row) => [row.username, row.value]), [['two', 10], ['one', 6]]);
  const four = await signUp(env, 'four');
  addResults(env, four.user.id, days('2026-11-01', 9).map((date) => [date, 100]));
  const average = await board('average', four.token);
  assert.deepEqual(average.top.map((row) => [row.username, row.value, row.played]), [['two', 100, 10], ['three', 95, 12], ['one', 90, 12]], 'nine dailies are not enough');
  assert.equal(average.you, null);
  assert.deepEqual((await board('average', two.token)).you, { rank: 1, total: 3, value: 100 });
  assert.equal((await call(env, 'GET', '/boards?kind=points')).body.error, 'bad-board');
});

test('sync: newest wins per item, deletions carry, caps and sizes hold, residents lose granted fields', async () => {
  const env = makeEnv();
  const player = await signUp(env, 'syncer');
  const token = player.token;
  const base = Date.now() - 60000;
  const module = (id, offset, extra = {}) => ({ id, updated: base + offset, data: { family: 'tower', fp: '1x1', h: 2, seed: 1, ...extra } });
  assert.equal((await call(env, 'POST', '/sync', { token, body: { collection: [module('a', 10), module('b', 10)] } })).status, 200);
  assert.equal((await call(env, 'POST', '/sync', { token, body: { collection: [module('a', 5, { h: 9 }), { id: 'b', updated: base + 20, deleted: true }] } })).status, 200);
  const read = (await call(env, 'GET', '/sync', { token })).body;
  assert.deepEqual(read.collection.sort((first, second) => first.id.localeCompare(second.id)), [module('a', 10), { id: 'b', updated: base + 20, deleted: true }]);
  // A visitor's rarity, event and held item are the server's to grant (Daily residents are owned, never synced)
  await call(env, 'POST', '/sync', { token, body: { residents: [{ id: '7:Ada', updated: base + 3, data: { name: 'Ada', looks: 7, source: 'infinite', rarity: 'legendary', event: 'launch', heldItem: 'crown' } }] } });
  assert.deepEqual((await call(env, 'GET', '/sync', { token })).body.residents[0].data, { name: 'Ada', looks: 7, source: 'infinite', rarity: 'common', event: null, heldItem: null });
  const many = Array.from({ length: SYNC_KINDS.residents.cap }, (unused, index) => ({ id: `r${index}`, updated: base + 1, data: { n: index, source: 'infinite' } }));
  assert.equal((await call(env, 'POST', '/sync', { token, body: { residents: many } })).body.error, 'over-cap', '100 new plus Ada');
  assert.equal((await call(env, 'POST', '/sync', { token, body: { residents: [...many.slice(1), { id: '7:Ada', updated: base + 4, deleted: true }] } })).status, 200, 'room after a deletion');
  assert.equal((await call(env, 'POST', '/sync', { token, body: { collection: [module('big', 30, { pad: 'x'.repeat(SYNC_KINDS.collection.itemBytes) })] } })).body.error, 'item-too-large');
  assert.equal((await call(env, 'POST', '/sync', { token, body: { collection: [{ id: '', updated: 1, data: {} }] } })).body.error, 'bad-item');
  const future = (await call(env, 'POST', '/sync', { token, body: { collection: [module('c', 1e9)] } }));
  assert.equal(future.status, 200);
  assert.ok((await call(env, 'GET', '/sync', { token })).body.collection.find((item) => item.id === 'c').updated <= Date.now(), 'a fast clock is pulled back');
  assert.equal((await call(env, 'GET', '/sync')).status, 401);
  // Deleting the account removes synced items and badges too
  env.DB.db.prepare("INSERT INTO badges (id, name, description, art, colour, created) VALUES ('tester', 'Tester', 'd', 'tester', '#000000', 0)").run();
  env.DB.db.prepare("INSERT INTO user_badges (user_id, badge_id, granted) VALUES (?, 'tester', 1)").run(player.user.id);
  assert.equal((await call(env, 'POST', '/account/delete', { token, body: { password: PASSWORD } })).status, 200);
  assert.deepEqual([env.DB.db.prepare('SELECT COUNT(*) AS n FROM sync_items').get().n, env.DB.db.prepare('SELECT COUNT(*) AS n FROM user_badges').get().n], [0, 0]);
});

test('the badge tool grants once, keeps notes quoted, removes, and refuses bad ids', async () => {
  const env = makeEnv();
  const player = await signUp(env, 'maker');
  const run = (sql) => env.DB.db.prepare(sql).all();
  env.DB.db.prepare("INSERT INTO badges (id, name, description, art, colour, created) VALUES ('tester', 'Tester', 'd', 'tester', '#000000', 0)").run();
  assert.equal(run(badgeSql({ player: '000-001', badge: 'tester', note: "Ken's own", now: 5 })).length, 1);
  assert.equal(run(badgeSql({ player: '000001', badge: 'tester', note: 'again', now: 9 })).length, 1, 'a second grant only updates the note');
  assert.deepEqual(env.DB.db.prepare('SELECT user_id, badge_id, granted, note FROM user_badges').all().map((row) => ({ ...row })), [{ user_id: player.user.id, badge_id: 'tester', granted: 5, note: 'again' }]);
  assert.equal(run(badgeSql({ player: '000-009', badge: 'tester' })).length, 0, 'no such player');
  assert.equal(run(badgeSql({ player: '000-001', badge: 'nope' })).length, 0, 'no such badge');
  assert.equal(run(badgeSql({ player: '000-001', badge: 'tester', remove: true })).length, 1);
  assert.throws(() => badgeSql({ player: '1', badge: 'tester' }), /bad player id/);
  assert.throws(() => badgeSql({ player: '000-001', badge: "x'; DROP TABLE users; --" }), /bad badge id/);
});

// Ken, Run T6C: the sticker bag only for the accounts that existed on Dec 16 2026, named from one config line
test('the sticker bag: a bag badge for players 1 to 4 only, shown under its config name', async () => {
  const { BADGE_NAMES, STICKER_BAG, EXCLUSIVE_BADGES } = await import('../src/config.js');
  const { badgeAllowed } = await import('../src/stats.js');
  const env = makeEnv();
  const players = [];
  for (const name of ['sadly', 'kenny', 'yamyam', 'ratking', 'latecomer']) players.push(await signUp(env, name));
  const row = env.DB.db.prepare('SELECT * FROM badges WHERE id = ?').get(STICKER_BAG);
  assert.deepEqual([row.style, row.art, row.description], ['bag', STICKER_BAG, 'Was there for beta 0.4.20.']);
  assert.deepEqual(EXCLUSIVE_BADGES[STICKER_BAG], [1, 2, 3, 4]);
  const run = (sql) => env.DB.db.prepare(sql).all();
  for (const player of players.slice(0, 4)) assert.equal(run(badgeSql({ player: player.user.playerId, badge: STICKER_BAG, now: 7 })).length, 1);
  assert.throws(() => badgeSql({ player: players[4].user.playerId, badge: STICKER_BAG }), /#000-001, #000-002, #000-003, #000-004 only/);
  assert.throws(() => env.DB.db.prepare("INSERT INTO user_badges (user_id, badge_id, granted) VALUES (5, 'sticker-bag', 1)").run(), /exclusive-badge/);
  assert.throws(() => env.DB.db.prepare("UPDATE user_badges SET user_id = 5 WHERE user_id = 1 AND badge_id = 'sticker-bag'").run(), /exclusive-badge/);
  assert.equal(badgeAllowed(STICKER_BAG, 4), true);
  assert.equal(badgeAllowed(STICKER_BAG, 5), false);
  const shown = (await call(env, 'GET', '/profile?id=000-003')).body.badges.find((badge) => badge.id === STICKER_BAG);
  assert.deepEqual([shown.name, shown.style], [BADGE_NAMES[STICKER_BAG], 'bag']);
  // A dry run reads only
  const [check] = run(dryRunSql({ player: '000-002', badge: STICKER_BAG }));
  assert.deepEqual({ ...check }, { player: 2, username: 'kenny', badge: STICKER_BAG, held: 1 });
  assert.ok(/^SELECT /.test(dryRunSql({ player: '000-004', badge: STICKER_BAG })));
});
