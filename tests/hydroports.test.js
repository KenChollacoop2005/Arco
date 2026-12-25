import test from 'node:test';
import assert from 'node:assert/strict';
import { CELL_MM, LOOK_ERA, PIECE_ID_BASE } from '../js/config.js';
import { basicById, coreInstance } from '../js/core/arcology.js';
import { buildRecipe } from '../js/core/recipes.js';
import { groupAt } from '../js/core/kit.js';
import { structureMounts, variantMounts, coveredEnds, GROUPED, withPortCarriers, bridgeHydroSpots } from '../js/core/mounts.js';
import { instancePose, poseApply } from '../js/core/grid.js';
import { withoutCoveredLines } from '../js/core/wiring.js';
import { planServices } from '../js/core/services.js';
import { slotLayout, withLinks, plotLook } from '../js/core/plots.js';
import { playablePort } from '../js/core/portview.js';
import { isPvcLook, bridgeHydroPlan, hydroLight, BRIDGE_HYDRO_LOOKS } from '../js/core/hydrolooks.js';
import { PVC_PIPE_MM, PVC_PLANT_LIFT_MM } from '../js/core/hydroplan.js';
import { boundsOf } from '../js/core/facefit.js';
import { floatingParts, clippingParts } from './lookchecks.js';

const SEEDS = Array.from({ length: 120 }, (_, index) => ((index + 1) * 15485863) % 4294967291);
const ROLES = ['container', 'table', 'support', 'pipe', 'wire', 'fitting', 'light', 'decor']; // Ken, Run M9B: every part a hydroponic look may have
const SLAB = { height: 1.0, share: 0.2 }; // a part this low and this wide on the ground reads as a slab
const plain = (id, extra = {}) => ({ ...basicById(id).variant, id: 1001, x: 0, y: 0, z: 0, rot: 0, le: LOOK_ERA, ...extra });
const isFull = (variant) => variant.seed === basicById('hydrofull').variant.seed;
const bridged = (lk, bp, bw) => plain('hydro', { lk, bp, bw, bj: 0, bq: 0 });

// Every look in every mode: standalone, linked, the full tank and PVC, and on a bridge or arch deck
function everyLook() {
  const looks = [];
  for (const seed of SEEDS) {
    const pvc = isPvcLook(seed, LOOK_ERA);
    looks.push({ name: `hydro${pvc ? ' pvc' : ''} ${seed}`, variant: plain('hydro', { lk: seed }) });
    looks.push({ name: `hydro linked${pvc ? ' pvc' : ''} ${seed}`, variant: plain('hydro', { lk: seed, hl: 5 }) });
    looks.push({ name: `hydrofull${pvc ? ' pvc' : ''} ${seed}`, variant: plain('hydrofull', { lk: seed }) });
  }
  SEEDS.slice(0, 60).forEach((seed, index) => {
    const [bp, bw] = [1 + (index % 2), 35 + (index % 6)];
    looks.push({ name: `bridge ${bridgeHydroPlan(seed, bw).look} ${seed}`, variant: bridged(seed, bp, bw), bridge: { bp, bw } });
  });
  return looks;
}
const LOOKS = everyLook();
const opsOf = (variant) => buildRecipe(variant, 0.1).ops;

// Ken, Run M9B: no slab, platform or port box; containers stand on the surface
test('every hydroponic look is only containers, tables, supports, pipes, wires, fittings, lights and plant decor, with no slab', () => {
  for (const { name, variant } of LOOKS) {
    const ops = opsOf(variant);
    for (const op of ops.filter((each) => !each.cut)) {
      assert.ok(ROLES.includes(op.role), `${name}: a ${op.group} part with no allowed role (${op.role})`);
      const bounds = boundsOf(op.shape);
      assert.ok(bounds.min[2] >= -1e-6, `${name}: ${op.group} under the surface`);
      const area = (bounds.max[0] - bounds.min[0]) * (bounds.max[1] - bounds.min[1]);
      const slab = bounds.min[2] <= 1e-6 && bounds.max[2] - bounds.min[2] <= SLAB.height && area >= SLAB.share * CELL_MM * CELL_MM;
      assert.ok(!slab || op.role === 'container', `${name}: ${op.group} ${op.role} is a slab on the surface`);
    }
    assert.ok(!ops.some((op) => !op.cut && op.group === 'concrete' && boundsOf(op.shape).max[2] <= 2.6 && boundsOf(op.shape).min[2] <= 1e-6), `${name}: no paving`);
    // Containers, tables and supports reach the surface
    const grounded = ops.filter((op) => !op.cut && ['container', 'support'].includes(op.role) && boundsOf(op.shape).min[2] <= 1e-6);
    assert.ok(grounded.length > 0, `${name}: stands on the surface`);
    assert.deepEqual(floatingParts(ops), [], `${name}: floating`);
    assert.deepEqual(clippingParts(ops), [], `${name}: clipping`);
  }
});

test('the powered light stands on the surface or on the piece, never on paving', () => {
  for (const seed of SEEDS.slice(0, 40)) {
    for (const variant of [plain('hydro', { lk: seed }), plain('hydrofull', { lk: seed })]) {
      const light = hydroLight(variant);
      for (const { shape } of light.ops) assert.ok(boundsOf(shape).min[2] >= -1e-6, `${seed} ${light.kind}`);
    }
  }
});

// Ken, Run M10: a port sits on a solid container face, like a planter's; never on a post, a disc, a pipe or a gap
const BEHIND_MM = 0.15; // probe depth behind a port face
const onContainer = (ops, port) => groupAt(ops.filter((op) => !op.cut && op.role === 'container'), port.position.map((value, axis) => value - port.normal[axis] * BEHIND_MM));
test('every port sits on a container face: each Scrappy look, the PVC tables and the full tank, and both bridge ports', () => {
  for (const { name, variant, bridge } of LOOKS) {
    if (variant.hl) continue;
    const ops = opsOf(variant);
    if (bridge) {
      const spots = bridgeHydroSpots(variant);
      for (const kind of ['water', 'power']) assert.ok(spots[kind] && onContainer(ops, spots[kind]), `${name}: ${kind} on a container end`);
      continue;
    }
    const ports = variantMounts(variant);
    assert.equal(ports.length, isFull(variant) ? 12 : 4, `${name}: every port placed`);
    for (const port of ports) assert.ok(onContainer(ops, port), `${name}: port ${port.index} (${port.type}) on a container`);
  }
});

// Ken, Run M10: a side with no port shows nothing; the Scrappy hydroponic has only water in and power
test('nothing sticks out past the containers where no port shows: no end fittings, and PVC tanks only at shown ports', () => {
  for (const { name, variant, bridge } of LOOKS) {
    if (bridge || variant.hl) continue;
    assert.deepEqual([...new Set(variantMounts(variant).map((port) => port.type))].sort(), isFull(variant) ? ['power', 'water-in', 'water-out'] : ['power', 'water-in'], `${name}: port kinds`);
    if (isPvcLook(variant.lk, LOOK_ERA)) {
      // Two spots shown: their tank or box only, nothing at the other spots
      const ports = variantMounts(variant);
      const shown = opsOf({ ...variant, hq: 3 });
      for (const port of ports) assert.equal(!!onContainer(shown, port), port.index < 2, `${name}: spot ${port.index} ${port.index < 2 ? 'has' : 'has no'} its carrier`);
      assert.equal(opsOf({ ...variant, hq: 0 }).filter((op) => ['tinBlue', 'tinGrey'].includes(op.group) && op.role === 'container' && boundsOf(op.shape).min[2] <= 1e-6 && boundsOf(op.shape).max[0] - boundsOf(op.shape).min[0] < 4).length, 0, `${name}: none shown, no carriers`);
      continue;
    }
    if (isFull(variant)) continue;
    // A vessel: no pipe, wire or fitting past the containers' reach
    const ops = opsOf(variant).filter((op) => !op.cut);
    const containers = ops.filter((op) => op.role === 'container').map((op) => boundsOf(op.shape));
    const reach = [0, 1].map((axis) => [Math.min(...containers.map((box) => box.min[axis])), Math.max(...containers.map((box) => box.max[axis]))]);
    for (const op of ops.filter((each) => ['pipe', 'wire', 'fitting'].includes(each.role))) {
      const bounds = boundsOf(op.shape);
      assert.ok([0, 1].every((axis) => bounds.min[axis] >= reach[axis][0] - 1e-6 && bounds.max[axis] <= reach[axis][1] + 1e-6), `${name}: ${op.group} ${op.role} sticks out`);
    }
  }
});

// A placed PVC unit's carriers follow the ports its bed shows
test('a lone PVC unit draws a carrier at its shown water inlet and power feed only', () => {
  const core = coreInstance([-4, -4]);
  const seed = SEEDS.find((each) => isPvcLook(each, LOOK_ERA));
  const lone = { ...basicById('hydro').variant, id: PIECE_ID_BASE + 1, x: 3, y: 3, z: 0, rot: 0, pid: 1, lk: seed, le: LOOK_ERA };
  const [, shown] = withPortCarriers([core, lone]);
  const open = structureMounts([core, lone]).filter((port) => port.module === lone.id && port.active && !port.reason);
  assert.deepEqual(open.map((port) => port.type).sort(), ['power', 'water-in']);
  assert.equal(shown.hq, open.reduce((bits, port) => bits | (1 << port.index), 0));
});

// Run M10: carriers are judged against the PVC unit's neighbours only, with the same result as the whole build
test('PVC carriers in a crowded build show the same ports as the whole build gives', () => {
  const pvc = SEEDS.filter((each) => isPvcLook(each, LOOK_ERA));
  const modules = [coreInstance([0, 0])];
  let id = PIECE_ID_BASE;
  for (let x = -3; x <= 3; x++) {
    for (let y = -3; y <= 3; y++) {
      if (x === 0 && y === 0) continue;
      const kind = (x + y + 6) % 3 === 0 ? 'hydro' : (x * y) % 2 === 0 ? 'home' : 'hydrofull';
      modules.push({ ...basicById(kind).variant, id: ++id, x, y, z: 0, rot: (x + y + 6) % 4, ...(kind === 'home' ? {} : { pid: id, lk: pvc[id % pvc.length], le: LOOK_ERA }) });
      if (kind === 'home') modules.push({ ...basicById('home').variant, id: ++id, x, y, z: 1, rot: 0 });
    }
  }
  const shown = withPortCarriers(modules).filter((instance) => instance.hq !== undefined);
  assert.ok(shown.length >= 10, `${shown.length} PVC units`);
  const whole = structureMounts(modules);
  for (const instance of shown) {
    const bits = whole.filter((port) => port.module === instance.id && port.active && !port.reason).reduce((sum, port) => sum | (1 << port.index), 0);
    assert.equal(instance.hq, bits, `unit ${instance.id}`);
  }
});

// Ken, Run M9B: one water inlet and one power feed for a linked group, like a joined planter
const unit = (x, y, n) => ({ ...basicById('hydro').variant, id: PIECE_ID_BASE + n, x, y, z: 0, rot: 0, pid: n, lk: n * 7919, le: LOOK_ERA });
test('a linked group shows one water inlet and one power feed at its end unit, like a lone unit', () => {
  const core = coreInstance([-4, -4]);
  for (const units of [[unit(2, 2, 1), unit(3, 2, 2)], [unit(2, 2, 1), unit(3, 2, 2), unit(4, 2, 3)], [unit(2, 2, 1), unit(3, 2, 2), unit(2, 3, 3), unit(3, 3, 4)]]) {
    const ports = structureMounts([core, ...units, unit(7, 7, 9)]).filter((port) => port.module !== core.id);
    const group = ports.filter((port) => units.some((each) => each.id === port.module));
    const shown = group.filter(playablePort);
    assert.deepEqual(shown.map((port) => port.type).sort(), ['power', 'water-in'], `${units.length} units: one of each`);
    assert.ok(shown.every((port) => port.module === units[0].id), `${units.length} units: at the end unit`);
    assert.ok(group.filter((port) => port.reason === GROUPED).every((port) => port.active && port.grouped), 'the others are hidden but keep old lines');
    const lone = ports.filter((port) => port.module === PIECE_ID_BASE + 9 && playablePort(port));
    assert.deepEqual(lone.map((port) => port.type).sort(), ['power', 'water-in'], 'a lone unit shows one of each too');
  }
});

test('an old line on a port the group no longer shows stays, and still feeds every unit', () => {
  const core = coreInstance([-4, -4]);
  const pair = [unit(-2, -4, 1), unit(-2, -3, 2)];
  const modules = [core, ...pair];
  const ports = structureMounts(modules);
  const grouped = ports.find((port) => port.module === pair[1].id && port.type === 'water-in' && port.grouped);
  const source = ports.find((port) => port.module === core.id && port.type === 'water-out' && port.active);
  assert.ok(grouped && source, 'a hidden inlet and a Core outlet');
  const wiring = { connections: [{ a: { module: source.module, index: source.index }, b: { module: grouped.module, index: grouped.index }, type: 'water' }], cuts: [] };
  assert.ok(!coveredEnds(modules, new Set([pair[1].id])).has(`${grouped.module}:${grouped.index}`), 'not covered');
  assert.equal(withoutCoveredLines(wiring, modules).removed, 0, 'the line stays');
  const services = planServices(modules, 'old-line', { wiring, auto: false, decor: false });
  for (const instance of pair) {
    const flow = services.water.consumers[instance.id];
    assert.ok(flow && flow.received >= flow.demand - 1e-9, `unit ${instance.pid} is fed`);
  }
});

// Ken, Run M9B: plants sit in the containers, centred; PVC plants stand up out of their holes
test('PVC plants sit centred on their holes, raised over the pipe, and snug', () => {
  for (const id of ['hydro', 'hydrofull']) {
    for (const seed of SEEDS.filter((each) => isPvcLook(each, LOOK_ERA)).slice(0, 25)) {
      const variant = plain(id, { lk: seed });
      const ops = opsOf(variant);
      const holes = ops.filter((op) => op.group === 'holeStub');
      const slots = slotLayout(variant);
      assert.equal(slots.length, holes.length, `${id} ${seed}: a slot a hole`);
      const [radius, under] = PVC_PIPE_MM[id];
      for (const slot of slots) {
        assert.ok(holes.some((op) => Math.hypot(op.shape.center[0] - slot.x, op.shape.center[1] - slot.y) < 1e-6), `${id} ${seed}: slot ${slot.index} on a hole centre`);
        assert.ok(Math.abs(slot.z - (plotLook(id, seed).soil - under + radius + PVC_PLANT_LIFT_MM)) < 1e-6, `${id} ${seed}: raised over the pipe`);
        assert.ok(slot.snug, `${id} ${seed}: no jitter`);
        assert.equal(groupAt(ops, [slot.x, slot.y, slot.z + 0.05]), null, `${id} ${seed}: clear above the hole`);
      }
    }
  }
  // A joined full hydroponic is a tank and keeps its plants at the water
  const joined = plain('hydrofull', { lk: SEEDS.find((each) => isPvcLook(each, LOOK_ERA)), bm: 1 });
  assert.ok(slotLayout(joined).every((slot) => !slot.snug));
});

test('vessel and bridge plants sit in water inside a container, centred in it; spare barrels get decor', () => {
  const decor = new Set();
  for (const { name, variant, bridge } of LOOKS) {
    if (isPvcLook(variant.lk, LOOK_ERA) && !bridge) continue;
    if (isFull(variant) || variant.hl) continue;
    const ops = opsOf(variant);
    const slots = slotLayout(variant);
    assert.equal(slots.length, 4, name);
    for (const slot of slots) {
      // A plant in a pipe hole stands a little over it
      const below = groupAt(ops, [slot.x, slot.y, slot.z - (slot.snug ? PVC_PLANT_LIFT_MM : 0) - 0.05]);
      assert.ok(below === 'water' || below === 'holeStub' || below === 'pvc', `${name}: slot ${slot.index} over ${below}`);
      assert.equal(groupAt(ops.filter((op) => op.group !== 'water'), [slot.x, slot.y, slot.z + 0.05]), null, `${name}: slot ${slot.index} clear above`);
    }
    if (!bridge) continue;
    const plan = bridgeHydroPlan(variant.lk, bridge.bw);
    for (const sign of [-1, 1]) {
      const side = plan.sides.get(sign);
      // Each slot at the middle of its own container, never between two
      if (side.slots) for (const along of side.slots) assert.ok(side.containers.some(([from, to]) => Math.abs((from + to) / 2 - along) < 1e-6), `${name}: slot centred in a container`);
      for (const spare of side.spare) {
        decor.add(spare.decor);
        assert.ok(ops.some((op) => op.role === 'decor'), `${name}: the spare barrel is dressed`);
      }
    }
  }
  assert.ok(decor.size >= 2, `spare barrels get more than one kind of decor (${[...decor]})`);
  assert.ok(BRIDGE_HYDRO_LOOKS.includes('barrels'));
});

// World ends of a unit's link runs on the cell edge it shares with a neighbour, by group
function linkEnds(instance, side) {
  const ops = opsOf(instance).filter((op) => !op.cut && ['pipe', 'wire'].includes(op.role));
  const pose = instancePose(instance);
  const own = (side - (instance.rot & 3) + 4) & 3;
  const [axis, edge] = [own & 1, own < 2 ? CELL_MM : 0];
  return ops.filter((op) => Math.abs((own < 2 ? boundsOf(op.shape).max : boundsOf(op.shape).min)[axis] - edge) < 1e-6).map((op) => {
    const bounds = boundsOf(op.shape);
    const middle = [0, 1, 2].map((index) => (bounds.min[index] + bounds.max[index]) / 2);
    middle[axis] = edge;
    return { group: op.group, at: poseApply(pose, ...middle) };
  });
}
const LINE_UP_MM = 0.05; // ends this close meet

// Ken, Run M10: the wire runs beside the pipe on the same world side along the whole run, so both halves meet
test('linked units: the pipe and wire ends of neighbours line up on the shared edge, whichever way each is turned', () => {
  for (const [first, second] of [[0, 0], [0, 1], [1, 3], [2, 0], [3, 2], [2, 2]]) {
    for (const seed of SEEDS.slice(0, 12)) {
      for (const [dx, dy, side] of [[1, 0, 0], [0, 1, 1]]) {
        const pair = withLinks([{ ...unit(2, 2, 1), lk: seed, rot: first }, { ...unit(2 + dx, 2 + dy, 2), lk: seed * 3 % 4294967291, rot: second }]);
        const [ours, theirs] = [linkEnds(pair[0], side), linkEnds(pair[1], (side + 2) & 3)];
        assert.ok(ours.some((end) => end.group === 'linePipeStub') && ours.some((end) => end.group === 'darkStub'), `${seed} ${first}/${second}: a pipe and a wire reach the edge`);
        for (const end of ours) assert.ok(theirs.some((other) => other.group === end.group && Math.hypot(...end.at.map((value, axis) => value - other.at[axis])) < LINE_UP_MM), `${seed} turns ${first}/${second} side ${side}: ${end.group} meets its neighbour's`);
      }
    }
  }
});

// Ken, Run M10: arch and bridge versions connect to their neighbours the same way, with no posts or floating discs
test('two linked units on an arch: a pipe down the deck and a wire beside it meet on the shared edge', () => {
  for (const [index, seed] of SEEDS.slice(0, 30).entries()) {
    const [bp, bw] = [1 + (index % 2), 35 + (index % 6)];
    const [dx, dy, side] = bp === 1 ? [1, 0, 0] : [0, 1, 1];
    const pair = withLinks([{ ...unit(2, 2, 1), lk: seed, bp, bw, bj: 0, bq: 0 }, { ...unit(2 + dx, 2 + dy, 2), lk: SEEDS[index + 40], bp, bw, bj: 0, bq: 0 }]);
    const [ours, theirs] = [linkEnds(pair[0], side), linkEnds(pair[1], (side + 2) & 3)];
    assert.ok(ours.some((end) => end.group === 'linePipe') && ours.some((end) => end.group === 'darkStub'), `${seed}: a pipe and a wire reach the edge`);
    for (const end of ours) assert.ok(theirs.some((other) => other.group === end.group && Math.hypot(...end.at.map((value, axis) => value - other.at[axis])) < LINE_UP_MM), `${seed}: ${end.group} meets its neighbour's`);
    for (const instance of pair) {
      const ops = opsOf(instance);
      assert.deepEqual(floatingParts(ops), [], `${seed}: floating`);
      assert.deepEqual(clippingParts(ops), [], `${seed}: clipping`);
      assert.ok(!ops.some((op) => op.role === 'fitting'), `${seed}: no end fittings`);
    }
  }
});

// The game's pieces carry their stored look, not lk: they link and group the same way (Run M10)
test('plan pieces with a stored look link, share one water inlet and one power feed, and place ports on their containers', () => {
  const core = coreInstance([-4, -4]);
  const stored = (x, y, n) => {
    const { lk, le, ...rest } = unit(x, y, n);
    return { ...rest, look: le * 2 ** 32 + lk };
  };
  const units = [stored(2, 2, 1), stored(3, 2, 2), stored(4, 2, 3)];
  const ports = structureMounts([core, ...units]).filter((port) => port.module !== core.id);
  assert.deepEqual(ports.filter(playablePort).map((port) => port.type).sort(), ['power', 'water-in']);
  for (const instance of units) {
    const ops = opsOf({ ...instance, lk: instance.look % 2 ** 32, le: LOOK_ERA });
    for (const port of variantMounts(instance)) assert.ok(onContainer(ops, port), `unit ${instance.pid}: port ${port.index} on a container`);
  }
});
