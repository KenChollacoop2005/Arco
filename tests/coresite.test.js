import test from 'node:test';
import assert from 'node:assert/strict';
import { utilityRoutes, laneGap, panelCable, inverterAt, panelLegRoom, bench } from '../js/render/coresite.js';
import { plinthCells } from '../js/core/grid.js';
import { CELL_MM } from '../js/config.js';

const LINE_GAP_MM = 2; // least space between the two buried lines

// Shortest distance between two plan segments
function gap([a, b], [c, d]) {
  const near = (point, [from, to]) => {
    const along = [to[0] - from[0], to[1] - from[1]];
    const length = along[0] * along[0] + along[1] * along[1];
    const share = length === 0 ? 0 : Math.max(0, Math.min(1, ((point[0] - from[0]) * along[0] + (point[1] - from[1]) * along[1]) / length));
    return Math.hypot(point[0] - from[0] - along[0] * share, point[1] - from[1] - along[1] * share);
  };
  const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const crosses = Math.sign(cross(a, b, c)) !== Math.sign(cross(a, b, d)) && Math.sign(cross(c, d, a)) !== Math.sign(cross(c, d, b));
  return crosses ? 0 : Math.min(near(a, [c, d]), near(b, [c, d]), near(c, [a, b]), near(d, [a, b]));
}
const segments = (points) => points.slice(1).map((point, index) => [points[index], point]);

test('the two buried lines run from the scene to the Core\'s two ports apart, never crossing, wherever the Core stands', () => {
  for (const [cellX, cellY] of plinthCells()) {
    const routes = utilityRoutes([cellX, cellY]);
    const water = segments(routes.water.points);
    const power = segments(routes.power.points);
    const least = Math.min(...water.flatMap((one) => power.map((other) => gap(one, other))));
    assert.ok(least >= LINE_GAP_MM, `Core at ${cellX},${cellY}: lines ${least.toFixed(2)} mm apart`);
    assert.equal(routes.water.port.type, 'water-out');
    assert.equal(routes.power.port.type, 'power');
    for (const type of ['water', 'power']) {
      const points = routes[type].points;
      assert.ok(points[0][0] > 6 * CELL_MM - CELL_MM, `${type} starts in the scene, past the last cells`);
      assert.deepEqual(points.at(-1), [routes[type].port.position[0], routes[type].port.position[1]]);
    }
  }
});

// Ken, Run F4F: the two buried lines run closer together, with the same gap before and after their turn
test('the buried lines keep one gap, the Core port gap, before, at and after their turn', () => {
  const gapMm = laneGap();
  assert.ok(gapMm > LINE_GAP_MM && gapMm < 10, `lane gap ${gapMm}`);
  for (const [cellX, cellY] of plinthCells()) {
    const { water, power } = utilityRoutes([cellX, cellY]);
    const [waterPoints, powerPoints] = [water.points.slice(-4), power.points];
    assert.equal(waterPoints.length, 4);
    assert.equal(powerPoints.length, 4);
    assert.ok(Math.abs(Math.abs(powerPoints[0][1] - waterPoints[0][1]) - gapMm) < 1e-6, 'before the turn');
    assert.ok(Math.abs(Math.abs(powerPoints[1][0] - waterPoints[1][0]) - gapMm) < 1e-6, 'at the turn');
    assert.ok(Math.abs(Math.abs(powerPoints[3][1] - waterPoints[3][1]) - gapMm) < 1e-6, 'after the turn');
  }
});

// Ken, Run F4G: the panels' cable runs straight; water leaves the pump sideways, meets the power line and runs beside it
test('the panel cable has no turns, and the water line leaves the pump toward the panels to join the power line', () => {
  const cable = panelCable();
  assert.equal(cable.length, 2, 'one straight run');
  assert.equal(cable[0][0], cable[1][0]);
  assert.ok(cable[0][1] > cable[1][1], 'from the panels down to the box');
  assert.deepEqual(cable[1][0], inverterAt()[0]);
  for (const [cellX, cellY] of plinthCells()) {
    const { water, power } = utilityRoutes([cellX, cellY]);
    const [out, join] = water.points;
    assert.equal(out[0], join[0], 'leaves the pump sideways');
    assert.ok(join[1] > out[1], 'toward the panels');
    assert.ok(Math.abs(power.points[0][1] - join[1] - laneGap()) < 1e-6, 'meets the power line one gap south of it');
    assert.ok(power.points[0][0] > out[0], 'the power box is right of the pump');
  }
});

// Ken, Run F4G: the front posts no longer poke through the panels
test('every solar post ends under the top face of its panel', () => {
  for (const room of panelLegRoom()) assert.ok(room > 0.1, `room ${room.toFixed(2)} mm`);
});

// Ken, Run F4G: the back planks sit in front of the iron posts on the seat side, leaning back
test('the bench back planks sit on the seat side of the posts, clear of them, and lean away from the seat', () => {
  const parts = bench().children;
  const planks = parts.filter((part) => part.userData.backPlank);
  const posts = parts.filter((part) => part.userData.post);
  assert.equal(planks.length, 2);
  assert.equal(posts.length, 2);
  for (const plank of planks) {
    plank.updateMatrixWorld(true);
    plank.geometry.computeBoundingBox();
    const box = plank.geometry.boundingBox.clone().applyMatrix4(plank.matrixWorld);
    for (const post of posts) {
      post.geometry.computeBoundingBox();
      const front = post.position.y + post.geometry.boundingBox.max.y;
      assert.ok(box.min.y > front, `plank ${box.min.y.toFixed(2)} in front of post face ${front.toFixed(2)}`);
    }
    assert.ok(plank.rotation.x > 0, 'tops lean back, away from the seat');
  }
});
