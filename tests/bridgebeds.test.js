import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCOLOGY_BASIC, CELL_MM, BRIDGE_BED_SHARE, PIPE_RADIUS_MM, SLOT_RING_REACH } from '../js/config.js';
import { buildRecipe } from '../js/core/recipes.js';
import { fitModules } from '../js/core/amenityfit.js';
import { bridgeBeds } from '../js/core/archbridge.js';
import { structureMounts, variantMounts } from '../js/core/mounts.js';
import { slotLayout, slotCount, bridgeBedSpan, bridgeSoilSpan, bridgeSides } from '../js/core/plots.js';
import { frameOf } from '../js/core/plotbeds.js';

const RAIL_TOP_MM = 6; // bridge railing top over the deck
const CAN_TOP_MM = 1.3; // a tin can prop's top
const at = (id, family, x, y, z = 0, extra = {}) => ({ id, family, fp: '1x1', h: 1, x, y, z, rot: 0, seed: id, mask: 15, roof: false, ...extra });
const planter = (id, x, y, z, extra = {}) => {
  const entry = ARCOLOGY_BASIC.find((row) => row.id === 'farm');
  return { id, family: entry.family, fp: entry.fp, h: entry.h, seed: entry.seed, x, y, z, rot: 0, mask: 15, roof: false, ...extra };
};
// Two towers two floors tall, three cells apart, a 1x3 arch between them on floor 2
const TOWERS = [at(1, 'housing', 0, 0), at(2, 'housing', 0, 0, 1), at(3, 'housing', 4, 0), at(4, 'housing', 4, 0, 1)];
const ARCH = at(5, 'archway', 1, 0, 1, { fp: '1x3', seed: 4136 });
// The Core turns on the Arcology's port cover rule
const CORE = { id: 99, family: 'core', fp: '1x1', h: 1, seed: 4111, x: 5, y: 5, z: 0, rot: 0, mask: 15, roof: false, hub: true };

// Every op's box in local mm, from its box or prism
const boxes = (variant) => buildRecipe(variant, undefined, { forms: true }).ops.filter((op) => op.shape).map((op) => {
  if (op.shape.kind === 'box') return { group: op.group, x: [op.shape.min[0], op.shape.max[0]], y: [op.shape.min[1], op.shape.max[1]], z: [op.shape.min[2], op.shape.max[2]], cut: !!op.cut };
  const { axes, origin = [0, 0, 0] } = op.shape;
  const points = op.shape.poly.flatMap(([a, b]) => [op.shape.from, op.shape.to].map((c) => [0, 1, 2].map((k) => origin[k] + a * axes[0][k] + b * axes[1][k] + c * axes[2][k])));
  const span = (k) => [Math.min(...points.map((point) => point[k])), Math.max(...points.map((point) => point[k]))];
  return { group: op.group, x: span(0), y: span(1), z: span(2), cut: !!op.cut };
});

test('bridge beds: every part sits under the railing top (Ken, Run T7)', () => {
  for (const lk of [1, 2, 3, 4, 5, 6, 7, 8]) {
    for (const [bp, bj] of [[1, 0], [2, 0], [1, 3], [2, 1]]) {
      for (const part of boxes({ ...planter(6, 0, 0, 0), lk, bp, bj, bw: 30 })) assert.ok(part.z[1] < RAIL_TOP_MM, `look ${lk}: ${part.group} top ${part.z[1]}`);
    }
  }
});

const PLANK_TOP_MM = 0.35; // a loose plank prop's thickness
// Props on the deck and the soil: tufts, bricks, tin cans and loose planks
const isProp = (part) => ['rust', 'tinGrey', 'tinBlue', 'plant', 'plantLight'].includes(part.group) || (part.group === 'woodGrey' && part.z[0] <= 0 && part.z[1] <= PLANK_TOP_MM + 1e-6);
const WOOD = ['wood', 'woodPale', 'woodDark', 'woodGrey']; // board tones

test('bridge beds (Ken, Run T6B): each bed takes 35 to 40% of the arch, the walkway between keeps 60% of its width clear', () => {
  const frame = frameOf('planter');
  for (const lk of [1, 2, 3, 4, 5, 6, 7, 8]) {
    for (const bw of [35, 37, 40]) {
      const [inEdge] = bridgeBedSpan(bw);
      for (const [bp, bj] of [[1, 0], [2, 0], [1, 3], [2, 1]]) {
        for (const part of boxes({ ...planter(6, 0, 0, 0), lk, bp, bj, bw })) {
          if (part.cut) continue;
          const span = (bp === 1 ? part.y : part.x).map((value) => value - CELL_MM / 2);
          const along = Math.min(...(bp === 1 ? part.x : part.y).map((value) => Math.abs(value - CELL_MM / 2)));
          const into = (reach) => span[0] < reach - 1e-6 && span[1] > -reach + 1e-6;
          if (!into(inEdge)) continue;
          // The middle 60% holds only the low pipe across the walkway; the rest holds props, or an open end board under a port
          if (into(inEdge * 0.6)) assert.ok(part.group === 'linePipe' && part.z[1] <= 2 * PIPE_RADIUS_MM + 0.1, `look ${lk}, ${bw}%: ${part.group} at ${span}`);
          else assert.ok(part.group === 'linePipe' || isProp(part) || (WOOD.includes(part.group) && along >= frame.far - 1), `look ${lk}, ${bw}%: ${part.group} at ${span}`);
        }
      }
    }
  }
  const shares = new Set();
  for (let seed = 1; seed < 40; seed++) {
    const entry = bridgeBeds([...TOWERS, ARCH, planter(6, 2, 0, 2, { lk: seed })]).get(6);
    assert.ok(entry.bw >= 35 && entry.bw <= 40 && BRIDGE_BED_SHARE[0] === 0.35 && BRIDGE_BED_SHARE[1] === 0.4, `${entry.bw}`);
    shares.add(entry.bw);
  }
  assert.ok(shares.size >= 4, 'widths vary with the seed');
});

test('bridge beds (Ken, Run T6B): a bed inside is wider than a slot ring, and the crop rows sit in its middle', () => {
  for (let lk = 1; lk < 200; lk++) {
    for (const bw of [35, 40]) {
      const fitted = { ...planter(6, 0, 0, 0), lk, bp: 1, bj: 0, bw };
      const slots = slotLayout(fitted);
      const [near, far] = bridgeSoilSpan(bw);
      assert.ok(far - near > 2 * SLOT_RING_REACH * slots[0].pitch, `look ${lk}, ${bw}%: inside ${far - near}, ring ${2 * SLOT_RING_REACH * slots[0].pitch}`);
      for (const slot of slots) assert.ok(Math.abs(Math.abs(slot.y - CELL_MM / 2) - (near + far) / 2) < 1e-9, `row centred (${slot.y})`);
    }
  }
});

test('bridge beds (Ken, Run T6B): ports sit on a wooden end wall; pipes are round water line pipes; no tin box or steel', () => {
  for (const lk of [1, 2, 3, 4, 5, 6, 7, 8]) {
    for (const bp of [1, 2]) {
      const variant = { ...planter(6, 0, 0, 0), lk, bp, bj: 0, bw: 37 };
      const parts = boxes(variant);
      assert.ok(!parts.some((part) => ['tinGrey', 'steel', 'concrete'].includes(part.group) && part.z[1] > CAN_TOP_MM + 0.01), `look ${lk}: no inlet box or slab`);
      const ops = buildRecipe(variant, undefined, { forms: true }).ops.filter((op) => op.group === 'linePipe');
      assert.ok(ops.length >= 1 && ops.every((op) => op.shape.kind !== 'box' && op.shape.poly.length >= 12), 'round pipes');
      for (const part of parts.filter((each) => each.group === 'linePipe')) assert.ok(Math.min(part.x[1] - part.x[0], part.y[1] - part.y[0]) <= 2 * PIPE_RADIUS_MM + 1e-6 && part.z[1] - part.z[0] <= 2 * PIPE_RADIUS_MM + 1e-6, 'line pipe size');
      const across = bp === 1 ? 1 : 0;
      const ports = variantMounts(variant).filter((port) => port.type === 'water-in' && (port.side & 1) === bp - 1 && Math.abs(port.position[across] - CELL_MM / 2) >= 4 - 1e-6);
      assert.ok(ports.length >= 1, 'an end inlet');
      for (const port of ports) {
        // Wood all round the port's middle, below and above it, possibly across two stacked boards
        for (const rise of [-1, 0, 0.9]) {
          const inside = port.position.map((value, axis) => value - port.normal[axis] * 0.05 + (axis === 2 ? rise : 0));
          const board = parts.find((part) => WOOD.includes(part.group) && !part.cut && ['x', 'y', 'z'].every((key, axis) => inside[axis] >= part[key][0] && inside[axis] <= part[key][1]));
          assert.ok(board, `look ${lk}, ${bp}: port ${port.index} on wood at ${rise}`);
        }
      }
    }
  }
});

test('bridge beds (Ken, Run T6B): props stand on the deck or the soil, never on a slot ring', () => {
  for (const lk of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    for (const bj of [0, 1, 3]) {
      const variant = { ...planter(6, 0, 0, 0), lk, bp: 1, bj, bw: 37 };
      const slots = slotLayout(variant);
      const parts = boxes(variant).filter((part) => isProp(part) && !part.cut);
      for (const part of parts) {
        assert.ok(part.z[0] <= 0.01 || part.z[0] >= 3, `look ${lk}: ${part.group} from ${part.z[0]}`);
        for (const slot of slots) {
          const gapX = Math.max(part.x[0] - slot.x, 0, slot.x - part.x[1]);
          const gapY = Math.max(part.y[0] - slot.y, 0, slot.y - part.y[1]);
          if (part.z[0] < 3) continue;
          assert.ok(Math.hypot(gapX, gapY) >= SLOT_RING_REACH * slot.pitch - 1e-6, `look ${lk}: ${part.group} on slot ${slot.index}`);
        }
      }
    }
  }
});

test('bridge beds (Ken, Run T6B): rows of 2 and 3 are one long bed a side or two beds cut on quarter cells, rims seeded per bed', () => {
  const cuts = new Set();
  const rims = new Set();
  for (const count of [2, 3]) {
    for (let seed = 1; seed < 60; seed++) {
      const row = Array.from({ length: count }, (unused, index) => planter(6 + index, 1 + index, 0, 2, { lk: seed * 7 + index }));
      const beds = bridgeBeds([...TOWERS, ARCH, ...row]);
      for (const [index, instance] of row.entries()) {
        const sides = bridgeSides(beds.get(instance.id).bq);
        for (const side of sides) {
          rims.add(side.rims.join(','));
          if (side.cut === null) continue;
          cuts.add(index + side.cut / CELL_MM + 0.5);
          assert.equal(Math.round((side.cut / CELL_MM) * 4), (side.cut / CELL_MM) * 4, 'quarter cells');
          assert.notEqual(side.rims[0], side.rims[1], 'two beds, two heights');
        }
      }
    }
  }
  assert.ok(cuts.size >= 2, `rows split in more than one place (${[...cuts]})`);
  assert.ok(rims.size >= 6, 'rims vary');
});

test('bridge beds: built from scrappy parts, not a plain box', () => {
  const groups = new Set();
  const counts = [];
  for (const lk of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const parts = boxes({ ...planter(6, 0, 0, 0), lk, bp: 1, bj: 0, bw: 37 });
    counts.push(parts.length);
    for (const part of parts) groups.add(part.group);
  }
  assert.ok(Math.min(...counts) >= 14, `parts per bed ${counts}`);
  assert.ok(['wood', 'woodPale', 'woodDark', 'woodGrey'].filter((tone) => groups.has(tone)).length >= 3, 'mixed timber');
  assert.ok(groups.has('soil') && groups.has('linePipe'), 'soil and a water line pipe');
});

test('bridge beds: 2 or 3 planters in a row keep the bridge beds and share one inlet', () => {
  for (const count of [2, 3]) {
    const row = Array.from({ length: count }, (unused, index) => planter(6 + index, 1 + index, 0, 2, { lk: 11 + index }));
    const modules = [CORE, ...TOWERS, ARCH, ...row];
    const shown = fitModules(modules).filter((instance) => instance.id >= 6 && instance.id < CORE.id);
    assert.deepEqual(shown.map((instance) => instance.bp), row.map(() => 1), 'every planter keeps the bridge look');
    assert.equal(new Set(shown.map((instance) => instance.bw)).size, 1, 'one bed width along the row');
    assert.deepEqual(shown.map((instance) => instance.bj || 0), count === 2 ? [2, 1] : [2, 3, 1], 'joined ends face each other');
    const inlets = structureMounts(modules).filter((port) => port.module >= 6 && port.module < CORE.id && port.active);
    assert.equal(inlets.length, 1, 'one shared inlet');
    assert.equal(inlets[0].type, 'water-in');
    for (const instance of row) assert.equal(slotCount(instance), 4, 'slots stay 2x2 per planter');
    for (const instance of shown) assert.equal(slotLayout(instance).length, 4);
  }
  // A row that turns off the walkway is a normal bed again
  const turned = fitModules([...TOWERS, ARCH, planter(6, 1, 0, 2), planter(7, 2, 0, 2), planter(8, 2, 1, 2)]).filter((instance) => instance.id >= 6);
  assert.deepEqual(turned.map((instance) => instance.bp), [undefined, undefined, undefined], 'a row turning off the walkway keeps the normal bed');
});
