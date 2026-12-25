import test from 'node:test';
import assert from 'node:assert/strict';
import { AXIS_TOL_MM, SURFACE_ERA, STORY_MM, CELL_MM, WATER_SOURCES, ARCOLOGY_MAIN_LIFT, ARCOLOGY_SOURCE_LINES, ARCOLOGY_PUMP_HEAD, HEAD_PER_STORY_UP } from '../js/config.js';
import { solveWater, flowHead, rolesOf } from '../js/core/water.js';
import { lineTotals, readout, headAt, waterPaid } from '../js/core/drawn.js';
import { attachFx, builtInLift, pumpHead } from '../js/core/fx.js';
import { computeEffects } from '../js/core/perkeffects.js';
import { basicById } from '../js/core/arcology.js';
import { buildRecipe } from '../js/core/recipes.js';
import { variantMounts } from '../js/core/mounts.js';
import { shapeBounds } from '../js/core/wires.js';
import { checkPrintability } from '../js/core/printability.js';
import { meshStats } from '../js/core/meshtools.js';
import { getSolids } from './helpers.js';

const MAIN_HEAD = ARCOLOGY_SOURCE_LINES.high.head; // the water main's head
const CISTERN_HEAD = ARCOLOGY_SOURCE_LINES.mid.head; // the rain cistern's head
const PUMP = WATER_SOURCES.smallpump; // a small pump's row in the Daily

// Graph nodes: a gravity source with an optional lift, a pump, a home
const main = (id, supply, lift = ARCOLOGY_MAIN_LIFT) => ({ id, kind: 'source', supply, head: null, still: MAIN_HEAD, lift, level: 0 });
const cistern = (id, supply) => ({ id, kind: 'source', supply, head: null, still: CISTERN_HEAD, level: 0 });
const pump = (id, level = 0) => ({ id, kind: 'pump', supply: 0, head: PUMP[1], throughput: PUMP[2], level });
const home = (id, level = 0) => ({ id, kind: 'consumer', supply: 0, demand: 1, head: null, level });
const link = (id, from, to, flat, up) => ({ id, from, to, flat, up, length: 10, port: 0 });
const delivered = (solved, id) => solved.nodes[id].taken;

// A module one story high, no turn
const at = (id, family, x, y, z = 0, extra = {}) => ({ id, family, fp: '1x1', h: 1, x, y, z, rot: 0, seed: id, mask: 15, roof: false, ...extra });
const arcologyFx = (given) => attachFx(given.map((instance) => ({ ...instance })), computeEffects({ modules: given, residents: [], info: () => ({ owned: false }), previous: {}, arcology: true }));

test('water main: its built-in pump lifts water up to its limit, across a few cells between, and no higher', () => {
  // Up 1, across 3, up 1 again: two floors, head spent only across
  const twoUp = solveWater({ nodes: [main('m', 4), home('h', 2)], links: [link(0, 'm', 'h', 3, ARCOLOGY_MAIN_LIFT)] });
  assert.equal(delivered(twoUp, 'h'), 1, 'a home two floors up gets its water');
  assert.equal(twoUp.links[0].headLeft, MAIN_HEAD - 3, 'only the run across spends head');
  const threeUp = solveWater({ nodes: [main('m', 4), home('h', 3)], links: [link(0, 'm', 'h', 1, ARCOLOGY_MAIN_LIFT + 1)] });
  assert.equal(delivered(threeUp, 'h'), 0, 'three floors up is refused');
  assert.equal(threeUp.links[0].runs, false);
  // The lift is spent along a chain: a home one floor up, then another one floor above it
  const chain = solveWater({ nodes: [main('m', 4), home('a', 1), home('b', 2), home('c', 3)], links: [link(0, 'm', 'a', 1, 1), link(1, 'a', 'b', 1, 1), link(2, 'b', 'c', 1, 1)] });
  assert.deepEqual(['a', 'b', 'c'].map((id) => delivered(chain, id)), [1, 1, 0], 'the third floor up is past the lift');
});

test('water main: a pump still lifts higher, and plain gravity sources still never climb on their own', () => {
  const pumped = solveWater({ nodes: [main('m', 4), pump('p'), home('h', 4)], links: [link(0, 'm', 'p', 1, 0), link(1, 'p', 'h', 1, 4)] });
  assert.equal(delivered(pumped, 'h'), 1, 'a pump beside the main sends water four floors up');
  const plain = solveWater({ nodes: [cistern('c', 4), home('h', 1)], links: [link(0, 'c', 'h', 1, 1)] });
  assert.equal(delivered(plain, 'h'), 0, 'a cistern alone cannot climb');
  assert.deepEqual(flowHead(3, true, { flat: 0, up: 1 }), { left: -1, short: 2, lift: 0, charge: 0 });
});

test('pump inlet: a source feeds a pump placed higher up, paid from the pump head, and refused past it', () => {
  for (const [name, source] of [['cistern', cistern('s', 4)], ['water main', main('s', 4)]]) {
    const free = source.lift || 0;
    // Climb before the pump within its head: the pump sends what is left on
    const within = Math.floor(PUMP[1] / HEAD_PER_STORY_UP) + free;
    const fed = solveWater({ nodes: [source, pump('p', within), home('h', within)], links: [link(0, 's', 'p', 1, within), link(1, 'p', 'h', 1, 0)] });
    assert.equal(delivered(fed, 'h'), 1, `${name}: a pump ${within} floors up takes its water`);
    const left = PUMP[1] - (within - free) * HEAD_PER_STORY_UP;
    assert.equal(fed.nodes.p.head, left, `${name}: the climb before the pump is spent from its head`);
    // The same pump cannot also climb more than its head has left
    const tooHigh = solveWater({ nodes: [source, pump('p', within), home('h', within + 1)], links: [link(0, 's', 'p', 1, within), link(1, 'p', 'h', 0, 1)] });
    assert.equal(delivered(tooHigh, 'h'), left >= HEAD_PER_STORY_UP ? 1 : 0, `${name}: the climb after the pump shares its head`);
    // Past the pump's head the inlet is refused
    const refused = solveWater({ nodes: [source, pump('p', within + 1), home('h', within + 1)], links: [link(0, 's', 'p', 1, within + 1), link(1, 'p', 'h', 1, 0)] });
    assert.equal(delivered(refused, 'h'), 0, `${name}: a pump ${within + 1} floors up is too high`);
    assert.equal(refused.links[0].runs, false);
  }
  // An unpowered pump is a junction and pulls nothing
  const off = solveWater({ nodes: [cistern('s', 4), { ...pump('p', 1), powered: false }, home('h', 1)], links: [link(0, 's', 'p', 1, 1), link(1, 'p', 'h', 1, 0)] });
  assert.equal(delivered(off, 'h'), 0);
});

test('drawn lines: the water main climbs within its lift, a pump inlet may climb within the pump head', () => {
  const start = { head: MAIN_HEAD, gravity: true, lift: ARCOLOGY_MAIN_LIFT };
  const upAcrossUp = [[0, 0, 0], [0, 0, STORY_MM], [CELL_MM * 3, 0, STORY_MM], [CELL_MM * 3, 0, STORY_MM * 2]];
  assert.equal(lineTotals('water', upAcrossUp, start).ok, true, 'up 1, across 3, up 1');
  assert.equal(readout('water', upAcrossUp, start).used, 3, 'the readout counts only the run across');
  const threeUp = [[0, 0, 0], [0, 0, STORY_MM * 3]];
  assert.equal(lineTotals('water', threeUp, start).reason, 'gravity-climb');
  assert.equal(lineTotals('water', threeUp, { ...start, pull: PUMP[1] }).ok, true, 'into a pump the climb past the lift is pulled');
  const plain = { head: CISTERN_HEAD, gravity: true };
  const pumpUp = Math.floor(PUMP[1] / HEAD_PER_STORY_UP);
  assert.equal(lineTotals('water', [[0, 0, 0], [0, 0, STORY_MM * pumpUp]], { ...plain, pull: PUMP[1] }).ok, true);
  assert.equal(lineTotals('water', [[0, 0, 0], [0, 0, STORY_MM * (pumpUp + 1)]], { ...plain, pull: PUMP[1] }).reason, 'gravity-climb');
  assert.equal(lineTotals('water', [[0, 0, 0], [0, 0, STORY_MM]], plain).reason, 'gravity-climb', 'not into a pump, gravity still never climbs');
  assert.deepEqual(waterPaid(plain, 4, 0), { ok: true, head: 4, lift: 0, charge: 0 });
});

test('head at an outlet: the Arcology water main carries its lift, a pump fed up a climb has less head left', () => {
  const tank = at(1, 'tank', 0, 0, 0, { seed: 4110 });
  const highPump = at(2, 'smallpump', 1, 0, 3);
  const [arcTank, arcPump] = arcologyFx([tank, highPump]);
  assert.equal(builtInLift(arcTank), ARCOLOGY_MAIN_LIFT);
  assert.equal(builtInLift(tank), 0, 'outside the Arcology the tank has no lift');
  assert.deepEqual(headAt([arcTank], [], { module: 1 }), { head: MAIN_HEAD, gravity: true, lift: ARCOLOGY_MAIN_LIFT });
  assert.equal(rolesOf(arcTank, null).find((role) => role.kind === 'source').lift, ARCOLOGY_MAIN_LIFT);
  // A line from the main up three floors into the pump: one floor past the lift
  const feed = { a: { module: 1 }, b: { module: 2 }, points: [[0, 0, 0], [CELL_MM, 0, 0], [CELL_MM, 0, STORY_MM * 3]] };
  const head = pumpHead(arcPump, 'smallpump');
  assert.equal(head, ARCOLOGY_PUMP_HEAD.smallpump);
  assert.equal(headAt([arcTank, arcPump], [feed], { module: 2 }).head, head - HEAD_PER_STORY_UP);
});

// Port spots captured at 0.4.50, before the slabs came off: the main's three outlets and the basic pump's inlet, outlet and feed
const KEPT_PORTS = {
  water: [['water-out', 0, [22, 11.7683, 5.8345]], ['water-out', 1, [11.7061, 22, 5.7422]], ['water-out', 2, [3, 12.379, 5.8817]]],
  pump: [['water-in', 3, [10.6929, 8.1128, 7.9501]], ['water-out', 1, [13.2916, 22, 2.5765]], ['power', 0, [22, 9.662, 2.5313]]],
};
const PORT_SLACK_MM = 1e-3; // captured spots are rounded to this
const SEAT_DEPTH_MM = 0.3; // how far inside a port a part must reach
const SIDE_NORMALS = [[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0]]; // outward normal by side
const KEPT_PARTS = { water: 2, pump: 1 }; // printed parts at 0.4.50: the main's two parts predate this run (REPORT, Run M10)
const KEPT_FAILS = { water: ['wall', 'solid'], pump: [] }; // print checks that already failed at 0.4.50

test('water main and basic pump: no slab from the surface era, they stand on the surface, ports stay on their own fittings, one watertight print', async () => {
  const solids = await getSolids();
  for (const id of ['water', 'pump']) {
    const variant = basicById(id).variant;
    const looked = { ...variant, lk: variant.seed, le: SURFACE_ERA };
    const ops = buildRecipe(looked).ops;
    assert.ok(ops.every((op) => op.group !== 'concrete'), `${id}: no concrete slab or pad`);
    const bounds = ops.map((op) => shapeBounds(op.shape));
    assert.ok(Math.min(...bounds.map((box) => box.min[2])) >= -1e-9 && Math.min(...bounds.map((box) => box.min[2])) < 1e-6, `${id}: stands on the surface`);
    // Nothing floats: every part touches the surface or overlaps another part
    bounds.forEach((box, index) => {
      const grounded = box.min[2] <= 1e-6 || bounds.some((other, at) => at !== index && [0, 1, 2].every((axis) => other.min[axis] <= box.max[axis] + 1e-6 && other.max[axis] >= box.min[axis] - 1e-6));
      assert.ok(grounded, `${id}: part ${index} (${ops[index].group}) floats`);
    });
    const ports = variantMounts(variant);
    assert.deepEqual(ports.map((port) => [port.type, port.side]), KEPT_PORTS[id].map(([type, side]) => [type, side]), `${id}: same ports`);
    ports.forEach((port, index) => assert.ok(port.position.every((value, axis) => Math.abs(value - KEPT_PORTS[id][index][2][axis]) <= PORT_SLACK_MM), `${id}: port ${index} has not moved`));
    // Each port sits on solid of the slabless body: a point just inside it is in a part
    ports.forEach((port, index) => {
      const inside = port.position.map((value, axis) => value - SIDE_NORMALS[port.side][axis] * SEAT_DEPTH_MM);
      assert.ok(bounds.some((box) => [0, 1, 2].every((axis) => box.min[axis] <= inside[axis] && box.max[axis] >= inside[axis])), `${id}: port ${index} sits on its body`);
    });
    const built = solids.buildVariant(looked, { connectors: false, render: false, edges: false });
    const result = checkPrintability(built.solid, { pieces: built.parts });
    assert.equal(built.parts, KEPT_PARTS[id], `${id}: printed parts as before`);
    assert.ok(meshStats(built.solid).watertight, `${id}: watertight`);
    for (const [rule, entry] of Object.entries(result.rules)) assert.ok(entry.status === 'pass' || KEPT_FAILS[id].includes(rule), `${id}: ${rule} ${JSON.stringify(entry)}`);
  }
  // An older pump keeps its slab, so lines drawn on it stay; the water main has none at any era (Run M10A)
  const oldOps = (id) => buildRecipe({ ...basicById(id).variant, lk: basicById(id).variant.seed, le: SURFACE_ERA - 1 }).ops;
  assert.ok(oldOps('pump').some((op) => op.group === 'concrete'), 'pump: an older look keeps its slab');
  assert.ok(oldOps('water').every((op) => op.group !== 'concrete'), 'water: an older look has no slab');
  // A pump outside the Arcology keeps its slab
  const plain = buildRecipe({ ...basicById('pump').variant, seed: 4108 }).ops;
  assert.ok(plain.some((op) => op.group === 'concrete'), 'other pumps keep their slab');
});

test('a climb a snap over the lift: the solver and drawn lines both take it, a real step over neither', () => {
  const slack = (AXIS_TOL_MM / STORY_MM) * 0.9;
  const near = flowHead(5, true, { flat: 1, up: ARCOLOGY_MAIN_LIFT + slack }, ARCOLOGY_MAIN_LIFT);
  assert.ok(near.left >= 0, 'solver takes it');
  assert.equal(waterPaid({ head: 5, gravity: true, lift: ARCOLOGY_MAIN_LIFT }, 5, ARCOLOGY_MAIN_LIFT + slack).ok, true, 'drawn lines take it');
  const over = flowHead(5, true, { flat: 1, up: ARCOLOGY_MAIN_LIFT + 0.2 }, ARCOLOGY_MAIN_LIFT);
  assert.ok(over.left < 0, 'solver refuses a real step');
  assert.equal(waterPaid({ head: 5, gravity: true, lift: ARCOLOGY_MAIN_LIFT }, 5, ARCOLOGY_MAIN_LIFT + 0.2).ok, false, 'drawn lines refuse it');
});
