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

for (const sides of [['east', 'west'], ['east', 'north'], ['east', 'north', 'west'], ['east', 'north', 'west', 'south']]) {
  test(`arches meeting at one block (Ken, Run T6C): ${sides.join(', ')} join in one railing ring with an opening per arch`, () => {
    const modules = scene(sides);
    const bridges = archBridges(modules);
    for (const [id, status] of bridges) assert.equal(status.bridge, true, `arch ${id} is a bridge`);
    const { fitted, rails } = railsOver(modules);
    // Exactly one arch draws the ring; no arch runs its railing on over the shared block
    const ringed = fitted.filter((arch) => (arch.br & (RAIL_RING | (RAIL_RING << 1))) !== 0);
    assert.equal(ringed.length, 1, 'one ring');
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
    assert.ok(covered > 0, 'a railing on the shared top');
    // Each side: closed where no arch arrives, open across the deck where one does
    const middle = CELL_MM / 2;
    const ring = 0.6 + 1.6 / 2;
    const probes = { east: [CELL_MM - ring, middle], north: [middle, CELL_MM - ring], west: [ring, middle], south: [middle, ring] };
    for (const [side, point] of Object.entries(probes)) {
      const hits = over.filter((rail) => inside(rail.poly, point)).length;
      assert.equal(hits, sides.includes(side) ? 0 : 1, `${side} side ${sides.includes(side) ? 'open' : 'railed'}`);
    }
    // The ring meets each arch's railing at the block's edge with no gap
    for (const side of sides) {
      const [stepX, stepY] = ARMS[side];
      for (const across of [ring, CELL_MM - ring]) {
        const edge = stepX !== 0 ? [stepX > 0 ? CELL_MM : 0, across] : [across, stepY > 0 ? CELL_MM : 0];
        const inward = [edge[0] - stepX * 0.3, edge[1] - stepY * 0.3];
        const outward = [edge[0] + stepX * 0.3, edge[1] + stepY * 0.3];
        assert.equal(over.filter((rail) => inside(rail.poly, inward)).length, 1, `${side}: ring reaches the edge`);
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
