import test from 'node:test';
import assert from 'node:assert/strict';
import { CELL_MM, LOOK_ERA, PIECE_ID_BASE, PLOT_FITTING } from '../js/config.js';
import { basicById, coreInstance } from '../js/core/arcology.js';
import { buildRecipe } from '../js/core/recipes.js';
import { groupAt } from '../js/core/kit.js';
import { structureMounts, variantMounts, coveredEnds, GROUPED } from '../js/core/mounts.js';
import { withoutCoveredLines } from '../js/core/wiring.js';
import { planServices } from '../js/core/services.js';
import { slotLayout, withLinks, plotLook } from '../js/core/plots.js';
import { playablePort } from '../js/core/portview.js';
import { isPvcLook, bridgeHydroPlan, bridgeHydroPorts, hydroLight, BRIDGE_HYDRO_LOOKS } from '../js/core/hydrolooks.js';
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

// Ken, Run M9B: a port is the end of its pipe or wire, with a simple fitting
test('every port sits on the face of a pipe or wire end fitting, open, at the fitting height', () => {
  const onFitting = (ops, port) => {
    const fittings = ops.filter((op) => op.role === 'fitting');
    const behind = port.position.map((value, axis) => value - port.normal[axis] * 0.1);
    return groupAt(fittings, behind);
  };
  for (const { name, variant, bridge } of LOOKS) {
    if (variant.hl) continue;
    const ops = opsOf(variant);
    if (bridge) {
      const spots = bridgeHydroPorts(variant.lk, bridge.bw, bridge.bp - 1);
      assert.deepEqual(spots.water.normal, spots.power.normal, `${name}: both at one end of the walkway`);
      assert.equal(onFitting(ops, spots.water), 'linePipeStub', `${name}: water on a pipe end`);
      assert.equal(onFitting(ops, spots.power), 'darkStub', `${name}: power on a wire end`);
      continue;
    }
    const ports = variantMounts(variant);
    assert.equal(ports.length, isFull(variant) ? 12 : 4, `${name}: every port placed`);
    // The plain full tank keeps its ports on its own wall, like a planter
    const tank = isFull(variant) && !isPvcLook(variant.lk, LOOK_ERA);
    for (const port of ports) {
      if (tank) {
        assert.equal(groupAt(ops.filter((op) => op.role === 'container'), port.position.map((value, axis) => value - port.normal[axis] * 0.1)), 'steel', `${name}: port ${port.index} on the tank wall`);
        continue;
      }
      assert.equal(onFitting(ops, port), port.type === 'power' ? 'darkStub' : 'linePipeStub', `${name}: port ${port.index} on its end fitting`);
      if (!isFull(variant)) assert.ok(Math.abs(port.position[2] - PLOT_FITTING.hydro.z) < 0.3, `${name}: low, at the fitting`);
    }
  }
  // The two bridge layouts both show up
  const layouts = new Set(SEEDS.slice(0, 60).map((seed) => bridgeHydroPlan(seed, 37).ports));
  assert.deepEqual([...layouts].sort(), ['split', 'together']);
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

test('linked units still draw pipe and wire to the cell edge in place of their facing ends', () => {
  const shown = withLinks([unit(2, 2, 1), unit(3, 2, 2)]);
  const ops = opsOf({ ...shown[0], x: 0, y: 0 });
  const east = ops.filter((op) => ['pipe', 'wire'].includes(op.role) && boundsOf(op.shape).max[0] >= CELL_MM - 1e-6);
  assert.ok(east.length >= 2, 'a pipe and a wire reach the east edge');
  assert.ok(!ops.some((op) => op.role === 'fitting' && boundsOf(op.shape).min[0] > CELL_MM / 2 + 8 && Math.abs((boundsOf(op.shape).min[1] + boundsOf(op.shape).max[1]) / 2 - CELL_MM / 2) < 1), 'no end fitting on the linked side');
});
