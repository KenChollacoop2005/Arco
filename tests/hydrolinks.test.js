import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { ARCOLOGY_BASIC, CELL_MM, LOOK_ERA, PIECE_ID_BASE } from '../js/config.js';
import { basicById, coreInstance } from '../js/core/arcology.js';
import { buildRecipe } from '../js/core/recipes.js';
import { bridgeBeds } from '../js/core/archbridge.js';
import { structureMounts, variantMounts, stemClear, bridgeHydroSpots, groupAt } from '../js/core/mounts.js';
import { scrappyLinks, scrappyGroups, serviceBeds, plotBeds, withLinks, slotLayout, bridgeBedSpan } from '../js/core/plots.js';
import { boundsOf } from '../js/core/facefit.js';
import { box } from '../js/core/kit.js';
import { GROUPS } from '../js/core/palette.js';
import { isPvcLook, PVC_LOOK_ERA, bridgeHydroPlan, BRIDGE_HYDRO_LOOKS, hydroLight, LIGHT_KINDS, SCRAPPY_LOOKS } from '../js/core/hydrolooks.js';
import { floatingParts, clippingParts } from './lookchecks.js';

const SEEDS = Array.from({ length: 200 }, (_, index) => (index + 1) * 15485863 % 4294967291);
const SURFACE = { group: 'concrete', cut: false, shape: box(-CELL_MM, -CELL_MM, -1, 2 * CELL_MM, 2 * CELL_MM, 0) }; // what a piece stands on
const RAIL = { top: 5.9, face: CELL_MM / 2 - 1.7 }; // nothing on a bridge rises past this or reaches the railing face
const piece = (id, x, y, n, extra = {}) => ({ ...basicById(id).variant, id: PIECE_ID_BASE + n, x, y, z: 0, rot: 0, pid: n, lk: n * 7919, le: 2, ...extra });
const hash = (variant) => createHash('sha1').update(JSON.stringify(buildRecipe({ id: 7, x: 0, y: 0, z: 0, rot: 0, ...variant }, 0.1).ops)).digest('hex').slice(0, 16);
const printedOnly = (ops) => ops.filter((op) => op.cut || (GROUPS[op.group] && GROUPS[op.group][2]));
// Two towers, a 1x3 arch between them on floor 2, a Core for the Arcology's cover rule
const at = (id, family, x, y, z = 0, extra = {}) => ({ id, family, fp: '1x1', h: 1, x, y, z, rot: 0, seed: id, mask: 15, roof: false, ...extra });
const TOWERS = [at(1, 'housing', 0, 0), at(2, 'housing', 0, 0, 1), at(3, 'housing', 4, 0), at(4, 'housing', 4, 0, 1)];
const ARCH = at(5, 'archway', 1, 0, 1, { fp: '1x3', seed: 4136 });
const CORE = { id: 99, family: 'core', fp: '1x1', h: 1, seed: 4111, x: 5, y: 5, z: 0, rot: 0, mask: 15, roof: false, hub: true };
const scrappyOnArch = (lk) => {
  const entry = ARCOLOGY_BASIC.find((row) => row.id === 'hydro');
  return { id: 6, family: entry.family, fp: entry.fp, h: entry.h, seed: entry.seed, x: 2, y: 0, z: 2, rot: 0, mask: 15, roof: false, lk, le: LOOK_ERA, pid: 1 };
};
const bridged = (lk, bp, bw) => ({ ...basicById('hydro').variant, id: 1001, x: 0, y: 0, z: 0, rot: 0, lk, le: LOOK_ERA, bp, bw, bj: 0, bq: 0 });

// Ken, Run M8: Scrappy hydroponics side by side connect through their ports with a pipe and a wire along the base
test('touching Scrappy hydroponics link: their facing ports close, they share water and power, the joined beds stay as they were', () => {
  const core = coreInstance([-4, -4]);
  const pair = [piece('hydro', 2, 2, 1), piece('hydro', 3, 2, 2)];
  const modules = [core, ...pair, piece('hydro', 6, 6, 3), piece('hydrofull', 4, 2, 4)];
  assert.deepEqual([...scrappyLinks(modules)], [[pair[0].id, 1], [pair[1].id, 4]], 'east of the first, west of the second');
  assert.deepEqual(scrappyGroups(modules).map((group) => group.map((instance) => instance.id)), [[pair[0].id, pair[1].id]]);
  assert.ok(serviceBeds(modules).some((bed) => bed.length === 2 && bed[0].id === pair[0].id), 'one water and power bed');
  assert.ok(!plotBeds(modules).some((bed) => bed.some((instance) => instance.id === pair[0].id)), 'they never join as one bed');
  const ports = structureMounts(modules).filter((port) => pair.some((instance) => instance.id === port.module));
  const facing = ports.filter((port) => (port.module === pair[0].id && port.side === 0) || (port.module === pair[1].id && port.side === 2));
  assert.ok(facing.length > 0 && facing.every((port) => !port.active && port.reason === 'joined'), 'facing ports close');
  for (const type of ['water-in', 'power']) assert.ok(ports.some((port) => port.type === type && port.active), `the pair still shows a ${type} port`);
  // Plain Sandbox pieces never link
  assert.equal(scrappyLinks(modules.map(({ lk, ...plain }) => plain)).size, 0);
});

test('a link draws a pipe and a wire from the base of the vessel to the cell edge, drawn only, and nothing floats or clips', () => {
  const shown = withLinks([piece('hydro', 2, 2, 1), piece('hydro', 3, 2, 2, { rot: 1 })]);
  assert.equal(shown[0].hl & 15, 1, 'east, in its own frame');
  assert.equal(shown[1].hl & 15, 2, 'west of a quarter-turned piece is its own north');
  // Restated in Run M10: bits 4 to 7 keep the wire on one world side, so the west half runs it on its right
  assert.equal(shown[0].hl >> 4, 0, 'east: the wire on its left, world north');
  assert.equal(shown[1].hl >> 4, 2, 'west: the wire on its right, world north');
  for (const seed of SEEDS.slice(0, 60)) {
    const variant = { ...basicById('hydro').variant, lk: seed, le: 2 };
    const plain = buildRecipe({ id: 7, x: 0, y: 0, z: 0, rot: 0, ...variant }, 0.1).ops;
    const linked = buildRecipe({ id: 7, x: 0, y: 0, z: 0, rot: 0, ...variant, hl: 15 }, 0.1).ops;
    const stubs = linked.filter((op) => op.group === 'linePipeStub' || (op.group === 'darkStub' && !plain.some((other) => JSON.stringify(other) === JSON.stringify(op))));
    assert.ok(stubs.length >= 8, `${seed}: a pipe and a wire each side`);
    for (const op of stubs.filter((each) => each.group === 'linePipeStub' && each.shape.kind === 'prism')) {
      const bounds = boundsOf(op.shape);
      assert.ok(bounds.max[2] < 4.5, `${seed}: along the base`);
      assert.ok([0, 1].some((axis) => bounds.min[axis] <= 1e-6 || bounds.max[axis] >= CELL_MM - 1e-6), `${seed}: out to the cell edge`);
    }
    assert.deepEqual(printedOnly(linked), printedOnly(plain), `${seed}: prints are unchanged`);
    assert.deepEqual(floatingParts(linked), [], `${seed}: floating`);
    assert.deepEqual(clippingParts(linked), [], `${seed}: clipping`);
  }
});

// Ken, Run M8: on bridges and arches the Scrappy hydroponic splits into two sides like the bridge planters
test('on a bridge arch a Scrappy hydroponic splits in two: slots across both sides, every seeded look, nothing past the railing', () => {
  const scene = [...TOWERS, ARCH, scrappyOnArch(77), CORE];
  const entry = bridgeBeds(scene).get(6);
  assert.ok(entry && entry.bp, 'it takes the bridge fields');
  const slots = slotLayout({ ...scene[5], bp: entry.bp, bw: entry.bw });
  assert.equal(slots.length, 4);
  const across = slots.map((slot) => Math.sign(slot.y - CELL_MM / 2));
  assert.deepEqual([...new Set(across)].sort(), [-1, 1], 'two slots each side');
  const seen = new Set();
  for (const [index, seed] of SEEDS.entries()) {
    const [bp, bw] = [1 + (index % 2), 35 + (index % 6)];
    const plan = bridgeHydroPlan(seed, bw);
    seen.add(plan.look);
    const { ops } = buildRecipe(bridged(seed, bp, bw), 0.1);
    assert.deepEqual(floatingParts(ops), [], `${plan.look} ${seed}: floating`);
    assert.deepEqual(clippingParts(ops), [], `${plan.look} ${seed}: clipping`);
    const acrossAxis = bp === 1 ? 1 : 0;
    for (const op of ops.filter((each) => !each.cut)) {
      const bounds = boundsOf(op.shape);
      assert.ok(bounds.max[2] <= RAIL.top + 1e-6, `${plan.look} ${seed}: ${op.group} under the railing top`);
      assert.ok(Math.max(Math.abs(bounds.max[acrossAxis] - CELL_MM / 2), Math.abs(bounds.min[acrossAxis] - CELL_MM / 2)) <= RAIL.face + 1e-6, `${plan.look} ${seed}: ${op.group} inside the railings`);
    }
    // Restated in Run M10 (Ken): both at one end of the walkway, one on each side's container end face, never on a post; seated and open
    const spots = bridgeHydroSpots(bridged(seed, bp, bw));
    assert.ok(spots.water && spots.power, `${plan.look} ${seed}: both placed`);
    assert.deepEqual(spots.water.normal, spots.power.normal);
    const [waterAcross, powerAcross] = [spots.water.position[acrossAxis] - CELL_MM / 2, spots.power.position[acrossAxis] - CELL_MM / 2];
    assert.ok(Math.sign(waterAcross) === -Math.sign(powerAcross), `${plan.look} ${seed}: one each side of the walkway's middle`);
    const containers = ops.filter((op) => !op.cut && op.role === 'container');
    for (const spot of [spots.water, spots.power]) {
      assert.ok(stemClear(ops, spot.position, spot.normal), `${plan.look} ${seed}: port open`);
      assert.ok(groupAt(containers, spot.position.map((value, axis) => value - spot.normal[axis] * 0.15)), `${plan.look} ${seed}: on a container`);
    }
    // A pipe along the deck between the two containers
    const deck = ops.filter((op) => op.group === 'linePipe' && boundsOf(op.shape).min[2] < 0.1);
    // From the feed box on one side of the walkway to the container past its other edge
    const edge = bridgeBedSpan(bw)[0];
    assert.ok(deck.some((op) => { const bounds = boundsOf(op.shape); const [low, high] = [bounds.min[acrossAxis] - CELL_MM / 2, bounds.max[acrossAxis] - CELL_MM / 2]; return low < 0 && high > 0 && (low < -edge || high > edge); }), `${plan.look} ${seed}: pipe crosses the walkway`);
  }
  assert.deepEqual([...seen].sort(), [...BRIDGE_HYDRO_LOOKS].sort(), 'every look shows up');
});

test('on the arch the two ports move onto the pipe and wire ends and stay open; the other two are spare', () => {
  let checked = 0;
  for (let lk = 1; lk <= 24; lk++) {
    const scene = [...TOWERS, ARCH, scrappyOnArch(lk * 7919), CORE];
    const ports = structureMounts(scene).filter((port) => port.module === 6);
    const open = ports.filter((port) => port.active);
    assert.deepEqual(open.map((port) => port.type).sort(), ['power', 'water-in'], `look ${lk}`);
    assert.deepEqual(open[0].normal, open[1].normal, `look ${lk}: one side`);
    assert.ok(ports.filter((port) => !port.active).every((port) => port.reason === 'spare'), `look ${lk}`);
    checked += 1;
  }
  assert.equal(checked, 24);
});

// Ken, Run M8: the PVC setup, home-made on the Scrappy hydroponic and neat on the full one; only new pieces roll it
test('PVC tables: only new pieces roll it, one table or two with one turned, holes under the slots, ports open on their tank or box', () => {
  assert.ok(LOOK_ERA >= PVC_LOOK_ERA, 'new pieces still roll it'); // restated in Run M10: era 4 stands the water main and pump on the surface
  assert.ok(SEEDS.every((seed) => !isPvcLook(seed, 2)), 'older looks never change');
  // Older looks build exactly as before
  // Restated in Run M9B: Ken took the paving and port posts off every hydroponic look
  // Restated in Run M10: Ken's port rule takes the pipe and wire end fittings off the Scrappy hydroponic, ports sit on its container
  assert.equal(hash({ ...basicById('hydro').variant, lk: 7919, le: 2 }), 'dec9090abe9a0ab5');
  assert.equal(hash({ ...basicById('hydrofull').variant, lk: 7919, le: 2 }), 'ac853b131543766d');
  assert.equal(hash({ ...basicById('plot').variant, lk: 7919, le: 2, bp: 1, bw: 37, bj: 0, bq: 0 }), '26f9b89b7c5665b1');
  for (const id of ['hydro', 'hydrofull']) {
    const seeds = SEEDS.filter((seed) => isPvcLook(seed, LOOK_ERA));
    assert.ok(seeds.length >= 20, `${id}: some new pieces are PVC`);
    const tables = new Set();
    for (const seed of seeds.slice(0, 30)) {
      const variant = { ...basicById(id).variant, id: 1001, x: 0, y: 0, z: 0, rot: 0, lk: seed, le: LOOK_ERA };
      const { ops } = buildRecipe(variant, 0.1);
      const pipes = ops.filter((op) => op.group === 'pvc' && op.shape.kind === 'prism');
      const holes = ops.filter((op) => op.group === 'holeStub');
      assert.equal(holes.length, id === 'hydro' ? 4 : 9, `${id} ${seed}: a hole a slot`);
      assert.ok(pipes.length >= (id === 'hydro' ? 2 : 3), `${id} ${seed}: pipes`);
      const tops = ops.filter((op) => op.shape.kind === 'prism' && op.shape.axes[2][2] === 1 && op.shape.poly.length === 4 && boundsOf(op.shape).max[0] - boundsOf(op.shape).min[0] > 6);
      tables.add(tops.length);
      const turned = tops.some((op) => Math.abs(op.shape.axes[0][1]) > 1e-6);
      if (tops.length === 2) assert.ok(turned, `${id} ${seed}: one of two tables turned`);
      if (id === 'hydrofull') assert.ok(ops.filter((op) => op.shape.kind === 'prism' && op.shape.poly.length === 4).every((op) => ['steel', 'pvc'].includes(op.group) || op.shape.axes[2][2] !== 1), `${id} ${seed}: matching steel tables`);
      for (const port of variantMounts(variant)) assert.ok(stemClear(ops, port.position, port.normal), `${id} ${seed}: port ${port.index} open`);
      assert.deepEqual(floatingParts(ops), [], `${id} ${seed}: floating`);
      assert.deepEqual(clippingParts(ops), [], `${id} ${seed}: clipping`);
    }
    assert.deepEqual([...tables].sort(), [1, 2], `${id}: one table and two tables both show up`);
  }
});

// Ken, Run M8: a powered hydroponic shows a light that suits its look, visual only
test('lights: one kind per look, drawn only, standing on the piece or the surface; nothing floats or clips', () => {
  const kinds = new Set();
  const cases = [
    ...SEEDS.slice(0, 40).map((seed) => ({ ...basicById('hydro').variant, lk: seed, le: 2 })),
    ...SEEDS.slice(0, 40).map((seed) => ({ ...basicById('hydro').variant, lk: seed, le: LOOK_ERA })),
    ...SEEDS.slice(0, 20).map((seed) => ({ ...basicById('hydrofull').variant, lk: seed, le: LOOK_ERA })),
    ...SEEDS.slice(0, 30).map((seed, index) => bridged(seed, 1 + (index % 2), 35 + (index % 6))),
  ];
  for (const variant of cases) {
    const instance = { id: 1001, x: 0, y: 0, z: 0, rot: 0, ...variant };
    const light = hydroLight(instance);
    kinds.add(light.kind);
    assert.ok(light.ops.every((op) => GROUPS[op.group] && !GROUPS[op.group][2]), 'never printed');
    assert.ok(light.ops.some((op) => ['lamp', 'growLamp'].includes(op.group)), 'something lit');
    const { ops } = buildRecipe(instance, 0.1);
    const both = [...ops, ...light.ops];
    // Restated in Run M9B: with no paving, a post on the surface stands on what the piece stands on
    assert.deepEqual(floatingParts([...both, SURFACE]), [], `${light.kind} ${variant.lk}: floating`);
    assert.deepEqual(clippingParts(both), clippingParts(ops), `${light.kind} ${variant.lk}: clipping`);
  }
  assert.deepEqual([...kinds].sort(), ['bar', 'bulb', 'desk', 'string']);
  assert.deepEqual(Object.keys(LIGHT_KINDS).filter((key) => SCRAPPY_LOOKS.includes(key)).sort(), [...SCRAPPY_LOOKS].sort(), 'every vessel has a light');
  assert.equal(hydroLight({ ...basicById('plot').variant, id: 1, x: 0, y: 0, z: 0, rot: 0, lk: 5 }), null, 'planters show none');
});
