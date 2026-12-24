import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECE_ID_BASE, CROP_STARTERS } from '../js/config.js';
import { basicById, coreInstance } from '../js/core/arcology.js';
import { createBuild } from '../js/core/build.js';
import { slotLayout } from '../js/core/plots.js';
import { stampGardens } from '../js/core/garden.js';
import { cropById, growthOf } from '../js/core/crops.js';
import { createFarm } from '../js/ui/farm.js';
import { setupGarden } from '../js/ui/garden.js';
import { installFakeDom, FakeElement } from './fakedom.js';

const MINUTE = 60000;
const arcBuild = () => {
  const core = coreInstance([-4, -4]);
  const build = createBuild([core], { cap: Infinity });
  build.setRules({ locked: new Set([core.id]), keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true, arcology: true });
  return build;
};
const placeAt = (build, id, cellX, cellY) => {
  const ghost = build.ghostCell(basicById(id).variant, cellX, cellY, 0);
  assert.ok(ghost.ok && build.place(ghost.instance).ok, `${id} placed`);
  return build.modules.at(-1);
};
// Two farm plots side by side, ids given
function twoPlots() {
  const build = arcBuild();
  const first = placeAt(build, 'plot', 2, 2);
  const second = placeAt(build, 'plot', 3, 2);
  first.pid = 1;
  second.pid = 2;
  return { build, first, second, modules: build.modules };
}
const planOf = (farm, modules) => ({ pieces: modules.filter((instance) => instance.pid !== undefined).map((instance) => ({ cell: [instance.x, instance.y, instance.z], ...farm.pieceFields(instance) })) });

test('planting: starters plant, unknown and wet crops and taken slots are refused, fill and clear', () => {
  const { first, modules } = twoPlots();
  const farm = createFarm();
  farm.load(modules, []);
  assert.equal(farm.plant(first, 0, 'wheat'), '');
  assert.equal(farm.plant(first, 0, 'bean'), 'taken');
  assert.equal(farm.plant(first, 1, 'starfruit'), 'unknown');
  farm.setCrops({ found: [{ crop: 'watercress', at: 1 }] });
  assert.equal(farm.plant(first, 1, 'watercress'), 'wet');
  assert.equal(farm.fill(first, 'mint'), slotLayout(first).length - 1);
  assert.ok(farm.clear(first, 0));
  assert.equal(farm.slotAt(first.pid, 0), null);
  assert.deepEqual(farm.recent().slice(0, 2), ['mint', 'wheat']);
  assert.deepEqual(farm.known().slice(0, CROP_STARTERS.length), CROP_STARTERS);
});

test('growth runs on server time: the browser clock offset and the stamped times are the server\'s', () => {
  const { first, modules } = twoPlots();
  const farm = createFarm();
  farm.load(modules, []);
  const server = Date.now() - 30 * MINUTE;
  farm.setCrops({ found: [] }, server);
  assert.ok(Math.abs(farm.now() - server) < 1000);
  farm.plant(first, 0, 'wheat');
  const sent = planOf(farm, modules);
  const stamped = stampGardens(sent, null, server + 5);
  farm.applyTimes(sent, stamped.times, server + 5);
  assert.equal(farm.slotAt(first.pid, 0).t, server + 5);
  // A faked early time from the browser is replaced by the stored one
  const faked = { pieces: sent.pieces.map((piece) => ({ ...piece, plot: piece.plot.map((slot) => (slot ? { ...slot, t: 0 } : null)) })) };
  const again = stampGardens(faked, stamped.plan, server + 10 * MINUTE);
  assert.equal(again.plan.pieces[0].plot[0].t, server + 5);
});

test('a plot short of water pauses and resumes with nothing lost', () => {
  const { first, modules } = twoPlots();
  const farm = createFarm();
  farm.load(modules, []);
  farm.plant(first, 0, 'wheat');
  const slot = farm.slotAt(first.pid, 0);
  slot.t = farm.now() - 20 * MINUTE;
  const dry = { services: { water: { consumers: { [first.id]: { status: 'none' } } } } };
  assert.ok(farm.tick(modules, dry));
  const garden = farm.gardenOf(first);
  assert.notEqual(garden.pa, null);
  const paused = growthOf(slot, farm.now() + 10 * MINUTE, garden.pa);
  assert.ok(Math.abs(paused - growthOf(slot, farm.now(), garden.pa)) < 1e-3, 'no growth while paused');
  garden.pa -= 5 * MINUTE;
  assert.ok(farm.tick(modules, { services: { water: { consumers: { [first.id]: { status: 'full' } } } } }));
  assert.equal(garden.pa, null);
  assert.ok(slot.d >= 5 * MINUTE - 1000);
  assert.equal(farm.summary(first).paused, false);
});

test('once a crop is found, every "?" seedling of it shows as the crop with its growth kept, on load too', () => {
  const { first, second, modules } = twoPlots();
  const farm = createFarm();
  const planted = farm.now() - 40 * MINUTE;
  const sprout = { c: 'rye', t: planted, d: 3 * MINUTE, q: 1 };
  farm.load(modules, [{ pid: 1, plot: [{ ...sprout }, { ...sprout }] }, { pid: 2, plot: [{ ...sprout }] }]);
  assert.equal(farm.slotAt(first.pid, 1).q, 1);
  // The first claim finds rye: the other seedlings settle with no click
  farm.setSlot(first.pid, 0, { c: 'rye', t: planted, d: 3 * MINUTE });
  farm.setCrops({ found: [{ crop: 'rye', at: 1 }] });
  for (const [instance, index] of [[first, 1], [second, 0]]) assert.deepEqual(farm.slotAt(instance.pid, index), { c: 'rye', t: planted, d: 3 * MINUTE });
  // The server keeps the timer: same plot, slot and crop
  const sent = planOf(farm, modules);
  const stored = { pieces: [{ pid: 1, plot: [null, { ...sprout, t: planted - 5 }] }] };
  assert.equal(stampGardens(sent, stored, farm.now()).plan.pieces[0].plot[1].t, planted - 5);
  // A plan saved with a stuck seedling settles when it loads, and asks for a save
  const later = createFarm();
  later.setCrops({ found: [{ crop: 'rye', at: 1 }] });
  assert.equal(later.load(modules, [{ pid: 1, plot: [null, { ...sprout }] }, { pid: 2, plot: [] }]), true);
  assert.deepEqual(later.slotAt(first.pid, 1), { c: 'rye', t: planted, d: 3 * MINUTE });
  // A seedling of a crop not found yet stays a "?"
  const other = createFarm();
  other.load(modules, [{ pid: 1, plot: [{ ...sprout }] }, { pid: 2, plot: [] }]);
  assert.equal(other.tick(modules, null), false);
  assert.equal(other.slotAt(first.pid, 0).q, 1);
});

test('moving a plot keeps its plants and their progress', () => {
  const { build, first, modules } = twoPlots();
  const farm = createFarm();
  farm.load(modules, []);
  farm.plant(first, 0, 'bean');
  farm.slotAt(first.pid, 0).t = farm.now() - 3 * MINUTE;
  const stored = stampGardens(planOf(farm, modules), null, farm.now()).plan;
  const ghost = build.ghostCell(basicById('plot').variant, 2, 4, 0);
  assert.ok(ghost.ok);
  const moved = { ...ghost.instance, pid: first.pid };
  const now = [moved, ...modules.filter((instance) => instance.pid !== first.pid && instance.pid !== undefined)];
  farm.load(now, planOf(farm, modules).pieces);
  assert.equal(farm.slotAt(moved.pid, 0).c, 'bean');
  const restamped = stampGardens(planOf(farm, now), stored, farm.now());
  assert.equal(restamped.plan.pieces[0].plot[0].t, stored.pieces[0].plot[0].t);
});

// Garden mode on a fake page: hooks record what the app would do
function gardenRig() {
  installFakeDom();
  const { first, second, modules } = twoPlots();
  const farm = createFarm();
  farm.load(modules, []);
  const app = { mode: 'arcology', tool: null, selection: [], structure: { modules } };
  const calls = { frames: 0, homes: 0, changed: 0, selected: [] };
  const canvas = new FakeElement('canvas', document);
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 });
  let ray = null;
  const button = new FakeElement('button', document);
  const garden = setupGarden(app, {
    canvas,
    rig: { frame: () => calls.frames++, home: () => calls.homes++, onChange: () => {}, camera: null },
    moduleView: { setState: () => {}, boxOf: () => null },
    picker: { rayAt: () => ray, idAt: () => null },
    plants: { setSlots: () => {} },
    button,
    states: { normal: 0, selected: 1, dim: 7 },
    farm: () => farm,
    changed: () => calls.changed++,
    claim: () => {},
    select: (id) => calls.selected.push(id),
    busy: () => false,
    dim: () => {},
  });
  const aim = (instance, index) => {
    const slot = slotLayout(instance)[index];
    ray = { origin: [slot.x, slot.y, slot.z + 500], direction: [0, 0, -1] };
    return {};
  };
  const key = (name, extra = {}) => {
    const event = { key: name, target: { tagName: 'CANVAS' }, preventDefault() {}, stopPropagation() {}, ...extra };
    for (const handler of window.listeners.keydown || []) handler(event);
  };
  return { app, garden, farm, first, second, calls, aim, key };
}

test('normal clicks never enter Garden mode; the button, G or Tend do', () => {
  const { app, garden, first, aim, key } = gardenRig();
  assert.equal(garden.click(first.id, aim(first, 0)), false);
  assert.equal(app.tool, null);
  key('g');
  assert.equal(app.tool, 'garden');
  key('Escape');
  assert.equal(app.tool, null);
  assert.ok(garden.enter(first.id));
  assert.equal(garden.focus(), first.id);
  garden.leave();
  const tend = garden.block(first).querySelectorAll('button').at(-1);
  tend.click();
  assert.ok(garden.active());
});

test('Garden mode: only plots answer, arrows step plots, the held seed stays, slots plant and right click clears', () => {
  const { app, garden, farm, first, second, calls, aim, key } = gardenRig();
  garden.enter(first.id);
  assert.equal(garden.click(999999, {}), true);
  assert.ok(garden.active(), 'a click on another piece does not leave');
  const seedButton = document.body.querySelectorAll('.seed-packet').find((element) => element.title.startsWith('Wheat'));
  seedButton.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  assert.equal(garden.seed(), 'wheat');
  garden.click(first.id, aim(first, 1));
  assert.equal(farm.slotAt(first.pid, 1).c, 'wheat');
  assert.ok(calls.changed > 0);
  key('ArrowRight');
  assert.equal(garden.focus(), second.id);
  assert.equal(garden.seed(), 'wheat', 'the seed is still held');
  key('Enter');
  assert.equal(farm.slotAt(second.pid, 0).c, 'wheat');
  key('ArrowLeft');
  assert.equal(garden.focus(), first.id);
  garden.rightClick(aim(first, 1));
  assert.equal(farm.slotAt(first.pid, 1), null);
  assert.deepEqual(calls.selected, [first.id, second.id, first.id], 'each plot in turn is selected and framed');
  key('Escape');
  assert.equal(garden.seed(), null, 'the first Esc puts the seed down');
  assert.equal(app.tool, 'garden');
  key('Escape');
  assert.equal(app.tool, null);
  assert.equal(calls.homes, 1);
});

test('seed tin filters by tier and name and lists every known crop', () => {
  const { garden, farm, first } = gardenRig();
  farm.setCrops({ found: ['corn', 'tomato', 'saffron'].map((crop) => ({ crop, at: 1 })) });
  garden.enter(first.id);
  const titles = () => document.body.querySelectorAll('.tin-packets .seed-packet').map((element) => element.title.split(',')[0]);
  const tierField = document.body.querySelector('.tin-filter select');
  const chooseTier = (value) => {
    tierField.value = value;
    tierField.dispatch('change');
  };
  assert.equal(titles().length, 6);
  chooseTier('2');
  assert.deepEqual(titles(), ['Corn', 'Tomato']);
  chooseTier('0');
  const find = document.body.querySelector('.tin-search');
  find.value = 'saf';
  find.dispatch('input');
  assert.deepEqual(titles(), ['Saffron']);
  assert.equal(cropById('saffron').tier, 4);
});

test('G still opens Garden mode after a tray tab radio took focus, but not while typing in a search box', () => {
  const { app, key } = gardenRig();
  key('g', { target: { tagName: 'INPUT', type: 'search' } });
  assert.equal(app.tool, null);
  key('g', { target: { tagName: 'INPUT', type: 'radio' } });
  assert.equal(app.tool, 'garden');
});
