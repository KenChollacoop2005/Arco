import test from 'node:test';
import assert from 'node:assert/strict';
import { solvePower } from '../js/core/power.js';
import { splitWater } from '../js/core/water.js';

const network = (supply, orders) => ({
  nodes: [{ id: 0, kind: 'source', supply, reach: 10 }, { id: 1, kind: 'consumer', demand: 1 }, { id: 2, kind: 'consumer', demand: 1 }],
  links: [{ id: 0, from: 0, to: 1, length: 1, order: orders[0] }, { id: 1, from: 0, to: 2, length: 1, order: orders[1] }],
});

test('partial supply: a line drawn later gets only what is left of a short source', () => {
  const first = solvePower(network(1.5, [0, 1]));
  assert.equal(first.nodes[1].taken, 1, 'the line drawn first keeps its full need');
  assert.equal(first.nodes[2].taken, 0.5, 'the new line gets the half left');
  const empty = solvePower(network(1, [0, 1]));
  assert.deepEqual([empty.nodes[1].taken, empty.nodes[2].taken], [1, 0]);
  const swapped = solvePower(network(1, [1, 0]));
  assert.deepEqual([swapped.nodes[1].taken, swapped.nodes[2].taken], [0, 1]);
});

test('partial supply: water fills drawn pipes in the order drawn, automatic lines still share', () => {
  assert.deepEqual(splitWater(6, [{ want: 4, length: 9, port: 0, order: 0 }, { want: 4, length: 1, port: 1, order: 1 }]), [4, 2]);
  assert.deepEqual(splitWater(6, [{ want: 4, length: 9, port: 0 }, { want: 4, length: 1, port: 1 }]), [2, 4]);
});
