import * as THREE from '../../vendor/three/three.module.min.js';
import { PLANT_SWAY_MM, PLANT_LIGHT_SHARE, CROP_STAGES } from '../config.js';
import { cropById, stageOf } from '../core/crops.js';
import { makeRng, hashString } from '../core/rng.js';
import { sharedUniforms, SWAY_SPEED } from './materials.js';

// Plants on plots: one instanced mesh per crop and stage, seeded variation, a sway like the scrappy tarp
const SCALE_RANGE = [0.85, 1.15]; // seeded size per plant
const HEIGHT_RANGE = [0.9, 1.1]; // seeded extra height per plant, so a bed never reads as rows
const LEAN_DEG = 8; // most a plant leans
const JITTER_SHARE = 0.12; // spacing jitter, share of the slot pitch
const HUE_JITTER = 0.06; // colour shift per plant, either way
const SWAY_PER_MM = 0.16; // sway weight gained per mm of height
const SEEDLING_MM = 1.4; // seedling leaf length
const MIDDLE_SHARE = 0.55; // middle stage size, share of grown
const STEM_COLOR = 0x6b8a3a; // stems under flowers and fruit
const TRUNK_COLOR = 0x6a4a32; // dwarf tree trunks
const SPROUT_COLOR = 0xb9cf9a; // a "?" seedling's pale leaves
const TAG_MM = [1.6, 1.1, 2.6]; // "?" tag width, height and post height
const RING_MM = [0.55, 0.85]; // slot ring inner and outer radius, share of half a pitch
const RING_OPACITY = [0.35, 0.8]; // slot rings, plain and picked
const STALK_TALL = 0.2; // each stalk's height change, either way
const STALK_LEAN_DEG = 12; // most a stalk leans, in its own direction
const STALK_JITTER_MM = 0.3; // most a loose stalk's base moves in the clump
const STALK_TONE = 0.08; // each stalk's brightness and hue change, either way
const PART_SIZE = 0.2; // each head, fruit or leaf's size change, either way
const PART_TILT_DEG = 15; // most a head, fruit or leaf tilts
const SEED_SPAN = 100; // per plant seed range fed to the shader
const BUSH_STEM_TOP = 0.3; // bush stem height, share of the plant
const BUSH_STEM_SHARE = 0.025; // bush stem half width, share of the plant height
const BUSH_STEM_MIN_MM = 0.1; // thinnest bush stem half width
const BUSH_BRANCH_SHARE = 0.7; // branch half width, share of the stem's
const BUSH_BRANCH_FROM = [0.4, 0.85]; // branches leave the stem between these shares of its height
const BUSH_CLUMP = [0.2, 0.18]; // low leaf clump radius and height, shares of the plant

const colorOf = (hex) => new THREE.Color(hex);

// Triangle soup with colours, then normals
function soup() {
  const positions = [];
  const colors = [];
  const stalks = [];
  const bases = [];
  const anchors = [];
  // Current stalk: id (-1 never varies), part id (-1 none), loose base; its base and part anchor
  let current = [0, -1, 0];
  let base = [0, 0, 0];
  let anchor = [0, 0, 0];
  const tri = (a, b, c, color) => {
    positions.push(...a, ...b, ...c);
    for (let corner = 0; corner < 3; corner++) {
      colors.push(color.r, color.g, color.b);
      stalks.push(...current);
      bases.push(...base);
      anchors.push(...anchor);
    }
  };
  const quad = (a, b, c, d, color) => {
    tri(a, b, c, color);
    tri(a, c, d, color);
  };
  return {
    tri,
    quad,
    // Start a stalk from its base; loose stalks may shift in the clump
    stalk(id, at = [0, 0, 0], loose = true) {
      current = [id, -1, loose ? 1 : 0];
      base = at;
      anchor = at;
    },
    // Start a head, fruit or leaf on the current stalk, sized and tilted about its anchor
    part(id, at) {
      current = [current[0], id, current[2]];
      anchor = at;
    },
    geometry() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geometry.setAttribute('aStalk', new THREE.Float32BufferAttribute(stalks, 3));
      geometry.setAttribute('aBase', new THREE.Float32BufferAttribute(bases, 3));
      geometry.setAttribute('aAnchor', new THREE.Float32BufferAttribute(anchors, 3));
      geometry.computeVertexNormals();
      return geometry;
    },
  };
}

// A tapered blade from the base, out along an angle, both faces
function blade(out, angle, lean, length, width, color) {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const tip = [cos * lean, sin * lean, length];
  const left = [-sin * width, cos * width, 0];
  const right = [sin * width, -cos * width, 0];
  out.tri(left, right, tip, color);
  out.tri(right, left, tip, color);
}

// A flat leaf from a base point, angled up
function leaf(out, base, angle, rise, length, width, color) {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const tip = [base[0] + cos * length, base[1] + sin * length, base[2] + rise];
  const middle = [base[0] + cos * length * 0.5, base[1] + sin * length * 0.5, base[2] + rise * 0.6];
  const side = [-sin * width, cos * width, 0];
  const a = [middle[0] + side[0], middle[1] + side[1], middle[2]];
  const b = [middle[0] - side[0], middle[1] - side[1], middle[2]];
  out.quad(base, a, tip, b, color);
  out.quad(base, b, tip, a, color);
}

// A low poly round lump
function lump(out, center, radius, height, color, sides = 6) {
  const top = [center[0], center[1], center[2] + height];
  const bottom = [center[0], center[1], center[2] - height * 0.4];
  for (let side = 0; side < sides; side++) {
    const [a0, a1] = [(side / sides) * Math.PI * 2, ((side + 1) / sides) * Math.PI * 2];
    const ring0 = [center[0] + Math.cos(a0) * radius, center[1] + Math.sin(a0) * radius, center[2] + height * 0.35];
    const ring1 = [center[0] + Math.cos(a1) * radius, center[1] + Math.sin(a1) * radius, center[2] + height * 0.35];
    out.tri(ring0, ring1, top, color);
    out.tri(ring1, ring0, bottom, color);
  }
}

// A thin square limb between two points
function limb(out, from, to, half, color) {
  const along = to.map((value, axis) => value - from[axis]);
  const length = Math.hypot(...along) || 1;
  const unit = along.map((value) => value / length);
  const across = Math.abs(unit[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const side = cross(unit, across);
  const sideLength = Math.hypot(...side);
  const first = side.map((value) => (value / sideLength) * half);
  const second = cross(unit, first);
  const ring = (at) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => at.map((value, axis) => value + first[axis] * a + second[axis] * b));
  const [low, high] = [ring(from), ring(to)];
  for (let corner = 0; corner < 4; corner++) {
    const next = (corner + 1) % 4;
    out.quad(low[corner], low[next], high[next], high[corner], color);
  }
}

// A thin upright post
function post(out, base, height, half, color) {
  const corners = [[-half, -half], [half, -half], [half, half], [-half, half]].map(([x, y]) => [base[0] + x, base[1] + y]);
  for (let side = 0; side < 4; side++) {
    const [a, b] = [corners[side], corners[(side + 1) % 4]];
    out.quad([a[0], a[1], base[2]], [b[0], b[1], base[2]], [b[0], b[1], base[2] + height], [a[0], a[1], base[2] + height], color);
  }
}

// Two small leaves just out of the soil, in the crop's own colour
function seedling(out, crop, rng) {
  const color = colorOf(crop.leaf);
  const turn = rng.next() * Math.PI;
  if (crop.form === 'grass' || crop.form === 'reed') {
    for (let index = 0; index < 3; index++) {
      out.stalk(index);
      blade(out, turn + index * 2.1, 0.3, SEEDLING_MM * 1.3, 0.18, color);
    }
    return;
  }
  if (crop.form === 'caps') {
    lump(out, [0, 0, 0], 0.35, 0.5, colorOf(crop.leaf), 5);
    return;
  }
  if (crop.form === 'pad') {
    lump(out, [0, 0, 0], SEEDLING_MM * 0.6, 0.12, color, 7);
    return;
  }
  const top = [0, 0, SEEDLING_MM * 0.6];
  out.stalk(0, [0, 0, 0], false);
  post(out, [0, 0, 0], SEEDLING_MM * 0.6, 0.08, colorOf(STEM_COLOR));
  out.part(0, top);
  leaf(out, top, turn, 0.3, SEEDLING_MM, 0.35, color);
  out.part(1, top);
  leaf(out, top, turn + Math.PI, 0.3, SEEDLING_MM, 0.35, color);
}

// A crop's middle or grown form; grown adds its accent (heads, fruit, flowers)
function form(out, crop, size, grown, rng, detail) {
  const leafColor = colorOf(crop.leaf);
  const accent = colorOf(crop.accent);
  const stem = colorOf(STEM_COLOR);
  const height = crop.height * size;
  const count = (base) => Math.max(2, Math.round(base * detail));
  const turn = rng.next() * Math.PI * 2;
  switch (crop.form) {
    case 'grass': {
      const blades = count(7 + (hashString(crop.id) % 4));
      for (let index = 0; index < blades; index++) {
        const angle = turn + (index / blades) * Math.PI * 2;
        out.stalk(index);
        blade(out, angle, height * 0.25, height * (0.8 + rng.next() * 0.2), 0.22, leafColor);
        const head = [Math.cos(angle) * height * 0.22, Math.sin(angle) * height * 0.22, height * 0.75];
        out.part(0, [head[0], head[1], head[2] + height * 0.125]);
        if (grown) post(out, head, height * 0.25, 0.22, accent);
      }
      break;
    }
    case 'stalk': {
      out.stalk(0, [0, 0, 0], false);
      post(out, [0, 0, 0], height, 0.35, stem);
      for (let index = 0; index < count(4); index++) {
        const at = [0, 0, height * (0.25 + index * 0.18)];
        out.part(index, at);
        leaf(out, at, turn + index * 2.3, height * 0.12, height * 0.35, 0.5, leafColor);
      }
      if (grown) for (let index = 0; index < 2; index++) {
        const at = [Math.cos(turn + index * Math.PI) * 0.6, Math.sin(turn + index * Math.PI) * 0.6, height * 0.5];
        out.part(10 + index, at);
        lump(out, at, 0.5, height * 0.18, accent, 5);
      }
      break;
    }
    case 'bush': {
      const clusters = count(3);
      const centres = Array.from({ length: clusters }, (unused, index) => [Math.cos(turn + index * 2.1) * height * 0.18, Math.sin(turn + index * 2.1) * height * 0.18, height * 0.35]);
      // Stem from the soil with a branch into each leaf cluster and a low clump; it sways by height, so least at the base
      const stemTop = height * BUSH_STEM_TOP;
      const half = Math.max(BUSH_STEM_MIN_MM, height * BUSH_STEM_SHARE);
      out.stalk(-1, [0, 0, 0], false);
      post(out, [0, 0, 0], stemTop, half, stem);
      centres.forEach((centre, index) => {
        const from = stemTop * (BUSH_BRANCH_FROM[0] + ((BUSH_BRANCH_FROM[1] - BUSH_BRANCH_FROM[0]) * index) / Math.max(1, clusters - 1));
        limb(out, [0, 0, from], centre, half * BUSH_BRANCH_SHARE, stem);
      });
      lump(out, [0, 0, 0], height * BUSH_CLUMP[0], height * BUSH_CLUMP[1], leafColor);
      centres.forEach(([x, y, z], index) => {
        out.stalk(index, [x, y, 0]);
        lump(out, [x, y, z], height * 0.32, height * 0.55, leafColor);
      });
      if (grown) for (let index = 0; index < count(6); index++) {
        const at = [Math.cos(turn + index * 1.1) * height * 0.33, Math.sin(turn + index * 1.1) * height * 0.33, height * (0.35 + (index % 3) * 0.15)];
        out.stalk(20 + index, at, false);
        out.part(0, at);
        lump(out, at, height * 0.08, height * 0.12, accent, 5);
      }
      break;
    }
    case 'vine': {
      out.stalk(0, [0, 0, 0], false);
      post(out, [0, 0, 0], height, 0.12, colorOf(TRUNK_COLOR));
      for (let index = 0; index < count(5); index++) {
        const at = [Math.cos(turn + index * 1.7) * 0.5, Math.sin(turn + index * 1.7) * 0.5, height * (0.15 + index * 0.17)];
        out.part(index, at);
        lump(out, at, height * 0.16, height * 0.16, leafColor, 5);
      }
      if (grown) for (let index = 0; index < count(3); index++) {
        const at = [Math.cos(turn + index * 2.4) * height * 0.22, Math.sin(turn + index * 2.4) * height * 0.22, height * 0.12];
        out.part(10 + index, at);
        lump(out, at, height * 0.14, height * 0.2, accent, 6);
      }
      break;
    }
    case 'leafy': {
      for (let index = 0; index < count(7); index++) {
        out.stalk(index, [0, 0, 0.1]);
        leaf(out, [0, 0, 0.1], turn + (index / 7) * Math.PI * 2, height * 0.8, height * 0.9, height * 0.28, index % 2 && grown ? accent : leafColor);
      }
      break;
    }
    case 'root': {
      for (let index = 0; index < count(5); index++) {
        out.stalk(index);
        blade(out, turn + index * 1.25, height * 0.2, height, 0.3, leafColor);
      }
      out.stalk(20, [0, 0, 0], false);
      out.part(0, [0, 0, 0]);
      if (grown) lump(out, [0, 0, 0], height * 0.2, height * 0.22, accent, 6);
      break;
    }
    case 'reed': {
      for (let index = 0; index < count(5); index++) {
        const at = [Math.cos(turn + index * 1.3) * 0.5, Math.sin(turn + index * 1.3) * 0.5, 0];
        const head = [at[0], at[1], height * (0.75 + 0.05 * index)];
        out.stalk(index, at);
        post(out, at, head[2], 0.13, leafColor);
        out.part(0, head);
        if (grown) lump(out, head, 0.35, 0.5, accent, 5);
      }
      break;
    }
    case 'flower': {
      out.stalk(0, [0, 0, 0], false);
      post(out, [0, 0, 0], height, 0.13, stem);
      for (let index = 0; index < count(3); index++) {
        const at = [0, 0, height * 0.2 * (index + 1)];
        out.part(index, at);
        leaf(out, at, turn + index * 2.1, height * 0.08, height * 0.3, height * 0.08, leafColor);
      }
      out.part(10, [0, 0, height]);
      if (grown) lump(out, [0, 0, height], height * 0.28, height * 0.08, accent, 8);
      else lump(out, [0, 0, height], height * 0.08, height * 0.1, leafColor, 5);
      break;
    }
    case 'caps': {
      for (let index = 0; index < count(3); index++) {
        const at = [Math.cos(turn + index * 2.1) * height * 0.35, Math.sin(turn + index * 2.1) * height * 0.35, 0];
        const tall = height * (0.6 + 0.2 * (index % 2));
        out.stalk(index, at);
        post(out, at, tall, 0.18, leafColor);
        out.part(0, [at[0], at[1], tall]);
        lump(out, [at[0], at[1], tall], height * (grown ? 0.35 : 0.18), height * 0.18, grown ? accent : leafColor, 7);
      }
      break;
    }
    case 'tree': {
      out.stalk(0, [0, 0, 0], false);
      post(out, [0, 0, 0], height * 0.55, 0.35, colorOf(TRUNK_COLOR));
      lump(out, [0, 0, height * 0.65], height * 0.38, height * 0.45, leafColor, 7);
      if (grown) for (let index = 0; index < count(6); index++) {
        const at = [Math.cos(turn + index * 1.05) * height * 0.33, Math.sin(turn + index * 1.05) * height * 0.33, height * (0.6 + (index % 2) * 0.12)];
        out.part(index, at);
        lump(out, at, height * 0.06, height * 0.08, accent, 5);
      }
      break;
    }
    case 'pad': {
      for (let index = 0; index < count(3); index++) {
        const at = [Math.cos(turn + index * 2.1) * height * 0.45, Math.sin(turn + index * 2.1) * height * 0.45, 0];
        out.stalk(index, at);
        lump(out, at, height * 0.35, 0.12, leafColor, 8);
      }
      out.stalk(20, [0, 0, 0.2], false);
      out.part(0, [0, 0, 0.2]);
      if (grown) lump(out, [0, 0, 0.2], height * 0.2, height * 0.35, accent, 6);
      break;
    }
    default:
      lump(out, [0, 0, 0], height * 0.3, height * 0.5, leafColor);
  }
}

// The "?" tag on a seedling that will be something new
let tagTexture = null;
function tagMaterial() {
  if (!tagTexture) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const context = canvas.getContext('2d');
    context.fillStyle = '#f6f4ee';
    context.fillRect(0, 0, 64, 64);
    context.fillStyle = '#2a2a28';
    context.font = 'bold 48px Georgia, serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('?', 32, 36);
    tagTexture = new THREE.CanvasTexture(canvas);
  }
  return new THREE.MeshBasicMaterial({ map: tagTexture, side: THREE.DoubleSide });
}

// Plant material: vertex colours, an instance tint, and a height weighted sway with each plant's own phase
function plantMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uEffects = sharedUniforms.uEffects;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform float uTime;
uniform float uEffects;
attribute float aPhase;
attribute float aSeed;
attribute vec3 aStalk;
attribute vec3 aBase;
attribute vec3 aAnchor;
float stalkHash(float salt) { return fract(sin(aSeed * 12.9898 + salt * 78.233) * 43758.5453); }
mat3 stalkTip(float angle, float toward) {
  vec3 pivot = vec3(-sin(toward), cos(toward), 0.0);
  float c = cos(angle);
  float s = sin(angle);
  float t = 1.0 - c;
  return mat3(t * pivot.x * pivot.x + c, t * pivot.x * pivot.y, -s * pivot.y,
    t * pivot.x * pivot.y, t * pivot.y * pivot.y + c, s * pivot.x,
    s * pivot.y, -s * pivot.x, c);
}`)
      .replace('#include <color_vertex>', `#include <color_vertex>
float stalkSalt = aStalk.x * 7.13;
float partSalt = stalkSalt + aStalk.y * 3.71 + 11.0;
float stalkVaries = step(0.0, aStalk.x);
float isPart = step(0.0, aStalk.y) * stalkVaries;
float stalkTall = 1.0 + (stalkHash(stalkSalt + 1.0) * 2.0 - 1.0) * ${STALK_TALL.toFixed(3)} * stalkVaries;
mat3 stalkLean = stalkTip(stalkHash(stalkSalt + 2.0) * ${((STALK_LEAN_DEG * Math.PI) / 180).toFixed(4)} * stalkVaries, stalkHash(stalkSalt + 3.0) * 6.2832);
vec2 stalkShift = (vec2(stalkHash(stalkSalt + 4.0), stalkHash(stalkSalt + 5.0)) * 2.0 - 1.0) * ${STALK_JITTER_MM.toFixed(3)} * aStalk.z * stalkVaries;
float partSize = 1.0 + (stalkHash(partSalt + 1.0) * 2.0 - 1.0) * ${PART_SIZE.toFixed(3)} * isPart;
mat3 partTilt = stalkTip(stalkHash(partSalt + 2.0) * ${((PART_TILT_DEG * Math.PI) / 180).toFixed(4)} * isPart, stalkHash(partSalt + 3.0) * 6.2832);
float stalkBright = 1.0 + (stalkHash(stalkSalt + 7.0) * 2.0 - 1.0) * ${STALK_TONE.toFixed(3)};
float stalkHue = (stalkHash(stalkSalt + 8.0) * 2.0 - 1.0) * ${STALK_TONE.toFixed(3)};
vColor.rgb *= stalkBright * vec3(1.0 + stalkHue, 1.0, 1.0 - stalkHue);`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
objectNormal = stalkLean * (partTilt * objectNormal);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec3 stalkPoint = aAnchor + partTilt * ((position - aAnchor) * partSize) - aBase;
stalkPoint.z *= stalkTall;
transformed = aBase + vec3(stalkShift, 0.0) + stalkLean * stalkPoint;
float plantWeight = min(1.0, position.z * ${SWAY_PER_MM.toFixed(3)});
float stalkPhase = aPhase + stalkHash(stalkSalt + 6.0) * 6.2832;
transformed.x += sin(uTime * ${SWAY_SPEED.toFixed(3)} + stalkPhase) * ${PLANT_SWAY_MM.toFixed(3)} * plantWeight * uEffects;
transformed.y += cos(uTime * ${(SWAY_SPEED * 0.8).toFixed(3)} + stalkPhase * 1.3) * ${(PLANT_SWAY_MM * 0.6).toFixed(3)} * plantWeight * uEffects;`);
  };
  return material;
}

// Geometry of a crop at a stage; sprout: a "?" seedling
export function plantGeometry(cropId, stage, sprout = false, detail = 1) {
  const crop = cropById(cropId);
  const out = soup();
  const rng = makeRng(hashString(`${cropId}:${stage}:${sprout ? 1 : 0}`));
  if (sprout) {
    const pale = { ...crop, leaf: SPROUT_COLOR };
    if (stage === 'grown') lump(out, [0, 0, 1.4], 0.9, 1.6, colorOf(SPROUT_COLOR), 6);
    seedling(out, pale, rng);
    out.stalk(-1, [0, 0, 0], false);
    post(out, [0.9, 0, 0], TAG_MM[2], 0.07, colorOf(TRUNK_COLOR));
  } else if (stage === 'seedling') seedling(out, crop, rng);
  else form(out, crop, stage === 'grown' ? 1 : MIDDLE_SHARE, stage === 'grown', rng, detail);
  return out.geometry();
}

export function createPlants(view, light = false) {
  const group = new THREE.Group();
  view.scene.add(group);
  const rings = new THREE.Group();
  view.scene.add(rings);
  const material = plantMaterial();
  const geometries = new Map();
  const detail = light ? PLANT_LIGHT_SHARE : 1;
  let shown = 0;

  // Geometry of a crop at a stage, built once
  function geometryOf(cropId, stage, sprout) {
    const key = `${cropId}:${stage}:${sprout ? 1 : 0}`;
    if (!geometries.has(key)) geometries.set(key, plantGeometry(cropId, stage, sprout, detail));
    return geometries.get(key);
  }

  const clearGroup = (target) => {
    for (const child of [...target.children]) {
      target.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.isInstancedMesh) child.dispose();
    }
  };

  return {
    group,
    // plants: [{x, y, z, pitch, crop, share, sprout, seed}]; snug: held in a pipe hole, no jitter
    set(plants) {
      clearGroup(group);
      const buckets = new Map();
      for (const plant of plants) {
        if (!cropById(plant.crop)) continue;
        const stage = stageOf(plant.share);
        const key = `${plant.crop}:${stage}:${plant.sprout ? 1 : 0}`;
        if (!buckets.has(key)) buckets.set(key, { crop: plant.crop, stage, sprout: plant.sprout, list: [] });
        buckets.get(key).list.push(plant);
      }
      const matrix = new THREE.Matrix4();
      const tags = [];
      for (const bucket of buckets.values()) {
        const mesh = new THREE.InstancedMesh(geometryOf(bucket.crop, bucket.stage, bucket.sprout), material, bucket.list.length);
        const phases = new Float32Array(bucket.list.length);
        const seeds = new Float32Array(bucket.list.length);
        bucket.list.forEach((plant, index) => {
          const rng = makeRng(plant.seed >>> 0);
          const scale = SCALE_RANGE[0] + (SCALE_RANGE[1] - SCALE_RANGE[0]) * rng.next();
          const tall = HEIGHT_RANGE[0] + (HEIGHT_RANGE[1] - HEIGHT_RANGE[0]) * rng.next();
          const jitter = plant.snug ? 0 : plant.pitch * JITTER_SHARE;
          // Middle plants grow on toward grown, so a bed is never all one size
          const growing = bucket.stage === 'middle' ? 0.8 + 0.2 * ((plant.share - CROP_STAGES[0]) / (CROP_STAGES[1] - CROP_STAGES[0])) : 1;
          const lean = ((rng.next() * 2 - 1) * LEAN_DEG * Math.PI) / 180;
          const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, ((rng.next() * 2 - 1) * LEAN_DEG * Math.PI) / 360, rng.next() * Math.PI * 2));
          const position = new THREE.Vector3(plant.x + (rng.next() * 2 - 1) * jitter, plant.y + (rng.next() * 2 - 1) * jitter, plant.z);
          matrix.compose(position, quaternion, new THREE.Vector3(scale * growing, scale * growing, scale * tall * growing));
          mesh.setMatrixAt(index, matrix);
          const shift = 1 + (rng.next() * 2 - 1) * HUE_JITTER;
          mesh.setColorAt(index, new THREE.Color(shift, 1 + (rng.next() * 2 - 1) * HUE_JITTER, 2 - shift));
          phases[index] = rng.next() * Math.PI * 2;
          seeds[index] = rng.next() * SEED_SPAN;
          if (bucket.sprout) tags.push(position);
        });
        mesh.geometry = mesh.geometry.clone();
        mesh.geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
        mesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
        mesh.castShadow = true;
        group.add(mesh);
      }
      if (tags.length > 0) {
        const tag = new THREE.InstancedMesh(new THREE.PlaneGeometry(TAG_MM[0], TAG_MM[1]), tagMaterial(), tags.length);
        tags.forEach((spot, index) => {
          matrix.compose(new THREE.Vector3(spot.x + 0.9, spot.y, spot.z + TAG_MM[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1));
          tag.setMatrixAt(index, matrix);
        });
        group.add(tag);
      }
      shown = plants.length;
      view.requestRender();
    },
    // Soft circles on a plot's slots; picked is the slot under the pointer or chosen
    setSlots(slots, picked = -1) {
      clearGroup(rings);
      if (!slots || slots.length === 0) {
        view.requestRender();
        return;
      }
      const half = slots[0].pitch / 2;
      const plain = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: RING_OPACITY[0], depthWrite: false });
      const bright = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: RING_OPACITY[1], depthWrite: false });
      const ring = new THREE.RingGeometry(half * RING_MM[0], half * RING_MM[1], 24);
      for (const slot of slots) {
        const mesh = new THREE.Mesh(ring, slot.index === picked ? bright : plain);
        mesh.position.set(slot.x, slot.y, slot.z + 0.06);
        rings.add(mesh);
      }
      view.requestRender();
    },
    swaying: () => shown > 0 && sharedUniforms.uEffects.value > 0,
    setShown(on) {
      group.visible = on;
      rings.visible = on;
      view.requestRender();
    },
  };
}
