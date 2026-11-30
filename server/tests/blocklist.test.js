import test from 'node:test';
import assert from 'node:assert/strict';
import { blockedName, readings } from '../src/blocklist.js';
import { usernameProblem } from '../../js/core/username.js';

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

test('usernames are 2 to 20 printable ASCII marks with a letter or digit', () => {
  for (const name of [':D', '<3', '<img>', 'abc', 'a_b', 'Twenty_characters_20', 'dash-name', "o'neil", '(x)', 'a.b']) assert.equal(usernameProblem(name), null, name);
  for (const name of ['a', 'Twenty_one_characters', 'has space', 'émile', 'x😀', '::', '<>', 'a#b', 'a@b', 'a/b', 'a\b', 'a`b', 'a"b', '', null]) assert.equal(usernameProblem(name), 'bad-username', String(name));
});

test('punctuation splits parts and is read without, and ! and $ read as letters', () => {
  for (const name of ['f.u.c.k', 'a-s-s', 'sh!t', 'bi+ch_no', '$lut', '<dick>', 'c.o.c.k']) assert.equal(blockedName(name), name !== 'bi+ch_no', name);
  for (const name of [':D', '<3', 'a.s.good', 'class.act', 'p.e.n.c.i.l']) assert.equal(blockedName(name), false, name);
});
