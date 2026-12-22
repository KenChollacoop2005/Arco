import * as THREE from '../../vendor/three/three.module.min.js';
import { figureBatches, patternAt, finishAt } from '../core/figuremesh.js';
import { ACCENT_MATERIALS } from '../core/figuretier.js';

const MATTE_ROUGHNESS = 0.85; // painted wood body
const GLOSS_ROUGHNESS = 0.28; // glossy head and hands
const PATTERN_PX = 128; // pattern texture edge
const FINISH_LOOK = {
  metal: { roughness: 0.2, metalness: 0.95, env: 1.4 },
  none: { roughness: 0.95, metalness: 0, env: 0 },
  gloss: { roughness: 0.3, metalness: 0, env: 0.5 },
  enamel: { roughness: 0.16, metalness: 0, env: 0.9, clearcoat: 1, clearcoatRoughness: 0.08, iridescence: 0.45, iridescenceIOR: 1.35 },
}; // material per accent sheen: metal reads gilded, enamel keeps a pearly clear coat; env: reflection strength
const ENV_SIZE = [256, 128]; // accent reflection gradient, width and height
const ENV_STOPS = [[0, '#ffffff'], [0.38, '#f4f1ea'], [0.47, '#ffffff'], [0.5, '#8d8a84'], [0.62, '#cfcbc2'], [1, '#55524d']]; // sky, a bright band at the horizon, floor

// One shared studio gradient the accents reflect, so gilded and enamel read in every 3D view
let environment = null;
function accentEnvironment() {
  if (environment) return environment;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = ENV_SIZE;
  const context = canvas.getContext('2d');
  const gradient = context.createLinearGradient(0, 0, 0, ENV_SIZE[1]);
  for (const [at, colour] of ENV_STOPS) gradient.addColorStop(at, colour);
  context.fillStyle = gradient;
  context.fillRect(0, 0, ...ENV_SIZE);
  environment = new THREE.CanvasTexture(canvas);
  environment.mapping = THREE.EquirectangularReflectionMapping;
  environment.colorSpace = THREE.SRGBColorSpace;
  return environment;
}

// Buffer geometry from one batch of triangles
function batchGeometry(batch) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(batch.positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(batch.normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(batch.colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(batch.uvs, 2));
  geometry.setIndex(batch.index);
  geometry.computeBoundingSphere();
  return geometry;
}

// Stripes or dots painted from the shared pattern rule
function patternTexture(pattern) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PATTERN_PX;
  const context = canvas.getContext('2d');
  const image = context.createImageData(PATTERN_PX, PATTERN_PX);
  for (let y = 0; y < PATTERN_PX; y++) {
    for (let x = 0; x < PATTERN_PX; x++) {
      const hex = patternAt(pattern, pattern.base, (x + 0.5) / PATTERN_PX, 1 - (y + 0.5) / PATTERN_PX);
      const spot = (y * PATTERN_PX + x) * 4;
      image.data[spot] = (hex >> 16) & 255;
      image.data[spot + 1] = (hex >> 8) & 255;
      image.data[spot + 2] = hex & 255;
      image.data[spot + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Finish brightness as a grey texture, multiplied into the part's own colour
function finishTexture(kind) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PATTERN_PX;
  const context = canvas.getContext('2d');
  const image = context.createImageData(PATTERN_PX, PATTERN_PX);
  for (let y = 0; y < PATTERN_PX; y++) {
    for (let x = 0; x < PATTERN_PX; x++) {
      const grey = Math.round(255 * finishAt(kind, (x + 0.5) / PATTERN_PX, 1 - (y + 0.5) / PATTERN_PX));
      const spot = (y * PATTERN_PX + x) * 4;
      image.data[spot] = image.data[spot + 1] = image.data[spot + 2] = grey;
      image.data[spot + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Material of a finished part, or of a part that gives light
function finishMaterial(kind) {
  const look = FINISH_LOOK[ACCENT_MATERIALS[kind].sheen];
  const options = { map: finishTexture(kind), vertexColors: true, roughness: ACCENT_MATERIALS[kind].rough ?? look.roughness, metalness: look.metalness, ...(look.env > 0 ? { envMap: accentEnvironment(), envMapIntensity: look.env } : {}) };
  return look.clearcoat ? new THREE.MeshPhysicalMaterial({ ...options, clearcoat: look.clearcoat, clearcoatRoughness: look.clearcoatRoughness, ...(look.iridescence ? { iridescence: look.iridescence, iridescenceIOR: look.iridescenceIOR } : {}) }) : new THREE.MeshStandardMaterial(options);
}
const glowMaterial = () => new THREE.MeshBasicMaterial({ vertexColors: true });

export const figureMaterials = () => ({
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: MATTE_ROUGHNESS, metalness: 0 }),
  gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: GLOSS_ROUGHNESS, metalness: 0 }),
});

// One group per bone (head, torso, hips, handL, handR), each with its meshes, in model mm
export function figureBones(figure, materials = figureMaterials()) {
  const { bones, pattern, finish } = figureBatches(figure);
  const own = {
    pattern: pattern ? new THREE.MeshStandardMaterial({ map: patternTexture(pattern), vertexColors: true, roughness: MATTE_ROUGHNESS, metalness: 0 }) : null,
    finish: finish ? finishMaterial(finish) : null,
    glow: Object.values(bones).some((batches) => batches.glow.index.length > 0) ? glowMaterial() : null,
  };
  for (const material of Object.values(own)) if (material) material.userData.own = true;
  const groups = {};
  for (const [bone, batches] of Object.entries(bones)) {
    const group = new THREE.Group();
    for (const [key, batch] of Object.entries(batches)) {
      if (batch.index.length === 0) continue;
      const mesh = new THREE.Mesh(batchGeometry(batch), own[key] !== undefined ? own[key] : materials[key]);
      mesh.castShadow = true;
      group.add(mesh);
    }
    groups[bone] = group;
  }
  return groups;
}

// A standing figure facing -y, feet at the origin
export function figureMesh(figure, materials) {
  const root = new THREE.Group();
  for (const group of Object.values(figureBones(figure, materials))) root.add(group);
  root.userData.dispose = () => root.traverse((child) => {
    if (!child.isMesh) return;
    child.geometry.dispose();
    if (child.material.userData.own) {
      if (child.material.map) child.material.map.dispose();
      child.material.dispose();
    }
  });
  return root;
}
