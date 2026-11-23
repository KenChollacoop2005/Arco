import * as THREE from '../../vendor/three/three.module.min.js';

const SAME_MM = 1e-6; // points closer than this are one point

// Tube along a polyline, one piece per segment so every bend sits on its point; null under two points
export function pathTube(points, radius, sides) {
  const corners = points.map((point) => new THREE.Vector3(...point)).filter((point, index, list) => index === 0 || point.distanceTo(list[index - 1]) > SAME_MM);
  if (corners.length < 2) return null;
  const pieces = corners.slice(1).map((corner, index) => new THREE.TubeGeometry(new THREE.LineCurve3(corners[index], corner), 1, radius, sides, false));
  return mergePieces(pieces);
}

// Indexed geometries joined into one, the pieces disposed
function mergePieces(pieces) {
  const lists = { position: [], normal: [], uv: [] };
  const sizes = { position: 3, normal: 3, uv: 2 };
  const indices = [];
  let offset = 0;
  for (const piece of pieces) {
    for (const name of Object.keys(lists)) lists[name].push(...piece.attributes[name].array);
    for (const index of piece.index.array) indices.push(index + offset);
    offset += piece.attributes.position.count;
    piece.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  for (const name of Object.keys(lists)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(lists[name], sizes[name]));
  geometry.setIndex(indices);
  return geometry;
}
