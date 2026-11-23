import test from 'node:test';
import assert from 'node:assert/strict';
import { pathTube } from '../js/render/tubes.js';

const RADIUS = 0.5; // tube radius under test
const SIDES = 8; // facets under test

// Vertices lying on the tube's ring round a point
function ringAt(geometry, point) {
  const positions = geometry.attributes.position.array;
  let count = 0;
  for (let index = 0; index < positions.length; index += 3) {
    const gap = Math.hypot(positions[index] - point[0], positions[index + 1] - point[1], positions[index + 2] - point[2]);
    if (Math.abs(gap - RADIUS) < 1e-4) count++;
  }
  return count;
}

test('a long run then a short corner stub bends exactly on the pivot', () => {
  const pivot = [40, 0, 0];
  const geometry = pathTube([[0, 0, 0], pivot, [40, 6, 0]], RADIUS, SIDES);
  assert.ok(ringAt(geometry, pivot) >= SIDES);
  assert.ok(ringAt(geometry, [40, 6, 0]) >= SIDES);
  assert.ok(ringAt(geometry, [0, 0, 0]) >= SIDES);
});

test('repeated points are dropped and a single point gives nothing', () => {
  assert.equal(pathTube([[1, 2, 3]], RADIUS, SIDES), null);
  assert.equal(pathTube([[1, 2, 3], [1, 2, 3]], RADIUS, SIDES), null);
  const geometry = pathTube([[0, 0, 0], [0, 0, 0], [10, 0, 0]], RADIUS, SIDES);
  assert.ok(geometry.index.count > 0);
});
