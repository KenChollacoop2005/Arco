import test from 'node:test';
import assert from 'node:assert/strict';
import { portStates, visiblePorts, settledHover } from '../js/core/portview.js';

const port = (module, index, type = 'power') => ({ module, index, type, position: [0, 0, 0], normal: [1, 0, 0] });
const PORTS = [port(0, 0), port(0, 1), port(1, 0), port(2, 0, 'water-in')];
const ids = (list) => list.map((entry) => `${entry.module}:${entry.index}`);

test('ports are hidden by default', () => {
  assert.deepEqual(portStates(PORTS, { drawing: null, showLines: false }), []);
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
  assert.deepEqual(states.map((entry) => entry.state), ['shown', 'hover']);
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
