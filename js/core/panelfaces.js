const AXIS_STEPS = 20; // normal rounding when grouping faces by direction
const BROAD_DOT = 0.9; // a face this parallel to the broad face is part of it
const FLAT_EPS = 1e-6; // normal component treated as zero

function normalOf(positions, a, b, c) {
  const edge1 = [0, 1, 2].map((axis) => positions[b * 3 + axis] - positions[a * 3 + axis]);
  const edge2 = [0, 1, 2].map((axis) => positions[c * 3 + axis] - positions[a * 3 + axis]);
  const cross = [edge1[1] * edge2[2] - edge1[2] * edge2[1], edge1[2] * edge2[0] - edge1[0] * edge2[2], edge1[0] * edge2[1] - edge1[1] * edge2[0]];
  const length = Math.hypot(...cross);
  return { normal: length > 0 ? cross.map((value) => value / length) : [0, 0, 1], area: length / 2 };
}

// One sign per axis, so a slab's top and bottom share a key
function canonical(normal) {
  const [x, y, z] = normal;
  const flip = z < -FLAT_EPS || (Math.abs(z) <= FLAT_EPS && (y < -FLAT_EPS || (Math.abs(y) <= FLAT_EPS && x < 0)));
  return flip ? normal.map((value) => -value) : normal;
}

// Panel mesh split per triangle; broad[vertex] is 1 on faces parallel to each piece's broadest face, 0 on its sides
export function panelFaces({ positions, index }) {
  const vertexCount = positions.length / 3;
  const parent = Array.from({ length: vertexCount }, (unused, vertex) => vertex);
  const root = (vertex) => {
    while (parent[vertex] !== vertex) vertex = parent[vertex] = parent[parent[vertex]];
    return vertex;
  };
  const triangles = [];
  for (let corner = 0; corner < index.length; corner += 3) {
    const [a, b, c] = [index[corner], index[corner + 1], index[corner + 2]];
    parent[root(b)] = root(a);
    parent[root(c)] = root(a);
    triangles.push({ corners: [a, b, c], ...normalOf(positions, a, b, c) });
  }
  // Area per rounded direction in each connected piece
  const areas = new Map();
  for (const triangle of triangles) {
    const piece = root(triangle.corners[0]);
    const axis = canonical(triangle.normal);
    const key = `${piece}:${axis.map((value) => Math.round(value * AXIS_STEPS)).join(',')}`;
    const entry = areas.get(key) || { piece, area: 0, sum: [0, 0, 0] };
    entry.area += triangle.area;
    axis.forEach((value, at) => { entry.sum[at] += value * triangle.area; });
    areas.set(key, entry);
  }
  const broadest = new Map();
  for (const entry of areas.values()) if (!broadest.has(entry.piece) || entry.area > broadest.get(entry.piece).area) broadest.set(entry.piece, entry);
  const out = new Float32Array(triangles.length * 9);
  const broad = new Uint8Array(triangles.length * 3);
  triangles.forEach((triangle, at) => {
    const { sum } = broadest.get(root(triangle.corners[0]));
    const length = Math.hypot(...sum) || 1;
    const dot = Math.abs(triangle.normal.reduce((total, value, axis) => total + (value * sum[axis]) / length, 0));
    triangle.corners.forEach((vertex, corner) => {
      out.set(positions.subarray(vertex * 3, vertex * 3 + 3), (at * 3 + corner) * 3);
      broad[at * 3 + corner] = dot > BROAD_DOT ? 1 : 0;
    });
  });
  return { positions: out, index: Uint32Array.from({ length: triangles.length * 3 }, (unused, vertex) => vertex), broad };
}
