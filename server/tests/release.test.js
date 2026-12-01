import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { createD1 } from './d1shim.js';
import { releaseOpen } from '../src/stats.js';
import { RELEASE_BADGE, RELEASE_BADGE_UNTIL, BADGE_STYLES } from '../src/config.js';

const TEST_DATE = '2026-12-01'; // pinned Eastern today
const PEPPER = 'local test pepper'; // never the production secret
const PASSWORD = 'concrete slab 9'; // shared test password

let addressCount = 0;
async function call(env, method, path, body) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': `10.7.0.${++addressCount}` };
  const response = await worker.fetch(new Request(`http://worker${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: response.status, body: await response.json() };
}

const badgesOf = async (env, name) => {
  const made = await call(env, 'POST', '/signup', { username: name, password: PASSWORD });
  assert.equal(made.status, 201);
  return (await call(env, 'GET', `/profile?id=${made.body.user.playerId.slice(1)}`)).body.badges;
};

test('the window is open while its end is empty, then up to and including its last Eastern date', () => {
  assert.equal(RELEASE_BADGE_UNTIL, '', 'Ken sets the end date later');
  assert.equal(releaseOpen('', '2030-01-01'), true);
  assert.equal(releaseOpen('2026-12-31', '2026-12-31'), true);
  assert.equal(releaseOpen('2026-12-31', '2027-01-01'), false);
});

test('Groundbreaker: a wax seal granted at sign up while the window is open, not after', async () => {
  const open = { DB: createD1(), PASSWORD_PEPPER: PEPPER, TEST_DATE, PUZZLE_BASE: 'http://127.0.0.1:1/' };
  const row = open.DB.db.prepare('SELECT * FROM badges WHERE id = ?').get(RELEASE_BADGE);
  assert.equal(row.name, 'Groundbreaker');
  assert.equal(row.description, 'Broke ground with Arco at release.');
  assert.equal(row.style, 'seal');
  assert.ok(BADGE_STYLES.includes('seal'));
  const badges = await badgesOf(open, 'early_one');
  assert.deepEqual(badges.map((badge) => [badge.id, badge.style, badge.art]), [[RELEASE_BADGE, 'seal', 'groundbreaker']]);
  assert.equal(badges[0].granted, Date.parse(TEST_DATE + 'T17:00:00Z'));
  const shut = { ...open, DB: createD1(), TEST_RELEASE_UNTIL: '2026-11-30' };
  assert.deepEqual(await badgesOf(shut, 'late_one'), []);
  const lastDay = { ...open, DB: createD1(), TEST_RELEASE_UNTIL: TEST_DATE };
  assert.equal((await badgesOf(lastDay, 'last_day')).length, 1, 'the last day still counts');
});
