import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOK_ERA, LOOK_SPAN, SURFACE_ERA } from '../js/config.js';
import { basicById } from '../js/core/arcology.js';
import { buildRecipe } from '../js/core/recipes.js';
import { variantMounts } from '../js/core/mounts.js';
import { shapeBounds } from '../js/core/wires.js';
import { meshStats } from '../js/core/meshtools.js';
import { getSolids } from './helpers.js';

const DRAWN = { dress: true, forms: true }; // as the mesh worker draws a piece
const BUILDS = [['drawn', DRAWN], ['print', {}]]; // the mesh worker's build and the plain body prints read
const PLATE_DEPTH_MM = 1.5; // a plate is at most this thin along the port normal
const PLATE_WIDE_MM = 4.8; // and at least this wide across it both ways (old plates 5 and 5.6)
const FACE_TOL_MM = 0.05; // a part ends on the port plane within this
const SEAT_DEPTH_MM = 0.3; // how far inside a port a part must reach
const AXIS_TOL_MM = 1e-6; // a pipe's axis passes through its port within this
const PIPE_LONG_MM = 2; // an outlet pipe runs at least this far along its normal
const LOOK_SEEDS = [4110, 77, 123456]; // looks per era
const SIDE_AXIS = [0, 1, 0, 1]; // normal axis by side
const SIDE_SIGN = [1, 1, -1, -1]; // outward sign by side
// Port spots captured at 0.4.50 (as tests/mainlift.test.js): they never move
const KEPT_PORTS = {
  water: [[22, 11.7683, 5.8345], [11.7061, 22, 5.7422], [3, 12.379, 5.8817]],
  pump: [[10.6929, 8.1128, 7.9501], [13.2916, 22, 2.5765], [22, 9.662, 2.5313]],
};

const looksOf = (id) => [0, 1, 2, 3, LOOK_ERA].flatMap((era) => LOOK_SEEDS.map((seed) => ({ ...basicById(id).variant, look: era * LOOK_SPAN + seed, lk: seed, le: era })));
// Outlets that end a pipe: every water main outlet, the pump's from the surface era
const pipedPorts = (id, variant) => variantMounts(variant).filter((port) => port.type === 'water-out' && (id === 'water' || variant.le >= SURFACE_ERA));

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

// Parts holding a point just inside the port
function seatsOf(ops, port) {
  const inside = port.position.map((value, axis) => (axis === SIDE_AXIS[port.side] ? value - SIDE_SIGN[port.side] * SEAT_DEPTH_MM : value));
  return ops.filter((op) => { const box = shapeBounds(op.shape); return !op.cut && [0, 1, 2].every((axis) => box.min[axis] <= inside[axis] && box.max[axis] >= inside[axis]); });
}

test('no plate on the water main or basic pump, drawn or printed; each port sits on a part', () => {
  for (const id of ['water', 'pump']) {
    for (const variant of looksOf(id)) {
      for (const [name, options] of BUILDS) {
        const ops = buildRecipe(variant, undefined, options).ops;
        for (const port of variantMounts(variant)) {
          assert.deepEqual(platesAt(ops, port), [], `${id} era ${variant.le} ${name}: no plate at port ${port.type} side ${port.side}`);
          assert.ok(seatsOf(ops, port).length > 0, `${id} era ${variant.le} ${name}: port ${port.side} sits on a part`);
        }
      }
    }
  }
});

test('each outlet port sits on the end of its pipe, centred on its axis, with no fitting between', () => {
  for (const id of ['water', 'pump']) {
    for (const variant of looksOf(id)) {
      for (const [name, options] of BUILDS) {
        const ops = buildRecipe(variant, undefined, options).ops;
        for (const port of pipedPorts(id, variant)) {
          const label = `${id} era ${variant.le} ${name} side ${port.side}`;
          const axis = SIDE_AXIS[port.side];
          const seats = seatsOf(ops, port);
          // Only the pipe holds the port: no fitting, collar or plate round its end
          assert.equal(seats.length, 1, `${label}: one part under the port, found ${seats.map((op) => op.group).join(', ')}`);
          const [pipe] = seats;
          const box = shapeBounds(pipe.shape);
          assert.equal(pipe.group, 'steel', `${label}: the dark grey pipe`);
          assert.ok(box.max[axis] - box.min[axis] >= PIPE_LONG_MM, `${label}: a pipe along the port normal`);
          const end = SIDE_SIGN[port.side] > 0 ? box.max[axis] : box.min[axis];
          assert.ok(Math.abs(end - port.position[axis]) <= AXIS_TOL_MM, `${label}: the pipe ends on the port plane`);
          for (const other of [0, 1, 2].filter((value) => value !== axis)) assert.ok(Math.abs((box.min[other] + box.max[other]) / 2 - port.position[other]) <= AXIS_TOL_MM, `${label}: port centred on the pipe axis`);
        }
      }
    }
  }
});

test('ports never move, the water main has no slab at any era, and prints stay watertight', async () => {
  for (const id of ['water', 'pump']) {
    for (const variant of looksOf(id)) {
      const ports = variantMounts(variant);
      ports.forEach((port, index) => assert.ok(port.position.every((value, axis) => Math.abs(value - KEPT_PORTS[id][index][axis]) <= 1e-3), `${id} era ${variant.le}: port ${index} has not moved`));
    }
  }
  for (const variant of looksOf('water')) {
    for (const [, options] of BUILDS) assert.ok(buildRecipe(variant, undefined, options).ops.every((op) => op.group !== 'concrete'), `water era ${variant.le}: no slab`);
  }
  const solids = await getSolids();
  for (const id of ['water', 'pump']) {
    for (const era of [0, LOOK_ERA]) {
      const variant = { ...basicById(id).variant, lk: 4110, le: era };
      const built = solids.buildVariant(variant, { connectors: false, render: false, edges: false });
      assert.ok(meshStats(built.solid).watertight, `${id} era ${era}: watertight print`);
    }
  }
});

test('the surface era pump has one dark box, and its power port sits on it, drawn and printed', () => {
  for (const variant of looksOf('pump').filter((look) => look.le >= SURFACE_ERA)) {
    for (const [name, options] of BUILDS) {
      const ops = buildRecipe(variant, undefined, options).ops;
      const boxes = ops.filter((op) => !op.cut && op.group === 'soot');
      assert.equal(boxes.length, 1, `pump era ${variant.le} ${name}: one dark box`);
      const power = variantMounts(variant).find((port) => port.type === 'power');
      assert.deepEqual(seatsOf(ops, power).map((op) => op.group), ['soot'], `pump era ${variant.le} ${name}: power port on the dark box`);
    }
  }
});
