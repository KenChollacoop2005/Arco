import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { createD1 } from './d1shim.js';
import { RATE_LIMITS } from '../src/config.js';
import { normalizeRecovery, groupRecovery, recoveryFromBytes, RECOVERY_LENGTH, RECOVERY_ALPHABET } from '../../js/core/recovery.js';

const PEPPER = 'local test pepper'; // never the production secret
const PASSWORD = 'concrete slab 9'; // shared test password
const NEW_PASSWORD = 'poured again 7'; // password set through recovery
const CODE_SHAPE = /^[0-9A-HJKMNP-TV-Z]{5}(-[0-9A-HJKMNP-TV-Z]{5}){3}$/; // four groups of five

let addressCount = 0;
async function call(env, method, path, body, { token = null, address = null } = {}) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': address || `10.9.0.${++addressCount}` };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await worker.fetch(new Request(`http://worker${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: response.status, body: await response.json() };
}

const freshEnv = () => ({ DB: createD1(), PASSWORD_PEPPER: PEPPER, PUZZLE_BASE: 'http://127.0.0.1:1/' });

// Sign up, then make the first code with the ticket sign up handed back
async function signUpWithCode(env, username) {
  const made = await call(env, 'POST', '/signup', { username, password: PASSWORD });
  assert.equal(made.status, 201);
  assert.equal(made.body.user.hasRecovery, false);
  assert.ok(made.body.recoveryTicket, 'sign up offers a code');
  const code = await call(env, 'POST', '/account/recovery', { ticket: made.body.recoveryTicket }, { token: made.body.token });
  assert.equal(code.status, 200);
  return { token: made.body.token, code: code.body.code };
}

test('codes are 20 characters of Crockford base 32 in four groups; typed codes forgive case, spaces and look-alikes', () => {
  const code = recoveryFromBytes(new Uint8Array(RECOVERY_LENGTH).map((unused, index) => index * 13));
  assert.equal(code.length, 20);
  assert.ok([...code].every((letter) => RECOVERY_ALPHABET.includes(letter)));
  assert.match(groupRecovery(code), CODE_SHAPE);
  assert.equal(normalizeRecovery(groupRecovery(code).toLowerCase()), code);
  assert.equal(normalizeRecovery('0O1IL ' + code.slice(5)), '00111' + code.slice(5));
  assert.equal(normalizeRecovery('short'), '');
  assert.equal(normalizeRecovery('U'.repeat(20)), '', 'U is not in the alphabet');
});

test('the code is stored hashed, never readable, and shown once', async () => {
  const env = freshEnv();
  const { token, code } = await signUpWithCode(env, 'rec_one');
  assert.match(code, CODE_SHAPE);
  const row = env.DB.db.prepare('SELECT * FROM users WHERE username = ?').get('rec_one');
  assert.match(row.recovery_hash, /^pbkdf2-sha256\$\d+\$[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(row).includes(code.replace(/-/g, '')), 'no plain code in the row');
  const me = await call(env, 'GET', '/me', undefined, { token });
  assert.equal(me.body.user.hasRecovery, true);
  assert.ok(!JSON.stringify(me.body).includes(code));
  const again = await call(env, 'POST', '/signin', { username: 'rec_one', password: PASSWORD });
  assert.equal(again.body.recoveryTicket, undefined, 'no second offer once a code exists');
});

test('an existing account without a code is offered one at its next sign in', async () => {
  const env = freshEnv();
  const made = await call(env, 'POST', '/signup', { username: 'rec_old', password: PASSWORD });
  assert.equal(made.status, 201);
  const signedIn = await call(env, 'POST', '/signin', { username: 'rec_old', password: PASSWORD });
  assert.ok(signedIn.body.recoveryTicket);
  assert.equal((await call(env, 'POST', '/account/recovery', { ticket: 'nope.123' }, { token: signedIn.body.token })).status, 401);
  assert.equal((await call(env, 'POST', '/account/recovery', { ticket: signedIn.body.recoveryTicket })).status, 401, 'needs the session too');
});

test('forgot password: the code sets a new password, ends every session, burns the code and offers a fresh one', async () => {
  const env = freshEnv();
  const { token: oldToken, code } = await signUpWithCode(env, 'rec_two');
  const wrong = await call(env, 'POST', '/recover/check', { username: 'rec_two', code: 'ABCDE-ABCDE-ABCDE-ABCDE' });
  assert.deepEqual([wrong.status, wrong.body.error], [401, 'wrong-recovery']);
  const unknown = await call(env, 'POST', '/recover/check', { username: 'nobody_here', code });
  assert.deepEqual([unknown.status, unknown.body.error], [401, 'wrong-recovery'], 'same answer for an unknown name');
  const checked = await call(env, 'POST', '/recover/check', { username: 'REC_TWO', code: code.toLowerCase().replace(/-/g, ' ') });
  assert.equal(checked.status, 200);
  const short = await call(env, 'POST', '/recover', { username: 'rec_two', ticket: checked.body.ticket, password: 'short' });
  assert.deepEqual([short.status, short.body.error], [400, 'bad-password']);
  const done = await call(env, 'POST', '/recover', { username: 'rec_two', ticket: checked.body.ticket, password: NEW_PASSWORD });
  assert.equal(done.status, 200);
  assert.ok(done.body.token && done.body.recoveryTicket, 'signed in here, with a fresh code offered');
  assert.equal(done.body.user.hasRecovery, false, 'the old code is burned');
  assert.equal((await call(env, 'GET', '/me', undefined, { token: oldToken })).status, 401, 'other sessions end');
  assert.equal((await call(env, 'POST', '/signin', { username: 'rec_two', password: PASSWORD })).status, 401);
  assert.equal((await call(env, 'POST', '/signin', { username: 'rec_two', password: NEW_PASSWORD })).status, 200);
  assert.equal((await call(env, 'POST', '/recover', { username: 'rec_two', ticket: checked.body.ticket, password: 'third pass 3' })).status, 401, 'a ticket works once');
  assert.equal((await call(env, 'POST', '/recover/check', { username: 'rec_two', code })).status, 401, 'a used code is gone');
  const fresh = await call(env, 'POST', '/account/recovery', { ticket: done.body.recoveryTicket }, { token: done.body.token });
  assert.match(fresh.body.code, CODE_SHAPE);
  assert.notEqual(fresh.body.code, code);
  assert.equal((await call(env, 'POST', '/recover/check', { username: 'rec_two', code: fresh.body.code })).status, 200);
});

test('make a new code from settings: the password check ticket, and the old code stops working', async () => {
  const env = freshEnv();
  const { token, code } = await signUpWithCode(env, 'rec_three');
  const ticket = await call(env, 'POST', '/account/password/check', { password: PASSWORD }, { token });
  const next = await call(env, 'POST', '/account/recovery', { ticket: ticket.body.ticket }, { token });
  assert.notEqual(next.body.code, code);
  assert.equal((await call(env, 'POST', '/recover/check', { username: 'rec_three', code })).status, 401);
  assert.equal((await call(env, 'POST', '/recover/check', { username: 'rec_three', code: next.body.code })).status, 200);
});

test('recovery attempts are rate limited per address like sign in', async () => {
  const env = freshEnv();
  const address = '10.99.0.1';
  const statuses = [];
  for (let attempt = 0; attempt <= RATE_LIMITS.recover.count; attempt++) {
    statuses.push((await call(env, 'POST', '/recover/check', { username: 'nobody', code: 'ABCDE-ABCDE-ABCDE-ABCDE' }, { address })).status);
  }
  assert.deepEqual(statuses.slice(0, -1), Array(RATE_LIMITS.recover.count).fill(401));
  assert.equal(statuses.at(-1), 429);
  assert.deepEqual(RATE_LIMITS.recover, RATE_LIMITS.signin);
});
