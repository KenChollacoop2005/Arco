import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCOLOGY_BASIC, CELL_MM, BRIDGE_BED_SHARE } from '../js/config.js';
import { buildRecipe } from '../js/core/recipes.js';
import { fitModules } from '../js/core/amenityfit.js';
import { bridgeBeds } from '../js/core/archbridge.js';
import { structureMounts } from '../js/core/mounts.js';
import { slotLayout, slotCount } from '../js/core/plots.js';
import { frameOf } from '../js/core/plotbeds.js';

const RAIL_TOP_MM = 6; // bridge railing top over the deck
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

test('bridge beds: each bed is at most a third of the arch, the middle third is walkway', () => {
  const frame = frameOf('planter');
  for (const lk of [1, 2, 3, 4, 5, 6, 7, 8]) {
    for (const bw of [25, 29, 33]) {
      for (const part of boxes({ ...planter(6, 0, 0, 0), lk, bp: 1, bj: 0, bw })) {
        if (part.cut) continue;
        const across = part.y.map((value) => value - CELL_MM / 2);
        const intoWalk = across[0] < CELL_MM / 6 - 1e-6 && across[1] > -CELL_MM / 6 + 1e-6;
        if (!intoWalk) continue;
        // Only the end inlet box and its low pipe may cross, at the ends where the inlet port stays
        const along = Math.min(...part.x.map((value) => Math.abs(value - CELL_MM / 2)));
        assert.ok(['tinGrey', 'steel'].includes(part.group) && along >= frame.far - 1.7 && part.z[1] <= RAIL_TOP_MM, `look ${lk}, ${bw}%: ${part.group} at ${across}`);
      }
    }
  }
  const shares = new Set();
  for (let seed = 1; seed < 40; seed++) {
    const entry = bridgeBeds([...TOWERS, ARCH, planter(6, 2, 0, 2, { lk: seed })]).get(6);
    assert.ok(entry.bw >= BRIDGE_BED_SHARE[0] * 100 && entry.bw <= BRIDGE_BED_SHARE[1] * 100, `${entry.bw}`);
    shares.add(entry.bw);
  }
  assert.ok(shares.size >= 4, 'widths vary with the seed');
});

test('bridge beds: built from scrappy parts, not a plain box', () => {
  const groups = new Set();
  const counts = [];
  for (const lk of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const parts = boxes({ ...planter(6, 0, 0, 0), lk, bp: 1, bj: 0, bw: 30 });
    counts.push(parts.length);
    for (const part of parts) groups.add(part.group);
  }
  assert.ok(Math.min(...counts) >= 14, `parts per bed ${counts}`);
  assert.ok(['wood', 'woodPale', 'woodDark', 'woodGrey'].filter((tone) => groups.has(tone)).length >= 3, 'mixed timber');
  assert.ok(groups.has('soil') && groups.has('tinGrey') && groups.has('steel'), 'soil, an inlet box and its pipe');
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
