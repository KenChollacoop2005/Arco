import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECE_ID_BASE } from '../js/config.js';
import { basicById, coreInstance } from '../js/core/arcology.js';
import { structureMounts } from '../js/core/mounts.js';

const piece = (id, at, cell) => ({ ...basicById(id).variant, id: at, x: cell[0], y: cell[1], z: 0, rot: 0 });
const SHAPES = {
  '1x1': [[0, 0]],
  '2x1': [[0, 0], [1, 0]],
  '2x2': [[0, 0], [1, 0], [0, 1], [1, 1]],
  'L of 5': [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2]],
  '3x3': [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]],
}; // bed shapes, cells from the bed's corner
const WANT = { '1x1': 1, '2x1': 2, '2x2': 2, 'L of 5': 3, '3x3': 3 }; // ceil(sqrt(cells)), at most 4
const JOINING = { farm: false, plot: false, hydrofull: true }; // basic piece id: has power ports

const shown = (modules) => structureMounts(modules).filter((port) => port.active && port.module >= PIECE_ID_BASE);
const water = (ports) => ports.filter((port) => port.type !== 'power');

// Ken, Run G1H: a bed shows ceil(sqrt(cells)) water ports, the same in power on hydroponics, spread round its edge
test('a bed shows the rounded-up root of its cells in ports, at most 4, never one per side', () => {
  for (const [id, power] of Object.entries(JOINING)) {
    for (const [name, cells] of Object.entries(SHAPES)) {
      const modules = [coreInstance([0, 0]), ...cells.map(([x, y], index) => piece(id, PIECE_ID_BASE + index, [3 + x, 2 + y]))];
      const ports = shown(modules);
      assert.equal(water(ports).length, WANT[name], `${id} ${name} water`);
      assert.equal(ports.filter((port) => port.type === 'power').length, power ? WANT[name] : 0, `${id} ${name} power`);
      const spots = new Set(water(ports).map((port) => `${port.module}:${port.side}`));
      assert.equal(spots.size, WANT[name], `${id} ${name} water ports on different sides`);
    }
  }
  const scrappy = shown([coreInstance([0, 0]), piece('hydro', PIECE_ID_BASE, [3, 2])]);
  assert.deepEqual(scrappy.map((port) => port.type).sort(), ['power', 'water-in'], 'the Scrappy hydroponic shows one water and one power port');
});
