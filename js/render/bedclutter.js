import * as THREE from '../../vendor/three/three.module.min.js';
import { PLOT_CLUTTER } from '../config.js';
import { clutterSpots } from '../core/bedclutter.js';
import { makeRng } from '../core/rng.js';

// Props round plot beds: one instanced mesh per kind, built once from a few simple solids
const SIDES = 8; // facets on round props
const COLORS = {
  soil: 0x6b4a33, burlap: 0xc8b48a, print: 0x8a6b45, can: 0x4f8a6a, steel: 0x9aa3a8, handle: 0x8a5a3a, bucket: 0x7d8a96, inside: 0x4a4f55,
  crate: 0xb08a5a, slat: 0x8d6a42, pot: 0xb5653f, grass: 0x6f9a45, grassLight: 0x93b35a, stone: 0x8c8a84, leaf: 0xb8863b, leafDark: 0x9a6a2e, cap: 0xd9c7a8, stem: 0xefe6d6,
}; // prop colours

// Triangle soup with flat colours
function soup() {
  const positions = [];
  const colors = [];
  const face = (points, hex) => {
    const color = new THREE.Color(hex);
    for (let index = 1; index + 1 < points.length; index++) {
      for (const point of [points[0], points[index], points[index + 1]]) {
        positions.push(...point);
        colors.push(color.r, color.g, color.b);
      }
    }
  };
  // Box from its centre on the floor, half sizes, turned about z
  const block = (x, y, z, halfX, halfY, height, hex, turn = 0) => {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const at = (signX, signY, top) => [x + signX * halfX * cos - signY * halfY * sin, y + signX * halfX * sin + signY * halfY * cos, z + (top ? height : 0)];
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    face(ring.map(([signX, signY]) => at(signX, signY, true)), hex);
    face([...ring].reverse().map(([signX, signY]) => at(signX, signY, false)), hex);
    for (let side = 0; side < 4; side++) {
      const [first, second] = [ring[side], ring[(side + 1) & 3]];
      face([at(...first, false), at(...second, false), at(...second, true), at(...first, true)], hex);
    }
  };
  // Tapered round solid standing on the floor
  const drum = (x, y, z, height, radiusLow, radiusHigh, hex, sides = SIDES) => {
    const ring = (radius, level) => Array.from({ length: sides }, (unused, step) => [x + Math.cos((step / sides) * Math.PI * 2) * radius, y + Math.sin((step / sides) * Math.PI * 2) * radius, level]);
    const [bottom, top] = [ring(radiusLow, z), ring(radiusHigh, z + height)];
    face(top, hex);
    face([...bottom].reverse(), hex);
    for (let step = 0; step < sides; step++) face([bottom[step], bottom[(step + 1) % sides], top[(step + 1) % sides], top[step]], hex);
  };
  return {
    block,
    drum,
    geometry() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geometry.computeVertexNormals();
      return geometry;
    },
  };
}

// Each prop kind, drawn at the origin
const BUILDERS = {
  pile(out) {
    out.drum(0, 0, 0, 0.45, 1.3, 0.95, COLORS.soil, 9);
    out.drum(0.15, 0.1, 0.45, 0.4, 0.95, 0.35, COLORS.soil, 9);
  },
  bag(out) {
    out.block(0, 0, 0, 0.85, 0.55, 0.6, COLORS.burlap);
    out.block(0, 0, 0.6, 0.65, 0.42, 0.18, COLORS.burlap);
    out.block(0, 0, 0.22, 0.87, 0.57, 0.16, COLORS.print);
  },
  can(out) {
    out.drum(-0.2, 0, 0, 1.05, 0.55, 0.5, COLORS.can);
    out.block(0.55, 0, 0.45, 0.45, 0.1, 0.14, COLORS.can, 0);
    out.block(1.0, 0, 0.5, 0.12, 0.18, 0.24, COLORS.can);
    out.block(-0.2, 0, 1.05, 0.45, 0.08, 0.24, COLORS.can);
  },
  trowel(out) {
    out.block(0.45, 0, 0, 0.45, 0.32, 0.1, COLORS.steel);
    out.block(-0.45, 0, 0, 0.45, 0.11, 0.2, COLORS.handle);
  },
  fork(out) {
    for (const y of [-0.25, 0, 0.25]) out.block(0.55, y, 0, 0.35, 0.06, 0.09, COLORS.steel);
    out.block(0.18, 0, 0, 0.08, 0.32, 0.1, COLORS.steel);
    out.block(-0.45, 0, 0, 0.45, 0.11, 0.2, COLORS.handle);
  },
  bucket(out) {
    out.drum(0, 0, 0, 1.05, 0.68, 0.85, COLORS.bucket, 10);
    out.drum(0, 0, 1.0, 0.07, 0.78, 0.78, COLORS.inside, 10);
    out.block(0, 0, 1.05, 0.82, 0.05, 0.35, COLORS.steel);
  },
  crate(out) {
    out.block(0, 0, 0, 1.0, 0.75, 0.75, COLORS.crate);
    out.block(0, 0, 0.3, 1.03, 0.78, 0.14, COLORS.slat);
    out.block(0.1, 0.05, 0.75, 0.8, 0.6, 0.6, COLORS.crate, 0.3);
    out.block(0.1, 0.05, 0.98, 0.83, 0.63, 0.12, COLORS.slat, 0.3);
  },
  pot(out) {
    out.drum(0, 0, 0, 0.75, 0.48, 0.66, COLORS.pot);
    out.drum(0, 0, 0.7, 0.18, 0.74, 0.74, COLORS.pot);
    out.drum(0, 0, 0.84, 0.04, 0.6, 0.6, COLORS.soil);
  },
  tuft(out, rng) {
    for (let blade = 0; blade < 6; blade++) out.block(rng.range(-0.4, 0.4), rng.range(-0.4, 0.4), 0, 0.07, 0.07, rng.range(0.7, 1.5), blade % 2 ? COLORS.grass : COLORS.grassLight, rng.range(0, 3));
  },
  stone(out) {
    out.drum(0, 0, 0, 0.42, 0.55, 0.3, COLORS.stone, 6);
  },
  leaves(out, rng) {
    for (let leaf = 0; leaf < 5; leaf++) out.block(rng.range(-0.5, 0.5), rng.range(-0.5, 0.5), leaf * 0.02, 0.32, 0.18, 0.03, leaf % 2 ? COLORS.leaf : COLORS.leafDark, rng.range(0, 3));
  },
  mushroom(out) {
    for (const [x, y, size] of [[0, 0, 1], [0.35, 0.2, 0.7]]) {
      out.drum(x, y, 0, 0.45 * size, 0.1 * size, 0.08 * size, COLORS.stem, 6);
      out.drum(x, y, 0.45 * size, 0.25 * size, 0.38 * size, 0.06 * size, COLORS.cap, 7);
    }
  },
};

export function createBedClutter(view, light = false) {
  const group = new THREE.Group();
  view.scene.add(group);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
  const geometries = new Map();
  let shownKey = '';

  const geometryOf = (kind) => {
    if (!geometries.has(kind)) {
      const out = soup();
      BUILDERS[kind](out, makeRng(kind.length * 7919));
      geometries.set(kind, out.geometry());
    }
    return geometries.get(kind);
  };

  const clear = () => {
    for (const child of [...group.children]) {
      group.remove(child);
      child.dispose();
    }
  };

  return {
    group,
    // modules: the Arcology's modules, or none
    set(modules) {
      const key = modules.map((instance) => `${instance.id}:${instance.family}:${instance.seed}:${instance.x},${instance.y},${instance.z},${instance.rot}`).join(';');
      if (key === shownKey) return;
      shownKey = key;
      clear();
      const byKind = new Map();
      for (const spot of clutterSpots(modules)) {
        if (light && spot.pick >= PLOT_CLUTTER.light) continue;
        if (!byKind.has(spot.kind)) byKind.set(spot.kind, []);
        byKind.get(spot.kind).push(spot);
      }
      const matrix = new THREE.Matrix4();
      const turn = new THREE.Quaternion();
      const axis = new THREE.Vector3(0, 0, 1);
      for (const [kind, spots] of byKind) {
        const mesh = new THREE.InstancedMesh(geometryOf(kind), material, spots.length);
        spots.forEach((spot, index) => {
          turn.setFromAxisAngle(axis, spot.turn);
          matrix.compose(new THREE.Vector3(spot.x, spot.y, spot.z), turn, new THREE.Vector3(spot.scale, spot.scale, spot.scale));
          mesh.setMatrixAt(index, matrix);
        });
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      view.requestRender();
    },
    setShown(on) {
      group.visible = on;
      view.requestRender();
    },
  };
}
