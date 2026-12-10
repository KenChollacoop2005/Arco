import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECE_ID_BASE, CROP_PITY_TRIES } from '../js/config.js';
import { basicById, coreInstance } from '../js/core/arcology.js';
import { createBuild } from '../js/core/build.js';
import { heightOf } from '../js/core/plots.js';
import { plotFacts, neighboursOf, matchAt, lightOf, trySucceeds, tryKey } from '../js/core/breeding.js';
import { worldFromModules } from '../js/core/grid.js';
import { claimOutcome, gardenCheck, cropsView, lockSeedlings } from '../server/src/farming.js';
import { createFarm } from '../js/ui/farm.js';

const DAY = 86400000;
const NOW = 1_800_000_000_000;
const CORE = [-4, -4];
const arcBuild = () => {
  const core = coreInstance(CORE);
  const build = createBuild([core], { cap: Infinity });
  build.setRules({ locked: new Set([core.id]), keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true, arcology: true });
  return build;
};
const placeAt = (build, id, cellX, cellY, level = 0) => {
  const ghost = build.ghostCell(basicById(id).variant, cellX, cellY, 0, level ? { level } : {});
  assert.ok(ghost.ok && build.place(ghost.instance).ok, `${id} placed at ${cellX},${cellY},${level}`);
  return build.modules.at(-1);
};
// A garden of plots: slots by pid, the plan the server would hold
function gardenOf(build) {
  const plots = build.modules.filter((instance) => basicById('plot').key === instance.key || instance.pid !== undefined);
  const gardens = new Map();
  for (const instance of plots) gardens.set(instance.pid, Array(9).fill(null));
  const slotAt = (pid, index) => (gardens.get(pid) || [])[index] || null;
  const plan = () => ({
    core: CORE,
    residents: {},
    pieces: build.modules.filter((instance) => instance.id >= PIECE_ID_BASE).map((instance) => ({ key: basicById(instance.pid !== undefined ? 'plot' : 'slab').key, cell: [instance.x, instance.y, instance.z], rot: instance.rot, ...(instance.pid !== undefined ? { pid: instance.pid, plot: gardens.get(instance.pid) } : {}) })),
  });
  return { gardens, slotAt, plan };
}
// A plot at 2,2 roofed by a bridge on two-block piers, open at its other sides
const roofOver = (build) => {
  for (const cellX of [1, 3, 1, 3]) placeAt(build, 'block', cellX, 2);
  placeAt(build, 'bridge1', 1, 2, 2);
};
const grown = (crop) => ({ c: crop, t: NOW - 10 * DAY });
const always = () => true;

function twoPlots() {
  const build = arcBuild();
  const left = placeAt(build, 'plot', 2, 2);
  const right = placeAt(build, 'plot', 3, 2);
  left.pid = 1;
  right.pid = 2;
  return { build, left, right };
}

test('neighbours: 8 around a middle slot, and they reach across touching plots at the same height', () => {
  const { build, left, right } = twoPlots();
  const facts = plotFacts(build.modules);
  const plot = facts.find((entry) => entry.pid === left.pid);
  const middle = neighboursOf(facts, plot, 4);
  assert.equal(middle.length, 8);
  assert.ok(middle.every((spot) => spot.pid === left.pid));
  const edge = plot.units.reduce((best, spot, index) => (spot.u > plot.units[best].u || (spot.u === plot.units[best].u && Math.abs(spot.v - plot.units[4].v) < Math.abs(plot.units[best].v - plot.units[4].v)) ? index : best), 0);
  const across = neighboursOf(facts, plot, edge);
  assert.equal(across.length, 8);
  assert.equal(across.filter((spot) => spot.pid === right.pid).length, 3);
});

test('a recipe matches only its exact grown neighbours; unripe or "?" plants do not count', () => {
  const { build, left } = twoPlots();
  const { gardens, slotAt } = gardenOf(build);
  const facts = plotFacts(build.modules);
  const plot = facts.find((entry) => entry.pid === left.pid);
  const around = neighboursOf(facts, plot, 4).filter((spot) => spot.pid === left.pid);
  const plant = (spot, slot) => (gardens.get(spot.pid)[spot.index] = slot);
  plant(around[0], grown('wheat'));
  plant(around[1], grown('wheat'));
  const grownBy = (slot) => slot.t <= NOW - DAY;
  assert.equal(matchAt(facts, plot, 4, slotAt, grownBy).crop, 'barley');
  plant(around[2], grown('wheat'));
  assert.equal(matchAt(facts, plot, 4, slotAt, grownBy).crop, 'rye');
  plant(around[2], { c: 'wheat', t: NOW });
  assert.equal(matchAt(facts, plot, 4, slotAt, grownBy).crop, 'barley', 'an unripe plant does not count');
  plant(around[3], { c: 'mint', t: NOW - 10 * DAY, q: 1 });
  assert.equal(matchAt(facts, plot, 4, slotAt, grownBy).crop, 'barley', 'a "?" seedling does not count');
  plant(around[3], grown('mint'));
  assert.equal(matchAt(facts, plot, 4, slotAt, grownBy), null, 'wheat 2 and mint 1 is no recipe');
});

test('light: open with nothing above, shade covered and enclosed, partial covered and open at the sides', () => {
  const build = arcBuild();
  const plot = placeAt(build, 'plot', 2, 2);
  plot.pid = 1;
  assert.equal(lightOf(worldFromModules(build.modules), plot), 'open');
  roofOver(build);
  assert.equal(lightOf(worldFromModules(build.modules), plot), 'partial');
  placeAt(build, 'block', 2, 1);
  assert.equal(lightOf(worldFromModules(build.modules), plot), 'shade');
  assert.equal(heightOf(plot), 'ground');
});

test('conditions: pepper wants open light, rice a farm plot; the same neighbours fail elsewhere', () => {
  const build = arcBuild();
  const left = placeAt(build, 'plot', 2, 2);
  left.pid = 1;
  const { gardens, slotAt } = gardenOf(build);
  let facts = plotFacts(build.modules);
  let plot = facts.find((entry) => entry.pid === left.pid);
  const around = neighboursOf(facts, plot, 4).filter((spot) => spot.pid === left.pid);
  gardens.get(left.pid)[around[0].index] = grown('tomato');
  gardens.get(left.pid)[around[1].index] = grown('basil');
  assert.equal(matchAt(facts, plot, 4, slotAt, always).crop, 'pepper');
  roofOver(build);
  facts = plotFacts(build.modules);
  plot = facts.find((entry) => entry.pid === left.pid);
  assert.equal(plot.light, 'partial');
  assert.equal(matchAt(facts, plot, 4, slotAt, always), null);
  gardens.get(left.pid)[around[0].index] = grown('rye');
  gardens.get(left.pid)[around[1].index] = grown('rye');
  gardens.get(left.pid)[around[2].index] = grown('mint');
  assert.equal(matchAt(facts, plot, 4, slotAt, always).crop, 'rice');
  assert.equal(matchAt(facts, { ...plot, type: 'planter' }, 4, slotAt, always), null);
});

test('chance: tier 4 and 5 succeed about half the time, the same try always rolls the same, the third try is sure', () => {
  let wins = 0;
  for (let index = 0; index < 400; index++) {
    const key = `1.${index}:a@${index}`;
    const first = trySucceeds(77, 'saffron', key, 0);
    assert.equal(trySucceeds(77, 'saffron', key, 0), first);
    if (first) wins += 1;
    assert.equal(trySucceeds(77, 'saffron', key, CROP_PITY_TRIES - 1), true);
  }
  assert.ok(wins > 150 && wins < 250, `${wins} of 400`);
  assert.equal(trySucceeds(77, 'barley', 'x', 0), true);
});

// Server claims: two grown wheat around an empty slot that sprouted barley
function claimScene() {
  const { build, left } = twoPlots();
  const scene = gardenOf(build);
  const facts = plotFacts(build.modules);
  const plot = facts.find((entry) => entry.pid === left.pid);
  const around = neighboursOf(facts, plot, 4).filter((spot) => spot.pid === left.pid);
  scene.gardens.get(left.pid)[around[0].index] = grown('wheat');
  scene.gardens.get(left.pid)[around[1].index] = grown('wheat');
  scene.gardens.get(left.pid)[4] = { c: 'barley', t: NOW - DAY, q: 1 };
  return { ...scene, left, around };
}
const claim = (plan, rows, extra = {}) => claimOutcome({ plan, rows, pid: 1, index: 4, playerId: 77, now: NOW, ...extra });
// A save as the Worker does it: new seedlings checked once against the stored draft
const lock = (plan, { stored = null, rows = [], now = NOW } = {}) => lockSeedlings({ plan, stored, times: { 1: plan.pieces.find((piece) => piece.pid === 1).plot.map((slot) => (slot ? [slot.t, 0] : null)) }, groups: [], rows, now });

// Ken, Run G3 fixes 2: a seedling's crop is settled when it sprouts; a claim needs only its own grow time
test('sprouting: a real seedling is locked once by the server, faked ones are cleared then, and a claim needs only its grow time', () => {
  const { gardens, plan, around } = claimScene();
  const parents = around.slice(0, 2).map((spot) => ({ ...spot, slot: gardens.get(1)[spot.index] }));
  const saved = lock(plan());
  assert.deepEqual(saved.cleared, []);
  assert.equal(saved.plan.pieces.find((piece) => piece.pid === 1).plot[4].k, tryKey(1, 4, parents));
  const outcome = claim(saved.plan, []);
  assert.equal(outcome.found, true);
  assert.equal(outcome.crop, 'barley');
  assert.deepEqual(outcome.slot, { c: 'barley', t: NOW - DAY });
  assert.equal(outcome.plan.pieces.find((piece) => piece.pid === 1).plot[4].q, undefined);
  gardens.get(1)[4] = { c: 'saffron', t: NOW - DAY, q: 1 };
  const faked = lock(plan());
  assert.deepEqual(faked.cleared, [[1, 4]], 'no recipe makes saffron');
  assert.equal(faked.plan.pieces.find((piece) => piece.pid === 1).plot[4], null);
  assert.equal(faked.times[1][4], null);
  gardens.get(1)[4] = { c: 'barley', t: NOW - DAY, q: 1 };
  assert.deepEqual(lock(plan(), { now: NOW - 10 * DAY }).cleared, [[1, 4]], 'the parents were not grown when it sprouted');
  assert.deepEqual(lock(plan(), { stored: plan() }).cleared, [], 'a seedling already saved is never checked again');
  gardens.get(1)[4] = { c: 'barley', t: NOW - 60000, q: 1 };
  assert.equal(claim(plan(), []).refused, 'not-grown');
  gardens.get(1)[4] = { c: 'barley', t: NOW - DAY };
  assert.equal(claim(plan(), []).refused, 'no-seedling');
  assert.equal(claim(plan(), [], { pid: 9 }).refused, 'no-seedling');
});

test('claims: a missed try keeps its key, the same parents cannot sprout again, the third try is sure', () => {
  const { gardens, plan, around } = claimScene();
  const parents = around.slice(0, 2).map((spot) => ({ ...spot, slot: gardens.get(1)[spot.index] }));
  const key = tryKey(1, 4, parents);
  const missed = [{ crop: 'barley', found_at: null, tries: 1, last_try: key }];
  const saved = lock(plan()).plan;
  assert.equal(claim(saved, missed).refused, 'tried');
  assert.deepEqual(lock(plan(), { rows: missed }).cleared, [[1, 4]], 'the same parents cannot sprout it again');
  const pity = [{ crop: 'barley', found_at: null, tries: CROP_PITY_TRIES - 1, last_try: 'old' }];
  assert.equal(claim(saved, pity).found, true);
  const known = [{ crop: 'barley', found_at: NOW - DAY, tries: 1, last_try: key }];
  const again = claim(saved, known);
  assert.equal(again.already, true);
  assert.equal(again.found, true);
  assert.deepEqual(cropsView(known).found, [{ crop: 'barley', at: NOW - DAY }]);
});

test('two adjacent seedlings: revealing one never cancels the other; with all its parents gone a seedling still grows and reveals', () => {
  const { build } = twoPlots();
  const scene = gardenOf(build);
  const farm = createFarm();
  const start = Date.now();
  const wheat = { c: 'wheat', t: start - 10 * DAY };
  farm.load(build.modules, [{ pid: 1, plot: [wheat, null, { ...wheat }, null, null, null, null, null, null] }, { pid: 2, plot: [] }]);
  farm.tick(build.modules.filter((instance) => instance.pid !== undefined), null);
  const plot = farm.gardens.get(1).plot;
  assert.equal(plot[1].c, 'barley');
  assert.equal(plot[4].c, 'barley');
  assert.equal(plot[4].q, 1);
  scene.gardens.set(1, plot.map((slot) => (slot ? { ...slot } : null)));
  scene.gardens.set(2, farm.gardens.get(2).plot);
  const saved = lock(scene.plan(), { now: start }).plan;
  const later = start + 10 * DAY;
  const first = claim(lock(saved, { stored: saved, now: later }).plan, [], { index: 1, now: later });
  assert.equal(first.found, true);
  const second = claim(lock(first.plan, { stored: first.plan, now: later }).plan, [], { index: 4, now: later });
  assert.equal(second.found, true, 'the revealed neighbour changes nothing');
  const bare = { ...saved, pieces: saved.pieces.map((piece) => (piece.pid === 1 ? { ...piece, plot: piece.plot.map((slot, index) => (index === 0 || index === 2 ? null : slot)) } : piece)) };
  const after = lock(bare, { stored: saved, now: later });
  assert.deepEqual(after.cleared, []);
  assert.equal(after.plan.pieces.find((piece) => piece.pid === 1).plot[4].q, 1, 'it keeps growing with no parents');
  assert.equal(claim(after.plan, [], { index: 4, now: later }).found, true, 'and still reveals');
});

test('saves: unknown crops, wet crops outside a tray and a locked hydroponic planter are refused', () => {
  const { gardens, plan } = claimScene();
  assert.deepEqual(gardenCheck(plan(), []), []);
  gardens.get(1)[0] = grown('corn');
  assert.deepEqual(gardenCheck(plan(), []), ['unknown-crop']);
  gardens.get(1)[0] = grown('watercress');
  assert.ok(gardenCheck(plan(), [{ crop: 'watercress', found_at: 1, tries: 1, last_try: '' }]).includes('wet-crop'));
  gardens.get(1)[0] = null;
  const withTray = { ...plan(), pieces: [...plan().pieces, { key: basicById('hydro').key, cell: [6, 2, 0], rot: 0, pid: 5, plot: [null, null, null, null] }] };
  assert.deepEqual(gardenCheck(withTray, []), ['plot-locked']);
  const five = ['barley', 'pea', 'basil', 'oat', 'rye'].map((crop) => ({ crop, found_at: 1, tries: 1, last_try: '' }));
  assert.deepEqual(gardenCheck(withTray, five), []);
});
