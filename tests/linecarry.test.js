import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './fakedom.js';

installFakeDom();
const { setupLines } = await import('../js/ui/lines.js');

const RECT = { left: 0, top: 0, width: 200, height: 200 }; // canvas on screen, px

// One power port at the canvas centre and one drawn line through it
function setup() {
  document.body.replaceChildren();
  for (const [id, tag] of [['wireBar', 'div'], ['wireText', 'p'], ['wireCut', 'button'], ['wirePeek', 'div'], ['portCard', 'div']]) {
    const element = document.createElement(tag);
    element.id = id;
    document.body.append(element);
  }
  const canvas = document.createElement('canvas');
  canvas.getBoundingClientRect = () => RECT;
  document.body.append(canvas);
  const port = { module: 7, index: 0, type: 'power', capacity: 2, point: [0, 0, 0], normal: [1, 0, 0] };
  const string = { from: { module: 7, index: 0 }, to: { module: 8, index: 0 }, points: [[-10, 0, 0], [10, 0, 0]], manual: true };
  const flows = { ports: [port], services: { wires: [string] } };
  const app = { structure: { modules: [{ id: 7, family: 'housing', fp: '1x1', h: 1, x: 0, y: 0, z: 0, rot: 0, seed: 1, mask: 15, roof: false }, { id: 8, family: 'housing', fp: '1x1', h: 1, x: 2, y: 0, z: 0, rot: 0, seed: 2, mask: 15, roof: false }] }, mode: 'puzzle', selection: [], tool: null, modeListeners: [], structureListeners: [], selectListeners: [], analysisListeners: [] };
  let carrying = false;
  const marks = { ports: [], selected: null, setPorts(list) { this.ports = list; }, setSelected(points) { this.selected = points; }, setPreview() {}, setPlaced() {}, shake() {} };
  const calls = { drawing: 0 };
  const lines = setupLines(app, {
    canvas,
    project: (point) => [point[0] / 100, point[1] / 100],
    eye: () => [0, 0, 1000],
    picker: { surfaceAt: () => null, surfacesAt: () => [], idAt: () => 7 },
    marks,
    flows: () => flows,
    modules: () => app.structure.modules,
    wiring: () => ({ connections: [], cuts: [] }),
    setWiring: () => Promise.resolve(),
    holdWiring: () => true,
    releaseWiring: () => true,
    context: () => null,
    stemOf: (entry) => ({ tip: entry.point }),
    autoLines: () => false,
    showLines: () => true,
    portsShown: () => true,
    linesShown: () => true,
    blocked: () => carrying,
    setStates() {},
    onDrawing: (on) => { if (on) calls.drawing++; },
  });
  const at = { clientX: 100, clientY: 100, target: canvas, button: 0, pointerType: 'mouse' };
  return { lines, canvas, marks, calls, at, carry: (on) => { carrying = on; } };
}

const hoveredPorts = (marks) => marks.ports.filter((port) => port.state === 'hover').length;

// Ken, Run D2: a carried resident's click goes to the module, never a port or line
test('while a resident is carried, ports and lines take no hover, press or click', () => {
  const { lines, canvas, marks, calls, at, carry } = setup();
  canvas.dispatch('pointermove', at);
  assert.equal(hoveredPorts(marks), 1, 'not carrying: the port lights on hover');
  carry(true);
  canvas.dispatch('pointermove', at);
  assert.equal(hoveredPorts(marks), 0, 'carrying: the hover light goes out');
  assert.equal(document.querySelector('#portCard').hidden, true, 'no port card');
  for (const handler of window.listeners.pointerdown) handler({ ...at, preventDefault() {}, stopImmediatePropagation() {} });
  assert.equal(calls.drawing, 0, 'a press on the port starts no line');
  assert.equal(lines.click(at), false, 'the click falls through to the module');
  assert.equal(marks.selected, null, 'no line selected');
  assert.equal(lines.pickUp(at), false, 'no line end picked up');
  carry(false);
  for (const handler of window.listeners.pointerdown) handler({ ...at, preventDefault() {}, stopImmediatePropagation() {} });
  assert.equal(calls.drawing, 1, 'after the carry a press on the port starts a line');
  for (const key of ['Escape']) for (const handler of window.listeners.keydown || []) handler({ key, target: canvas, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} });
  assert.equal(lines.drawing(), false);
  assert.equal(lines.click(at), true, 'after the carry a click selects the line again');
  assert.ok(marks.selected);
});

test('a line selected before the carry is let go when the carry starts', () => {
  const { lines, canvas, marks, at, carry } = setup();
  assert.equal(lines.click(at), true);
  assert.ok(marks.selected);
  carry(true);
  canvas.dispatch('pointermove', at);
  assert.equal(marks.selected, null);
  assert.equal(document.querySelector('#wireCut').hidden, true, 'no Cut button left');
});
