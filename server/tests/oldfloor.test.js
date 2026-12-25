import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { oldFloorIds, arcologyFloorRule } from '../src/index.js';
import { createD1 } from './d1shim.js';
import { OLD_FLOOR_SETTING } from '../../js/config.js';
import { FLOOR_RULES } from '../../js/core/residents.js';
import { computeEffects } from '../../js/core/perkeffects.js';
import { normalizeVariant } from '../../js/core/catalog.js';

const PEPPER = 'local test pepper'; // never the production secret
const PASSWORD = 'concrete slab 9'; // shared test password

let addressCount = 0;
async function call(env, method, path, body, { token = null } = {}) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': `10.9.0.${++addressCount}` };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await worker.fetch(new Request(`http://worker${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: response.status, body: await response.json() };
}
const freshEnv = (extra = {}) => ({ DB: createD1(), PASSWORD_PEPPER: PEPPER, PUZZLE_BASE: 'http://127.0.0.1:1/', ...extra });

test('the setting reads player ids with or without the hash, commas or spaces', () => {
  assert.deepEqual([...oldFloorIds({ [OLD_FLOOR_SETTING]: '#000-003' })], [3]);
  assert.deepEqual([...oldFloorIds({ [OLD_FLOOR_SETTING]: '#000-003, 000-007 #000-012' })], [3, 7, 12]);
  assert.deepEqual([...oldFloorIds({})], [], 'cleared: nobody');
  assert.deepEqual([...oldFloorIds({ [OLD_FLOOR_SETTING]: '' })], []);
});

test('a listed account is told it is on the old rule and its Arcology checks use it; others and a cleared list use the new rule', async () => {
  const env = freshEnv({ TEST_DATE: '2026-12-25', [OLD_FLOOR_SETTING]: '#000-002' });
  const first = await call(env, 'POST', '/signup', { username: 'floor_one', password: PASSWORD });
  const second = await call(env, 'POST', '/signup', { username: 'floor_two', password: PASSWORD });
  assert.equal(second.body.user.id, 2);
  assert.equal(second.body.user.oldFloor, true);
  assert.equal(first.body.user.oldFloor, false);
  assert.equal((await call(env, 'GET', '/me', undefined, { token: second.body.token })).body.user.oldFloor, true);
  assert.equal(arcologyFloorRule(env, 2), FLOOR_RULES.lowestAll);
  assert.equal(arcologyFloorRule(env, 1), FLOOR_RULES.covered);
  // Clearing the list moves everyone at once
  delete env[OLD_FLOOR_SETTING];
  assert.equal((await call(env, 'GET', '/me', undefined, { token: second.body.token })).body.user.oldFloor, false);
  assert.equal(arcologyFloorRule(env, 2), FLOOR_RULES.covered);
});

test('from the Dec 28 Daily every account uses the new rule, even if still listed', () => {
  const listed = (date) => arcologyFloorRule({ TEST_DATE: date, [OLD_FLOOR_SETTING]: '#000-003' }, 3);
  assert.equal(listed('2026-12-24'), FLOOR_RULES.lowest);
  assert.equal(listed('2026-12-27'), FLOOR_RULES.lowestAll);
  assert.equal(listed('2026-12-28'), FLOOR_RULES.covered);
  assert.equal(listed('2027-01-10'), FLOOR_RULES.covered);
});

test('the filing check scores perks with the account rule (Hermit Saint beside a two-floor home)', () => {
  const part = (id, h, x, z) => ({ ...normalizeVariant({ family: 'housing', fp: '1x1', h, seed: 3, mask: 15, roof: false }), id, x, y: 0, z, rot: 0 });
  const modules = [part(1, 1, 0, 1), part(2, 2, 1, 0), part(3, 1, 0, 0)];
  const residents = [
    { key: 'a', home: 1, rarity: 'rare', perks: { v: 1, perks: [{ id: 'hermit', values: { rent: 10 } }], prefers: null }, notice: false, wants: [] },
    { key: 'b', home: 2, rarity: 'common', perks: null, notice: false, wants: [] },
  ];
  const hermit = (env, userId) => computeEffects({ modules, residents, info: () => ({ owned: false }), arcology: true, floorRule: arcologyFloorRule(env, userId) }).perks.find((perk) => perk.id === 'hermit');
  const env = { TEST_DATE: '2026-12-26', [OLD_FLOOR_SETTING]: '#000-003' };
  assert.equal(hermit(env, 3).active, true, 'listed: lowest floors only');
  assert.equal(hermit(env, 4).reason, 'floor-shared', 'not listed: every floor');
});
