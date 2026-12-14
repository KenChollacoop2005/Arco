import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom } from './fakedom.js';

installFakeDom();
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { COPY } = await import('../js/ui/copy.js');
const { setupFarmCorner } = await import('../js/ui/farmcorner.js');
const { createInspector } = await import('../js/ui/inspector.js');
const { POND_AT_MM, POND_VIEW_AZIMUTH_DEG } = await import('../js/render/coresite.js');

const css = readFileSync(new URL('../css/arco.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('Run T6A: a trowel with no plots stays solid and clickable, and says to place a planter or farm plot first', () => {
  const host = document.createElement('div');
  const corner = setupFarmCorner({ host });
  corner.setEmpty(true);
  assert.equal(corner.trowel.disabled, false, 'never disabled, so a click still lands');
  assert.equal(corner.empty(), true);
  assert.equal(corner.trowel.dataset.tip, 'Place a planter or farm plot first');
  assert.equal(COPY.farmNoPlots, 'Place a planter or farm plot first');
  const note = corner.element.querySelector('.farm-note');
  assert.equal(note.hidden, true);
  corner.nudge();
  assert.equal(note.hidden, false);
  assert.equal(note.textContent, COPY.farmNoPlots);
  corner.setEmpty(false);
  assert.equal(corner.trowel.dataset.tip, COPY.farmGardenTip);
  assert.equal(note.hidden, true);
  assert.ok(!/\.farm-button:disabled[^{]*\{[^}]*opacity/.test(css), 'no translucent look');
  assert.ok(!/\.farm-button\.is-empty[^{]*\{[^}]*opacity/.test(css), 'no translucent look when empty');
  assert.match(readFileSync(new URL('../js/ui/farmcorner.js', import.meta.url), 'utf8'), /const NOTE_MS = 2500;/);
});

test('Run T6A: the Skin drawer is closed by default', () => {
  assert.match(html, /id="skinPanel" data-drawer-key="[^"]+" data-drawer-default="closed"/);
});

test('Run T6A: the Arcology supply table leaves out rows with nothing needed and nothing supplied', () => {
  const body = document.createElement('div');
  const services = {
    water: { consumers: { 1001: { demand: 2, received: 2 }, 1002: { demand: 0.5, received: 0 } }, sources: { 1: { supply: 4 } } },
    power: { consumers: { 1001: { demand: 2, received: 2 } }, sources: { 1: { supply: 4 } } },
  };
  const state = { play: true, arcology: true, isPlot: (id) => id === 1002, structure: { modules: [], seed: 's' }, flows: { services }, counts: { housed: 0, pending: 0 }, printOf: () => null, socketsOf: () => null };
  createInspector(body, 'test.inspector', { fresh: () => true }).render(state, null);
  const parts = body.querySelectorAll('.supply-part').filter((cell) => cell.className.includes('supply-power')).map((cell) => cell.textContent);
  assert.deepEqual(parts, [COPY.supplyBuildings], 'power on plots is 0 needed and 0 supplied');
  const water = body.querySelectorAll('.supply-part').filter((cell) => cell.className.includes('supply-water')).map((cell) => cell.textContent);
  assert.deepEqual(water, [COPY.supplyBuildings, COPY.supplyPlots]);
  const dry = document.createElement('div');
  createInspector(dry, 'test.inspector', { fresh: () => true }).render({ ...state, flows: { services: { water: services.water, power: { consumers: {}, sources: {} } } } }, null);
  assert.equal(dry.querySelectorAll('.supply-need').filter((cell) => cell.className.includes('supply-power')).length, 0, 'no power row at all');
  const puzzle = document.createElement('div');
  createInspector(puzzle, 'test.inspector', { fresh: () => true }).render({ ...state, arcology: false, isPlot: null, flows: { services: { water: services.water, power: { consumers: {}, sources: {} } } } }, null);
  assert.equal(puzzle.querySelectorAll('.supply-need').length, 2, 'puzzles keep both rows');
});

test('Run T6A: the Arcology home view is turned from the pond position so the pond sits at the front left', () => {
  const yaw = (POND_VIEW_AZIMUTH_DEG * Math.PI) / 180;
  const right = [Math.cos(yaw), Math.sin(yaw)];
  const toViewer = [Math.sin(yaw), -Math.cos(yaw)];
  const across = POND_AT_MM[0] * right[0] + POND_AT_MM[1] * right[1];
  const near = POND_AT_MM[0] * toViewer[0] + POND_AT_MM[1] * toViewer[1];
  const corner = Math.hypot(...POND_AT_MM) * Math.SQRT1_2;
  assert.ok(Math.abs(across + corner) < 1e-9, 'left of the plinth centre');
  assert.ok(Math.abs(near - corner) < 1e-9, 'as far toward the viewer, so 45 degrees round from straight left');
});
