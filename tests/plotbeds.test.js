import test from 'node:test';
import assert from 'node:assert/strict';
import { CELL_MM, PIECE_ID_BASE, PLOT_MOUND_GAP_MM, PLOT_FITTING_HALF, PLOT_CLUTTER, STORY_MM } from '../js/config.js';
import { basicById } from '../js/core/arcology.js';
import { withLooks } from '../js/core/basiclooks.js';
import { withJoins, withBeds, slotLayout, bedOf, plotPortSpots } from '../js/core/plots.js';
import { clutterSpots } from '../js/core/bedclutter.js';
import { instanceCells } from '../js/core/grid.js';
import { meshStats } from '../js/core/meshtools.js';
import { getSolids } from './helpers.js';

let nextId = PIECE_ID_BASE;
const piece = (id, x, y, z = 0, rot = 0) => ({ ...basicById(id).variant, id: nextId++, x, y, z, rot });
const SHAPES = {
  single: [[0, 0]],
  pair: [[0, 0], [1, 0]],
  ell: [[0, 0], [1, 0], [0, 1]],
  square: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]],
};
const shown = (id, cells, turns = () => 0) => withBeds(withJoins(withLooks(cells.map(([x, y], index) => piece(id, x, y, 0, turns(index))))));

test('a joined group shares one shape seed and one soil height, and each plot knows its neighbour cells', () => {
  const beds = shown('plot', SHAPES.square);
  assert.equal(new Set(beds.map((instance) => instance.bg)).size, 1, 'one group seed');
  assert.equal(new Set(beds.map((instance) => instance.bz)).size, 1, 'one soil height');
  assert.equal(beds[0].bz, Math.min(...beds.map((instance) => Math.round(bedOf(instance).soil * 100) / 100)), 'the lowest slot height');
  const middle = beds.find((instance) => instance.x === 1 && instance.y === 1);
  assert.equal(middle.bm, 255, 'the middle cell is surrounded');
  const corner = beds.find((instance) => instance.x === 0 && instance.y === 0);
  assert.equal(corner.bm, 1 | 2 | 16, 'east, north and the cell between them');
  const turned = shown('plot', SHAPES.pair, (index) => (index === 0 ? 1 : 0));
  assert.equal(turned[0].bm, 1 << 3, 'a quarter turn moves world east to its own south');
  const again = withBeds(withJoins(withLooks(SHAPES.square.map(([x, y], index) => ({ ...piece('plot', x, y), id: 90000 + index })))));
  assert.deepEqual(again.map((instance) => instance.bs).sort(), beds.map((instance) => instance.bs).sort(), 'seeds come from the cells, so they hold between loads');
});

test('a single plot uses the same generator; plain pieces and the Scrappy hydroponic get no bed shape', () => {
  const [single] = shown('farm', SHAPES.single);
  assert.equal(single.bm, 0);
  assert.ok(Number.isInteger(single.bs));
  const plain = [piece('farm', 0, 0), piece('farm', 1, 0)];
  assert.equal(withBeds(plain), plain, 'only looked Arcology plots');
  assert.ok(shown('hydro', SHAPES.pair).every((instance) => instance.bs === undefined));
  // Restated in Run M10 (Ken): hydroponics never join into one bed, the full one included
  assert.ok(shown('hydrofull', SHAPES.ell).every((instance) => instance.bs === undefined && instance.bm === undefined));
});

test('the bed shape moves no slot', () => {
  for (const id of ['farm', 'plot']) {
    const looked = withLooks(SHAPES.ell.map(([x, y]) => piece(id, x, y)));
    assert.deepEqual(withBeds(withJoins(looked)).map(slotLayout), looked.map(slotLayout), id);
  }
});

test('every bed shape builds as one closed solid inside its cells, with nothing over a slot and the soil under every slot', async () => {
  const solids = await getSolids();
  for (const id of ['farm', 'plot']) {
    for (const [name, cells] of Object.entries(SHAPES)) {
      for (const instance of shown(id, cells)) {
        const built = solids.buildVariant(instance);
        const positions = built.render.positions;
        assert.ok(built.parts === 1 && meshStats(built.solid).watertight, `${id} ${name} at ${instance.x},${instance.y}: one closed solid`);
        const slots = slotLayout({ ...instance, x: 0, y: 0, rot: 0 });
        let worst = -Infinity;
        for (let index = 0; index < positions.length; index += 3) {
          const [x, y, z] = [positions[index], positions[index + 1], positions[index + 2]];
          assert.ok(x >= -1e-6 && x <= CELL_MM + 1e-6 && y >= -1e-6 && y <= CELL_MM + 1e-6, `${id} ${name}: inside the cell`);
          for (const slot of slots) if (Math.hypot(x - slot.x, y - slot.y) < slot.pitch / 2 - 0.02) worst = Math.max(worst, z - (slot.z - PLOT_MOUND_GAP_MM));
        }
        assert.ok(worst <= 1e-3, `${id} ${name} at ${instance.x},${instance.y}: ${worst.toFixed(3)} mm into a slot`);
      }
    }
  }
});

test('edge clutter sits outside the beds, off the slots and ports, never floating, and stays light', () => {
  const modules = [...SHAPES.square.map(([x, y]) => piece('plot', x - 1, y - 1)), ...SHAPES.square.map(([x, y]) => piece('farm', x + 3, y - 1)), ...SHAPES.ell.map(([x, y]) => piece('farm', x - 1, y + 3, 1))];
  const spots = clutterSpots(modules);
  assert.ok(spots.length > 0, 'some props');
  const edgeCells = modules.length - 2;
  assert.ok(spots.length < edgeCells * 0.6, `well under one per edge cell (${spots.length})`);
  const occupied = new Map(modules.map((instance) => [`${instanceCells(instance)[0]}`, instance]));
  for (const spot of spots) {
    const cell = [Math.floor(spot.x / CELL_MM), Math.floor(spot.y / CELL_MM)];
    const owner = occupied.get(`${cell}`);
    if (owner) {
      const slots = slotLayout(owner);
      assert.ok(slots.every((slot) => Math.hypot(spot.x - slot.x, spot.y - slot.y) > slot.pitch / 2 + spot.radius), 'off the slots');
      assert.ok([owner.z * STORY_MM, owner.z * STORY_MM + 2.5].includes(spot.z), 'on the paving or the ground under it');
      const [offsetX, offsetY] = [spot.x - (cell[0] + 0.5) * CELL_MM, spot.y - (cell[1] + 0.5) * CELL_MM];
      const side = Math.abs(offsetX) > Math.abs(offsetY) ? (offsetX > 0 ? 0 : 2) : offsetY > 0 ? 1 : 3;
      const along = [offsetY, -offsetX, -offsetY, offsetX][side];
      const type = owner.family === 'farm' && owner.seed === basicById('plot').variant.seed ? 'farmplot' : 'planter';
      for (const [, local, share] of plotPortSpots(type)) {
        if (local !== ((side - owner.rot + 4) & 3)) continue;
        assert.ok(Math.abs(along - (share - 0.5) * CELL_MM) >= PLOT_FITTING_HALF[0] + PLOT_CLUTTER.keepMm + spot.radius - 1e-6, 'clear of the port fittings');
      }
    } else assert.equal(spot.z, 0, 'outside a bed only on the plinth');
  }
  assert.deepEqual(clutterSpots(modules.map((instance) => ({ ...instance, id: instance.id + 1000 }))).map((spot) => spot.kind), spots.map((spot) => spot.kind), 'seeded from the cells');
});
