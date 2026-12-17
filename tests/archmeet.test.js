import test from 'node:test';
import assert from 'node:assert/strict';
import { CELL_MM, STORY_MM } from '../js/config.js';
import { buildRecipe } from '../js/core/recipes.js';
import { fitModules, RAIL_RING, RAIL_ON_HIGH, RAIL_ON_LOW } from '../js/core/amenityfit.js';
import { archBridges } from '../js/core/archbridge.js';
import { instancePose, poseApply } from '../js/core/grid.js';

const at = (id, family, x, y, z = 0, extra = {}) => ({ id, family, fp: '1x1', h: 1, x, y, z, rot: 0, seed: id, mask: 15, roof: false, ...extra });
// A 2-floor block in the middle; an arch on floor 2 to a 2-floor block on each named side
const ARMS = { east: [1, 0, 0], north: [0, 1, 1], west: [-1, 0, 0], south: [0, -1, 1] };
function scene(sides) {
  const modules = [at(1, 'housing', 0, 0), at(2, 'housing', 0, 0, 1)];
  let id = 10;
  for (const side of sides) {
    const [stepX, stepY, rot] = ARMS[side];
    modules.push(at(id++, 'archway', stepX, stepY, 1, { rot, seed: 4136 }), at(id++, 'housing', stepX * 2, stepY * 2), at(id++, 'housing', stepX * 2, stepY * 2, 1));
  }
  return modules;
}

// Railing solids over the middle block's top, in world plan: each a polygon and its height span
function railsOver(modules) {
  const fitted = fitModules(modules).filter((instance) => instance.family === 'archway');
  const rails = [];
  for (const arch of fitted) {
    const pose = instancePose(arch);
    for (const op of buildRecipe(arch, undefined, { forms: true }).ops) {
      if (op.group !== 'concreteStub' || !op.shape || op.shape.kind !== 'prism' || op.shape.axes[2][2] !== 1) continue;
      const poly = op.shape.poly.map(([x, y]) => poseApply(pose, x, y, 0).slice(0, 2));
      const z = [op.shape.from, op.shape.to].map((value) => value + arch.z * STORY_MM);
      rails.push({ arch: arch.id, poly, z });
    }
  }
  return { fitted, rails };
}

// Point in polygon, edges count as outside
function inside(poly, [x, y]) {
  let hit = false;
  for (let index = 0, last = poly.length - 1; index < poly.length; last = index++) {
    const [ax, ay] = poly[index];
    const [bx, by] = poly[last];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}

// Sides that touch: each arriving side and its two neighbours
const NEXT = { east: ['north', 'south'], north: ['east', 'west'], west: ['north', 'south'], south: ['east', 'west'] };

for (const sides of [['east', 'west'], ['east', 'north'], ['east', 'north', 'west'], ['east', 'north', 'west', 'south']]) {
  test(`arches meeting at one block (Ken, Run T8): ${sides.join(', ')} join only at inner corners, no outer railing`, () => {
    const modules = scene(sides);
    const bridges = archBridges(modules);
    for (const [id, status] of bridges) assert.equal(status.bridge, true, `arch ${id} is a bridge`);
    const { fitted, rails } = railsOver(modules);
    // Exactly one arch draws the joins; no arch runs its railing on over the shared block
    const ringed = fitted.filter((arch) => (arch.br & (RAIL_RING | (RAIL_RING << 1))) !== 0);
    assert.equal(ringed.length, 1, 'one arch joins');
    const deck = 2 * STORY_MM + 3;
    const over = rails.filter((rail) => rail.z[0] <= deck && rail.z[1] >= deck);
    // Sample the shared top: no point is inside two railing solids
    const step = 0.2;
    let covered = 0;
    for (let x = step / 2; x < CELL_MM; x += step) {
      for (let y = step / 2; y < CELL_MM; y += step) {
        const count = over.filter((rail) => inside(rail.poly, [x, y])).length;
        assert.ok(count <= 1, `doubled railing at ${x.toFixed(1)}, ${y.toFixed(1)}`);
        covered += count;
      }
    }
    const corners = sides.some((side) => NEXT[side].some((other) => sides.includes(other)));
    assert.equal(covered > 0, corners, corners ? 'a join on the shared top' : 'nothing on the shared top');
    // No side carries a railing across its middle, arriving or not
    const middle = CELL_MM / 2;
    const ring = 0.6 + 1.6 / 2;
    const probes = { east: [CELL_MM - ring, middle], north: [middle, CELL_MM - ring], west: [ring, middle], south: [middle, ring] };
    for (const [side, point] of Object.entries(probes)) assert.equal(over.filter((rail) => inside(rail.poly, point)).length, 0, `${side} side clear`);
    // At each arriving side's edge: a join only toward a neighbouring arriving side; the arch railing always reaches the edge
    for (const side of sides) {
      const [stepX, stepY] = ARMS[side];
      for (const across of [ring, CELL_MM - ring]) {
        const toward = stepX !== 0 ? (across < middle ? 'south' : 'north') : across < middle ? 'west' : 'east';
        const edge = stepX !== 0 ? [stepX > 0 ? CELL_MM : 0, across] : [across, stepY > 0 ? CELL_MM : 0];
        const inward = [edge[0] - stepX * 0.3, edge[1] - stepY * 0.3];
        const outward = [edge[0] + stepX * 0.3, edge[1] + stepY * 0.3];
        assert.equal(over.filter((rail) => inside(rail.poly, inward)).length, sides.includes(toward) ? 1 : 0, `${side} toward ${toward}`);
        assert.equal(rails.filter((rail) => inside(rail.poly, outward)).length, 1, `${side}: the arch railing reaches the edge`);
      }
    }
  });
}

test('arches meeting at one block (Ken, Run T6C): a lone arch still runs its railing on over its support', () => {
  const { fitted } = railsOver(scene(['east']));
  assert.ok(fitted[0].br & (RAIL_ON_HIGH | RAIL_ON_LOW), 'run on');
  assert.equal(fitted[0].br & (RAIL_RING | (RAIL_RING << 1)), 0, 'no ring');
});

test('arches meeting at one block (Ken, Run T8): a lone bridge arch beside other modules keeps its railing over its own span and support', () => {
  const modules = [...scene(['east']), at(40, 'housing', 1, 1), at(41, 'housing', 1, 1, 1), at(42, 'housing', 0, 1), at(43, 'housing', 0, 1, 1)];
  assert.equal(archBridges(modules).get(10).bridge, true);
  const { rails } = railsOver(modules);
  // Every railing point lies over the arch's cell or the blocks it joins, never over a neighbour
  for (const rail of rails) for (const [x, y] of rail.poly) assert.ok(y >= -0.01 && y <= CELL_MM + 0.01, `railing at ${x.toFixed(2)}, ${y.toFixed(2)} stays on the arch's row`);
});
