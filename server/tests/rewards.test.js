import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';
import { createD1, applyMigration } from './d1shim.js';
import { parsePuzzle, easternMidnightAfter, easternDate } from '../../js/core/daily.js';
import { rollRewards, cleanHappiness, DELIVERY_CHOICE } from '../../js/core/rewards.js';
import { DEFAULT_RESIDENT_COLLECTED, OWNED_CAPS, PERKS, PIECE_ID_BASE } from '../../js/config.js';
import { rollPerks } from '../../js/core/perks.js';
import { basicById, residentKey } from '../../js/core/arcology.js';
import * as WORKER_CONFIG from '../src/config.js';
import * as SITE_CONFIG from '../../js/config.js';

const PUZZLE_DIR = new URL('../../puzzles/', import.meta.url); // daily files the Worker fetches
const DATE = '2026-11-30'; // a past daily, never changed again
const PEPPER = 'local test pepper'; // never the production secret
const PASSWORD = 'concrete slab 9'; // shared test password
const puzzle = parsePuzzle(readFileSync(new URL(`${DATE}.json`, PUZZLE_DIR), 'utf8'));
const FULL_HAPPY = 5; // every meter segment

const makeEnv = (extra = {}) => ({ DB: createD1(), PASSWORD_PEPPER: PEPPER, TEST_DATE: DATE, TEST_RELEASE_UNTIL: '2026-01-01', PUZZLE_BASE: 'http://127.0.0.1:1/', RESCORE_SUBMITS: 'off', ...extra });

let addressCount = 0;
async function call(env, method, path, { body, token } = {}) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': `10.3.0.${++addressCount % 250}` };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await worker.fetch(new Request(`http://worker${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: response.status, body: await response.json() };
}

const signUp = async (env, username) => (await call(env, 'POST', '/signup', { body: { username, password: PASSWORD } })).body;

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

const happyAll = () => Object.fromEntries(puzzle.residents.map((resident) => [resident.id, FULL_HAPPY]));
const submitBody = () => ({ puzzleId: puzzle.id, layout: puzzle.par.layout, points: puzzle.par.points, percent: 100, happiness: happyAll() });

// First seed whose rolls pass the test
function seedWhere(check) {
  const happiness = cleanHappiness(happyAll(), puzzle, puzzle.par.layout);
  for (let seed = 1; seed < 100000; seed++) if (check(rollRewards({ residents: puzzle.residents, happiness, percent: 100, seed }))) return seed;
  throw new Error('no seed');
}
const BOTH_SEED = seedWhere((rolls) => rolls.choices.includes(DELIVERY_CHOICE) && rolls.choices.length >= 2);
const NO_DELIVERY_SEED = seedWhere((rolls) => !rolls.delivery.won && rolls.choices.length >= 1);
const NONE_SEED = seedWhere((rolls) => rolls.choices.length === 0);

const ownedCount = (env, table) => env.DB.db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count;

test('the Worker mirror reads the same draft numbers as the site', () => {
  for (const name of ['OFFER_BASE', 'OFFER_HAPPY_BONUS', 'OVER_PAR_MULTIPLIER', 'DELIVERY_CHANCE', 'DELIVERY_RARITY_ODDS', 'DELIVERY_FAMILIES', 'OWNED_CAPS', 'TEMPERAMENTS', 'PERK_MAGNITUDE']) assert.deepEqual(WORKER_CONFIG[name], SITE_CONFIG[name], name);
});

test('migration: saved Daily residents become owned Commons with their dates, visitors and saved modules stay, nothing is deleted', async () => {
  const env = makeEnv();
  env.DB = createD1({ before: '0010_owned.sql' });
  const db = env.DB.db;
  const insert = db.prepare('INSERT INTO sync_items (user_id, kind, item_id, updated, deleted, data) VALUES (?, ?, ?, ?, ?, ?)');
  const person = (id, name, looks, extra = {}) => JSON.stringify({ v: 1, id, name, sex: 'F', looks, needs: ['water', 'power'], wants: [{ id: 'outward' }], hates: [], dream: null, start: null, home: null, rarity: 'common', event: null, heldItem: null, ...extra });
  // #000-001 has nothing; #000-002 as read from remote D1 (Dec 3): a founder without a source, a Daily, a visitor, saved modules
  db.prepare("INSERT INTO users (id, username, username_key, salt, password_hash, created) VALUES (1, 'one', 'one', 's', 'h', 1), (2, 'ken', 'ken', 's', 'h', 1)").run();
  insert.run(2, 'residents', '3075005721:Jonas Hall', 0, 0, person('r4', 'Jonas Hall', 3075005721));
  insert.run(2, 'residents', '4236104020:Kate Harris', 1796105502502, 0, person('r1', 'Kate Harris', 4236104020, { source: 'daily', collected: 1796105502502 }));
  insert.run(2, 'residents', '4076878901:Thomas Smit', 1796183775750, 0, person('r2', 'Thomas Smit', 4076878901, { source: 'infinite', collected: 1796183775750 }));
  insert.run(2, 'residents', '1:Gone Person', Date.now() - 1000, 1, null);
  for (let index = 0; index < 8; index++) insert.run(2, 'collection', `housing:1x1:1:${index}:3:0`, 1796011982615 + index, 0, JSON.stringify({ family: 'housing', fp: '1x1', h: 1, seed: index, mask: 3, roof: false, rarity: 'common', saved: 1 }));
  const before = db.prepare('SELECT * FROM sync_items ORDER BY kind, item_id').all();
  applyMigration(db, '0010_owned.sql');
  assert.deepEqual(db.prepare('SELECT * FROM sync_items ORDER BY kind, item_id').all(), before, 'every synced row kept as it was');
  const owned = db.prepare('SELECT * FROM owned_residents ORDER BY acquired').all();
  assert.deepEqual(owned.map((row) => [row.user_id, JSON.parse(row.data).name, row.rarity, row.source, row.acquired, row.status, row.temperament, row.legacy]), [
    [2, 'Jonas Hall', 'common', 'daily', DEFAULT_RESIDENT_COLLECTED, 'collection', 'threshold', 1],
    [2, 'Kate Harris', 'common', 'daily', 1796105502502, 'collection', 'threshold', 1],
  ]);
  assert.equal(owned[0].seed, 3075005721, 'looks seed kept');
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM owned_residents WHERE user_id = 1').get().count, 0);
  assert.equal(ownedCount(env, 'owned_pieces'), 0, 'nobody starts with pieces');
  // The Worker now also reads the Arcology columns
  applyMigration(db, '0011_arcology.sql');
  // Signed in as #000-002 through a session row
  db.prepare("INSERT INTO sessions (token, user_id, expires) VALUES (?, 2, ?)").run(await sha256Hex('ken-token'), Date.now() + 3600000);
  const sync = (await call(env, 'GET', '/sync', { token: 'ken-token' })).body;
  assert.deepEqual(sync.residents.filter((item) => !item.deleted).map((item) => item.data.name), ['Thomas Smit'], 'Daily ones leave the synced list');
  assert.equal(sync.collection.length, 8, 'saved modules are the saved designs');
  const list = (await call(env, 'GET', '/owned', { token: 'ken-token' })).body;
  assert.deepEqual(list.residents.map((entry) => [entry.record.name, entry.rarity, entry.source, entry.legacy]), [['Jonas Hall', 'common', 'daily', true], ['Kate Harris', 'common', 'daily', true]]);
  assert.equal('temperament' in list.residents[0], false, 'temperament stays hidden');
  // An old device pushing its Daily copies or deleting them changes nothing
  const push = await call(env, 'POST', '/sync', { token: 'ken-token', body: { residents: [{ id: '4236104020:Kate Harris', updated: Date.now(), deleted: true }, { id: '3075005721:Jonas Hall', updated: Date.now(), data: JSON.parse(person('r4', 'Jonas Hall', 3075005721)) }] } });
  assert.equal(push.status, 200);
  assert.deepEqual(db.prepare('SELECT * FROM sync_items ORDER BY kind, item_id').all(), before, 'legacy rows untouched by a sync');
});

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

test('only the server creates owned items: sync never makes an owned resident, rarity or Delivery', async () => {
  const env = makeEnv();
  const player = await signUp(env, 'sync_only');
  const record = { v: 1, id: 'r1', name: 'Faked Person', looks: 77, needs: ['water', 'power'], wants: [], hates: [], dream: null, start: null, home: null };
  const sent = await call(env, 'POST', '/sync', { token: player.token, body: { residents: [{ id: '77:Faked Person', updated: 10, data: { ...record, source: 'daily', rarity: 'exotic' } }, { id: '78:Faked Person', updated: 10, data: { ...record, looks: 78, source: 'infinite', rarity: 'exotic' } }] } });
  assert.equal(sent.status, 200);
  const sync = (await call(env, 'GET', '/sync', { token: player.token })).body;
  assert.deepEqual(sync.residents.map((item) => [item.data.looks, item.data.rarity, item.data.source]), [[78, 'common', 'infinite']], 'a visitor is kept as Common; a Daily one is dropped');
  for (const table of ['owned_residents', 'owned_pieces', 'deliveries', 'daily_rewards']) assert.equal(ownedCount(env, table), 0, table);
  for (const path of ['/owned/add', '/deliveries/add', '/rewards/grant']) assert.equal((await call(env, 'POST', path, { token: player.token, body: {} })).status, 404, path);
  assert.equal((await call(env, 'POST', '/rewards/pick', { token: player.token, body: { date: DATE, choice: 'r1' } })).body.error, 'no-reward', 'no pick without a ranked submit');
});

test('a ranked Daily submit rolls one reward per player per day, replayable from the stored seed', async () => {
  const env = makeEnv({ TEST_REWARD_SEED: String(BOTH_SEED) });
  const player = await signUp(env, 'roller');
  await servePuzzles(async () => {
    const sent = await call(env, 'POST', '/submit', { token: player.token, body: submitBody() });
    assert.equal(sent.status, 201);
    const reward = sent.body.reward;
    assert.equal(reward.date, DATE);
    assert.equal(reward.residents.length, puzzle.residents.length);
    for (const row of reward.residents) {
      assert.equal(row.segments, FULL_HAPPY);
      assert.ok(Math.abs(row.chance - Math.min(1, (row.base + row.bonus) * row.multiplier)) < 1e-12, 'final chance is the shown maths');
      assert.equal(row.offered, row.roll < row.chance);
      assert.equal('temperament' in row, false);
    }
    assert.equal('contents' in reward.delivery, false, 'Delivery contents stay hidden');
    assert.equal(reward.delivery.won, true);
    assert.equal(reward.choices.includes(DELIVERY_CHOICE), false, 'the Permit Delivery is a bonus, not a choice');
    assert.ok(Number.isInteger(reward.delivery.id) && reward.delivery.opened === false, 'granted unopened at submit');
    const again = await call(env, 'POST', '/submit', { token: player.token, body: submitBody() });
    assert.equal(again.body.error, 'already-submitted');
  });
  const rows = env.DB.db.prepare('SELECT * FROM daily_rewards').all();
  assert.equal(rows.length, 1, 'one reward per player per day');
  // Audit: the stored seed and inputs give the stored rolls again
  const row = rows[0];
  assert.deepEqual(rollRewards({ residents: puzzle.residents, happiness: JSON.parse(row.happiness), percent: row.percent, seed: row.seed }), JSON.parse(row.rolls));
  assert.equal(row.expires, easternMidnightAfter(new Date(`${DATE}T17:00:00Z`)));
});

test('a happiness claim for an unplaced resident counts as 0, and a missing one is 0', () => {
  const layout = { ...puzzle.par.layout, residents: { ...puzzle.par.layout.residents, [puzzle.residents[0].id]: null } };
  const clean = cleanHappiness({ ...happyAll(), extra: 5 }, puzzle, layout);
  assert.equal(clean[puzzle.residents[0].id], 0);
  assert.deepEqual(Object.keys(clean), puzzle.residents.map((resident) => resident.id));
  assert.deepEqual(Object.values(cleanHappiness(undefined, puzzle, puzzle.par.layout)), puzzle.residents.map(() => 0));
  assert.deepEqual(Object.values(cleanHappiness({ [puzzle.residents[1].id]: 99 }, puzzle, puzzle.par.layout))[1], FULL_HAPPY, 'clamped to the meter');
});

test('exactly one pick: an offered resident becomes owned with rarity, perk and hidden temperament; the rest expire', async () => {
  const env = makeEnv({ TEST_REWARD_SEED: String(BOTH_SEED) });
  const player = await signUp(env, 'picker');
  const reward = await servePuzzles(async () => (await call(env, 'POST', '/submit', { token: player.token, body: submitBody() })).body.reward);
  const offered = reward.choices.find((choice) => choice !== DELIVERY_CHOICE);
  assert.equal((await call(env, 'POST', '/rewards/pick', { token: player.token, body: { date: DATE, choice: 'r9' } })).body.error, 'bad-choice');
  const picked = await call(env, 'POST', '/rewards/pick', { token: player.token, body: { date: DATE, choice: offered } });
  assert.equal(picked.status, 201);
  const source = puzzle.residents.find((resident) => resident.id === offered);
  assert.deepEqual([picked.body.resident.record.name, picked.body.resident.source, picked.body.resident.status], [source.name, 'daily', 'collection']);
  assert.ok(picked.body.resident.perk && Number.isInteger(picked.body.resident.perk.size));
  const stored = env.DB.db.prepare('SELECT temperament, rarity, seed, perks FROM owned_residents').get();
  const rolled = reward.residents.find((row) => row.id === offered);
  assert.equal(stored.rarity, rolled.rarity);
  assert.equal('temperament' in picked.body.resident, stored.rarity !== 'common', 'hidden for Commons');
  assert.deepEqual(JSON.parse(stored.perks), rollPerks(stored.seed, stored.rarity), 'perks rolled on the server from the seed');
  assert.deepEqual(picked.body.resident.perks, rollPerks(stored.seed, stored.rarity));
  assert.ok(['threshold', 'all-needs', 'perfectly-happy', 'no-hates', 'half-met'].includes(stored.temperament));
  const second = reward.choices.find((choice) => choice !== offered);
  if (second) assert.equal((await call(env, 'POST', '/rewards/pick', { token: player.token, body: { date: DATE, choice: second } })).body.error, 'already-picked', 'at most one resident a day');
  assert.equal((await call(env, 'POST', '/rewards/pick', { token: player.token, body: { date: DATE, choice: DELIVERY_CHOICE } })).body.error, 'already-picked');
  assert.equal(ownedCount(env, 'owned_residents'), 1);
  assert.equal(ownedCount(env, 'deliveries'), 1, 'the Permit Delivery stays as well');
  const read = (await call(env, 'GET', '/rewards', { token: player.token })).body.reward;
  assert.equal(read.picked, offered);
});

test('the Permit Delivery is never a pick and the resident pick leaves it alone', async () => {
  const env = makeEnv({ TEST_REWARD_SEED: String(BOTH_SEED) });
  const player = await signUp(env, 'bonus');
  await servePuzzles(async () => call(env, 'POST', '/submit', { token: player.token, body: submitBody() }));
  assert.equal((await call(env, 'POST', '/rewards/pick', { token: player.token, body: { date: DATE, choice: DELIVERY_CHOICE } })).body.error, 'bad-choice');
  assert.equal(ownedCount(env, 'deliveries'), 1);
  // Reading again never grants a second one
  await call(env, 'GET', '/rewards', { token: player.token });
  assert.equal(ownedCount(env, 'deliveries'), 1);
});

test('a reward rolled before the bonus rule gets its Delivery when read, once', async () => {
  const env = makeEnv({ TEST_REWARD_SEED: String(BOTH_SEED) });
  const player = await signUp(env, 'older');
  await servePuzzles(async () => call(env, 'POST', '/submit', { token: player.token, body: submitBody() }));
  env.DB.db.prepare('DELETE FROM deliveries').run();
  const read = (await call(env, 'GET', '/rewards', { token: player.token })).body.reward;
  assert.ok(Number.isInteger(read.delivery.id));
  await call(env, 'GET', '/rewards', { token: player.token });
  assert.equal(ownedCount(env, 'deliveries'), 1);
});

test('no Delivery is granted when none was won', async () => {
  const env = makeEnv({ TEST_REWARD_SEED: String(NO_DELIVERY_SEED) });
  const player = await signUp(env, 'nodelivery');
  const reward = await servePuzzles(async () => (await call(env, 'POST', '/submit', { token: player.token, body: submitBody() })).body.reward);
  assert.equal(reward.delivery.id, undefined);
  assert.equal(ownedCount(env, 'deliveries'), 0);
});

test('a Lucky resident under filed plans raises the offer chances; the score and rolls stay the same', async () => {
  const plain = makeEnv({ TEST_REWARD_SEED: String(BOTH_SEED) });
  const lucky = makeEnv({ TEST_REWARD_SEED: String(BOTH_SEED) });
  const before = await servePuzzles(async () => (await call(plain, 'POST', '/submit', { token: (await signUp(plain, 'plain')).token, body: submitBody() })).body);
  const { token, user } = await signUp(lucky, 'lucky');
  await call(lucky, 'GET', '/arcology', { token });
  const values = Object.fromEntries(Object.entries(PERKS.lucky.up).map(([stat, [low]]) => [stat, low]));
  const record = { v: 1, id: 'r1', name: 'Ada Moss', sex: 'F', looks: 1234, needs: ['water', 'power'], wants: [], hates: [], dream: null, start: null, home: null };
  const id = lucky.DB.db.prepare("INSERT INTO owned_residents (user_id, data, seed, rarity, source, temperament, status, acquired, origin, perks) VALUES (?, ?, 1234, 'common', 'daily', 'threshold', 'collection', 1, 'test', ?) RETURNING id")
    .get(user.id, JSON.stringify(record), JSON.stringify({ v: 1, perks: [{ id: 'lucky', values }], prefers: null })).id;
  const plan = { pieces: [{ key: basicById('home').key, cell: [0, 0, 0], rot: 0 }], residents: { [residentKey(id)]: PIECE_ID_BASE }, wires: { connections: [], cuts: [] }, skins: {} };
  const facts = { [residentKey(id)]: { asked: 0, met: 0, hates: 0, happy: true, segments: 5 } };
  assert.equal((await call(lucky, 'POST', '/arcology/file', { token, body: { plan, facts } })).status, 200);
  const after = await servePuzzles(async () => (await call(lucky, 'POST', '/submit', { token, body: submitBody() })).body);
  assert.equal(after.ranked, true);
  const rolls = (env) => JSON.parse(env.DB.db.prepare('SELECT rolls FROM daily_rewards').get().rolls);
  assert.equal(rolls(plain).luck, undefined);
  // Run M9B: each luck perk is stored as its own line of the maths
  assert.deepEqual(rolls(lucky).luck, { offer: values.offer / 100, delivery: 0, odds: 0, parts: { offer: [{ id: 'lucky', share: values.offer / 100 }], delivery: [] } });
  assert.ok(rolls(lucky).residents.every((row) => row.perks.length === 1 && row.perks[0].id === 'lucky'));
  assert.deepEqual(rolls(lucky).residents.map((row) => row.roll), rolls(plain).residents.map((row) => row.roll));
  assert.ok(rolls(lucky).residents.every((row, index) => row.chance > rolls(plain).residents[index].chance));
  assert.equal(before.ranked, true);
});

test('an unpicked choice expires at midnight Eastern', async () => {
  const env = makeEnv({ TEST_REWARD_SEED: String(BOTH_SEED) });
  const player = await signUp(env, 'late_picker');
  const reward = await servePuzzles(async () => (await call(env, 'POST', '/submit', { token: player.token, body: submitBody() })).body.reward);
  env.TEST_NOW = String(reward.expires - 1);
  assert.equal((await call(env, 'GET', '/rewards', { token: player.token })).body.reward.expired, false);
  env.TEST_NOW = String(reward.expires);
  assert.equal(easternDate(new Date(reward.expires)), '2026-12-01', 'midnight starts the next Eastern day');
  assert.equal((await call(env, 'GET', '/rewards', { token: player.token })).body.reward.expired, true);
  assert.equal((await call(env, 'POST', '/rewards/pick', { token: player.token, body: { date: DATE, choice: reward.choices[0] } })).body.error, 'reward-expired');
  assert.equal(ownedCount(env, 'owned_residents'), 0);
  assert.equal(ownedCount(env, 'deliveries'), 1, 'the Permit Delivery never expires');
  assert.equal((await call(env, 'GET', '/owned', { token: player.token })).body.deliveries.length, 1);
});

test('a Delivery opens once into the piece rolled when it was granted', async () => {
  const env = makeEnv({ TEST_REWARD_SEED: String(BOTH_SEED) });
  const player = await signUp(env, 'opener');
  const sent = await servePuzzles(async () => call(env, 'POST', '/submit', { token: player.token, body: submitBody() }));
  const picked = { body: { delivery: { id: sent.body.reward.delivery.id } } };
  const listed = (await call(env, 'GET', '/owned', { token: player.token })).body;
  assert.deepEqual(Object.keys(listed.deliveries[0]).sort(), ['granted', 'id'], 'contents stay on the server');
  assert.deepEqual([listed.deliveries.length, listed.pieces.length], [1, 0]);
  assert.deepEqual(listed.caps, OWNED_CAPS);
  const rolled = JSON.parse(env.DB.db.prepare('SELECT rolls FROM daily_rewards').get().rolls).delivery.contents;
  const opened = await call(env, 'POST', '/deliveries/open', { token: player.token, body: { id: picked.body.delivery.id } });
  assert.equal(opened.status, 200);
  assert.deepEqual([opened.body.piece.family, opened.body.piece.fp, opened.body.piece.rarity, opened.body.piece.seed], [rolled.family, rolled.fp, rolled.rarity, rolled.seed]);
  assert.equal((await call(env, 'POST', '/deliveries/open', { token: player.token, body: { id: picked.body.delivery.id } })).body.error, 'already-opened');
  const other = await signUp(env, 'not_yours');
  assert.equal((await call(env, 'POST', '/deliveries/open', { token: other.token, body: { id: picked.body.delivery.id } })).body.error, 'no-delivery');
  const after = (await call(env, 'GET', '/owned', { token: player.token })).body;
  assert.deepEqual([after.deliveries.length, after.pieces.length], [0, 1]);
});

test('a reward with nothing won offers no pick', async () => {
  const env = makeEnv({ TEST_REWARD_SEED: String(NONE_SEED) });
  const player = await signUp(env, 'unlucky');
  const reward = await servePuzzles(async () => (await call(env, 'POST', '/submit', { token: player.token, body: submitBody() })).body.reward);
  assert.deepEqual(reward.choices, []);
  assert.equal((await call(env, 'POST', '/rewards/pick', { token: player.token, body: { date: DATE, choice: DELIVERY_CHOICE } })).body.error, 'bad-choice');
});

test('Eastern midnight follows daylight saving', () => {
  assert.equal(new Date(easternMidnightAfter(new Date('2026-12-03T17:00:00Z'))).toISOString(), '2026-12-04T05:00:00.000Z');
  assert.equal(new Date(easternMidnightAfter(new Date('2026-07-03T17:00:00Z'))).toISOString(), '2026-07-04T04:00:00.000Z');
  // 23:30 Eastern on the night the clocks go back
  assert.equal(new Date(easternMidnightAfter(new Date('2026-11-01T03:30:00Z'))).toISOString(), '2026-11-01T04:00:00.000Z');
  assert.equal(new Date(easternMidnightAfter(new Date('2026-11-01T04:00:00Z'))).toISOString(), '2026-11-02T05:00:00.000Z');
});
