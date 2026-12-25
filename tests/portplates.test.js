import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOK_ERA, LOOK_SPAN } from '../js/config.js';
import { basicById } from '../js/core/arcology.js';
import { buildRecipe } from '../js/core/recipes.js';
import { variantMounts } from '../js/core/mounts.js';
import { shapeBounds } from '../js/core/wires.js';
import { meshStats } from '../js/core/meshtools.js';
import { getSolids } from './helpers.js';

const DRAWN = { dress: true, forms: true }; // as the mesh worker draws a piece
const PLATE_DEPTH_MM = 1.5; // a plate is at most this thin along the port normal
const PLATE_WIDE_MM = 4.8; // and at least this wide across it both ways (old plates 5 and 5.6, fittings 4.4 at most)
const FACE_TOL_MM = 0.05; // a part ends on the port plane within this
const SEAT_DEPTH_MM = 0.3; // how far inside a port a part must reach
const LOOK_SEEDS = [4110, 77, 123456]; // looks per era
const SIDE_AXIS = [0, 1, 0, 1]; // normal axis by side
const SIDE_SIGN = [1, 1, -1, -1]; // outward sign by side
// Port spots captured at 0.4.50 (as tests/mainlift.test.js): they never move
const KEPT_PORTS = {
  water: [[22, 11.7683, 5.8345], [11.7061, 22, 5.7422], [3, 12.379, 5.8817]],
  pump: [[10.6929, 8.1128, 7.9501], [13.2916, 22, 2.5765], [22, 9.662, 2.5313]],
};

const looksOf = (id) => [0, 1, 2, 3, LOOK_ERA].flatMap((era) => LOOK_SEEDS.map((seed) => ({ ...basicById(id).variant, look: era * LOOK_SPAN + seed, lk: seed, le: era })));

// A flat part in front of a port: thin along its normal, wide across, ending on the port plane over the spot
function platesAt(ops, port) {
  const axis = SIDE_AXIS[port.side];
  const sign = SIDE_SIGN[port.side];
  return ops.filter((op) => {
    const box = shapeBounds(op.shape);
    const outer = sign > 0 ? box.max[axis] : box.min[axis];
    const across = [0, 1, 2].filter((other) => other !== axis);
    return !op.cut && box.max[axis] - box.min[axis] <= PLATE_DEPTH_MM && Math.abs(outer - port.position[axis]) <= FACE_TOL_MM
      && across.every((other) => box.max[other] - box.min[other] >= PLATE_WIDE_MM && box.min[other] <= port.position[other] && box.max[other] >= port.position[other]);
  });
}

test('no plate part on the drawn water main or basic pump; each water port sits on a drawn fitting', () => {
  for (const id of ['water', 'pump']) {
    for (const variant of looksOf(id)) {
      const ops = buildRecipe(variant, undefined, DRAWN).ops;
      const ports = variantMounts(variant);
      for (const port of ports) {
        assert.deepEqual(platesAt(ops, port), [], `${id} era ${variant.le}: no plate at port ${port.type} side ${port.side}`);
        const inside = port.position.map((value, axis) => (axis === SIDE_AXIS[port.side] ? value - SIDE_SIGN[port.side] * SEAT_DEPTH_MM : value));
        assert.ok(ops.some((op) => { const box = shapeBounds(op.shape); return [0, 1, 2].every((axis) => box.min[axis] <= inside[axis] && box.max[axis] >= inside[axis]); }), `${id} era ${variant.le}: port ${port.side} sits on a part`);
      }
    }
  }
});

test('ports never move, the water main has no slab at any era, and the plain body keeps its plates for ports and prints', async () => {
  for (const id of ['water', 'pump']) {
    for (const variant of looksOf(id)) {
      const ports = variantMounts(variant);
      ports.forEach((port, index) => assert.ok(port.position.every((value, axis) => Math.abs(value - KEPT_PORTS[id][index][axis]) <= 1e-3), `${id} era ${variant.le}: port ${index} has not moved`));
    }
  }
  for (const variant of looksOf('water')) {
    for (const options of [{}, DRAWN]) assert.ok(buildRecipe(variant, undefined, options).ops.every((op) => op.group !== 'concrete'), `water era ${variant.le}: no slab`);
  }
  // Water main of every era: one watertight print as before
  const solids = await getSolids();
  for (const era of [0, LOOK_ERA]) {
    const variant = { ...basicById('water').variant, lk: 4110, le: era };
    const built = solids.buildVariant(variant, { connectors: false, render: false, edges: false });
    assert.ok(meshStats(built.solid).watertight, `water era ${era}: watertight print`);
  }
});
