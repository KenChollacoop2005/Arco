import test from 'node:test';
import assert from 'node:assert/strict';
import { pbkdf2, toHex, hashPassword, checkPassword, newSalt, tokenKey, sameText } from '../src/auth.js';
import { PBKDF2_ITERATIONS } from '../src/config.js';

// RFC 7914 section 11, PBKDF2-HMAC-SHA256 vectors
const RFC_VECTORS = [
  { password: 'passwd', salt: 'salt', iterations: 1, hex: '55ac046e56e3089fec1691c22544b605f94185216dde0465e68b9d57c20dacbc49ca9cccf179b645991664b39d77ef317c71b845b1e30bd509112041d3a19783' },
  { password: 'Password', salt: 'NaCl', iterations: 80000, hex: '4ddcd8f60b98be21830cee5ef22701f9641a4418d04c0414aeff08876b34ab56a1d425a1225833549adb841b51c9b3176a272bdebba1d078478f62b397f33c8d' },
];
const PEPPER = 'test pepper'; // local stand-in for the server secret

test('PBKDF2 matches the RFC 7914 vectors', async () => {
  for (const vector of RFC_VECTORS) assert.equal(toHex(await pbkdf2(vector.password, vector.salt, vector.iterations, 512)), vector.hex);
});

test('a stored hash checks its password and nothing else', async () => {
  const salt = newSalt();
  assert.match(salt, /^[0-9a-f]{32}$/);
  const stored = await hashPassword('brutal concrete', salt, PEPPER);
  const [scheme, iterations, hex] = stored.split('$');
  assert.equal(scheme, 'pbkdf2-sha256');
  assert.equal(Number(iterations), PBKDF2_ITERATIONS);
  assert.match(hex, /^[0-9a-f]{64}$/);
  assert.equal(await checkPassword('brutal concrete', salt, stored, PEPPER), true);
  assert.equal(await checkPassword('brutal concretE', salt, stored, PEPPER), false);
  assert.equal(await checkPassword('brutal concrete', newSalt(), stored, PEPPER), false, 'salt matters');
  assert.equal(await checkPassword('brutal concrete', salt, stored, 'other pepper'), false, 'pepper matters');
  assert.notEqual(await hashPassword('brutal concrete', newSalt(), PEPPER), stored, 'same password, new salt, new hash');
});

test('the iteration count travels with the hash', async () => {
  const salt = newSalt();
  const old = await hashPassword('plinth plinth', salt, PEPPER, 2000);
  assert.equal(old.split('$')[1], '2000');
  assert.equal(await checkPassword('plinth plinth', salt, old, PEPPER), true);
  assert.equal(await checkPassword('plinth plinth', salt, 'md5$1$00', PEPPER), false);
});

test('session keys are the token SHA-256', async () => {
  // SHA-256 of "abc", FIPS 180-2 appendix B.1
  assert.equal(await tokenKey('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(sameText('abc', 'abc'), true);
  assert.equal(sameText('abc', 'abd'), false);
  assert.equal(sameText('abc', 'abcd'), false);
});
