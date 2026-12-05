import test from 'node:test';
import assert from 'node:assert/strict';
import { portStates, visiblePorts, settledHover, portStem, tipEnds, playablePort, portSkin, PORT_SKINS } from '../js/core/portview.js';
import { normalizeVariant, PT_POWER, PT_WATER } from '../js/core/catalog.js';
import { PORT_PAST_MM, PORT_STEM_MAX_MM } from '../js/config.js';

const port = (module, index, type = 'power') => ({ module, index, type, position: [0, 0, 0], normal: [1, 0, 0] });
const PORTS = [port(0, 0), port(0, 1), port(1, 0), port(2, 0, 'water-in')];
const ids = (list) => list.map((entry) => `${entry.module}:${entry.index}`);

test('ports rest idle by default, every one still drawn', () => {
  const states = portStates(PORTS, { drawing: null, showLines: false });
  assert.deepEqual(ids(states), ['0:0', '0:1', '1:0', '2:0']);
  assert.deepEqual(states.map((entry) => entry.state), ['idle', 'idle', 'idle', 'idle']);
});

test('Show lines shows every port', () => {
  assert.deepEqual(ids(portStates(PORTS, { drawing: null, showLines: true })), ['0:0', '0:1', '1:0', '2:0']);
});

test('the hovered and the selected module show their ports, module 0 included', () => {
  assert.deepEqual(ids(visiblePorts(PORTS, { showLines: false, hovered: 0, selection: [] })), ['0:0', '0:1']);
  assert.deepEqual(ids(visiblePorts(PORTS, { showLines: false, hovered: null, selection: [2] })), ['2:0']);
  assert.deepEqual(ids(visiblePorts(PORTS, { showLines: false, hovered: 1, selection: [2] })), ['1:0', '2:0']);
});

test('a hovered port is marked hover', () => {
  const states = portStates(PORTS, { drawing: null, showLines: false, hovered: 0, hoverPort: PORTS[1] });
  assert.deepEqual(states.map((entry) => entry.state), ['shown', 'hover', 'idle', 'idle']);
});

test('while drawing every port shows, compatible ones lit', () => {
  const drawing = { start: PORTS[0], finish: [PORTS[2]], target: null };
  const states = portStates(PORTS, { drawing, showLines: false });
  assert.deepEqual(states.map((entry) => entry.state), ['start', 'dim', 'lit', 'dim']);
  const aimed = portStates(PORTS, { drawing: { ...drawing, target: PORTS[2] }, showLines: false });
  assert.equal(aimed[2].state, 'hover');
});

test('a hover only settles after it holds for the delay', () => {
  const hover = settledHover(200);
  assert.equal(hover.update(3, 0), null);
  assert.equal(hover.waiting(50), 150);
  assert.equal(hover.update(3, 199), null);
  assert.equal(hover.update(3, 200), 3);
  assert.equal(hover.waiting(200), null);
  // A quick pass over a gap or another module keeps the settled one
  assert.equal(hover.update(null, 300), 3);
  assert.equal(hover.update(4, 350), 3);
  assert.equal(hover.update(3, 380), 3);
  assert.equal(hover.update(3, 900), 3);
  assert.equal(hover.update(null, 1000), 3);
  assert.equal(hover.update(null, 1200), null);
});
// Module 0 body: x 0 to 20, y 0 to 20, z 0 to 25
const BODY = [{ module: 0, min: [0, 0, 0], max: [20, 20, 25] }, { module: 1, min: [20, 0, 0], max: [60, 20, 25] }];
const near = (first, second) => first.every((value, axis) => Math.abs(value - second[axis]) < 1e-9);

test('a port on the outer face gets a stem just past the face', () => {
  const stem = portStem({ module: 0, index: 0, position: [20, 10, 12], normal: [1, 0, 0] }, BODY);
  assert.ok(Math.abs(stem.length - PORT_PAST_MM) < 1e-9);
  assert.ok(near(stem.tip, [20 + PORT_PAST_MM, 10, 12]));
});

test('a port deep in a recess gets a longer stem out to the face', () => {
  const stem = portStem({ module: 0, index: 0, position: [16, 10, 12], normal: [1, 0, 0] }, BODY);
  assert.ok(Math.abs(stem.length - (4 + PORT_PAST_MM)) < 1e-9);
  assert.ok(near(stem.tip, [20 + PORT_PAST_MM, 10, 12]));
  const roof = portStem({ module: 0, index: 1, position: [10, 10, 22], normal: [0, 0, 1] }, BODY);
  assert.ok(near(roof.tip, [10, 10, 25 + PORT_PAST_MM]));
});

test('stems ignore other modules and boxes off to the side, and stay capped', () => {
  const stem = portStem({ module: 0, index: 0, position: [20, 10, 12], normal: [1, 0, 0] }, BODY);
  assert.ok(stem.length < 2);
  const aside = portStem({ module: 0, index: 0, position: [10, 30, 12], normal: [0, 1, 0] }, BODY);
  assert.ok(Math.abs(aside.length - PORT_PAST_MM) < 1e-9);
  const deep = portStem({ module: 0, index: 0, position: [-40, 10, 12], normal: [1, 0, 0] }, [{ module: 0, min: [-40, 0, 0], max: [20, 20, 25] }]);
  assert.ok(Math.abs(deep.length - (PORT_STEM_MAX_MM + PORT_PAST_MM)) < 1e-9);
});

test('line ends move onto the stem tips, inner points stay', () => {
  const from = { module: 0, index: 0, position: [20, 10, 12], normal: [1, 0, 0] };
  const to = { module: 1, index: 0, position: [60, 10, 12], normal: [1, 0, 0] };
  const string = { from, to, points: [[20, 10, 12], [30, 10, 12], [60, 10, 12]] };
  const tipped = tipEnds(string, (end) => portStem(end, BODY));
  assert.ok(near(tipped.points[0], [20 + PORT_PAST_MM, 10, 12]));
  assert.ok(near(tipped.points[1], [30, 10, 12]));
  assert.ok(near(tipped.points[2], [60 + PORT_PAST_MM, 10, 12]));
  assert.ok(near(string.points[0], [20, 10, 12]));
  const away = tipEnds({ from, to, points: [[21, 10, 12], [60, 10, 12]] }, (end) => portStem(end, BODY));
  assert.ok(near(away.points[0], [21, 10, 12]));
});


test('plain line ports are never playable', () => {
  assert.equal(playablePort(port(0, 0, 'line')), false);
  assert.equal(playablePort(port(0, 0, 'power')), true);
  assert.equal(playablePort(port(0, 0, 'water-out')), true);
  assert.equal(playablePort({ ...port(0, 0, 'power'), active: false }), false);
});

test('six port skins by role', () => {
  const at = (family, extra = {}) => ({ ...normalizeVariant({ family, fp: '1x1', h: 1, seed: 7, mask: 15, roof: false, ...extra }), id: 1 });
  const skin = (type, family, flags = {}, extra = {}) => portSkin({ module: 1, index: 0, type, ...flags }, at(family, extra));
  assert.deepEqual(['turbine', 'solar', 'generator'].map((family) => skin('power', family)), ['power-source', 'power-source', 'power-source']);
  assert.equal(skin('power', 'powerroom'), 'power-relay');
  assert.equal(skin('power', 'housing', { relay: true }), 'power-relay', 'junction box');
  assert.equal(skin('power', 'core', { relay: true, pass: true }, { pt: PT_POWER }), 'power-relay', 'power pass-through');
  assert.equal(skin('power', 'housing'), 'power');
  // Water source rule (Run F4L): only wells and rain catchers make water; tanks, springs and pumps pass it on
  assert.deepEqual(['tank', 'raincatcher', 'spring', 'well', 'smallpump', 'pumptank', 'pumproom'].map((family) => skin('water-out', family)), ['water-out', 'water-source', 'water-out', 'water-source', 'water-out', 'water-out', 'water-out']);
  assert.equal(skin('water-out', 'core', { roof: true }), 'water-out', 'a roof gutter is no source');
  assert.equal(skin('water-out', 'core', { pass: true }, { pt: PT_WATER }), 'water-out', 'a pass-through exit passes water on');
  assert.equal(skin('water-out', 'watermain'), 'water-out');
  assert.equal(skin('water-in', 'housing'), 'water-in');
  assert.deepEqual(PORT_SKINS, ['power-source', 'power-relay', 'power', 'water-source', 'water-out', 'water-in']);
});

test('a stem stops 1 mm past the box it sits in, not a farther face beside it', () => {
  // Port on a recessed wall box; a wider frame box sits just beside it
  const boxes = [{ module: 0, min: [0, 0, 0], max: [16, 20, 25] }, { module: 0, min: [0, 21, 0], max: [24, 30, 25] }];
  const stem = portStem({ module: 0, index: 0, position: [16, 19.9, 12], normal: [1, 0, 0] }, boxes);
  assert.ok(Math.abs(stem.length - PORT_PAST_MM) < 1e-9);
});
