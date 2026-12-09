import test from 'node:test';
import assert from 'node:assert/strict';
import { PLOT_TYPES, PIECE_ID_BASE, CELL_MM, ARCOLOGY_TRAY_ORDER } from '../js/config.js';
import { basicById, basicPieces, coreInstance, withArcologyRules } from '../js/core/arcology.js';
import { createBuild } from '../js/core/build.js';
import { plotTypeOf, slotCount, plotLook, plotJoins, withJoins, slotLayout } from '../js/core/plots.js';
import { conditionsHold, plotFacts } from '../js/core/breeding.js';
import { cropById } from '../js/core/crops.js';
import { rolesOf } from '../js/core/water.js';
import { powerRole } from '../js/core/power.js';
import { variantMounts } from '../js/core/mounts.js';
import { withLooks } from '../js/core/basiclooks.js';
import { makeRng } from '../js/core/rng.js';
import { gardenCheck } from '../server/src/farming.js';
import { createFarm } from '../js/ui/farm.js';
import { getSolids } from './helpers.js';

const KINDS = 4; // Scrappy vessels: crate, paddling pool, bathtub, barrel
const LOOK_TRIES = 200; // look seeds tried to meet every vessel
const found = (count) => Array.from({ length: count }, (unused, index) => ({ crop: `crop${index}`, found_at: 1, tries: 1, last_try: '' }));
const planWith = (id) => ({ core: [-4, -4], residents: {}, pieces: [{ key: basicById(id).key, cell: [2, 2, 0], rot: 0 }] });

const arcBuild = () => {
  const core = coreInstance([-4, -4]);
  const build = createBuild([core], { cap: Infinity });
  build.setRules({ locked: new Set([core.id]), keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true, arcology: true });
  return build;
};
const placeAt = (build, id, cellX, cellY) => {
  const ghost = build.ghostCell(basicById(id).variant, cellX, cellY, 0);
  return ghost.ok && build.place(ghost.instance).ok ? build.modules.at(-1) : null;
};

test('two hydroponic tiers: the Scrappy one is 4 slots for 3 Bricks, 0.5 water and 0.5 power; the full one 9 slots for 6 Bricks, 1 and 1 (drafts)', () => {
  assert.deepEqual([basicById('hydro').bricks, PLOT_TYPES.hydro.water, PLOT_TYPES.hydro.power], [3, 0.5, 0.5]);
  assert.deepEqual([basicById('hydrofull').bricks, PLOT_TYPES.hydrofull.water, PLOT_TYPES.hydrofull.power], [6, 1, 1]);
  assert.equal(slotCount({ ...basicById('hydro').variant, z: 1 }), 4);
  assert.equal(slotCount({ ...basicById('hydrofull').variant, z: 1 }), 9);
  assert.ok(PLOT_TYPES.hydro.wet && PLOT_TYPES.hydrofull.wet, 'both are wet');
  assert.equal(ARCOLOGY_TRAY_ORDER.indexOf('hydrofull'), ARCOLOGY_TRAY_ORDER.indexOf('hydro') + 1, 'Scrappy, then full, in the Basic tab');
});

test('both tiers wait for their discoveries: 5 for the Scrappy hydroponic, 15 for the Hydroponic', () => {
  assert.deepEqual(gardenCheck(planWith('hydro'), found(4)), ['plot-locked']);
  assert.deepEqual(gardenCheck(planWith('hydro'), found(5)), []);
  assert.deepEqual(gardenCheck(planWith('hydrofull'), found(14)), ['plot-locked']);
  assert.deepEqual(gardenCheck(planWith('hydrofull'), found(15)), []);
});

test('saved hydroponic planters are the Scrappy hydroponic: same key, same 4 slots', () => {
  const old = basicPieces().find((entry) => entry.key === 'farm:1x1:1:4115:15:1');
  assert.ok(old, 'the old key still names a basic piece');
  assert.equal(old.id, 'hydro');
  assert.equal(plotTypeOf(old.variant), 'hydro');
  assert.equal(slotCount({ ...old.variant, z: 0 }), 4);
});

test('the Hydroponic goes anywhere a planter can: on the plinth and on a roof, and draws its water and power', () => {
  const build = arcBuild();
  const ground = placeAt(build, 'hydrofull', 0, 0);
  assert.ok(ground && ground.z === 0, 'on the plinth');
  placeAt(build, 'block', 2, 0);
  const roof = placeAt(build, 'hydrofull', 2, 0);
  assert.ok(roof && roof.z === 1, 'on a roof');
  const scrappy = placeAt(build, 'hydro', 4, 0);
  const ruled = withArcologyRules(build.modules.map((instance) => ({ ...instance })));
  const of = (instance) => ruled.find((entry) => entry.id === instance.id);
  const water = (instance) => rolesOf(of(instance), new Set()).find((role) => role.kind === 'consumer').demand;
  assert.equal(water(ground), PLOT_TYPES.hydrofull.water);
  assert.equal(powerRole(of(ground)).demand, PLOT_TYPES.hydrofull.power);
  assert.equal(water(scrappy), PLOT_TYPES.hydro.water);
  assert.equal(powerRole(of(scrappy)).demand, PLOT_TYPES.hydro.power);
  const types = variantMounts(basicById('hydrofull').variant).map((port) => port.type);
  assert.ok(types.includes('water-in') && types.includes('power'), 'it takes lines at the tap post');
});

test('wet crops grow in either tier and never in a planter; recipes asking for a hydroponic accept both', () => {
  const farm = createFarm();
  farm.setCrops({ found: [{ crop: 'lettuce' }, { crop: 'watercress' }], tries: {} });
  const piece = (id, x, pid) => ({ ...basicById(id).variant, id: PIECE_ID_BASE + pid, x, y: 0, z: 0, rot: 0, pid });
  for (const [pid, id, expected] of [[1, 'hydro', ''], [2, 'hydrofull', ''], [3, 'farm', 'wet']]) assert.equal(farm.plant(piece(id, pid, pid), 0, 'watercress'), expected, id);
  const recipe = cropById('watercress').recipe;
  for (const id of ['hydro', 'hydrofull']) assert.ok(conditionsHold(recipe, plotFacts([piece(id, 0, 1)])[0]), id);
  assert.ok(!conditionsHold(recipe, plotFacts([piece('farm', 0, 1)])[0]), 'not a planter');
});

test('full hydroponics join each other; the Scrappy one never joins, even beside a full one', () => {
  const piece = (id, x, n) => ({ ...basicById(id).variant, id: PIECE_ID_BASE + n, x, y: 0, z: 0, rot: 0 });
  const joins = plotJoins([piece('hydrofull', 0, 1), piece('hydrofull', 1, 2), piece('hydro', 2, 3), piece('hydro', 3, 4)]);
  assert.equal(joins.get(PIECE_ID_BASE + 1), 1);
  assert.equal(joins.get(PIECE_ID_BASE + 2), 4, 'only the full one to its west');
  assert.equal(joins.has(PIECE_ID_BASE + 3), false);
  assert.equal(joins.has(PIECE_ID_BASE + 4), false);
});

test('every Scrappy vessel and a joined full tray build as solids, inside their cell, with water', async () => {
  const solids = await getSolids();
  const variant = basicById('hydro').variant;
  const seen = new Map();
  for (let seed = 1; seed < LOOK_TRIES && seen.size < KINDS; seed++) {
    const kind = makeRng(plotLook('hydro', seed).wearSeed).int(0, KINDS - 1);
    if (!seen.has(kind)) seen.set(kind, seed);
  }
  assert.equal(seen.size, KINDS, 'every vessel shows up among the look seeds');
  const full = withJoins(withLooks([{ ...basicById('hydrofull').variant, id: 1, x: 0, y: 0, z: 0, rot: 0 }, { ...basicById('hydrofull').variant, id: 2, x: 1, y: 0, z: 0, rot: 0 }]));
  for (const shown of [...[...seen.values()].map((seed) => ({ ...variant, lk: seed })), ...full]) {
    const built = solids.buildVariant(shown);
    const positions = built.render.positions;
    assert.ok(positions.length > 0);
    for (let index = 0; index < positions.length; index += 3) {
      assert.ok(positions[index] >= 0 && positions[index] <= CELL_MM && positions[index + 1] >= 0 && positions[index + 1] <= CELL_MM, `inside the cell (lk ${shown.lk})`);
    }
  }
  const slots = slotLayout({ ...basicById('hydrofull').variant, x: 0, y: 0, z: 0, rot: 0, lk: 5 });
  assert.equal(slots.length, 9);
});
