import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { createD1 } from './d1shim.js';
import { RATE_LIMITS, FEEDBACK_MAX } from '../src/config.js';

const PEPPER = 'local test pepper'; // never the production secret
const PASSWORD = 'concrete slab 9'; // shared test password

let addressCount = 0;
async function call(env, method, path, body, { token = null, address = null } = {}) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': address || `10.8.0.${++addressCount}` };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await worker.fetch(new Request(`http://worker${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: response.status, body: await response.json() };
}

const freshEnv = () => ({ DB: createD1(), PASSWORD_PEPPER: PEPPER, PUZZLE_BASE: 'http://127.0.0.1:1/' });
const rows = (env) => env.DB.db.prepare('SELECT * FROM feedback ORDER BY id').all();

// Ken, Run E1: text, type, player id if signed in, tab, version and time
test('feedback is stored signed out and signed in, with its type, tab and version', async () => {
  const env = freshEnv();
  const out = await call(env, 'POST', '/feedback', { text: '  The tray scrolls off screen.  ', kind: 'bug', tab: 'puzzle', version: '0.2.1' });
  assert.equal(out.status, 201);
  const made = await call(env, 'POST', '/signup', { username: 'fb_one', password: PASSWORD });
  const signedIn = await call(env, 'POST', '/feedback', { text: 'More bridge pieces.', kind: 'idea', tab: 'generate', version: '0.2.1' }, { token: made.body.token });
  assert.equal(signedIn.status, 201);
  const [first, second] = rows(env);
  assert.deepEqual([first.user_id, first.kind, first.body, first.tab, first.version], [null, 'bug', 'The tray scrolls off screen.', 'puzzle', '0.2.1']);
  assert.deepEqual([second.user_id, second.kind], [made.body.user.id, 'idea']);
  assert.ok(Math.abs(second.created - Date.now()) < 60000);
});

test('feedback refuses empty, too long or untyped text and cleans odd tabs and versions', async () => {
  const env = freshEnv();
  const send = (body) => call(env, 'POST', '/feedback', body);
  assert.equal((await send({ text: '   ', kind: 'bug' })).status, 400);
  assert.equal((await send({ text: 'x'.repeat(FEEDBACK_MAX + 1), kind: 'bug' })).status, 400);
  assert.equal((await send({ text: 'hello', kind: 'rant' })).status, 400);
  assert.equal((await send({ text: 'x'.repeat(FEEDBACK_MAX), kind: 'idea', tab: '<script>', version: 'v1; drop' })).status, 201);
  const [row] = rows(env);
  assert.deepEqual([row.tab, row.version, row.body.length], ['unknown', 'unknown', FEEDBACK_MAX]);
});

test('feedback is rate limited per address, and a deleted account leaves its reports unlinked', async () => {
  const env = freshEnv();
  const address = '10.98.0.1';
  const statuses = [];
  for (let attempt = 0; attempt <= RATE_LIMITS.feedback.count; attempt++) statuses.push((await call(env, 'POST', '/feedback', { text: `note ${attempt}`, kind: 'bug' }, { address })).status);
  assert.equal(statuses.filter((status) => status === 201).length, RATE_LIMITS.feedback.count);
  assert.equal(statuses.at(-1), 429);
  const made = await call(env, 'POST', '/signup', { username: 'fb_gone', password: PASSWORD });
  await call(env, 'POST', '/feedback', { text: 'bye', kind: 'idea' }, { token: made.body.token });
  assert.equal((await call(env, 'POST', '/account/delete', { password: PASSWORD }, { token: made.body.token })).status, 200);
  assert.equal(rows(env).at(-1).user_id, null);
});

// Ken, Run E6: page errors arrive as their own type, without the account, on a limit of their own
test('error reports are stored as type error, never linked to an account, and do not use up bug reports', async () => {
  const env = freshEnv();
  const address = '10.98.0.2';
  const made = await call(env, 'POST', '/signup', { username: 'fb_err', password: PASSWORD });
  const report = { text: 'TypeError: x is undefined\nat lines.js:12\nBrowser: Chrome 131', kind: 'error', tab: 'puzzle', version: '0.3.3' };
  assert.equal((await call(env, 'POST', '/feedback', report, { token: made.body.token, address })).status, 201);
  const stored = rows(env).at(-1);
  assert.deepEqual([stored.user_id, stored.kind, stored.tab, stored.version], [null, 'error', 'puzzle', '0.3.3']);
  for (let attempt = 1; attempt <= RATE_LIMITS.error.count; attempt++) await call(env, 'POST', '/feedback', report, { address });
  assert.equal((await call(env, 'POST', '/feedback', report, { address })).status, 429, 'error limit reached');
  assert.equal((await call(env, 'POST', '/feedback', { text: 'still works', kind: 'bug' }, { address })).status, 201, 'bug reports keep their own limit');
});

// Ken, Run E1: the tutorial is remembered on the account when signed in
test('the account remembers that How to play was seen', async () => {
  const env = freshEnv();
  const made = await call(env, 'POST', '/signup', { username: 'tut_one', password: PASSWORD });
  assert.equal(made.body.user.tutorialSeen, false);
  assert.equal((await call(env, 'POST', '/account/tutorial', {})).status, 401);
  const seen = await call(env, 'POST', '/account/tutorial', {}, { token: made.body.token });
  assert.equal(seen.body.user.tutorialSeen, true);
  assert.equal((await call(env, 'GET', '/me', undefined, { token: made.body.token })).body.user.tutorialSeen, true);
});

// Ken, Run T5: on-screen controls follow the account to every device
test('the account keeps game settings, known names and true or false only', async () => {
  const env = freshEnv();
  const made = await call(env, 'POST', '/signup', { username: 'set_one', password: PASSWORD });
  assert.deepEqual(made.body.user.settings, {});
  assert.equal((await call(env, 'POST', '/account/settings', { settings: { onscreenControls: true } })).status, 401);
  const saved = await call(env, 'POST', '/account/settings', { settings: { onscreenControls: true } }, { token: made.body.token });
  assert.deepEqual(saved.body.user.settings, { onscreenControls: true });
  assert.deepEqual((await call(env, 'GET', '/me', undefined, { token: made.body.token })).body.user.settings, { onscreenControls: true });
  assert.equal((await call(env, 'POST', '/account/settings', { settings: { onscreenControls: 'yes' } }, { token: made.body.token })).status, 400);
  assert.equal((await call(env, 'POST', '/account/settings', { settings: { theme: true } }, { token: made.body.token })).status, 400);
  const off = await call(env, 'POST', '/account/settings', { settings: { onscreenControls: false } }, { token: made.body.token });
  assert.deepEqual(off.body.user.settings, { onscreenControls: false });
});

test('the account keeps that the first Daily explainer was shown', async () => {
  const env = freshEnv();
  const made = await call(env, 'POST', '/signup', { username: 'set_first', password: PASSWORD });
  const saved = await call(env, 'POST', '/account/settings', { settings: { firstDailySeen: true } }, { token: made.body.token });
  assert.equal(saved.status, 200);
  assert.deepEqual((await call(env, 'GET', '/me', undefined, { token: made.body.token })).body.user.settings, { firstDailySeen: true });
});
