import test from 'node:test';
import assert from 'node:assert/strict';
import { CELL_MM, PLINTH_DIAMETER_CELLS, ARCOLOGY_SCENE_CELLS } from '../js/config.js';
import { cellInPlinth, plinthCells, setPlinth, plinthSpec, plinthReachMm, worldFromModules } from '../js/core/grid.js';
import { arcologyPlinth, basicById } from '../js/core/arcology.js';
import { checkPlacement } from '../js/core/placement.js';
import { normalizeVariant } from '../js/core/catalog.js';

const LIP_MM = 7; // plinth lip past the cells, as js/render/scene.js
const TOP_BEVEL_MM = 1; // plinth top bevel, as js/render/scene.js
const MARGIN_MM = 2; // least room between a cell corner and the plinth's flat top
const key = ([x, y]) => `${x},${y}`;
// Farthest corner of a cell from the centre, mm
const farMm = ([x, y]) => Math.hypot(Math.max(Math.abs(x), Math.abs(x + 1)), Math.max(Math.abs(y), Math.abs(y + 1))) * CELL_MM;
const inScene = ([x, y]) => x >= ARCOLOGY_SCENE_CELLS[0][0] && x <= ARCOLOGY_SCENE_CELLS[1][0] && y >= ARCOLOGY_SCENE_CELLS[0][1] && y <= ARCOLOGY_SCENE_CELLS[1][1];

function withArcology(run) {
  setPlinth(arcologyPlinth());
  try {
    return run();
  } finally {
    setPlinth(null);
  }
}

test('the usual plinth is unchanged', () => {
  setPlinth(null);
  assert.equal(plinthSpec(), null);
  assert.equal(plinthReachMm(), (PLINTH_DIAMETER_CELLS * CELL_MM) / 2);
  const radius = PLINTH_DIAMETER_CELLS / 2;
  const expected = [];
  for (let y = -radius; y < radius; y++) for (let x = -radius; x < radius; x++) if (farMm([x, y]) <= radius * CELL_MM + 1e-6) expected.push([x, y]);
  assert.deepEqual(plinthCells(), expected);
});

test('the Arcology plinth opens the next ring, corners and diagonals included', () => {
  const before = new Set(plinthCells().map(key));
  const after = withArcology(() => new Set(plinthCells().map(key)));
  for (const cell of before) assert.ok(after.has(cell), `old cell ${cell} kept`);
  // Every neighbour of an old cell, diagonals too, is open unless the starting scene covers it
  for (const cell of before) {
    const [x, y] = cell.split(',').map(Number);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const next = [x + dx, y + dy];
      if (!inScene(next)) assert.ok(after.has(key(next)), `ring cell ${key(next)} open`);
    }
  }
  assert.ok(after.size > before.size);
});

test('every Arcology cell fits on the plinth with a margin, and every cell fully on it is placeable', () => {
  withArcology(() => {
    const flat = plinthReachMm() + LIP_MM - TOP_BEVEL_MM;
    const reach = Math.ceil(flat / CELL_MM) + 1;
    for (let y = -reach; y < reach; y++) {
      for (let x = -reach; x < reach; x++) {
        const far = farMm([x, y]);
        if (cellInPlinth(x, y)) assert.ok(far <= flat - MARGIN_MM, `cell ${x},${y} has room`);
        else if (far <= flat) assert.ok(inScene([x, y]), `cell ${x},${y} is fully on the plinth, so placeable`);
      }
    }
  });
});

test('the Core and the starting scene stay put', () => {
  withArcology(() => {
    assert.ok(cellInPlinth(0, 0));
    for (let y = ARCOLOGY_SCENE_CELLS[0][1]; y <= ARCOLOGY_SCENE_CELLS[1][1]; y++) {
      for (let x = ARCOLOGY_SCENE_CELLS[0][0]; x <= ARCOLOGY_SCENE_CELLS[1][0]; x++) assert.equal(cellInPlinth(x, y), false, `scene cell ${x},${y} kept clear`);
    }
  });
  // The usual plinth never reached the scene cells, so no older plan sits there
  for (let y = ARCOLOGY_SCENE_CELLS[0][1]; y <= ARCOLOGY_SCENE_CELLS[1][1]; y++) {
    for (let x = ARCOLOGY_SCENE_CELLS[0][0]; x <= ARCOLOGY_SCENE_CELLS[1][0]; x++) assert.equal(cellInPlinth(x, y), false);
  }
});

test('a home places on a new ring cell only on the Arcology plinth', () => {
  const home = { ...normalizeVariant(basicById('home').variant), id: 1, x: -7, y: 0, z: 0, rot: 0 };
  const empty = worldFromModules([]);
  assert.equal(checkPlacement(empty, home).ok, false);
  assert.equal(withArcology(() => checkPlacement(empty, home).ok), true);
});
