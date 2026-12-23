import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECE_ID_BASE, SIGNATURE_POOLS, MODULE_FUNCTIONS, CELL_MM } from '../js/config.js';
import { rollFunction, signaturePool, functionValue } from '../js/core/modfunctions.js';
import { normalizeVariant } from '../js/core/catalog.js';
import { computeEffects } from '../js/core/perkeffects.js';
import { attachFx } from '../js/core/fx.js';
import { rolesOf } from '../js/core/water.js';
import { powerRole } from '../js/core/power.js';
import { ownedGroups, basicById } from '../js/core/arcology.js';
import { plotTypeOf, isPlot, slotCount, slotLayout, recipeTypeOf, PLANTER_BOX } from '../js/core/plots.js';
import { plotFacts } from '../js/core/breeding.js';
import { buildRecipe } from '../js/core/recipes.js';
import { createFarm } from '../js/ui/farm.js';
import { functionEffect } from '../js/ui/functiontext.js';
import { FUNCTION_SYMBOLS } from '../js/ui/fnsymbols.js';
import { COPY } from '../js/ui/copy.js';

const NEW_TRAITS = ['teagarden', 'seedexchange', 'planterlip', 'twinrotor']; // Run M3 traits
const FIRST_NEW_ID = 15; // live owned pieces end at 14
const IDS = Array.from({ length: 3000 }, (unused, index) => index + 1); // owned piece ids to roll
// Live owned pieces (read Dec 23, 2026): row, function, plan key, trait on the variant
const LIVE = [
  [{ id: 1, family: 'laundromat', fp: '1x1', rarity: 'common', seed: 1102446681 }, 'greywater', 'laundromat:1x1:1:1102446681:0:0', 'greywater'],
  [{ id: 2, family: 'floodlight', fp: '1x1', rarity: 'common', seed: 42696614 }, null, 'floodlight:1x1:1:42696614:15:1', null],
  [{ id: 3, family: 'smokestack', fp: '1x1', rarity: 'common', seed: 1621060305 }, 'billboard', 'smokestack:1x1:2:1621060305:15:1', null],
  [{ id: 4, family: 'ramp', fp: '1x2', rarity: 'landmark', seed: 25757520 }, 'prefab', 'ramp:1x2:1:25757520:15:1', null],
  [{ id: 5, family: 'canteen', fp: '2x2', rarity: 'rare', seed: 1624558882 }, 'community', 'canteen:2x2:1:1624558882:0:0', null],
  [{ id: 6, family: 'spring', fp: '1x1', rarity: 'common', seed: 1237398577 }, null, 'spring:1x1:1:1237398577:15:1', null],
  [{ id: 7, family: 'plant', fp: '1x2', rarity: 'common', seed: 1505809764 }, null, 'plant:1x2:1:1505809764:15:1', null],
  [{ id: 8, family: 'vent', fp: '1x1', rarity: 'common', seed: 736779068 }, 'landmarkview', 'vent:1x1:1:736779068:15:1', null],
  [{ id: 9, family: 'plant', fp: '2x2', rarity: 'common', seed: 1069772023 }, null, 'plant:2x2:1:1069772023:15:1', null],
  [{ id: 10, family: 'laundromat', fp: '1x1', rarity: 'common', seed: 1517980767 }, null, 'laundromat:1x1:1:1517980767:0:0', null],
  [{ id: 11, family: 'lookout', fp: '1x1', rarity: 'rare', seed: 2088150180 }, 'service', 'lookout:1x1:1:2088150180:0:1', null],
  [{ id: 12, family: 'clinic', fp: '1x1', rarity: 'common', seed: 1461840610 }, 'nightclinic', 'clinic:1x1:1:1461840610:0:0', 'nightclinic'],
  [{ id: 13, family: 'podium', fp: 'L3', rarity: 'common', seed: 1187222854 }, null, 'podium:L3:1:1187222854:0:0', null],
  [{ id: 14, family: 'floodlight', fp: '1x1', rarity: 'common', seed: 550648613 }, null, 'floodlight:1x1:1:550648613:15:1', null],
];
let nextId = PIECE_ID_BASE; // fresh module ids per test piece
const at = (family, x, y, z = 0, extra = {}) => ({ ...normalizeVariant({ family, fp: '1x1', h: 1, seed: 3, ...(extra.fp ? { fp: extra.fp } : {}) }), id: nextId++, x, y, z, rot: 0, ...extra });
function effectsOf(modules, fns, residents = []) {
  const info = (id) => (fns[id] ? { owned: true, rarity: fns[id][1], fn: fns[id][0], extra: [], mod: null, special: null } : { owned: false });
  return computeEffects({ modules, residents: residents.map((resident) => ({ key: resident.key, home: resident.at.id, rarity: 'common', perks: null, wants: [], hates: [] })), info, arcology: true });
}

test('every live owned piece keeps its trait, key and plain result', () => {
  for (const [row, fn, key, trait] of LIVE) {
    const [group] = ownedGroups([row]);
    assert.equal(group.fn, fn, `#${row.id} function`);
    assert.equal(group.key, key, `#${row.id} key`);
    assert.equal(group.variant.tr || null, trait, `#${row.id} trait`);
    assert.ok(!isPlot(group.variant) && slotCount(group.variant) === 0, `#${row.id} holds no seed slots`);
  }
});

test('the new traits roll only on pieces from id 15, from their own family pools', () => {
  for (const [family, pool] of Object.entries(SIGNATURE_POOLS)) {
    for (const rarity of ['common', 'rare', 'landmark', 'exotic']) {
      for (const id of IDS.slice(0, FIRST_NEW_ID - 1)) assert.ok(!NEW_TRAITS.includes(rollFunction({ family, rarity, id })), `${family} #${id}`);
    }
    assert.deepEqual(signaturePool(family, FIRST_NEW_ID - 1), signaturePool(family), `${family}: old pieces keep the old pool`);
    for (const fn of pool.filter((trait) => NEW_TRAITS.includes(trait))) {
      assert.ok(IDS.slice(FIRST_NEW_ID).some((id) => rollFunction({ family, rarity: 'exotic', id }) === fn), `${fn} rolls`);
    }
  }
  assert.deepEqual(['teahouse', 'plant', 'raincatcher', 'turbine'].map((family) => SIGNATURE_POOLS[family].filter((fn) => NEW_TRAITS.includes(fn))), [['teagarden'], ['seedexchange'], ['planterlip'], ['twinrotor']]);
  for (const fn of ['greenhouse', 'selfwatering', 'silent']) assert.ok(MODULE_FUNCTIONS[fn].skip, `${fn} stays skipped`);
});

test('a built-in planter box holds 1 seed slot inside the piece, read as a planter', () => {
  const tea = at('teahouse', 2, 2, 0, { fp: '2x2', tr: 'teagarden', pid: 7 });
  const lip = at('raincatcher', 5, 5, 1, { tr: 'planterlip', pid: 8 });
  for (const instance of [tea, lip]) {
    assert.equal(plotTypeOf(instance), PLANTER_BOX);
    assert.equal(slotCount(instance), 1);
    const [slot] = slotLayout(instance);
    assert.deepEqual(slot.cell, [instance.x, instance.y], 'the slot sits in the first cell');
    assert.ok(slot.x > instance.x * CELL_MM && slot.x < (instance.x + 1) * CELL_MM && slot.z > 0);
  }
  assert.equal(recipeTypeOf(PLANTER_BOX), 'planter');
  const facts = plotFacts([tea, lip]);
  assert.deepEqual(facts.map((fact) => [fact.pid, fact.type, fact.units.length]), [[7, PLANTER_BOX, 1], [8, PLANTER_BOX, 1]]);
  assert.ok(!isPlot(at('teahouse', 0, 0, 0, { fp: '2x2' })), 'a plain teahouse holds none');
});

test('planter box slots plant, grow, harvest and pause like a plot; the Planter lip is always watered', () => {
  const tea = at('teahouse', 0, 0, 0, { fp: '2x2', tr: 'teagarden' });
  const lip = at('raincatcher', 4, 0, 0, { tr: 'planterlip' });
  const modules = [tea, lip];
  const farm = createFarm();
  farm.load(modules, []);
  assert.ok(tea.pid !== undefined && lip.pid !== undefined, 'both get a plot id');
  assert.equal(farm.plant(tea, 0, 'wheat'), '');
  assert.equal(farm.plant(tea, 1, 'wheat'), 'none', 'only 1 slot');
  assert.equal(farm.plant(lip, 0, 'mint'), '');
  // A teahouse short of water pauses its box; the rain catcher is no water consumer, so it keeps growing
  const dry = { services: { water: { consumers: { [tea.id]: { status: 'none' } } } } };
  assert.ok(farm.tick(modules, dry));
  assert.notEqual(farm.gardenOf(tea).pa, null);
  assert.equal(farm.gardenOf(lip).pa, null);
  assert.ok(farm.clear(tea, 0));
  assert.equal(farm.slotAt(tea.pid, 0), null);
});

test('the planter box is drawn on the model and never in the print or the key', () => {
  const plain = { ...normalizeVariant({ family: 'teahouse', fp: '2x2', h: 1, seed: 9 }) };
  const boxed = { ...plain, tr: 'teagarden' };
  assert.ok(buildRecipe(boxed, 0.1, { dress: true, forms: true }).ops.length > buildRecipe(plain, 0.1, { dress: true, forms: true }).ops.length);
  assert.deepEqual(buildRecipe(boxed, 0.1, {}).ops, buildRecipe(plain, 0.1, {}).ops);
  const catcher = { ...normalizeVariant({ family: 'raincatcher', fp: '1x1', h: 1, seed: 9 }) };
  assert.ok(buildRecipe({ ...catcher, tr: 'planterlip' }, 0.1, { dress: true }).ops.length > buildRecipe(catcher, 0.1, { dress: true }).ops.length);
});

test('Seed exchange: planters and plots within 2 cells cost 1 Brick less, the box on a teahouse is not a plot to buy', () => {
  const plant = at('plant', 0, 0);
  const planter = { ...basicById('farm').variant, id: nextId++, x: 2, y: 0, z: 1, rot: 0 };
  const farmplot = { ...basicById('plot').variant, id: nextId++, x: 0, y: 3, z: 0, rot: 0 };
  const tea = at('teahouse', 1, 1, 0, { tr: 'teagarden' });
  const effects = effectsOf([plant, planter, farmplot, tea], { [plant.id]: ['seedexchange', 'common'] });
  assert.equal(effects.bricks.cut[planter.id], 1);
  assert.equal(effects.bricks.cut[farmplot.id], undefined, '3 cells away');
  assert.equal(effects.bricks.cut[tea.id], undefined);
  assert.deepEqual(['common', 'rare', 'landmark', 'exotic'].map((rarity) => functionValue('seedexchange', 'cut', rarity)), [1, 2, 2, 3]);
});

test('Planter lip gives 0.25 less water; Twin rotor makes 30% more power and residents within 1 cell hate it', () => {
  const catcher = at('raincatcher', 0, 0);
  const plain = rolesOf(attachFx([{ ...catcher }], effectsOf([catcher], { [catcher.id]: [null, 'common'] }))[0], null);
  const lip = rolesOf(attachFx([{ ...catcher }], effectsOf([catcher], { [catcher.id]: ['planterlip', 'common'] }))[0], null);
  assert.equal(plain[0].supply - lip[0].supply, 0.25);
  const turbine = at('turbine', 0, 0);
  const near = { key: 'r1', at: at('housing', 1, 0) };
  const far = { key: 'r2', at: at('housing', 2, 0) };
  const effects = effectsOf([turbine, near.at, far.at], { [turbine.id]: ['twinrotor', 'common'] }, [near, far]);
  assert.equal(effects.fx[turbine.id].boost, 0.3);
  const [rotor] = attachFx([{ ...turbine }], effects);
  const [still] = attachFx([{ ...turbine }], effectsOf([turbine], {}));
  assert.ok(powerRole(rotor).supply > powerRole(still).supply);
  const hates = (key) => (effects.residents[key] || { hates: [] }).hates.map((hate) => hate.perk);
  assert.deepEqual(hates('r1'), ['twinrotor']);
  assert.deepEqual(hates('r2'), []);
});

test('each new trait has a name, a line with its numbers and its own symbol', () => {
  for (const fn of NEW_TRAITS) {
    assert.ok(COPY.moduleFunctionNames[fn], `${fn} name`);
    const line = functionEffect(fn, 'common');
    assert.ok(line && !line.includes('{'), `${fn} line: ${line}`);
    assert.ok(/\d/.test(line), `${fn} line has a number`);
    assert.ok(FUNCTION_SYMBOLS[fn], `${fn} symbol`);
  }
  assert.equal(functionEffect('twinrotor', 'common'), 'Makes 30% more power. Residents within 1 cell hate the noise.');
  assert.ok(COPY.perkTraits['hate:twinrotor']);
});
