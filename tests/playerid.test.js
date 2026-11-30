import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPlayerId, parsePlayerId, PLAYER_ID_MAX } from '../js/core/playerid.js';

test('player ids show as three digits, a dash, three digits', () => {
  assert.equal(formatPlayerId(1), '#000-001');
  assert.equal(formatPlayerId(23), '#000-023');
  assert.equal(formatPlayerId(4567), '#004-567');
  assert.equal(formatPlayerId(PLAYER_ID_MAX), '#999-999');
  for (const bad of [0, -1, 1.5, PLAYER_ID_MAX + 1, '1', null]) assert.equal(formatPlayerId(bad), '', String(bad));
});

test('typed ids parse with or without the dash', () => {
  for (const text of ['000001', '000-001', '#000-001', ' #000001 ', '# 000-001']) assert.equal(parsePlayerId(text), 1, text);
  assert.equal(parsePlayerId('004-567'), 4567);
  for (const bad of ['1', '0001', '00-0001', '000000', '000-0010', 'abc-def', '', null, 7]) assert.equal(parsePlayerId(bad), null, String(bad));
  for (let id = 1; id < 2000; id += 37) assert.equal(parsePlayerId(formatPlayerId(id)), id);
});
