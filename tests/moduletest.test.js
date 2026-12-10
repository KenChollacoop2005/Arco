import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DELIVERY_FAMILIES, RESIDENT_RARITIES, MODULE_TEST_HASH, MODULE_TEST_SUPPLY, ARCOLOGY_CORE_SUPPLY, ARCOLOGY_BASIC, PLOT_TYPES } from '../js/config.js';
import { testPieces, sandboxFamilies, emptyTestPlan, testArcology, cutOffApi, memoryStore, testStream } from '../js/ui/moduletest.js';
import { setPlinth, cellInPlinth } from '../js/core/grid.js';
import { streamFrom, onStream } from '../js/core/stream.js';
import { ownedGroups, cleanPlan, coreCellOf, coreInstance, basicPieces, arcologyPlinth } from '../js/core/arcology.js';
import { needsPorts } from '../js/core/portmigrate.js';
import { CROP_IDS, knownCrops } from '../js/core/crops.js';
import { FAMILIES } from '../js/core/catalog.js';
import { rolesOf } from '../js/core/water.js';
import { powerRole } from '../js/core/power.js';
import { computeEffects } from '../js/core/perkeffects.js';
import { attachFx } from '../js/core/fx.js';
import { createFarm } from '../js/ui/farm.js';
import { growthOf } from '../js/core/crops.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

// Ken, Run G1G: one of every module type, grouped, nothing locked
test('the palette has every Delivery family at each rarity and every Sandbox family, each its own card', () => {
  const groups = ownedGroups(testPieces());
  for (const family of DELIVERY_FAMILIES) {
    const tiers = groups.filter((group) => group.plain.family === family).map((group) => group.rarity).sort();
    assert.deepEqual(tiers, [...RESIDENT_RARITIES].sort(), family);
  }
  for (const family of sandboxFamilies()) assert.ok(groups.some((group) => group.plain.family === family), family);
  assert.equal(groups.length, DELIVERY_FAMILIES.length * RESIDENT_RARITIES.length + sandboxFamilies().length);
  assert.ok(sandboxFamilies().length > 0);
  for (const family of Object.keys(FAMILIES)) if (!FAMILIES[family].disabled) assert.ok(groups.some((group) => group.plain.family === family), family);
});

test('every basic, decor, plot and supply piece is in the Arcology tray the page uses', () => {
  const ids = basicPieces().map((entry) => entry.id);
  assert.deepEqual(ids, ARCOLOGY_BASIC.map((entry) => entry.id));
  for (const type of Object.keys(PLOT_TYPES)) assert.ok(ARCOLOGY_BASIC.some((entry) => entry.plot === type), type);
});

test('the test plinth is empty but for the Core, knows every crop and needs no migration', () => {
  const data = testArcology(1000);
  const plan = cleanPlan(data.arcology.draft);
  assert.ok(plan);
  assert.equal(plan.pieces.length, 0);
  assert.ok(coreCellOf(plan));
  assert.equal(needsPorts(plan), false);
  assert.deepEqual(new Set(knownCrops(data.crops.found.map((entry) => entry.crop))), new Set(CROP_IDS));
  assert.equal(data.residents.length, 0);
  assert.deepEqual(emptyTestPlan().pieces, []);
});

test('nothing on the page reaches the server, and its store leaves saved items alone', async () => {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (...args) => {
    calls.push(args);
    throw new Error('fetch');
  };
  try {
    const api = { user: () => null, onChange() {}, onRecoveryTicket() {}, readSync: async () => ({ ok: true }), writeSync: async () => ({ ok: true }), saveArcologyDraft: async () => ({ ok: true }), fileArcology: async () => ({ ok: true }), claimCrop: async () => ({ ok: true }) };
    cutOffApi(api);
    for (const name of ['readSync', 'writeSync', 'fileArcology', 'claimCrop']) assert.equal((await api[name]()).ok, false, name);
    assert.equal((await api.saveArcologyDraft({})).ok, true);
    assert.equal((await api.arcology()).data.pieces.length, testPieces().length);
    assert.ok(api.user());
    assert.equal(calls.length, 0);
  } finally {
    globalThis.fetch = realFetch;
  }
  const store = memoryStore();
  store.setItem('arco.collection', 'x');
  assert.equal(store.getItem('arco.collection'), 'x');
  assert.equal(memoryStore().getItem('arco.collection'), null);
  const page = read('../js/ui/moduletest.js');
  assert.doesNotMatch(page, /fetch\(|localStorage/);
  assert.match(read('../js/arco.js'), /const deviceStore = moduleTestRoute \? pageStore/);
  assert.match(read('../js/arco.js'), /if \(pageStore\) Object\.defineProperty\(window, 'localStorage'/);
  assert.match(read('../js/arco.js'), /if \(moduleTestRoute\) cutOffApi\(api\);/);
});

test('the page is linked from nowhere', () => {
  const linked = [read('../index.html'), ...readdirSync(new URL('../js/ui/', import.meta.url)).map((file) => read(`../js/ui/${file}`))];
  assert.ok(linked.every((text) => !text.includes(MODULE_TEST_HASH)));
});

test('unlimited supply lifts the Core and sources only when asked', () => {
  const core = coreInstance();
  const plain = attachFx([{ ...core }], computeEffects({ modules: [core], arcology: true }))[0];
  const lifted = attachFx([{ ...core }], computeEffects({ modules: [core], arcology: true, unlimited: true }))[0];
  assert.equal(rolesOf(plain)[0].supply, ARCOLOGY_CORE_SUPPLY.water);
  assert.equal(rolesOf(lifted)[0].supply, MODULE_TEST_SUPPLY);
  assert.equal(powerRole(plain).supply, ARCOLOGY_CORE_SUPPLY.power);
  assert.equal(powerRole(lifted).supply, MODULE_TEST_SUPPLY);
});

test('grow instantly plants grown crops, and ripens ones already planted', () => {
  let instant = false;
  const farm = createFarm({ instant: () => instant });
  const plot = { id: 1000, pid: 1, family: 'farm', fp: '1x1', h: 1, seed: 4114, x: 0, y: 0, z: 0, rot: 0, mask: 15 };
  farm.load([plot], []);
  assert.equal(farm.plant(plot, 0, 'wheat'), '');
  assert.ok(growthOf(farm.slotAt(1, 0), farm.now()) < 1);
  farm.ripen();
  assert.equal(growthOf(farm.slotAt(1, 0), farm.now()), 1);
  instant = true;
  assert.equal(farm.plant(plot, 1, 'bean'), '');
  assert.equal(growthOf(farm.slotAt(1, 1), farm.now()), 1);
});

test('the test page always has the same stream, on the wide plinth, reaching the rim', () => {
  const first = testStream();
  assert.deepEqual(testStream(), first);
  const stream = streamFrom(first);
  assert.ok(stream.cells.length >= 6);
  setPlinth(arcologyPlinth());
  try {
    for (const [cellX, cellY] of stream.cells) assert.ok(cellInPlinth(cellX, cellY), `stream cell ${cellX},${cellY} on the plinth`);
    // Downstream of the last cell is off the plinth, so the water falls off the rim
    const [lastX, lastY] = stream.cells[stream.cells.length - 1];
    assert.equal(cellInPlinth(lastX, lastY + stream.flow), false);
  } finally {
    setPlinth(null);
  }
  // Clear of the Core, one cell at a time along the column
  assert.equal(onStream(stream, 0, 0), false);
  stream.cells.forEach(([cellX, cellY], index) => assert.deepEqual([cellX, cellY], [stream.line, stream.cells[0][1] - index]));
  assert.equal(stream.path.length, stream.cells.length);
});
