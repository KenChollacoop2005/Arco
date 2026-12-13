import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './fakedom.js';

installFakeDom();
const { setupBuild } = await import('../js/ui/build.js');
const { STATE_HIDDEN } = await import('../js/render/materials.js');

const IDS = [['buildStatus', 'p'], ['buildPalette', 'div'], ['buildSearch', 'input'], ['buildCategory', 'select'], ['buildClear', 'button'], ['buildGenerated', 'button'], ['buildRotate', 'button'], ['buildDelete', 'button'], ['buildReturn', 'button'], ['buildDrawer', 'div'], ['buildEmpty', 'p']];
const piece = (id, x) => ({ id, family: 'housing', fp: '1x1', h: 1, seed: id, mask: 15, roof: false, x, y: 0, z: 0, rot: 0 });

// An Arcology build with two pieces, a tray and a view that records each piece's state
function setup() {
  document.body.replaceChildren();
  for (const [id, tag] of IDS) {
    const element = document.createElement(tag);
    element.id = id;
    document.body.append(element);
  }
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  const states = new Map();
  const moduleView = { setState: (id, state) => states.set(id, state), setGhost() {}, prepare: () => Promise.resolve() };
  const collectionPanel = { listeners: [], onChange(listener) { this.listeners.push(listener); } };
  const app = { mode: 'arcology', tool: null, selection: [], modeListeners: [] };
  const builder = setupBuild(app, canvas, moduleView, collectionPanel, { show() {}, targetAt: () => null });
  builder.adopt([piece(1000, 0), piece(1001, 1)]);
  const tray = [{ key: 'tray-card', variant: piece(0, 0), count: 3 }];
  builder.setTray(tray);
  return { builder, states, tray, collectionPanel };
}

// Ken's playtest (Run F4C): a picked up piece went invisible until a second right-click
test('a tray refresh while a placed piece is carried keeps the pick-up, so the piece is never left hidden', () => {
  const { builder, states, tray } = setup();
  assert.equal(builder.lift(1000), true);
  assert.equal(states.get(1000), STATE_HIDDEN);
  // The Arcology refreshes its tray (Bricks, counts) while the piece is in hand
  builder.setTray(tray.map((entry) => ({ ...entry })));
  assert.equal(builder.holding(), true, 'still carried after the refresh');
  builder.cancel();
  assert.equal(builder.holding(), false);
  assert.notEqual(states.get(1000), STATE_HIDDEN, 'shown again where it stood');
});

test('a Collection change or a new structure while a piece is carried never leaves it hidden', () => {
  const { builder, states, collectionPanel } = setup();
  builder.setTray(null);
  assert.equal(builder.lift(1001), true);
  for (const listener of collectionPanel.listeners) listener([]);
  assert.equal(builder.holding(), true, 'still carried after the Collection changed');
  builder.adopt([piece(1000, 0), piece(1001, 1)]);
  assert.equal(builder.holding(), false);
  assert.notEqual(states.get(1001), STATE_HIDDEN, 'put down and shown when a structure is adopted');
});

// Run T5: a carried power room went invisible; the spot gave its ghost a roof, and that mesh was never built
test('a carried ghost whose mesh is not built yet gets built, then shows', async () => {
  const { builder } = setup();
  const prepared = [];
  const ghosts = [];
  builder.cancel();
  const canvas = document.querySelector('canvas');
  const built = new Set();
  const moduleView = { setState() {}, setGhost: (instance) => ghosts.push(instance ? instance.seed : null), hasPart: (variant) => built.has(variant.seed), prepare: (variants) => { for (const variant of variants) { prepared.push(variant.seed); built.add(variant.seed); } return Promise.resolve(); } };
  const app = { mode: 'arcology', tool: null, selection: [], modeListeners: [] };
  const lifting = setupBuild(app, canvas, moduleView, { onChange() {} }, { show() {}, targetAt: () => ({ x: 3, y: 0 }) });
  lifting.adopt([{ ...piece(1000, 0), roof: true }]);
  canvas.dispatch('pointermove', { clientX: 10, clientY: 10 });
  ghosts.length = 0;
  assert.equal(lifting.lift(1000), true);
  assert.deepEqual(prepared, [1000], 'the ghost\'s own variant is built');
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.ok(ghosts.filter((seed) => seed === 1000).length >= 2, 'the ghost is shown again once its part is ready');
});
