import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECE_ID_BASE } from '../js/config.js';
import { basicById, coreInstance, cleanPlan } from '../js/core/arcology.js';
import { createBuild } from '../js/core/build.js';
import { slotLayout } from '../js/core/plots.js';
import { CONDITION_IDS, HAS_CONDITION, NO_CONDITION, filterSeeds, bedWith, bedShape } from '../js/core/gardenbook.js';
import { createFarm } from '../js/ui/farm.js';
import { setupGarden } from '../js/ui/garden.js';
import { installFakeDom, FakeElement } from './fakedom.js';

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
// Three farm plots joined in an L: two along x, the third north of the second
function lPlots() {
  const build = arcBuild();
  const plots = [[2, 2], [3, 2], [3, 3]].map(([x, y], index) => Object.assign(placeAt(build, 'plot', x, y), { pid: index + 1 }));
  return { plots, modules: build.modules };
}
// A box as the module view gives it, enough for the spotlight
const fakeBox = (x, y) => {
  const box = { min: { x, y, z: 0 }, max: { x: x + 25, y: y + 25, z: 10 } };
  box.clone = () => fakeBox(box.min.x, box.min.y);
  box.union = (other) => {
    box.min.x = Math.min(box.min.x, other.min.x);
    box.min.y = Math.min(box.min.y, other.min.y);
    box.max.x = Math.max(box.max.x, other.max.x);
    box.max.y = Math.max(box.max.y, other.max.y);
    return box;
  };
  return box;
};

// Garden mode on a fake page with the drawers and the spotlight recorded
function rig() {
  installFakeDom();
  const { plots, modules } = lPlots();
  const farm = createFarm();
  farm.load(modules, []);
  const app = { mode: 'arcology', tool: null, selection: [], structure: { modules } };
  const calls = { dims: [], states: new Map(), changed: 0 };
  const canvas = new FakeElement('canvas', document);
  const drawers = [new FakeElement('aside', document), new FakeElement('aside', document)];
  const garden = setupGarden(app, {
    canvas,
    rig: { frame: () => {}, home: () => {}, onChange: () => {}, camera: null },
    moduleView: { setState: (id, state) => calls.states.set(id, state), boxOf: (id) => fakeBox(...(modules.find((entry) => entry.id === id) ? [modules.find((entry) => entry.id === id).x * 25, modules.find((entry) => entry.id === id).y * 25] : [0, 0])) },
    picker: { rayAt: () => null, idAt: () => null },
    plants: { setSlots: () => {} },
    button: new FakeElement('button', document),
    states: { normal: 0, selected: 1, focus: 10, plot: 8, rest: 9 },
    farm: () => farm,
    changed: () => calls.changed++,
    claim: () => {},
    select: () => {},
    busy: () => false,
    drawers,
    reducedMotion: () => true,
    dim: (on, box, restore, reach) => {
      calls.dims.push({ on, reach });
      if (restore) restore();
    },
  });
  farm.onChange(() => garden.refresh());
  const bookSlot = (instance, index) => document.body.querySelectorAll('.fb-slot').find((group) => group.getAttribute('data-module') === String(instance.id) && group.getAttribute('data-index') === String(index));
  const packet = (name) => document.body.querySelectorAll('.seed-packet').find((element) => element.title === name);
  const press = (element) => element.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  const key = (name) => {
    const event = { key: name, target: { tagName: 'CANVAS' }, preventDefault() {}, stopPropagation() {} };
    for (const handler of window.listeners.keydown || []) handler(event);
  };
  const marks = () => garden.book.bookmarks().map((mark) => mark.dataset.crop);
  return { app, garden, farm, plots, modules, calls, drawers, bookSlot, packet, press, key, marks };
}

test('entering Garden mode slides both normal drawers away and the farming drawers in; leaving brings them back', () => {
  const { garden, drawers, plots } = rig();
  const tin = document.body.querySelector('.seed-tin');
  const book = document.body.querySelector('.garden-book-drawer');
  assert.ok(garden.enter(plots[0].id));
  assert.ok(drawers.every((drawer) => drawer.classList.contains('is-garden-away')));
  assert.ok(tin.classList.contains('is-shown') && book.classList.contains('is-shown'));
  garden.leave();
  assert.ok(drawers.every((drawer) => !drawer.classList.contains('is-garden-away')), 'both normal drawers are back');
  assert.ok(!tin.classList.contains('is-shown') && !book.classList.contains('is-shown'));
});

test('the dim and the spotlight are on in Garden mode, lighting the whole joined bed, and off after leaving', () => {
  const { garden, calls, plots, modules } = rig();
  garden.enter(plots[0].id);
  const on = calls.dims.at(-1);
  assert.equal(on.on, true);
  assert.ok(on.reach > 25, 'the plinth pool reaches round the joined bed');
  for (const plot of plots) assert.equal(calls.states.get(plot.id), 10, 'every plot of the bed is lit');
  const core = modules.find((instance) => !plots.includes(instance));
  assert.equal(calls.states.get(core.id), 9, 'the rest is dimmed');
  garden.leave();
  assert.equal(calls.dims.at(-1).on, false);
  for (const instance of modules) assert.equal(calls.states.get(instance.id), 0, 'every piece drawn as usual again');
});

test('tier, condition and name filters combine', () => {
  const known = ['wheat', 'mint', 'pepper', 'sage', 'ginger', 'mushroom', 'kale', 'eggplant', 'melon', 'lavender', 'watercress', 'sorghum', 'tea', 'truffle'];
  const byId = (id) => id;
  assert.deepEqual(filterSeeds(known, { tier: 3, condition: NO_CONDITION }, byId), ['kale', 'eggplant', 'sorghum']);
  assert.deepEqual(filterSeeds(known, { tier: 3, condition: 'open' }, byId), ['pepper', 'melon']);
  assert.deepEqual(filterSeeds(known, { tier: 3, condition: 'low', search: 'la' }, byId), ['lavender']);
  assert.deepEqual(filterSeeds(known, { tier: 3, condition: HAS_CONDITION, search: 'e' }, byId), ['pepper', 'sage', 'ginger', 'melon', 'lavender', 'watercress', 'tea']);
  assert.deepEqual(filterSeeds(known, { condition: 'shade' }, byId), ['mushroom', 'truffle']);
  assert.deepEqual(filterSeeds(known, { condition: 'hydro' }, byId), ['watercress'], 'a wet crop needs a hydroponic');
  assert.deepEqual(filterSeeds(known, { tier: 1, condition: NO_CONDITION }, byId), ['wheat', 'mint'], 'starters file under tier 1');
  // In the tin, with the condition list built from what the player has seen
  const { garden, farm, plots, modules } = rig();
  farm.setCrops({ found: known.filter((id) => !['wheat', 'mint'].includes(id)).map((crop) => ({ crop, at: 1 })) });
  farm.noteConditions(modules);
  garden.enter(plots[0].id);
  const [tierField, conditionField] = document.body.querySelectorAll('.tin-filter select');
  assert.deepEqual(conditionField.children.map((option) => option.value), ['', HAS_CONDITION, NO_CONDITION, 'open', 'ground', 'farmplot']);
  const shown = () => document.body.querySelectorAll('.tin-packets .seed-packet').map((element) => element.dataset.crop);
  tierField.value = '3';
  tierField.dispatch('change');
  conditionField.value = 'open';
  conditionField.dispatch('change');
  assert.deepEqual(shown(), ['pepper', 'melon']);
  const search = document.body.querySelector('.tin-search');
  search.value = 'mel';
  search.dispatch('input');
  assert.deepEqual(shown(), ['melon']);
});

test('picking up from the tin and from a planted slot in the book equips the same seed with one bookmark; swapping leaves one', () => {
  const { garden, farm, plots, bookSlot, packet, press, key, marks } = rig();
  garden.enter(plots[0].id);
  press(packet('Wheat'));
  assert.equal(garden.seed(), 'wheat');
  assert.deepEqual(marks(), ['wheat']);
  assert.equal(packet('Wheat').getAttribute('aria-pressed'), 'true', 'the packet stands up');
  bookSlot(plots[0], 4).dispatch('click');
  assert.equal(farm.slotAt(plots[0].pid, 4).c, 'wheat');
  key('Escape');
  assert.equal(garden.seed(), null);
  assert.deepEqual(marks(), [], 'putting the seed down takes the bookmark away');
  bookSlot(plots[0], 4).dispatch('click');
  assert.equal(garden.seed(), 'wheat', 'a planted slot works like an eyedropper');
  assert.deepEqual(marks(), ['wheat']);
  press(packet('Mint'));
  assert.equal(garden.seed(), 'mint');
  assert.deepEqual(marks(), ['mint'], 'exactly one bookmark after a swap');
  press(packet('Wheat'));
  press(packet('Runner bean'));
  assert.equal(marks().length, 1);
});

test('Enter on a packet picks that packet; Garden mode never takes it to plant the held seed', () => {
  const { garden, farm, plots, packet, marks } = rig();
  garden.enter(plots[0].id);
  packet('Wheat').dispatch('keydown', { key: 'Enter', preventDefault() {} });
  const mint = packet('Mint');
  const event = { key: 'Enter', target: mint, preventDefault() {}, stopPropagation() {} };
  for (const handler of window.listeners.keydown || []) handler(event);
  mint.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  assert.equal(garden.seed(), 'mint');
  assert.deepEqual(marks(), ['mint']);
  assert.ok(plots.every((plot) => farm.gardenOf(plot).plot.every((slot) => !slot)), 'nothing planted');
});

test('clicking an empty slot in the book plants the held seed; right-clicking a slot in the book clears it', () => {
  const { garden, farm, plots, bookSlot, packet, press, calls } = rig();
  garden.enter(plots[2].id);
  press(packet('Mint'));
  bookSlot(plots[2], 0).dispatch('click');
  bookSlot(plots[1], 8).dispatch('click');
  assert.equal(farm.slotAt(plots[2].pid, 0).c, 'mint');
  assert.equal(farm.slotAt(plots[1].pid, 8).c, 'mint', 'any slot of the joined bed');
  assert.ok(calls.changed >= 2);
  const event = bookSlot(plots[2], 0).dispatch('contextmenu');
  assert.ok(event.defaultPrevented, 'no browser menu');
  assert.equal(farm.slotAt(plots[2].pid, 0), null);
  assert.equal(farm.slotAt(plots[1].pid, 8).c, 'mint');
});

test('a joined L-shaped plot draws every slot in its own cell, in the right place', () => {
  const { plots, modules } = lPlots();
  const bed = bedWith(modules, plots[1]);
  assert.deepEqual(bed.map((plot) => plot.id).sort(), plots.map((plot) => plot.id).sort());
  const shape = bedShape(bed, 240, 240, slotLayout);
  // Cells: west and east on the south row, east again on the north row; north is up the page
  const cellAt = Object.fromEntries(shape.cells.map((cell) => [cell.module, [cell.x, cell.y]]));
  assert.deepEqual(cellAt[plots[0].id], [0, 120]);
  assert.deepEqual(cellAt[plots[1].id], [120, 120]);
  assert.deepEqual(cellAt[plots[2].id], [120, 0]);
  assert.equal(shape.cell, 120);
  assert.equal(shape.slots.length, 27);
  for (const plot of plots) {
    const [left, top] = cellAt[plot.id];
    const own = shape.slots.filter((slot) => slot.module === plot.id).sort((first, second) => first.index - second.index);
    assert.equal(own.length, 9);
    for (const slot of own) assert.ok(slot.x > left && slot.x < left + 120 && slot.y > top && slot.y < top + 120, `plot ${plot.pid} slot ${slot.index} inside its cell`);
    // Slot order: columns run east, rows run north (up the page)
    assert.ok(own[0].x < own[1].x && own[1].x < own[2].x);
    assert.ok(own[0].y > own[3].y && own[3].y > own[6].y);
    assert.ok(Math.abs(own[0].y - own[2].y) < 1e-9);
  }
  // Nothing on the empty north-west corner
  assert.ok(!shape.slots.some((slot) => slot.x < 120 && slot.y < 120));
});

test('a condition is "?" until it has been active on a plot, then discovered, and it survives a reload', () => {
  const { garden, farm, plots, modules } = rig();
  garden.enter(plots[0].id);
  garden.book.turnTo('conditions');
  const entries = () => document.body.querySelectorAll('.fb-conditions li').map((item) => [item.dataset.condition, item.classList.contains('is-seen')]);
  assert.equal(entries().length, CONDITION_IDS.length);
  assert.ok(entries().every(([, seen]) => !seen), 'all "?" before any plot was looked at');
  assert.equal(document.body.querySelectorAll('.fb-conditions li strong')[0].textContent, '?');
  assert.equal(farm.noteConditions(modules), true);
  assert.equal(farm.noteConditions(modules), false, 'nothing new the second time');
  garden.book.render();
  assert.deepEqual(entries().filter(([, seen]) => seen).map(([id]) => id), ['open', 'ground', 'farmplot']);
  // Saved with the plan, checked by the server, loaded again
  const saved = JSON.parse(JSON.stringify({ pieces: [], ...farm.planFields() }));
  const kept = cleanPlan({ ...saved, cd: [...saved.cd, 'bogus', 'open'] });
  assert.deepEqual(kept.cd, ['open', 'ground', 'farmplot']);
  const later = createFarm();
  later.load(modules, [], kept.cd);
  assert.deepEqual(later.conditions(), ['open', 'ground', 'farmplot']);
  assert.equal(cleanPlan({ pieces: [] }).cd, undefined, 'a plan with none carries no field');
});
