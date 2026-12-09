import test from 'node:test';
import assert from 'node:assert/strict';
import { PLOT_TYPES, PIECE_ID_BASE, CELL_MM } from '../js/config.js';
import { basicById, coreInstance, withArcologyRules } from '../js/core/arcology.js';
import { normalizeVariant } from '../js/core/catalog.js';
import { createBuild } from '../js/core/build.js';
import { plotTypeOf, slotCount, slotLayout, plotLook, heightOf } from '../js/core/plots.js';
import { rolesOf } from '../js/core/water.js';
import { powerRole } from '../js/core/power.js';
import { variantMounts } from '../js/core/mounts.js';
import { buildRecipe } from '../js/core/recipes.js';
import { getSolids } from './helpers.js';
import { meshStats } from '../js/core/meshtools.js';

const arcBuild = () => {
  const core = coreInstance([-4, -4]);
  const build = createBuild([core], { cap: Infinity });
  build.setRules({ locked: new Set([core.id]), keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true, arcology: true });
  return build;
};
const placeAt = (build, id, cellX, cellY, rot = 0) => {
  const ghost = build.ghostCell(basicById(id).variant, cellX, cellY, rot);
  return ghost.ok && build.place(ghost.instance).ok ? build.modules.at(-1) : { refused: ghost.reason || 'not placed' };
};

test('plot types: the planter is the old farm piece, the farm plot and tray are their own; owned farms by height', () => {
  assert.equal(plotTypeOf(basicById('farm').variant), 'planter');
  assert.equal(plotTypeOf(basicById('plot').variant), 'farmplot');
  assert.equal(plotTypeOf(basicById('hydro').variant), 'hydro');
  assert.equal(slotCount({ ...basicById('farm').variant, z: 2 }), 4);
  assert.equal(slotCount({ ...basicById('plot').variant, z: 0 }), 9);
  const owned = normalizeVariant({ family: 'farm', fp: '2x2', h: 1, seed: 99, mask: 15 });
  assert.equal(slotCount({ ...owned, z: 0 }), 36, 'owned farm on the plinth: 3x3 a cell');
  assert.equal(slotCount({ ...owned, z: 1 }), 16, 'owned farm raised: 2x2 a cell');
  assert.equal(plotTypeOf(basicById('home').variant), null);
  for (const [id, type] of [['farm', 'planter'], ['plot', 'farmplot'], ['hydro', 'hydro']]) assert.equal(basicById(id).bricks, PLOT_TYPES[type].bricks, id);
});

test('a farm plot goes only on the plinth; a planter may sit on a roof', () => {
  const build = arcBuild();
  placeAt(build, 'block', 0, 0);
  const raised = build.ghostCell(basicById('plot').variant, 0, 0, 0);
  assert.ok(!raised.ok || raised.instance.z === 0, 'never raised');
  const onRoof = placeAt(build, 'farm', 0, 0);
  assert.equal(onRoof.z, 1, 'planter on the block top');
  const ground = placeAt(build, 'plot', 2, 0);
  assert.equal(ground.z, 0);
  assert.equal(heightOf(onRoof), 'low');
  assert.equal(heightOf(ground), 'ground');
});

test('Arcology demand: plots ask their type water, the tray power too; elsewhere unchanged', () => {
  const build = arcBuild();
  const planter = placeAt(build, 'farm', 0, 0);
  const plot = placeAt(build, 'plot', 2, 0);
  const tray = placeAt(build, 'hydro', 4, 0);
  const ruled = withArcologyRules(build.modules.map((instance) => ({ ...instance })));
  const demand = (instance) => rolesOf(ruled.find((entry) => entry.id === instance.id), new Set()).find((role) => role.kind === 'consumer').demand;
  assert.equal(demand(planter), PLOT_TYPES.planter.water);
  assert.equal(demand(plot), PLOT_TYPES.farmplot.water);
  assert.equal(demand(tray), PLOT_TYPES.hydro.water);
  assert.equal(powerRole(ruled.find((entry) => entry.id === tray.id)).demand, PLOT_TYPES.hydro.power);
  assert.equal(powerRole(ruled.find((entry) => entry.id === plot.id)), null);
  const plain = rolesOf({ ...plot }, new Set()).find((role) => role.kind === 'consumer').demand;
  assert.equal(plain, 0.5, 'outside the Arcology a farm keeps its old demand');
});

test('the farm plot has water ports, the tray water and power', () => {
  const types = (id) => variantMounts(basicById(id).variant).map((port) => port.type).sort();
  assert.ok(types('plot').includes('water-in'));
  assert.ok(types('hydro').includes('water-in') && types('hydro').includes('power'));
});

test('slots keep their index order when a plot turns, and sit inside its cell', () => {
  const base = { ...basicById('plot').variant, x: 3, y: -2, z: 0, look: 12345 };
  for (const rot of [0, 1, 2, 3]) {
    const slots = slotLayout({ ...base, rot });
    assert.equal(slots.length, 9);
    for (const slot of slots) assert.deepEqual(slot.cell, [3, -2]);
    const middle = slots[4];
    assert.ok(Math.abs(middle.x - 3.5 * CELL_MM) < 1e-6 && Math.abs(middle.y - -1.5 * CELL_MM) < 1e-6, 'centre slot in the middle');
  }
  const turned = slotLayout({ ...base, rot: 1 });
  const flat = slotLayout({ ...base, rot: 0 });
  assert.notDeepEqual([turned[0].x, turned[0].y], [flat[0].x, flat[0].y], 'slot 0 turns with the plot');
});

test('plot beds vary by look and build as closed solids', async () => {
  const looks = [1, 2, 3, 4, 5, 6].map((seed) => plotLook('planter', seed));
  assert.ok(new Set(looks.map((look) => look.half.toFixed(2))).size > 3, 'box proportions vary');
  assert.ok(new Set(looks.map((look) => look.tone)).size > 1, 'wood tones vary');
  const solids = await getSolids();
  for (const id of ['farm', 'plot', 'hydro']) {
    for (const lk of [undefined, 7, 9001]) {
      const variant = { ...basicById(id).variant, ...(lk === undefined ? {} : { lk }) };
      assert.ok(buildRecipe(variant, 0.2).ops.length > 0);
      const built = solids.buildVariant(variant, { render: false, edges: false });
      const stats = meshStats(built.solid);
      assert.ok(stats.volume > 0 && stats.max[0] - stats.min[0] <= CELL_MM, `${id} ${lk}`);
    }
  }
});

test('plans keep plot ids, slots and pauses; broken or shared ids are refused', async () => {
  const { cleanPlan } = await import('../js/core/arcology.js');
  const key = basicById('plot').key;
  const piece = { key, cell: [2, 0, 0], rot: 0, pid: 3, plot: [{ c: 'rice', t: 5, d: 0 }, null, { c: 'bean', t: 9, q: 1 }], pa: 40 };
  const plan = cleanPlan({ pieces: [piece], residents: {} });
  assert.deepEqual(plan.pieces[0].plot, [{ c: 'rice', t: 5 }, null, { c: 'bean', t: 9, q: 1 }]);
  assert.equal(plan.pieces[0].pid, 3);
  assert.equal(plan.pieces[0].pa, 40);
  assert.ok(cleanPlan({ pieces: [{ key, cell: [0, 0, 0], rot: 0 }], residents: {} }), 'older plans without plots load');
  assert.equal(cleanPlan({ pieces: [piece, { ...piece, cell: [3, 0, 0] }], residents: {} }), null, 'shared plot id');
  assert.equal(cleanPlan({ pieces: [{ ...piece, plot: [{ c: 'Rice!' }] }], residents: {} }), null, 'bad crop id');
  assert.equal(cleanPlan({ pieces: [{ ...piece, plot: [{ c: 'rice', t: -1 }] }], residents: {} }), null, 'bad time');
});

test('supply readout: plot demand is counted apart from the buildings, relays left out', async () => {
  const { supplyTotals } = await import('../js/core/services.js');
  const services = { water: { consumers: { 1: { demand: 2, received: 2 }, 2: { demand: 1, received: 0 }, 3: { demand: 0.5, received: 0.5 }, 4: { demand: 9, relay: true } }, sources: { 9: { supply: 4 } } }, power: { consumers: {}, sources: {} } };
  const totals = supplyTotals(services, (id) => id === 2 || id === 3);
  assert.deepEqual(totals.water, { needed: 3.5, received: 2.5, supply: 4, plots: 1.5 });
  assert.equal(supplyTotals(services).water.plots, 0);
});
