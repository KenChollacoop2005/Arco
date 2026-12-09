import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECE_ID_BASE } from '../js/config.js';
import { basicById, planModules, starterPlan, cleanPlan, coreCellOf } from '../js/core/arcology.js';
import { createBuild } from '../js/core/build.js';
import { layoutOf } from '../js/core/puzzleplay.js';
import { isPlot } from '../js/core/plots.js';
import { createFarm } from '../js/ui/farm.js';

const STARTER_SEEDS = [11425750, 4242, 90210]; // starters with lines to keep
const SEARCH_RING = 5; // cells searched round the Core for a free spot

// An Arcology build as the page opens it: plan lines, plot ids, the farm store
function openPlan(seed) {
  const plan = starterPlan(seed);
  const farm = createFarm();
  const modules = planModules(plan);
  farm.load(modules, plan.pieces);
  const build = createBuild(modules, { cap: Infinity });
  const stamp = (instance) => (isPlot(instance) ? { pid: farm.newPlotId(build.modules) } : {});
  build.restore({ modules, wiring: plan.wires, undoStack: [], redoStack: [], cap: Infinity, stream: null, rules: { locked: new Set([1]), keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true, arcology: true, stamp } });
  return { plan, farm, build };
}

// Each line by what its ends stand on, so renumbered ids still compare
function linesByPlace(wiring, modules) {
  const byId = new Map(modules.map((instance) => [instance.id, instance]));
  const place = (end) => {
    const instance = byId.get(end.module);
    return `${instance.family}@${instance.x},${instance.y},${instance.z}#${end.index}`;
  };
  return wiring.connections.map((line) => ({ a: place(line.a), b: place(line.b), type: line.type, pivots: line.pivots || [] }));
}

// The draft as the page saves it, read back as the server cleans it
function savedLines({ farm, build }) {
  const { layout } = layoutOf(build.modules, {}, [], build.wiring);
  const pieces = layout.pieces.map((piece) => ({ ...piece }));
  for (const instance of build.modules) if (instance.id >= PIECE_ID_BASE) Object.assign(pieces.find((piece) => piece.cell.join() === [instance.x, instance.y, instance.z].join()), farm.pieceFields(instance));
  const plan = cleanPlan({ pieces, residents: {}, wires: layout.wires, skins: {}, core: [0, 0], ports: 3 });
  assert.ok(plan, 'the draft cleans');
  return linesByPlace(plan.wires, planModules({ ...plan, core: coreCellOf(plan) || [0, 0] }));
}

// What the page runs after every change: a growth tick before the analysis, then one with flows
function afterChange({ farm, build }) {
  assert.doesNotThrow(() => farm.tick(build.modules, null), 'tick before the analysis');
  assert.doesNotThrow(() => farm.tick(build.modules, { services: { water: { consumers: {} } } }), 'tick with flows');
}

function placeFree(build, id) {
  for (let ring = 1; ring <= SEARCH_RING; ring++) {
    for (let cellY = -ring; cellY <= ring; cellY++) for (let cellX = -ring; cellX <= ring; cellX++) {
      if (Math.max(Math.abs(cellX), Math.abs(cellY)) !== ring) continue;
      const ghost = build.ghostCell(basicById(id).variant, cellX, cellY, 0);
      if (ghost.ok && build.place(ghost.instance).ok) return build.modules.at(-1);
    }
  }
  return null;
}

function freeSpotFor(build, instance) {
  const rest = build.modules.filter((other) => other.id !== instance.id);
  for (let ring = 1; ring <= SEARCH_RING; ring++) {
    for (let cellY = -ring; cellY <= ring; cellY++) for (let cellX = -ring; cellX <= ring; cellX++) {
      if (Math.max(Math.abs(cellX), Math.abs(cellY)) !== ring || rest.some((other) => other.x === cellX && other.y === cellY)) continue;
      if (cellX === instance.x && cellY === instance.y) continue;
      return { x: cellX, y: cellY, z: 0, rot: 0 };
    }
  }
  return null;
}

for (const id of ['farm', 'plot']) {
  test(`placing, moving and removing a ${id === 'farm' ? 'planter' : 'farm plot'} keeps every line, in the build and in the draft`, () => {
    for (const seed of STARTER_SEEDS) {
      const opened = openPlan(seed);
      const { build } = opened;
      assert.ok(build.wiring.connections.length > 0, `starter ${seed} has lines`);
      const before = linesByPlace(build.wiring, build.modules);
      const draftBefore = savedLines(opened);
      assert.deepEqual(draftBefore, before, 'the draft holds the same lines');

      const placed = placeFree(build, id);
      assert.ok(placed, `${id} placed on starter ${seed}`);
      assert.ok(Number.isInteger(placed.pid), 'a new plot takes an id');
      afterChange(opened);
      assert.deepEqual(linesByPlace(build.wiring, build.modules), before, 'place: build lines');
      assert.deepEqual(savedLines(opened), before, 'place: draft lines');

      const spot = freeSpotFor(build, placed);
      const moved = build.move(placed.id, spot);
      assert.ok(moved.ok, `move: ${moved.reason}`);
      afterChange(opened);
      assert.deepEqual(linesByPlace(build.wiring, build.modules), before, 'move: build lines');
      assert.deepEqual(savedLines(opened), before, 'move: draft lines');

      assert.ok(build.rotate(placed.id).ok, 'rotate');
      afterChange(opened);
      assert.deepEqual(linesByPlace(build.wiring, build.modules), before, 'rotate: build lines');

      assert.ok(build.remove([placed.id]).ok, 'remove');
      afterChange(opened);
      assert.deepEqual(linesByPlace(build.wiring, build.modules), before, 'remove: build lines');
      assert.deepEqual(savedLines(opened), before, 'remove: draft lines');
    }
  });
}

test('a plot placed before the store knows its id gets a garden on the first tick', () => {
  const farm = createFarm();
  const plot = { ...basicById('plot').variant, id: PIECE_ID_BASE, x: 2, y: 2, z: 0, rot: 0, pid: 7 };
  assert.doesNotThrow(() => farm.tick([plot], null));
  assert.equal(farm.gardens.get(7).plot.length, 9);
});
