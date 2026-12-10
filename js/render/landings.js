import * as THREE from '../../vendor/three/three.module.min.js';
import { CELL_MM, STREAM_CHANNEL_MM } from '../config.js';
import { sharedUniforms, sectionPlanes } from './materials.js';
import { hashString } from '../core/rng.js';

const RIPPLE_MM = [2.4, 0.22]; // ripple ring reach, ring width
const RIPPLE_SPEED = 0.8; // rings per second
const RIPPLE_RINGS = 2; // rings out at once
const RIPPLE_ALPHA = 0.55; // ring strength
const RIPPLE_SEGMENTS = 28; // ripple disc roundness
const LIFT_MM = 0.04; // ripple and puddle over the surface they lie on
const FLECKS = 7; // splash flecks where a pour hits
const FLECK_MM = [0.13, 1.1, 1.0]; // fleck radius, spread, hop height
const FLECK_SPEED = [1.3, 2.1]; // hops per second, range
const FLECK_ALPHA = 0.85; // fleck strength
const WATER_LOOK = 0xffffff; // ripples and flecks, white water
const PUDDLE_MM = [1.6, 2.3]; // puddle radius range, seeded per spot
const PUDDLE_WOBBLE = 0.28; // puddle outline wobble, share of its radius
const PUDDLE_POINTS = 14; // puddle outline corners
const PUDDLE_LOOK = [0xa9c4cc, 0.5]; // shallow water colour and strength
const PUDDLE_RIPPLE = [0.35, 0.5]; // puddle ripple speed and strength, gentler than open water

// A plan point over the stream's open water, from its plain record
export function overStream(record, point) {
  if (!record || !Array.isArray(record.cells)) return false;
  const cell = [Math.floor(point[0] / CELL_MM), Math.floor(point[1] / CELL_MM)];
  if (!record.cells.some(([cellX, cellY]) => cellX === cell[0] && cellY === cell[1])) return false;
  const across = record.alongX ? point[1] : point[0];
  return Math.abs(across - (record.line + 0.5) * CELL_MM) <= STREAM_CHANNEL_MM / 2;
}

// Seed of a landing spot, so each ring and fleck set runs out of step
const spotSeed = (point) => (hashString(point.map((value) => value.toFixed(1)).join(',')) % 1000) / 1000;

const CLIP_VERTEX = `#include <clipping_planes_pars_vertex>`;

function rippleMaterial() {
  return new THREE.ShaderMaterial({
    clipping: true,
    clippingPlanes: sectionPlanes,
    uniforms: { uTime: sharedUniforms.uTime, uEffects: sharedUniforms.uEffects, uColor: { value: new THREE.Color(WATER_LOOK) } },
    vertexShader: `attribute vec2 aLocal;
attribute float aPhase;
varying vec2 vLocal;
varying float vPhase;
${CLIP_VERTEX}
void main() {
  vLocal = aLocal;
  vPhase = aPhase;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  #include <clipping_planes_vertex>
  gl_Position = projectionMatrix * mvPosition;
}`,
    fragmentShader: `uniform float uTime;
uniform float uEffects;
uniform vec3 uColor;
varying vec2 vLocal;
varying float vPhase;
#include <clipping_planes_pars_fragment>
void main() {
  #include <clipping_planes_fragment>
  float reach = length(vLocal);
  float alpha = 0.0;
  for (int ring = 0; ring < ${RIPPLE_RINGS}; ring++) {
    float age = fract(uTime * uEffects * ${RIPPLE_SPEED.toFixed(2)} + vPhase + float(ring) / ${RIPPLE_RINGS.toFixed(1)});
    alpha += (1.0 - smoothstep(0.0, ${(RIPPLE_MM[1] / RIPPLE_MM[0]).toFixed(3)}, abs(reach - age))) * (1.0 - age);
  }
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(uColor, min(1.0, alpha) * ${RIPPLE_ALPHA.toFixed(2)});
}`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function fleckMaterial() {
  return new THREE.ShaderMaterial({
    clipping: true,
    clippingPlanes: sectionPlanes,
    uniforms: { uTime: sharedUniforms.uTime, uEffects: sharedUniforms.uEffects, uColor: { value: new THREE.Color(WATER_LOOK) } },
    vertexShader: `uniform float uTime;
uniform float uEffects;
attribute vec3 aHop;
attribute vec3 aFoot;
varying float vAlpha;
${CLIP_VERTEX}
void main() {
  float age = fract(uTime * uEffects * aHop.z + aHop.y);
  vec3 spot = aFoot + (position - aFoot) * (1.0 - 0.5 * age);
  spot.xy += vec2(cos(aHop.x), sin(aHop.x)) * ${FLECK_MM[1].toFixed(2)} * age;
  spot.z += ${(4 * FLECK_MM[2]).toFixed(2)} * age * (1.0 - age);
  vAlpha = ${FLECK_ALPHA.toFixed(2)} * (1.0 - age);
  vec4 mvPosition = modelViewMatrix * vec4(spot, 1.0);
  #include <clipping_planes_vertex>
  gl_Position = projectionMatrix * mvPosition;
}`,
    fragmentShader: `uniform vec3 uColor;
varying float vAlpha;
#include <clipping_planes_pars_fragment>
void main() {
  #include <clipping_planes_fragment>
  gl_FragColor = vec4(uColor, vAlpha);
}`,
    transparent: true,
    depthWrite: false,
  });
}

function puddleMaterial() {
  return new THREE.ShaderMaterial({
    clipping: true,
    clippingPlanes: sectionPlanes,
    uniforms: { uTime: sharedUniforms.uTime, uEffects: sharedUniforms.uEffects, uColor: { value: new THREE.Color(PUDDLE_LOOK[0]) } },
    vertexShader: `attribute vec2 aLocal;
attribute float aPhase;
varying vec2 vLocal;
varying float vPhase;
${CLIP_VERTEX}
void main() {
  vLocal = aLocal;
  vPhase = aPhase;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  #include <clipping_planes_vertex>
  gl_Position = projectionMatrix * mvPosition;
}`,
    fragmentShader: `uniform float uTime;
uniform float uEffects;
uniform vec3 uColor;
varying vec2 vLocal;
varying float vPhase;
#include <clipping_planes_pars_fragment>
void main() {
  #include <clipping_planes_fragment>
  float reach = length(vLocal);
  float body = 1.0 - smoothstep(0.75, 1.0, reach);
  float age = fract(uTime * uEffects * ${PUDDLE_RIPPLE[0].toFixed(2)} + vPhase);
  float ring = (1.0 - smoothstep(0.0, 0.12, abs(reach - age))) * (1.0 - age) * ${PUDDLE_RIPPLE[1].toFixed(2)};
  gl_FragColor = vec4(mix(uColor, vec3(1.0), ring), body * ${PUDDLE_LOOK[1].toFixed(2)} + ring * 0.3);
}`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

// Shallow irregular patches: a fan whose rim wobbles by seed; aLocal runs 0 at the middle to 1 at the rim
function puddleGeometry(spots) {
  const positions = [];
  const local = [];
  const phase = [];
  const index = [];
  for (const at of spots) {
    const base = positions.length / 3;
    const seed = spotSeed(at);
    const radius = PUDDLE_MM[0] + (PUDDLE_MM[1] - PUDDLE_MM[0]) * seed;
    positions.push(at[0], at[1], at[2] + LIFT_MM);
    local.push(0, 0);
    phase.push(seed);
    for (let step = 0; step <= PUDDLE_POINTS; step++) {
      const angle = (step / PUDDLE_POINTS) * Math.PI * 2;
      const wobble = 1 + PUDDLE_WOBBLE * (Math.sin(angle * 2 + seed * 9) * 0.6 + Math.sin(angle * 3 + seed * 23) * 0.4);
      positions.push(at[0] + Math.cos(angle) * radius * wobble, at[1] + Math.sin(angle) * radius * wobble, at[2] + LIFT_MM);
      local.push(Math.cos(angle), Math.sin(angle));
      phase.push(seed);
      if (step > 0) index.push(base, base + step, base + step + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aLocal', new THREE.Float32BufferAttribute(local, 2));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  geometry.setIndex(index);
  return geometry;
}

// Ripple discs, flat at each spot: {at, reach}
function rippleGeometry(spots) {
  const positions = [];
  const local = [];
  const phase = [];
  const index = [];
  for (const { at, reach } of spots) {
    const base = positions.length / 3;
    const seed = spotSeed(at);
    positions.push(at[0], at[1], at[2] + LIFT_MM);
    local.push(0, 0);
    phase.push(seed);
    for (let step = 0; step <= RIPPLE_SEGMENTS; step++) {
      const angle = (step / RIPPLE_SEGMENTS) * Math.PI * 2;
      positions.push(at[0] + Math.cos(angle) * reach, at[1] + Math.sin(angle) * reach, at[2] + LIFT_MM);
      local.push(Math.cos(angle), Math.sin(angle));
      phase.push(seed);
      if (step > 0) index.push(base, base + step, base + step + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aLocal', new THREE.Float32BufferAttribute(local, 2));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  geometry.setIndex(index);
  return geometry;
}

// Small hopping flecks round each spot
function fleckGeometry(spots) {
  const shape = new THREE.OctahedronGeometry(FLECK_MM[0], 0).toNonIndexed().getAttribute('position').array;
  const positions = [];
  const hop = [];
  const foot = [];
  for (const at of spots) {
    const seed = spotSeed(at);
    for (let fleck = 0; fleck < FLECKS; fleck++) {
      const angle = ((fleck + seed) / FLECKS) * Math.PI * 2;
      const speed = FLECK_SPEED[0] + (FLECK_SPEED[1] - FLECK_SPEED[0]) * ((fleck * 0.37 + seed) % 1);
      const start = (fleck * 0.61 + seed) % 1;
      for (let corner = 0; corner < shape.length; corner += 3) {
        positions.push(at[0] + shape[corner], at[1] + shape[corner + 1], at[2] + shape[corner + 2]);
        hop.push(angle, start, speed);
        foot.push(...at);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aHop', new THREE.Float32BufferAttribute(hop, 3));
  geometry.setAttribute('aFoot', new THREE.Float32BufferAttribute(foot, 3));
  return geometry;
}

// A pour that lands on the plinth over the stream falls on to the water surface instead
export function intoStream(pour, record, surface) {
  if (pour.land !== 'solid' || pour.points[1][2] !== 0 || !overStream(record, pour.points[1])) return pour;
  const foot = [pour.points[1][0], pour.points[1][1], -surface];
  return { ...pour, land: 'water', points: [pour.points[0], foot], drop: pour.drop + surface, length: Math.max(pour.length, pour.drop + surface) };
}

// Where pours land: a puddle with a ripple on a solid top, a ripple ring on water,
// flecks where water hits a solid and where an arch pour splashes; light: no flecks; render only
export function createLandings(light = () => false) {
  const ripple = rippleMaterial();
  const fleck = fleckMaterial();
  const puddle = puddleMaterial();
  return {
    warm: [ripple, fleck, puddle],
    // pours already sent to the water surface where they fall in the stream; returns meshes
    meshes(pours) {
      const meshes = [];
      const landed = pours.filter((pour) => pour.drop > 0);
      const feet = (list) => list.map((pour) => pour.points[1]);
      const water = feet(landed.filter((pour) => pour.land === 'water'));
      const solid = feet(landed.filter((pour) => pour.land === 'solid'));
      if (water.length) meshes.push(new THREE.Mesh(rippleGeometry(water.map((at) => ({ at, reach: RIPPLE_MM[0] }))), ripple));
      if (solid.length) meshes.push(new THREE.Mesh(puddleGeometry(solid), puddle));
      const splashing = light() ? [] : feet(landed.filter((pour) => pour.land === 'solid' || (pour.land === 'water' && pour.family === 'archway'))).map((at) => [at[0], at[1], at[2] + LIFT_MM]);
      if (splashing.length) meshes.push(new THREE.Mesh(fleckGeometry(splashing), fleck));
      for (const mesh of meshes) mesh.renderOrder = 2;
      return meshes;
    },
  };
}
