import test from 'node:test';
import assert from 'node:assert/strict';
import { featureEdges, featureGroups, wallShare, isWalled, sideViews, outlineSides, brickSpots, clothPanels, MAX_EDGES, MAX_BRICKS, BRICK_DENSITY } from '../js/core/revealshape.js';

// A box as triangles, each face two triangles, every vertex one kind
function boxTriangles([x0, y0, z0], [x1, y1, z1], kind = 0, faces = ['-x', '+x', '-y', '+y', '-z', '+z']) {
  const quads = {
    '-x': [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
    '+x': [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]],
    '-y': [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],
    '+y': [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]],
    '-z': [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]],
    '+z': [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
  };
  const positions = [];
  for (const face of faces) {
    const [a, b, c, d] = quads[face];
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  return { positions, kinds: new Array(positions.length / 3).fill(kind) };
}
function join(...parts) {
  return { positions: Float32Array.from(parts.flatMap((part) => part.positions)), kinds: Float32Array.from(parts.flatMap((part) => part.kinds)), index: null };
}
const SQUARE = [[0, 0], [25, 0], [25, 25], [0, 25]];

// Ken, Run F4G: the detail sketch comes from the module's real edges, so it works for any piece
test('a box gives its 8 edges off the plinth, low end first, bottom to top', () => {
  const edges = featureEdges(join(boxTriangles([0, 0, 0], [25, 25, 25])));
  assert.equal(edges.length, 8, 'the 4 base edges sit on the plinth');
  for (const edge of edges) assert.ok(edge[2] <= edge[5]);
  for (let index = 1; index < edges.length; index++) assert.ok(Math.min(edges[index][2], edges[index][5]) >= Math.min(edges[index - 1][2], edges[index - 1][5]));
  const many = join(...Array.from({ length: 700 }, (unused, index) => boxTriangles([index, 0, 1], [index + 0.5, 0.5, 1.5])));
  assert.equal(featureEdges(many).length, MAX_EDGES, 'held to the stroke limit');
});

// Ken, Run F4G: wall-less pieces get cloth panels instead of rising walls
test('closed walls count as walled; posts and a roof do not', () => {
  const closed = join(boxTriangles([0, 0, 0], [25, 25, 25]));
  assert.ok(wallShare(closed, SQUARE, 25) > 0.95);
  assert.equal(isWalled(closed, SQUARE, 25), true);
  const posts = join(
    ...[[0, 0], [23, 0], [23, 23], [0, 23]].map(([x, y]) => boxTriangles([x, y, 0], [x + 2, y + 2, 22])),
    boxTriangles([0, 0, 22], [25, 25, 25]),
  );
  assert.ok(wallShare(posts, SQUARE, 25) < 0.45);
  assert.equal(isWalled(posts, SQUARE, 25), false);
  const decor = join(boxTriangles([0, 0, 0], [25, 25, 25], 1));
  assert.equal(wallShare(decor, SQUARE, 25), 0, 'detail faces are not walls');
});

test('outline sides face outward whichever way the outline turns', () => {
  for (const outline of [SQUARE, [...SQUARE].reverse()]) {
    for (const side of outlineSides(outline)) {
      const middle = [(side.from[0] + side.to[0]) / 2 - 12.5, (side.from[1] + side.to[1]) / 2 - 12.5];
      assert.ok(middle[0] * side.out[0] + middle[1] * side.out[1] > 0);
    }
  }
});

test('each side view flattens the edges facing it onto a plane just outside that side', () => {
  const edges = [[20, 5, 3, 20, 5, 15], [5, 5, 3, 5, 20, 3]];
  const views = sideViews(edges, SQUARE, 1.5);
  const onPlane = (view, check) => check(view[0], view[1]) && check(view[3], view[4]);
  assert.ok(views.some((view) => onPlane(view, (x) => Math.abs(x - 26.5) < 1e-9)), 'the +x side gets the post near it');
  assert.ok(views.some((view) => onPlane(view, (x) => Math.abs(x + 1.5) < 1e-9)), 'the -x side gets the sill near it');
  assert.ok(!views.some((view) => onPlane(view, (x) => Math.abs(x + 1.5) < 1e-9) && view[2] !== view[5]), 'the far post is not drawn on the -x side');
});

// Ken, Run F4G: features pop on one by one
test('detail triangles group into separate features from the bottom up, concrete left out', () => {
  const geometry = join(
    boxTriangles([0, 0, 0], [25, 25, 25], 0),
    ...[2, 8, 14, 20].map((z) => boxTriangles([25, 10, z], [26, 14, z + 2], 1)),
  );
  const groups = featureGroups(geometry, 10);
  assert.equal(groups.length, 4);
  assert.deepEqual(groups.map((group) => Math.round(group.centre[2])), [3, 9, 15, 21]);
  assert.equal(groups.reduce((sum, group) => sum + group.triangles.length, 0), 48);
  assert.equal(featureGroups(geometry, 2).length, 2, 'held to the asked count');
});

// Ken, Run F4G: the debug page's test modules show what each case needs
// Ken, Run F4: the lookout is an open frame by design, wall-less like the playground
test('the reveal test modules: the busy gym has many features at every seed, only the playground and the lookout are wall-less', async () => {
  const { getSolids } = await import('./helpers.js');
  const { REVEAL_PIECES } = await import('../js/ui/debugpage.js');
  const { pieceVariant } = await import('../js/core/owned.js');
  const { footprintOutline } = await import('../js/core/grid.js');
  const { STORY_MM } = await import('../js/config.js');
  const solids = await getSolids();
  const shapeOf = (piece, seed) => {
    const variant = pieceVariant({ ...piece, seed });
    const render = solids.buildVariant(variant, { connectors: true }).render;
    const geometry = { positions: render.positions, index: render.index, kinds: Float32Array.from({ length: render.meta.length / 3 }, (unused, at) => render.meta[at * 3]) };
    return { walled: isWalled(geometry, footprintOutline(variant.fp), variant.h * STORY_MM), features: featureGroups(geometry, 10).length };
  };
  for (const seed of REVEAL_PIECES.busy.seeds) assert.ok(shapeOf(REVEAL_PIECES.busy, seed).features >= 8, `gym ${seed}`);
  for (const [key, piece] of Object.entries(REVEAL_PIECES)) assert.equal(shapeOf(piece, 9).walled, key !== 'open' && key !== 'tall', key);
});

// Ken, Run F4H: delivered bricks go into the walls band by band
test('brick spots sit on the outline sides, spread over every band, low first, same for one seed', () => {
  const spots = brickSpots(SQUARE, 20, 3, 7, 0.1);
  assert.equal(spots.length, Math.round(4 * 25 * 20 * BRICK_DENSITY));
  for (const spot of spots) {
    const onSide = [Math.abs(spot.x + 0.1), Math.abs(spot.x - 25.1), Math.abs(spot.y + 0.1), Math.abs(spot.y - 25.1)].some((gap) => gap < 1e-6);
    assert.ok(onSide, `${spot.x} ${spot.y}`);
    assert.ok(spot.z > 0 && spot.z < 20);
    assert.equal(spot.band, Math.floor((spot.z / 20) * 3));
  }
  for (let index = 1; index < spots.length; index++) assert.ok(spots[index].z >= spots[index - 1].z);
  assert.deepEqual(new Set(spots.map((spot) => spot.band)), new Set([0, 1, 2]));
  assert.deepEqual(brickSpots(SQUARE, 20, 3, 7, 0.1), spots);
  assert.equal(brickSpots([[0, 0], [100, 0], [100, 100], [0, 100]], 100, 3, 1).length, MAX_BRICKS);
});

// Ken, Run F4H: the cloth hangs from posts and its corners are closed
test('cloth panels meet at every corner post, also round an L footprint', () => {
  const ell = [[0, 0], [50, 0], [50, 25], [25, 25], [25, 50], [0, 50]];
  for (const outline of [SQUARE, ell]) {
    const { panels, posts } = clothPanels(outline, 1.4);
    assert.equal(panels.length, outline.length);
    panels.forEach((panel, index) => {
      const along = [Math.cos(panel.turn), Math.sin(panel.turn)];
      const start = [panel.centre[0] - (along[0] * panel.size) / 2, panel.centre[1] - (along[1] * panel.size) / 2];
      const end = [panel.centre[0] + (along[0] * panel.size) / 2, panel.centre[1] + (along[1] * panel.size) / 2];
      assert.ok(Math.hypot(start[0] - posts[index][0], start[1] - posts[index][1]) < 1e-6, `panel ${index} starts at its post`);
      const next = posts[(index + 1) % posts.length];
      assert.ok(Math.hypot(end[0] - next[0], end[1] - next[1]) < 1e-6, `panel ${index} ends at the next post`);
    });
  }
});
