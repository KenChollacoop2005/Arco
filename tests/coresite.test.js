import test from 'node:test';
import assert from 'node:assert/strict';
import { utilityRoutes, laneGap, panelCable, inverterAt, panelLegRoom, bench, linePath, groundAt } from '../js/render/coresite.js';
import { ARCOLOGY_CORE } from '../js/config.js';
import { plinthCells, setPlinth } from '../js/core/grid.js';
import { CELL_MM, ARCOLOGY_PLINTH_CELLS } from '../js/config.js';
import { arcologyPlinth } from '../js/core/arcology.js';

const RIM_LIP_MM = 7; // plinth lip past the cells, as js/render/scene.js
const RIM_GAP_MM = 6; // grass outer edge inside the rim, as js/render/coresite.js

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
// Plan y of a line at x: along its first run
const straightY = ([from, to], x) => (to[0] === from[0] || to[1] === from[1] ? from[1] : from[1] + ((to[1] - from[1]) * (x - from[0])) / (to[0] - from[0]));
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
// Ken, Run F4M: the power line runs straight to the Core; the turned route stays only where a straight run would cross
test('the buried lines keep one gap, the Core port gap, before, at and after their turn, where they turn', () => {
  const gapMm = laneGap();
  assert.ok(gapMm > LINE_GAP_MM && gapMm < 10, `lane gap ${gapMm}`);
  for (const [cellX, cellY] of plinthCells()) {
    const { water, power, straight } = utilityRoutes([cellX, cellY]);
    if (straight) continue;
    const [waterPoints, powerPoints] = [water.points.slice(-4), power.points];
    assert.equal(waterPoints.length, 4);
    assert.equal(powerPoints.length, 4);
    assert.ok(Math.abs(Math.abs(powerPoints[0][1] - waterPoints[0][1]) - gapMm) < 1e-6, 'before the turn');
    assert.ok(Math.abs(Math.abs(powerPoints[1][0] - waterPoints[1][0]) - gapMm) < 1e-6, 'at the turn');
    assert.ok(Math.abs(Math.abs(powerPoints[3][1] - waterPoints[3][1]) - gapMm) < 1e-6, 'after the turn');
  }
});

const RING_STRAIGHT = 2; // every Core cell this near home gets a straight power line
test('the power line runs in one straight piece from the box to the Core, at home and nearby', () => {
  for (const [cellX, cellY] of plinthCells()) {
    const near = Math.max(Math.abs(cellX - ARCOLOGY_CORE.cell[0]), Math.abs(cellY - ARCOLOGY_CORE.cell[1])) <= RING_STRAIGHT;
    const { water, power, straight } = utilityRoutes([cellX, cellY]);
    if (near) assert.ok(straight, `Core at ${cellX},${cellY} gets a straight line`);
    if (!straight) continue;
    assert.equal(power.points.length, 2, 'no turns');
    assert.equal(water.points.length, 3);
    const [, join, port] = water.points;
    const [from, to] = power.points;
    const across = (one, other) => (one[0] - other[0]) * (to[1] - from[1]) - (one[1] - other[1]) * (to[0] - from[0]);
    assert.ok(Math.abs(across([port[0] - join[0], port[1] - join[1]], [0, 0])) < 1e-6, 'water runs parallel to power');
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
    const powerAt = straightY(power.points, join[0]);
    assert.ok(Math.abs(powerAt - join[1] - laneGap()) < 1e-6, 'meets the power line one gap south of it');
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

test('the buried lines lie on the grass while over it, then slope down onto the plinth, never under the ground', () => {
  for (const cell of [ARCOLOGY_CORE.cell, [0, 0], [-4, 3], [2, -2]]) {
    const routes = utilityRoutes(cell);
    for (const type of ['water', 'power']) {
      const path = linePath(routes[type].points);
      assert.ok(path[0][2] > 0, `${type} starts on the grass top`);
      assert.equal(path.at(-1)[2], 0, `${type} ends on the plinth`);
      for (const segment of segments(path)) {
        for (const share of [0, 0.25, 0.5, 0.75, 1]) {
          const point = segment[0].map((value, axis) => value + (segment[1][axis] - value) * share);
          assert.ok(point[2] >= groundAt(point) - 1e-9, `${type} at ${point.map((v) => v.toFixed(2))} is under the ground`);
        }
      }
    }
  }
});

test('pond scene grass: a soft blob whose inner edge stays past the cells, with every fixed piece on it', async () => {
  const { grassEdge, SCENE_EDGE_MM, BUSHES, TREES, REEDS, STONES } = await import('../js/render/coresite.js');
  const edge = grassEdge();
  assert.ok(edge.every(([x]) => x > SCENE_EDGE_MM), 'never over a cell');
  const [tipSouth, tipNorth] = [edge[0], edge.at(-1)];
  // Ken, Run H3: the scene moved out to the wider Arcology rim, 6 mm inside it as before
  const rim = (ARCOLOGY_PLINTH_CELLS * CELL_MM) / 2 + RIM_LIP_MM - RIM_GAP_MM;
  for (const [x, y] of [tipSouth, tipNorth]) assert.ok(Math.abs(Math.hypot(x, y) - rim) < 1e-6, 'tips meet the plinth edge');
  setPlinth(arcologyPlinth());
  try {
    const cells = plinthCells();
    for (const [x, y] of edge) assert.ok(!cells.some(([cellX, cellY]) => x > cellX * CELL_MM && x < (cellX + 1) * CELL_MM && y > cellY * CELL_MM && y < (cellY + 1) * CELL_MM), `grass edge ${x.toFixed(1)},${y.toFixed(1)} over a placeable cell`);
  } finally {
    setPlinth(null);
  }
  const middle = edge.slice(10, -10).map(([x]) => x);
  assert.ok(Math.max(...middle) - Math.min(...middle) > 0.3, 'the inner edge waves');
  for (let index = 11; index < edge.length - 10; index++) assert.ok(Math.abs(edge[index][0] - edge[index - 1][0]) < 0.5, 'smooth along the cells');
  for (const [x, y] of [...BUSHES, ...TREES, ...REEDS, ...STONES]) assert.ok(groundAt([x, y]) > 0, `${x},${y} on the grass`);
});
