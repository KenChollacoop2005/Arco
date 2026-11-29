import test from 'node:test';
import assert from 'node:assert/strict';
import { PUZZLE_ANSWER, PUZZLE_MAX_PIECES } from '../js/config.js';
import { generate } from '../js/core/generator.js';
import { structureResults } from '../js/core/residents.js';
import { bentRoute, squared, settlePivot, prewire, squareLine } from '../js/core/prewire.js';
import { serviceBase, checkWiring } from '../js/core/wiring.js';

const AXIS_ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]; // every way to square a run
const SEEDS = ['tidy-a', 'tidy-b', 'tidy-c']; // answers whose generated lines are checked

test('straight, diagonal, straight: a straight leg out of each end, a diagonal between', () => {
  assert.deepEqual(bentRoute([0, 0, 0], [8, 4, 0], 0), [[0, 0, 0], [2, 0, 0], [6, 4, 0], [8, 4, 0]]);
  assert.deepEqual(bentRoute([0, 0, 0], [0, 0, 8], 2), [[0, 0, 0], [0, 0, 8]]);
  assert.deepEqual(squared([[0, 0, 0], [3, 2, 0]], [0, 1, 2]), [[0, 0, 0], [3, 0, 0], [3, 2, 0]]);
});

test('generated lines use a diagonal only where no squared route passes the drawing rules', () => {
  let lines = 0;
  let square = 0;
  for (const seed of SEEDS) {
    const modules = generate({ seed, scale: 'block', ...PUZZLE_ANSWER, cap: PUZZLE_MAX_PIECES }).modules;
    const base = serviceBase(modules);
    const wiring = prewire(base, structureResults(modules, seed, {}, { base }).services, seed);
    const portOf = (end) => base.mounts.find((port) => port.module === end.module && port.index === end.index);
    wiring.connections.forEach((connection, at) => {
      lines++;
      const [first, second] = [portOf(connection.a), portOf(connection.b)];
      if (squareLine(first.position, second.position, connection.pivots || [])) {
        square++;
        return;
      }
      // Every squared shape, as drawn and with pivots on the wall, in this line's place
      for (const order of AXIS_ORDERS) {
        const route = squared([first.position, second.position], order);
        for (const pivots of [route.slice(1, -1), route.slice(1, -1).map((point) => settlePivot(base.context, point))]) {
          const swapped = { connections: wiring.connections.map((item, index) => (index === at ? { ...connection, pivots } : item)), cuts: [] };
          assert.equal(checkWiring(base, swapped).connections[at].ok, false, `${seed} line ${at} could run square (${order})`);
        }
      }
    });
  }
  assert.ok(lines > 0 && square > lines / 2, `lines ${lines}, square ${square}`);
});
