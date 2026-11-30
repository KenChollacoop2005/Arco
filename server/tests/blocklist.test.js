import test from 'node:test';
import assert from 'node:assert/strict';
import { blockedName, readings } from '../src/blocklist.js';
import { USERNAME_PATTERN } from '../src/config.js';

test('blocked words are caught ignoring case and common swaps', () => {
  for (const name of ['Fuck_you', 'FUCK', 'sh1t', 'sh1t_head', 'N1GGER', 'b1tch', '5lut', 'fuuuuck', 'kkk_fan', 'h1tl3r', 'w4nk3r', 'a_s_s', 'Dick_Tracy', 'xX_c0ck_Xx']) {
    assert.equal(blockedName(name), true, name);
  }
});

test('ordinary names that hold a short word stay allowed', () => {
  for (const name of ['classic_grass', 'grape_drape', 'document', 'Brutalist_01', 'peacock', 'Dickens', 'as_good', 'analysis', 'sussex', 'kenK', 'Kiki', 'cumulus', 'raptor', 'Assembly_7']) {
    assert.equal(blockedName(name), false, name);
  }
});

test('a 1 reads as both i and l, underscores split parts', () => {
  const { joined, parts } = readings('C1ay_Pot');
  assert.deepEqual(new Set(joined), new Set(['ciaypot', 'claypot']));
  assert.ok(parts.includes('clay') && parts.includes('pot'));
});

test('usernames are 3 to 20 letters, digits or underscores', () => {
  for (const name of ['abc', 'a_b', 'Twenty_characters_20', 'x99']) assert.ok(USERNAME_PATTERN.test(name), name);
  for (const name of ['ab', 'Twenty_one_characters', 'has space', 'dash-name', 'émile', '']) assert.ok(!USERNAME_PATTERN.test(name), name);
});
