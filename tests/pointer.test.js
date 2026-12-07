import test from 'node:test';
import assert from 'node:assert/strict';
import { quickClick } from '../js/core/pointer.js';

test('right mouse: a quick still click undoes a bend; held or dragged it only moves the camera', () => {
  const start = { x: 100, y: 100, time: 1000 };
  assert.equal(quickClick(start, [101, 100], 1150, 200, 5), true);
  assert.equal(quickClick(start, [100, 100], 1250, 200, 5), false, 'held past 200 ms');
  assert.equal(quickClick(start, [130, 100], 1100, 200, 5), false, 'dragged');
  assert.equal(quickClick(null, [100, 100], 1100, 200, 5), false, 'no press seen');
});
