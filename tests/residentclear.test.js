import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearAllCheck, basicPieces, bricksOfKey } from '../js/core/arcology.js';
import { ARCOLOGY_BASE_BRICKS } from '../js/config.js';

// A plan of n copies of the first priced basic piece
const priced = basicPieces().find((piece) => piece.bricks > 0);
const plan = (count) => Array.from({ length: count }, () => ({ key: priced.key }));

test('Clear is allowed while the base allowance covers the build', () => {
  const fits = Math.floor(ARCOLOGY_BASE_BRICKS / bricksOfKey(priced.key));
  const check = clearAllCheck(plan(fits));
  assert.equal(check.refused, false);
  assert.equal(check.total, ARCOLOGY_BASE_BRICKS);
  assert.equal(check.used, fits * priced.bricks);
});

test('Clear is refused once the build needs rent', () => {
  const over = Math.floor(ARCOLOGY_BASE_BRICKS / priced.bricks) + 1;
  const check = clearAllCheck(plan(over));
  assert.equal(check.refused, true);
  assert.ok(check.used > check.total);
});

test('an empty board can always be cleared', () => {
  assert.deepEqual(clearAllCheck([]), { refused: false, used: 0, total: ARCOLOGY_BASE_BRICKS });
});
