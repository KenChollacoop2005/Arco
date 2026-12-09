import test from 'node:test';
import assert from 'node:assert/strict';
import { shownLights } from '../js/core/lights.js';

const plan = (entries) => ({ modules: Object.fromEntries(entries.map(([id, lit]) => [id, { window: [lit, 0] }])), beacons: [] });

test('deleting a module keeps every other module lit while the new analysis runs, so nothing flashes', () => {
  const lit = shownLights(plan([[1, 1], [1001, 0.6], [1002, 0.6]]), new Map(), []);
  assert.deepEqual([...lit], [[1, [1, 0]], [1001, [0.6, 0]], [1002, [0.6, 0]]]);
  // The edit clears the analysis: standing modules keep their lights, the deleted one goes
  const pending = shownLights(null, lit, [{ id: 1 }, { id: 1002 }]);
  assert.deepEqual([...pending], [[1, [1, 0]], [1002, [0.6, 0]]], 'no module drops to dark while waiting');
  // The new analysis then decides
  const next = shownLights(plan([[1, 1], [1002, 0.3]]), pending, [{ id: 1 }, { id: 1002 }]);
  assert.deepEqual([...next], [[1, [1, 0]], [1002, [0.3, 0]]]);
  assert.equal(shownLights(null, next, []).size, 0, 'an empty plinth has no lights');
});
