import test from 'node:test';
import assert from 'node:assert/strict';
import { CORNER_SNAP_MM, CORNER_STEP_MM, CORNER_PROBE_MM, PIVOT_OFF_MM, DRAWABLE_MM, PASS_PROTRUDE_MM, HEAD_PER_CELL, HEAD_PER_STORY_UP } from '../js/config.js';
import { CELL_MM, STORY_MM, WIRE_BUDGET_CELLS, WIRE_BENDS, PIPE_BENDS, PIPE_LENGTH_CELLS, WIRE_CUT_MM, GRAVITY_HEAD, WATER_SOURCES } from '../js/config.js';
import { normalizeVariant, FAMILIES } from '../js/core/catalog.js';
import { buildRecipe } from '../js/core/recipes.js';
import { shapeBounds } from '../js/core/wires.js';
import { packProfiles, INSET_BALCONY, INSET_BALCONY_OUT, BULGE_BALCONY, WRAP } from '../js/core/profiles.js';
import { stringContext, toLocal } from '../js/core/strings.js';
import { probeSurface, groupAt } from '../js/core/mounts.js';
import { box, inShape } from '../js/core/kit.js';
import { checkSegment, checkLine, lineTotals, insideDepth, blockingAt, pipeRuns, headAt, wireUsedAt, measureLine, readout, segmentTilt, cornerPivot, solidAt, surfaceOwners, nearSurface, nearWall, stemLine } from '../js/core/drawn.js';
import { settlePivot } from '../js/core/prewire.js';
import { serviceBase, checkWiring, parseWiring, withConnection, withCut, emptyWiring, wiringProblems } from '../js/core/wiring.js';
import { planServices } from '../js/core/services.js';
import { powerRole } from '../js/core/power.js';

const part = (id, family, fp, h, x, y, z, extra = {}) => ({ ...normalizeVariant({ family, fp, h, seed: 7, mask: 15, roof: false, ...extra }), id, x, y, z, rot: 0 });
const MID_Z = STORY_MM / 2; // half a story up
const cells = (count) => count * CELL_MM;

// A lone core block; its walls are probed near a corner, clear of the recessed panel
const BLOCK = [part(1, 'core', '1x1', 1, 0, 0, 0)];
const blockContext = stringContext(BLOCK);
function wall(axis) {
  const start = axis === 0 ? [-cells(1), cells(0.2), MID_Z] : [cells(0.2), -cells(1), MID_Z];
  const direction = axis === 0 ? [1, 0, 0] : [0, 1, 0];
  const hit = probeSurface(blockContext.opsOf(BLOCK[0]), start, direction, cells(2));
  return hit.point[axis];
}

test('a wire straight through a body is refused, grazing a corner is allowed', () => {
  const through = checkSegment(blockContext, 'power', [-cells(1), cells(0.5), MID_Z], [cells(2), cells(0.5), MID_Z]);
  assert.deepEqual([through.ok, through.reason, through.blocker], [false, 'blocked', 1]);
  // Corner at the two real walls; a 45 degree line cutting it by c mm runs c times root 2 inside
  const cornerX = wall(0);
  const cornerY = wall(1);
  const cutting = (depth) => [[cornerX - cells(0.5), cornerY + depth + cells(0.5), MID_Z], [cornerX + depth + cells(0.5), cornerY - cells(0.5), MID_Z]];
  const graze = cutting(WIRE_CUT_MM / 4);
  assert.ok(insideDepth(blockContext, ...graze).mm > 0, 'the graze does enter the body');
  assert.equal(checkSegment(blockContext, 'power', ...graze).ok, true);
  assert.equal(checkSegment(blockContext, 'power', ...cutting(WIRE_CUT_MM * 2)).reason, 'blocked');
  // A wire may not dip into the plinth
  assert.equal(checkSegment(blockContext, 'power', [-cells(1), 0, 2], [-cells(2), 0, -1]).reason, 'plinth');
});

test('wire budget: 8 cells of straight length and 4 bends', () => {
  const far = [-cells(3), -cells(3), MID_Z];
  const straight = (count) => [far, [far[0] - cells(count), far[1], far[2]]];
  assert.equal(lineTotals('power', straight(WIRE_BUDGET_CELLS)).ok, true);
  assert.equal(lineTotals('power', straight(WIRE_BUDGET_CELLS + 0.2)).reason, 'over-budget');
  assert.equal(lineTotals('power', straight(5), { used: 3.5 }).reason, 'over-budget', 'upstream cells count');
  const zigzag = (bends) => Array.from({ length: bends + 2 }, (unused, index) => [far[0] - index * 5, far[1] + (index % 2) * 5, far[2]]);
  assert.equal(lineTotals('power', zigzag(WIRE_BENDS)).ok, true);
  assert.equal(lineTotals('power', zigzag(WIRE_BENDS + 1)).reason, 'too-many-bends');
  assert.deepEqual(readout('power', straight(3), { used: 0.5 }), { kind: 'length', used: 3.5, limit: WIRE_BUDGET_CELLS, bends: 0, bendLimit: WIRE_BENDS });
});

test('pipes: straight or slanted runs along a surface, one hop across a gap, never off the wall', () => {
  const wallX = wall(0);
  const at = (y, z) => [wallX - 1, y, z];
  assert.equal(checkSegment(blockContext, 'water', at(5, 5), at(5, 20)).kind, 'run', 'up the wall');
  assert.equal(checkSegment(blockContext, 'water', at(5, 5), at(20, 5)).kind, 'run', 'sideways along the wall');
  assert.equal(checkSegment(blockContext, 'water', at(5, 5), at(20, 20)).kind, 'run', 'slanted along the wall');
  assert.equal(checkSegment(blockContext, 'water', at(5, 5), [wallX - 15, 20, 20]).ok, false, 'a slant out into the air');
  assert.equal(checkSegment(blockContext, 'water', [-cells(2), 0, 0.5], [-cells(4), 0, 0.5]).kind, 'run', 'along the plinth');
  // Two blocks two cells apart: one straight hop, not three
  const pair = [part(1, 'core', '1x1', 1, 0, 0, 0), part(2, 'core', '1x1', 1, 3, 0, 0)];
  const context = stringContext(pair);
  // Faces probed in each block's own frame, near a corner
  const nearY = cells(0.2);
  const leftFace = probeSurface(context.opsOf(pair[0]), [cells(2), nearY, MID_Z], [-1, 0, 0], cells(2)).point[0];
  const rightFace = cells(3) + probeSurface(context.opsOf(pair[1]), [-cells(1), nearY, MID_Z], [1, 0, 0], cells(2)).point[0];
  assert.equal(checkSegment(context, 'water', [leftFace + 0.5, nearY, MID_Z], [rightFace - 0.5, nearY, MID_Z + 3]).kind, 'hop');
  const wide = [part(1, 'core', '1x1', 1, 0, 0, 0), part(2, 'core', '1x1', 1, 5, 0, 0)];
  const wideContext = stringContext(wide);
  const farFace = cells(5) + probeSurface(wideContext.opsOf(wide[1]), [-cells(1), nearY, MID_Z], [1, 0, 0], cells(2)).point[0];
  assert.equal(checkSegment(wideContext, 'water', [leftFace + 0.5, nearY, MID_Z], [farFace - 0.5, nearY, MID_Z]).reason, 'hop-too-long');
  // Ghost snapping offers the three straight runs, nearest first
  assert.deepEqual(pipeRuns([0, 0, 0], [3, 10, 1])[0], [0, 10, 0]);
});

test('pipe head: sideways 1 per cell, up 2 per story, down free; bends and length capped', () => {
  const start = [0, 0, 0];
  const route = [start, [0, 0, 2 * STORY_MM], [cells(3), 0, 2 * STORY_MM], [cells(3), 0, 0], [cells(4), 0, 0]];
  assert.equal(measureLine(route).head, 2 * 2 + 3 + 0 + 1);
  assert.deepEqual(route.slice(1).map((point, index) => segmentTilt(route[index], point)), ['up', 'side', 'down', 'side']);
  assert.equal(lineTotals('water', route, { head: 8 }).ok, true);
  assert.equal(lineTotals('water', route, { head: 7.9 }).reason, 'out-of-head');
  assert.equal(lineTotals('water', [start, [cells(2), 0, 0]], { head: GRAVITY_HEAD, gravity: true }).ok, true);
  assert.equal(lineTotals('water', [start, [0, 0, 5]], { head: GRAVITY_HEAD, gravity: true }).reason, 'gravity-climb');
  const bends = Array.from({ length: PIPE_BENDS + 3 }, (unused, index) => [index * 2, 0, 0]);
  assert.equal(lineTotals('water', bends, { head: 99 }).reason, 'too-many-bends');
  assert.equal(lineTotals('water', [start, [cells(PIPE_LENGTH_CELLS + 1), 0, 0]], { head: 99 }).reason, 'too-long');
});

test('head at an outlet: pumps and sources give their own, others pass on what reaches them', () => {
  const pump = part(1, 'smallpump', '1x1', 1, 0, 0, 0);
  const home = part(2, 'housing', '1x1', 1, 2, 0, 0);
  const spring = part(3, 'spring', '1x1', 1, -3, -3, 0);
  const modules = [pump, home, spring];
  assert.deepEqual(headAt(modules, [], { module: 1 }), { head: WATER_SOURCES.smallpump[1], gravity: false });
  assert.deepEqual(headAt(modules, [], { module: 3 }), { head: GRAVITY_HEAD, gravity: true });
  const feed = { a: { module: 1 }, b: { module: 2 }, points: [[0, 0, 0], [cells(2), 0, 0], [cells(2), 0, STORY_MM]] };
  assert.deepEqual(headAt(modules, [feed], { module: 2 }), { head: WATER_SOURCES.smallpump[1] - 2 - 2, gravity: false });
  assert.deepEqual(headAt(modules, [], { module: 2, roof: true }), { head: GRAVITY_HEAD, gravity: true }, 'a gutter is gravity water');
});

test('wire budget resets at a source or relay, and runs on through consumers', () => {
  const generator = part(1, 'generator', '1x1', 1, 0, 0, 0);
  const first = part(2, 'housing', '1x1', 1, 3, 0, 0);
  const second = part(3, 'housing', '1x1', 1, 6, 0, 0);
  const relay = part(4, 'powerroom', '1x1', 1, 0, 4, 0);
  const modules = [generator, first, second, relay];
  const line = (a, b, length) => ({ a: { module: a }, b: { module: b }, points: [[0, 0, 0], [cells(length), 0, 0]] });
  const roleOf = (instance) => (instance ? powerRole(instance) : null);
  assert.equal(wireUsedAt(modules, [], 1, roleOf), 0);
  assert.equal(wireUsedAt(modules, [line(1, 2, 5)], 2, roleOf), 5);
  assert.equal(wireUsedAt(modules, [line(1, 2, 5), line(2, 3, 2)], 3, roleOf), 7);
  // Through the relay the count starts again
  assert.equal(wireUsedAt(modules, [line(1, 4, 6), line(4, 2, 2)], 2, roleOf), 2);
  assert.equal(wireUsedAt(modules, [], 4, roleOf), 0);
});

// Generator and a house three cells apart with a clear gap
const GENERATOR = part(1, 'generator', '1x1', 1, 0, 0, 0);
const HOUSE = part(2, 'housing', '1x1', 1, 3, 0, 0);
const PAIR = [GENERATOR, HOUSE];
const pairBase = serviceBase(PAIR);
const facing = (module, side) => pairBase.mounts.filter((port) => port.module === module && port.type === 'power' && port.active).sort((first, second) => side * (second.position[0] - first.position[0]))[0];

test('a drawn wire is checked by the same rules and carries power with automatic lines off', () => {
  const from = facing(1, 1);
  const to = facing(2, -1);
  const middle = [from.position[0], from.position[1], from.position[2] + 2]; // a pivot on the wall above the start port
  const connection = { a: { module: 1, index: from.index }, b: { module: 2, index: to.index }, type: 'power', pivots: [middle] };
  const wiring = withConnection(emptyWiring(), connection);
  const checked = checkWiring(pairBase, wiring);
  assert.equal(checked.connections[0].ok, true, checked.connections[0].reason);
  assert.deepEqual(wiringProblems(pairBase, wiring), []);
  const services = planServices(PAIR, 'drawn', { base: pairBase, wiring, auto: false });
  assert.equal(services.wires.length >= 1, true);
  assert.equal(services.power.consumers[2].status, 'full');
  const bare = planServices(PAIR, 'drawn', { base: serviceBase(PAIR), wiring: emptyWiring(), auto: false });
  assert.equal(bare.wires.length, 0, 'no automatic wires');
  // Too many pivots: the validator refuses it too
  const twisty = { ...connection, pivots: Array.from({ length: WIRE_BENDS + 1 }, (unused, index) => [middle[0], middle[1] - 1 - index, middle[2] + index]) };
  assert.equal(wiringProblems(pairBase, withConnection(emptyWiring(), twisty))[0].reason, 'too-many-bends');
  // A line through a module body is refused
  const through = { ...connection, pivots: [[GENERATOR.x * CELL_MM + cells(0.5), cells(0.5), MID_Z]] };
  assert.equal(checkLine(pairBase.context, 'power', [from.position, ...through.pivots, to.position]).reason, 'blocked');
});

test('a layout keeps its pivots through saving, and cutting removes the drawn line', () => {
  const connection = { a: { module: 1, index: 0 }, b: { module: 2, index: 1 }, type: 'power', pivots: [[1, 2, 3], [4.5, 5, 6]] };
  const wiring = withConnection(emptyWiring(), connection);
  const back = parseWiring(JSON.parse(JSON.stringify(wiring)));
  assert.deepEqual(back, wiring);
  assert.equal(parseWiring({ connections: [{ ...connection, pivots: [[1, 2]] }], cuts: [] }), null);
  assert.deepEqual(parseWiring({ connections: [{ a: connection.a, b: connection.b, type: 'power' }], cuts: [] }).connections[0].pivots, undefined, 'automatic style connections stay as they were');
  const cut = withCut(back, connection.a, connection.b, 'power', true);
  assert.equal(cut.connections.length, 0);
});

test('a pivot near a wall edge becomes one corner bend that hugs the edge', () => {
  const wallX = wall(0);
  const wallY = wall(1);
  const face = (y) => [wallX, y, MID_Z];
  const near = cornerPivot(blockContext, face(wallY + CORNER_SNAP_MM - 1), [-1, 0, 0]);
  assert.ok(near, 'near the edge it wraps');
  assert.ok(Math.abs(near.point[0] - (wallX - PIVOT_OFF_MM)) < 1e-6, 'off the face it was placed on');
  assert.ok(near.point[1] < wallY && near.point[1] > wallY - PIVOT_OFF_MM - CORNER_STEP_MM, 'just past the edge');
  assert.deepEqual(near.round, [1, 0, 0], 'the line turns round onto the side wall');
  assert.equal(solidAt(blockContext, near.point), false);
  // Round the corner: pivot to a point along the side wall, one bend
  const along = [wallX + cells(0.5), wallY - PIVOT_OFF_MM, MID_Z];
  const line = [face(wallY + cells(0.4)).map((value, axis) => (axis === 0 ? value - PIVOT_OFF_MM : value)), near.point, along];
  assert.equal(checkLine(blockContext, 'power', line).ok, true);
  assert.equal(measureLine(line).bends, 1, 'a corner costs one pivot');
  assert.equal(cornerPivot(blockContext, face(wallY + CORNER_SNAP_MM + 2), [-1, 0, 0]), null, 'past the snap distance it stays a plain pivot');
  // The roof edge wraps down the facade
  const roof = probeSurface(blockContext.opsOf(BLOCK[0]), [cells(0.5), cells(0.5), STORY_MM * 2], [0, 0, -1], STORY_MM * 2).point[2];
  const top = cornerPivot(blockContext, [wallX + 1, cells(0.5), roof], [0, 0, 1]);
  assert.ok(top && top.point[0] < wallX && top.point[2] > roof, 'over the roof edge');
  assert.deepEqual(top.round, [0, 0, -1], 'down the facade');
});

test('window jambs and the plinth do not make corners', () => {
  const wallX = wall(0);
  // Probe across the face for spots that are solid at the face but open just inside: window openings
  const openings = [];
  for (let y = 1; y < cells(1) - 1; y += 0.5) {
    const solid = solidAt(blockContext, [wallX + CORNER_PROBE_MM, y, MID_Z]);
    if (!solid) openings.push(y);
  }
  assert.ok(openings.length > 0, 'the core has openings on this face');
  const jamb = openings[0] - 1;
  const result = cornerPivot(blockContext, [wallX, jamb, MID_Z], [-1, 0, 0]);
  assert.ok(!result || result.point[1] < wall(1), 'a jamb never takes the bend');
  assert.equal(cornerPivot(blockContext, [-cells(3), 0, 0], [0, 0, 1]), null, 'the plinth top has no edge');
});

test('a pipe hops a gap only between separate masses', () => {
  const boxes = (second) => [{ min: [0, 0, 0], max: [10, 10, 10], module: 1 }, { min: [30, 0, 0], max: [40, 10, 10], module: second }];
  const context = (second) => ({ boxes: boxes(second), byId: new Map() });
  const from = [10.5, 5, 5];
  const to = [29.5, 5, 8];
  assert.equal(checkSegment(context(2), 'water', from, to).kind, 'hop', 'two modules: a slight diagonal hop is fine');
  assert.equal(checkSegment(context(1), 'water', from, to).reason, 'not-straight', 'one module across its own recess: run round it');
  assert.deepEqual([...surfaceOwners(context(2), from)], [1]);
});

test('climbing pipe segments are told apart from level and falling ones', () => {
  assert.equal(segmentTilt([0, 0, 0], [0, 0, STORY_MM]), 'up');
  assert.equal(segmentTilt([0, 0, STORY_MM], [0, 0, 0]), 'down');
  assert.equal(segmentTilt([0, 0, 0], [cells(2), 0, 0]), 'side');
});

test('a pivot must sit on the real wall, not the cell box in front of a recess', () => {
  const wallX = wall(0);
  // The core's face has openings with the solid set back behind them
  // Middle of the widest opening across the face
  let widest = { from: 0, length: 0 };
  let run = null;
  for (let y = 1; y < cells(1) - 1; y += 0.5) {
    const open = !solidAt(blockContext, [wallX + CORNER_PROBE_MM, y, MID_Z]);
    if (open && run === null) run = y;
    if (!open && run !== null) {
      if (y - run > widest.length) widest = { from: run, length: y - run };
      run = null;
    }
  }
  assert.ok(widest.length > 0, 'the core face has an opening');
  const opening = widest.from + widest.length / 2;
  const floating = [wallX - (DRAWABLE_MM - 0.2), opening, MID_Z];
  assert.equal(nearSurface(blockContext, floating, DRAWABLE_MM), true, 'the cell box says near');
  assert.equal(nearWall(blockContext, floating), false, 'the real wall is set back too far');
  const settled = settlePivot(blockContext, floating);
  assert.ok(settled[0] > floating[0], 'settling moves it in toward the recessed wall');
  assert.equal(nearWall(blockContext, settled), true);
  assert.equal(solidAt(blockContext, settled), false);
  const far = [wallX - cells(1), opening, MID_Z];
  const line = [far, floating, [floating[0], floating[1], MID_Z + 5]];
  assert.equal(checkLine(blockContext, 'power', line).reason, 'off-surface');
});

test('a line never joins two ports on the same module, drawn or not', () => {
  const ports = pairBase.mounts.filter((port) => port.module === 1 && port.type === 'power');
  assert.ok(ports.length >= 2, 'the first block has two power ports');
  const [first, second] = ports;
  const drawn = { a: { module: 1, index: first.index }, b: { module: 1, index: second.index }, type: 'power', pivots: [] };
  assert.equal(checkWiring(pairBase, withConnection(emptyWiring(), drawn)).connections[0].reason, 'same-part');
  const { pivots, ...plain } = drawn;
  assert.equal(checkWiring(pairBase, withConnection(emptyWiring(), plain)).connections[0].reason, 'same-part');
});

test('low parts and thin slabs outside the body never block a line; the body still does', () => {
  const body = { group: 'concrete', cut: false, shape: box(0, 0, 0, 20, 20, 25) };
  const hollow = { group: 'concrete', cut: true, shape: box(2, 2, 3, 18, 18, 25) };
  const floor = { group: 'concrete', cut: false, shape: box(2, 2, 12, 18, 18, 15) };
  const sill = { group: 'concrete', cut: false, shape: box(20, 5, 10, 22, 15, 13) };
  const deck = { group: 'concrete', cut: false, shape: box(20, 0, 0, 30, 20, 3) };
  const parapet = { group: 'concrete', cut: false, shape: box(28.4, 0, 0, 30, 20, 8.5) };
  const ops = [body, hollow, floor, sill, deck, parapet];
  assert.equal(groupAt(ops, [21, 10, 11]), 'concrete');
  assert.equal(blockingAt(ops, [21, 10, 11]), null);
  assert.equal(blockingAt(ops, [25, 10, 1.5]), null);
  assert.equal(blockingAt(ops, [29, 10, 6]), 'concrete');
  assert.equal(blockingAt(ops, [1, 10, 10]), 'concrete');
  // A thin floor inside the body still blocks
  assert.equal(blockingAt(ops, [10, 10, 13]), 'concrete');
  // A module of thin parts only blocks nothing
  assert.equal(blockingAt([deck], [25, 10, 1.5]), null);
});

test('every penthouse balcony is flagged and passed by wires and pipes alike', () => {
  const kinds = [INSET_BALCONY, INSET_BALCONY_OUT, BULGE_BALCONY, WRAP];
  const grid = 5; // samples per axis inside each balcony part
  let checked = 0;
  let drawnThrough = 0;
  for (const fp of FAMILIES.penthouse.footprints) {
    for (let h = FAMILIES.penthouse.minStories; h <= FAMILIES.penthouse.maxStories; h++) {
      for (const kind of kinds) {
        for (const roof of [false, true]) {
          for (let seed = 1; seed <= 4; seed++) {
            const variant = normalizeVariant({ family: 'penthouse', fp, h, seed, mask: 15, roof, prof: packProfiles([kind, kind, 0, 0]) });
            if (!variant.prof) continue;
            const { ops } = buildRecipe(variant);
            const balconies = ops.filter((op) => op.pass);
            assert.ok(balconies.length > 0, `${fp} h${h} kind ${kind} has flagged balconies`);
            const others = ops.filter((op) => !op.pass);
            const instance = { ...variant, id: 1, x: 0, y: 0, z: 0, rot: 0 };
            const context = stringContext([instance]);
            for (const op of balconies) {
              const bounds = shapeBounds(op.shape);
              for (let i = 0; i < grid; i++) for (let j = 0; j < grid; j++) for (let k = 0; k < grid; k++) {
                const point = [i, j, k].map((step, axis) => bounds.min[axis] + ((step + 0.5) / grid) * (bounds.max[axis] - bounds.min[axis]));
                if (!groupAt([op], point) || groupAt(others, point)) continue;
                checked++;
                assert.equal(blockingAt(ops, point), null, `${fp} h${h} kind ${kind} roof ${roof} seed ${seed} at ${point}`);
                // A short vertical wire through the balcony alone
                const from = [point[0], point[1], point[2] - 2];
                const to = [point[0], point[1], point[2] + 2];
                if (groupAt(others, from) || groupAt(others, to) || from[2] < 0) continue;
                const wire = checkSegment(context, 'power', from, to);
                assert.equal(wire.ok, true, `wire through ${fp} h${h} kind ${kind}: ${wire.reason}`);
                assert.notEqual(checkSegment(context, 'water', from, to).reason, 'blocked');
                drawnThrough++;
              }
            }
          }
        }
      }
    }
  }
  assert.ok(checked > 1000 && drawnThrough > 100, `${checked} points, ${drawnThrough} segments`);
});

test('a pipe from a studio inlet down past two lips to the pump room below takes 2 bends or fewer', () => {
  const pump = { ...normalizeVariant({ family: 'pumproom', fp: '1x1', h: 1, seed: 1, mask: 15, roof: false }), id: 1, x: 0, y: 0, z: 0, rot: 0 };
  const studio = { ...normalizeVariant({ family: 'studio', fp: '1x1', h: 1, seed: 1, mask: 15, roof: false }), id: 2, x: 0, y: 0, z: 1, rot: 0 };
  // Two lips 3.6 mm tall (taller than a low part) on the set back pump room wall
  const lipsOf = (wallY, depth) => [6, 11].map((low) => ({ group: 'concrete', cut: false, shape: box(0, wallY, low, 25, wallY + depth, low + 3.6) }));
  const drawn = (depth) => {
    const base = serviceBase([pump, studio]);
    const inlet = base.mounts.find((port) => port.module === 2 && port.type === 'water-in' && port.active);
    const outlet = base.mounts.find((port) => port.module === 1 && port.type === 'water-out' && port.active && port.side === inlet.side);
    assert.ok(inlet && outlet && inlet.side === 1, 'inlet and pumped outlet on the same side');
    const lips = lipsOf(outlet.position[1], depth);
    const plain = base.context.opsOf;
    const made = new Map();
    base.context.opsOf = (instance) => {
      if (!made.has(instance.id)) made.set(instance.id, instance.id === pump.id ? [...plain(instance), ...lips] : plain(instance));
      return made.get(instance.id);
    };
    // Out from the outlet, a slant up past both lips, then up the studio face into its inlet
    const pivots = [[outlet.position[0], outlet.position[1] + 2, outlet.position[2]], [inlet.position[0], inlet.position[1] + 0.35, 20]];
    const wiring = withConnection(emptyWiring(), { a: { module: 1, index: outlet.index }, b: { module: 2, index: inlet.index }, type: 'water', pivots });
    return { lips, pivots, inlet, outlet, result: checkWiring(base, wiring).connections[0] };
  };
  const { lips, pivots, inlet, outlet, result } = drawn(PASS_PROTRUDE_MM - 0.5);
  assert.equal(result.ok, true, result.reason);
  assert.ok(pivots.length <= 2);
  assert.ok(outlet.position[2] < inlet.position[2], 'the inlet is above the source');
  // The slant really goes through both lips, inside the pump room's cell
  const along = Array.from({ length: 401 }, (unused, step) => pivots[0].map((value, axis) => value + ((pivots[1][axis] - value) * step) / 400));
  for (const lip of lips) assert.ok(along.some((point) => inShape(lip.shape, toLocal(pump, point)) && point[1] < cells(1)), 'passes a lip');
  // Parts as deep as the protrusion limit block again
  assert.equal(drawn(PASS_PROTRUDE_MM + 0.5).result.reason, 'blocked');
});

test('a slanted pipe along a wall spends 1 head per cell sideways and 2 per story up', () => {
  const wallX = wall(0);
  const from = [wallX - 1, 3, 3];
  const to = [wallX - 1, 22, 22];
  assert.equal(checkSegment(blockContext, 'water', from, to).kind, 'run');
  const head = measureLine([from, to]).head;
  assert.ok(Math.abs(head - ((19 / CELL_MM) * HEAD_PER_CELL + (19 / STORY_MM) * HEAD_PER_STORY_UP)) < 1e-9);
  assert.equal(lineTotals('water', [from, to], { head: head - 0.1 }).reason, 'out-of-head');
  assert.equal(lineTotals('water', [to, from], { head: (19 / CELL_MM) * HEAD_PER_CELL }).ok, true, 'falling costs only the sideways part');
});

test('the segment into a port may leave the wall to reach its stem tip, never through a body', () => {
  const wallX = wall(0);
  // Port with a long stem on the core wall; a pivot just past its tip is off every wall
  const port = { position: [wallX, 5, 8], normal: [-1, 0, 0], stemMm: 6 };
  const other = { position: [wallX, 20, 8], normal: [-1, 0, 0] };
  const tipPivot = [wallX - 7, 5, 8];
  const wallPivot = [wallX - PIVOT_OFF_MM, 20, 16];
  assert.equal(nearWall(blockContext, tipPivot), false, 'the tip pivot hangs in the air');
  const points = [other.position, wallPivot, tipPivot, port.position];
  assert.equal(checkLine(blockContext, 'water', points, {}, [stemLine(other), stemLine(port)]).ok, true);
  assert.equal(checkLine(blockContext, 'water', points).reason, 'off-surface', 'without the stem it is midair');
  // Through the block to the far side is still refused
  const farSide = [wallX + cells(1) + 2, 5, 8];
  assert.equal(checkLine(blockContext, 'water', [farSide, tipPivot, port.position], {}, [stemLine({ position: farSide, normal: [1, 0, 0] }), stemLine(port)]).reason, 'blocked');
});
