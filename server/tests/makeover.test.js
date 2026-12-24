import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { makeoverOpen } from '../src/index.js';
import { createD1, applyMigration } from './d1shim.js';
import { basicById } from '../../js/core/arcology.js';
import { MAKEOVER_ERA } from '../../js/core/homelooks.js';
import { LOOK_SPAN } from '../../js/config.js';
import { MAKEOVER_BADGE } from '../src/config.js';

const PEPPER = 'local test pepper'; // never the production secret
const PASSWORD = 'concrete slab 9'; // shared test password
const NOON = Date.parse('2026-12-24T17:00:00Z'); // Dec 24, midday Eastern
const MIGRATION = '0019_home_makeover.sql'; // the makeover badge migration

const makeEnv = (extra = {}) => ({ DB: createD1(), PASSWORD_PEPPER: PEPPER, TEST_NOW: String(NOON), TEST_RELEASE_UNTIL: '2026-01-01', PUZZLE_BASE: 'http://127.0.0.1:1/', ...extra });
let addressCount = 0;
async function call(env, method, path, { body, token } = {}) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': `10.9.0.${++addressCount % 250}` };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await worker.fetch(new Request(`http://worker${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: response.status, body: await response.json() };
}
const signUp = async (env, username) => (await call(env, 'POST', '/signup', { body: { username, password: PASSWORD } })).body;
const held = (env, userId) => !!env.DB.db.prepare('SELECT 1 FROM user_badges WHERE user_id = ? AND badge_id = ?').get(userId, MAKEOVER_BADGE);
const piece = (id, x, extra = {}) => ({ key: basicById(id).key, cell: [x, 3, 0], rot: 0, ...extra });
const plan = (pieces) => ({ pieces, residents: {}, wires: { connections: [], cuts: [] }, skins: {} });
const NEW_LOOK = MAKEOVER_ERA * LOOK_SPAN + 4242; // a Studio or Home placed since the makeover
const OLD_LOOK = 1 * LOOK_SPAN + 4242; // a look from before it

// Ken, Run M7: every account that exists when this ships holds Home Makeover
test('the migration grants Home Makeover to every existing account, as a rubber stamp', async () => {
  const env = makeEnv({ DB: createD1({ before: MIGRATION }) });
  const first = await signUp(env, 'early_one');
  const second = await signUp(env, 'early_two');
  applyMigration(env.DB.db, MIGRATION);
  assert.equal(held(env, first.user.id), true);
  assert.equal(held(env, second.user.id), true);
  const row = env.DB.db.prepare('SELECT * FROM badges WHERE id = ?').get(MAKEOVER_BADGE);
  assert.equal(row.name, 'Home Makeover');
  assert.equal(row.description, 'Was here before the great Home and Studio makeover: can still use the legacy Home and Studio skins.');
  assert.equal(row.style, 'stamp');
  assert.equal(row.art, 'home-makeover');
  // A later account starts without it
  const later = await signUp(env, 'later_one');
  assert.equal(held(env, later.user.id), false);
  assert.equal((await call(env, 'GET', '/arcology', { token: first.token })).body.legacy, true);
  assert.equal((await call(env, 'GET', '/arcology', { token: later.token })).body.legacy, false);
});

test('a new account before the cut-off earns it with its first placed Studio or Home, and only then', async () => {
  const env = makeEnv();
  assert.equal(makeoverOpen(env), true, 'open while the setting is unset');
  const { token, user } = await signUp(env, 'newcomer');
  await call(env, 'GET', '/arcology', { token });
  // The starter's own pieces carry no new-era look: no badge
  const starter = await call(env, 'POST', '/arcology/draft', { token, body: { plan: plan([piece('home', 1), piece('studio', 2, { look: OLD_LOOK })]) } });
  assert.equal(starter.status, 200);
  assert.equal(starter.body.badge, undefined);
  assert.equal(held(env, user.id), false);
  // A block is not a Studio or Home
  assert.equal((await call(env, 'POST', '/arcology/draft', { token, body: { plan: plan([piece('home', 1), piece('block', 4, { look: NEW_LOOK })]) } })).body.badge, undefined);
  // Placing a Studio earns it, once, with the pop-up's badge in the answer
  const placed = await call(env, 'POST', '/arcology/draft', { token, body: { plan: plan([piece('home', 1), piece('studio', 2, { look: NEW_LOOK })]) } });
  assert.equal(placed.body.badge.id, MAKEOVER_BADGE);
  assert.equal(placed.body.badge.name, 'Home Makeover');
  assert.equal(placed.body.legacy, true);
  assert.equal(held(env, user.id), true);
  // Its starter Home never showed as legacy, so it keeps the new look
  const stored = (await call(env, 'GET', '/arcology', { token })).body.arcology.draft;
  assert.equal(stored.pieces[0].lg, 0);
  assert.equal(stored.pieces[1].lg, undefined);
  const again = await call(env, 'POST', '/arcology/draft', { token, body: { plan: plan([piece('home', 1), piece('studio', 2, { look: NEW_LOOK, lg: 3 })]) } });
  assert.equal(again.body.badge, undefined, 'granted once');
  assert.equal((await call(env, 'GET', '/arcology', { token })).body.arcology.draft.pieces[1].lg, 3, 'a holder keeps a legacy pick');
});

test('after the cut-off nobody new earns it, and legacy picks never stick without it', async () => {
  const env = makeEnv({ MAKEOVER_BADGE: 'closed' });
  assert.equal(makeoverOpen(env), false);
  assert.equal(makeoverOpen({ MAKEOVER_BADGE: ' Closed\n' }), false, 'read loosely, as a piped value arrives');
  const { token, user } = await signUp(env, 'latecomer');
  await call(env, 'GET', '/arcology', { token });
  await call(env, 'POST', '/arcology/draft', { token, body: { plan: plan([piece('home', 1)]) } });
  const placed = await call(env, 'POST', '/arcology/draft', { token, body: { plan: plan([piece('home', 1, { lg: 2 }), piece('studio', 2, { look: NEW_LOOK, lg: 4 })]) } });
  assert.equal(placed.status, 200);
  assert.equal(placed.body.badge, undefined);
  assert.equal(placed.body.legacy, false);
  assert.equal(held(env, user.id), false);
  const stored = (await call(env, 'GET', '/arcology', { token })).body.arcology.draft;
  assert.deepEqual(stored.pieces.map((each) => each.lg), [0, 0], 'legacy picks become the new look');
  // A holder from before keeps theirs after the cut-off
  env.DB.db.prepare("INSERT INTO user_badges (user_id, badge_id, granted) VALUES (?, ?, ?)").run(user.id, MAKEOVER_BADGE, NOON);
  await call(env, 'POST', '/arcology/draft', { token, body: { plan: plan([piece('home', 1, { lg: 2 })]) } });
  assert.equal((await call(env, 'GET', '/arcology', { token })).body.arcology.draft.pieces[0].lg, 2);
});
