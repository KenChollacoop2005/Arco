import { makeRng, mixSeed } from './rng.js';

const KEY_MM = 0.05; // vertex weld grid for edges and groups
const CREASE_DEG = 28; // fold angle that counts as an edge
const BASE_SKIP_MM = 0.3; // edges lying on the plinth are skipped
export const MAX_EDGES = 2400; // most detail strokes kept, longest first
const WALL_NEAR_MM = 4; // wall faces count this close to the outline
const WALL_UPRIGHT = 0.25; // most vertical normal share for a wall face
const WALL_FACING = 0.8; // least facing share toward the outline side
const WALL_KINDS = [0, 2]; // concrete and glass make a wall
export const WALLED_SHARE = 0.45; // outline sides covered this much count as walled
const MIN_PROJECTED_MM = 0.4; // shorter projected strokes are dropped
export const BRICK_DENSITY = 1 / 40; // delivered bricks per square mm of wall
export const MAX_BRICKS = 140; // most bricks scattered into the walls
const BRICK_END_MM = 1.6; // bricks keep off the side ends
const BRICK_EDGE_MM = 0.8; // bricks keep off the wall bottom and top
const BRICK_SALT = 0xb71c; // brick stream apart from the look seed

const keyOf = (x, y, z) => `${Math.round(x / KEY_MM)},${Math.round(y / KEY_MM)},${Math.round(z / KEY_MM)}`;

// Triangle corner indices of a geometry, indexed or not
function corners({ positions, index }) {
  if (index) return index;
  return Array.from({ length: positions.length / 3 }, (unused, at) => at);
}

const point = (positions, at) => [positions[at * 3], positions[at * 3 + 1], positions[at * 3 + 2]];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a) => Math.hypot(a[0], a[1], a[2]);

// Unit normal and area of one triangle
function face(a, b, c) {
  const normal = cross(minus(b, a), minus(c, a));
  const size = length(normal);
  return { normal: size ? normal.map((value) => value / size) : [0, 0, 0], area: size / 2 };
}

// Fold and border edges of a mesh, bottom to top
// Each edge is [ax, ay, az, bx, by, bz], low end first
export function featureEdges(geometry, { crease = CREASE_DEG, limit = MAX_EDGES } = {}) {
  const { positions } = geometry;
  const list = corners(geometry);
  const threshold = Math.cos((crease * Math.PI) / 180);
  const edges = new Map();
  for (let at = 0; at + 2 < list.length; at += 3) {
    const points = [0, 1, 2].map((offset) => point(positions, list[at + offset]));
    const { normal, area } = face(...points);
    if (area === 0) continue;
    for (let side = 0; side < 3; side++) {
      const a = points[side];
      const b = points[(side + 1) % 3];
      const keys = [keyOf(...a), keyOf(...b)];
      if (keys[0] === keys[1]) continue;
      const key = keys[0] < keys[1] ? `${keys[0]}|${keys[1]}` : `${keys[1]}|${keys[0]}`;
      const known = edges.get(key);
      if (known) known.normals.push(normal);
      else edges.set(key, { a, b, normals: [normal] });
    }
  }
  const kept = [];
  for (const { a, b, normals } of edges.values()) {
    if (a[2] < BASE_SKIP_MM && b[2] < BASE_SKIP_MM) continue;
    const folded = normals.length !== 2 || normals[0][0] * normals[1][0] + normals[0][1] * normals[1][1] + normals[0][2] * normals[1][2] < threshold;
    if (!folded) continue;
    kept.push(a[2] <= b[2] ? [...a, ...b] : [...b, ...a]);
  }
  const span = (edge) => Math.hypot(edge[3] - edge[0], edge[4] - edge[1], edge[5] - edge[2]);
  const chosen = kept.length > limit ? kept.sort((one, two) => span(two) - span(one)).slice(0, limit) : kept;
  return chosen.sort((one, two) => Math.min(one[2], one[5]) - Math.min(two[2], two[5]));
}

// Outline sides: ends, outward normal, length
export function outlineSides(outline) {
  const area = outline.reduce((sum, [x, y], at) => sum + x * outline[(at + 1) % outline.length][1] - outline[(at + 1) % outline.length][0] * y, 0);
  const turn = area >= 0 ? 1 : -1;
  return outline.map((from, at) => {
    const to = outline[(at + 1) % outline.length];
    const along = [to[0] - from[0], to[1] - from[1]];
    const size = Math.hypot(...along);
    return { from, to, size, out: [(turn * along[1]) / size, (-turn * along[0]) / size] };
  });
}

// Share of the outline's sides covered by outward walls
// kinds: one per vertex
export function wallShare(geometry, outline, height) {
  const { positions, kinds } = geometry;
  const list = corners(geometry);
  const sides = outlineSides(outline);
  const total = sides.reduce((sum, side) => sum + side.size, 0) * height;
  if (!total) return 0;
  let covered = 0;
  for (let at = 0; at + 2 < list.length; at += 3) {
    if (!WALL_KINDS.includes(Math.round(kinds[list[at]]))) continue;
    const points = [0, 1, 2].map((offset) => point(positions, list[at + offset]));
    const { normal, area } = face(...points);
    if (Math.abs(normal[2]) > WALL_UPRIGHT) continue;
    const middle = [0, 1, 2].map((axis) => (points[0][axis] + points[1][axis] + points[2][axis]) / 3);
    if (middle[2] > height) continue;
    const wall = sides.find((side) => {
      if (normal[0] * side.out[0] + normal[1] * side.out[1] < WALL_FACING) return false;
      const along = ((middle[0] - side.from[0]) * (side.to[0] - side.from[0]) + (middle[1] - side.from[1]) * (side.to[1] - side.from[1])) / side.size;
      const away = Math.abs((middle[0] - side.from[0]) * side.out[0] + (middle[1] - side.from[1]) * side.out[1]);
      return along >= 0 && along <= side.size && away <= WALL_NEAR_MM;
    });
    if (wall) covered += area;
  }
  return Math.min(1, covered / total);
}

export const isWalled = (geometry, outline, height) => wallShare(geometry, outline, height) >= WALLED_SHARE;

// Each side's flat view of the edges facing it
export function sideViews(edges, outline, out) {
  const sides = outlineSides(outline);
  const centre = outline.reduce((sum, [x, y]) => [sum[0] + x / outline.length, sum[1] + y / outline.length], [0, 0]);
  const views = [];
  for (const side of sides) {
    const direction = [(side.to[0] - side.from[0]) / side.size, (side.to[1] - side.from[1]) / side.size];
    const flat = (x, y, z) => {
      const along = Math.min(side.size, Math.max(0, (x - side.from[0]) * direction[0] + (y - side.from[1]) * direction[1]));
      return [side.from[0] + direction[0] * along + side.out[0] * out, side.from[1] + direction[1] * along + side.out[1] * out, z];
    };
    for (const edge of edges) {
      const middle = [(edge[0] + edge[3]) / 2 - centre[0], (edge[1] + edge[4]) / 2 - centre[1]];
      if (middle[0] * side.out[0] + middle[1] * side.out[1] <= 0) continue;
      const a = flat(edge[0], edge[1], edge[2]);
      const b = flat(edge[3], edge[4], edge[5]);
      if (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) < MIN_PROJECTED_MM) continue;
      views.push([...a, ...b]);
    }
  }
  return views;
}

// Detail triangles in pop groups, bottom to top
// Returns [{triangles: first corner slots, centre}]
export function featureGroups(geometry, count) {
  const { positions, kinds } = geometry;
  const list = corners(geometry);
  const parent = new Map();
  const find = (key) => {
    let root = key;
    while (parent.get(root) !== root) root = parent.get(root);
    let walk = key;
    while (parent.get(walk) !== root) {
      const next = parent.get(walk);
      parent.set(walk, root);
      walk = next;
    }
    return root;
  };
  const triangles = [];
  for (let at = 0; at + 2 < list.length; at += 3) {
    if (kinds[list[at]] < 0.5) continue;
    const keys = [0, 1, 2].map((offset) => keyOf(...point(positions, list[at + offset])));
    for (const key of keys) if (!parent.has(key)) parent.set(key, key);
    parent.set(find(keys[1]), find(keys[0]));
    parent.set(find(keys[2]), find(keys[0]));
    triangles.push({ at, key: keys[0] });
  }
  const parts = new Map();
  for (const triangle of triangles) {
    const root = find(triangle.key);
    if (!parts.has(root)) parts.set(root, { triangles: [], sum: [0, 0, 0], low: Infinity });
    const part = parts.get(root);
    part.triangles.push(triangle.at);
    for (let offset = 0; offset < 3; offset++) {
      const [x, y, z] = point(positions, list[triangle.at + offset]);
      part.sum[0] += x;
      part.sum[1] += y;
      part.sum[2] += z;
      part.low = Math.min(part.low, z);
    }
  }
  const ordered = [...parts.values()].map((part) => ({ ...part, centre: part.sum.map((value) => value / (part.triangles.length * 3)) }))
    .sort((one, two) => one.low - two.low || Math.atan2(one.centre[1], one.centre[0]) - Math.atan2(two.centre[1], two.centre[0]));
  const groups = [];
  const size = Math.max(1, Math.ceil(ordered.length / Math.max(1, count)));
  for (let start = 0; start < ordered.length; start += size) {
    const chunk = ordered.slice(start, start + size);
    const corners3 = chunk.reduce((sum, part) => sum + part.triangles.length * 3, 0);
    const centre = chunk.reduce((sum, part) => sum.map((value, axis) => value + part.sum[axis]), [0, 0, 0]).map((value) => value / corners3);
    groups.push({ triangles: chunk.flatMap((part) => part.triangles), centre });
  }
  return groups;
}

// Brick spots scattered over the outline's sides, each with its wall band, low first
// out: how far outside the outline the bricks sit
export function brickSpots(outline, top, bands, seed, out = 0) {
  const rng = makeRng(mixSeed(seed >>> 0, BRICK_SALT));
  const sides = outlineSides(outline);
  const area = sides.reduce((sum, side) => sum + side.size, 0) * top;
  const count = Math.min(MAX_BRICKS, Math.max(sides.length, Math.round(area * BRICK_DENSITY)));
  const spots = [];
  for (let index = 0; index < count; index++) {
    const side = sides[index % sides.length];
    const along = rng.range(Math.min(BRICK_END_MM, side.size / 2), Math.max(side.size / 2, side.size - BRICK_END_MM));
    const z = rng.range(Math.min(BRICK_EDGE_MM, top / 2), Math.max(top / 2, top - BRICK_EDGE_MM));
    const direction = [(side.to[0] - side.from[0]) / side.size, (side.to[1] - side.from[1]) / side.size];
    spots.push({
      x: side.from[0] + direction[0] * along + side.out[0] * out,
      y: side.from[1] + direction[1] * along + side.out[1] * out,
      z,
      turn: Math.atan2(direction[1], direction[0]),
      band: Math.min(bands - 1, Math.floor((z / top) * bands)),
      shade: rng.next() < 0.5 ? 0 : 1,
    });
  }
  return spots.sort((one, two) => one.z - two.z);
}

// Cloth panels out from the outline, closed at the corners, with a post at each corner
export function clothPanels(outline, out) {
  const sides = outlineSides(outline);
  const direction = (side) => [(side.to[0] - side.from[0]) / side.size, (side.to[1] - side.from[1]) / side.size];
  // A corner is convex when the side before turns away from the side after
  const convex = (before, after) => before.out[0] * direction(after)[0] + before.out[1] * direction(after)[1] < 0;
  const posts = sides.map((side, at) => {
    const before = sides[(at + sides.length - 1) % sides.length];
    return [side.from[0] + (before.out[0] + side.out[0]) * out, side.from[1] + (before.out[1] + side.out[1]) * out];
  });
  const panels = sides.map((side, at) => {
    const before = sides[(at + sides.length - 1) % sides.length];
    const after = sides[(at + 1) % sides.length];
    const start = convex(before, side) ? out : -out;
    const end = convex(side, after) ? out : -out;
    const along = direction(side);
    const size = side.size + start + end;
    const middle = (side.size + end - start) / 2;
    return {
      centre: [side.from[0] + along[0] * middle + side.out[0] * out, side.from[1] + along[1] * middle + side.out[1] * out],
      size,
      turn: Math.atan2(along[1], along[0]),
    };
  });
  return { panels, posts };
}
