import * as THREE from '../../vendor/three/three.module.min.js';
import { instanceMounts } from '../core/mounts.js';
import { coreInstance } from '../core/arcology.js';
import { sectionPlanes } from './materials.js';
import { ARCOLOGY_PLINTH_CELLS, CELL_MM } from '../config.js';

// The starting scene sits east of the cells, in the free ring at the plinth edge, the same for everyone
const LAID_OUT_RADIUS_MM = 151; // outer edge the positions below were laid out for
const RIM_LIP_MM = 7; // plinth lip past the cells, as js/render/scene.js
const RIM_GAP_MM = 6; // grass outer edge this far inside the plinth rim
export const SCENE_RADIUS_MM = (ARCOLOGY_PLINTH_CELLS * CELL_MM) / 2 + RIM_LIP_MM - RIM_GAP_MM; // outer edge, inside the plinth's bevel
const SCENE_SHIFT_MM = SCENE_RADIUS_MM - LAID_OUT_RADIUS_MM; // whole scene moved out to the wider rim
const east = (x) => x + SCENE_SHIFT_MM;
export const SCENE_EDGE_MM = east(127); // inner edge of the scene
const SCENE_SPAN_MM = 56; // scene half length along the edge
const SCENE_WOBBLE_MM = 1.4; // irregular inner edge of the grass
const GRASS_MM = 0.3; // grass patch thickness
const KEEP_OUT_MM = 0.2; // grass middle over the plinth, clear of its surface
export const POND_AT_MM = [east(139), -14]; // pond centre
const POND_RADIUS_MM = [7.5, 12.5]; // pond half sizes across and along the edge
const POND_VIEW_TURN_DEG = 135; // pond at the front left corner, between left (180) and front (90)
// Home view yaw that puts the pond at the front left of the plinth
export const POND_VIEW_AZIMUTH_DEG = (Math.atan2(POND_AT_MM[1], POND_AT_MM[0]) * 180) / Math.PI + POND_VIEW_TURN_DEG;
const POND_SINK_MM = 0.04; // water surface just under the grass top, well over the plinth
const GRASS_TOP_MM = KEEP_OUT_MM + GRASS_MM / 2; // grass top over the plinth
const POND_BED_MM = 0.08; // dark pond bed over the plinth, under the water
const POND_COLOR = 0x6fa7bd; // still pond water
const POND_BED_COLOR = 0x3f5a5e; // pond bed seen through the edge
const POND_ROUGHNESS = 0.18; // still water shine
const POND_ROCKS = 9; // rocks round the pond
const ROCK_MM = [1.1, 2.1]; // pond rock sizes, smallest and largest
const ROCK_FLAT = 0.55; // rocks squashed to this share of their height
const PUMP_AT_MM = [east(130.5), -4]; // pump at the pond's west edge, toward the Core
const PUMP_MM = [3, 3, 2.6]; // pump housing size
const PUMP_CAP_MM = [1.1, 1.2]; // motor cap radius and height
const PUMP_PIPE_MM = [0.45, 4]; // pipe radius and length into the pond
const SLAB_AT_MM = [east(140), 21]; // flat rock the panels stand on
const SLAB_MM = [9, 8.5, 2.2]; // flat rock half sizes and height
const SLAB_SIDES = 7; // flat rock outline corners
const PANEL_MM = [7, 5.4, 0.45]; // slanted panel depth, width, thickness
const PANEL_ALONG_MM = [-3.1, 3.1]; // panel centres along the edge from the rock centre
const PANEL_TILT = 0.5; // panel slant toward the plinth edge, radians
const PANEL_LEG_MM = [0.35, 1, 3.6]; // leg half width, front height, back height
const PANEL_RISE_MM = 2.5; // panel centre height above the rock
const PANEL_LEG_AT = 0.35; // legs stand this share of the depth from the centre
const PANEL_CELLS = [4, 3]; // solar cells across a panel's depth and width
const PANEL_TEXTURE_PX = 64; // panel texture size
const PANEL_LINE_PX = 3; // cell line width in the texture
const INVERTER_MM = [2.4, 2.6, 2.2]; // power box right of the pump, where the panels' cable ends
const INVERTER_EAST_MM = 5.5; // power box this far east of the pump, under the panels
const CABLE_START_MM = 0.7; // cable leaves the rock this share of its depth south of centre
const INVERTER_COLOR = 0x8a8f93; // power box grey
const CABLE_MM = 0.45; // panels' cable to the power box, on the grass
const CABLE_COLOR = 0x2a2a2a; // cable black
export const BUSHES = [[east(146.5), 6, 3], [east(131.5), 46, 3]]; // bush clusters: x, y, spheres
const BUSH_MM = [1.5, 2.3]; // bush sphere sizes
export const TREES = [[east(142), -38, 1], [east(145), 40, 0.8]]; // small trees: x, y, scale
export const REEDS = [[east(145.5), -5, 8], [east(133.2), -22, 7], [east(144), -24, 5]]; // reed clumps at the pond edge: x, y, stems
const REED_MM = [0.14, 2.6, 4.6, 0.9]; // stem radius, shortest and tallest, clump spread
const REED_HEAD_MM = [0.32, 1.1]; // seed head radius and length
const REED_COLORS = [0x6f8a4a, 0x7d9655, 0x5f7a40]; // reed greens
const REED_HEAD_COLOR = 0x6b4a2e; // seed head brown
const FLOWERS = 34; // wildflowers over the grass
const FLOWER_MM = [0.32, 0.7, 1.4]; // bloom radius, shortest and tallest stem
const FLOWER_COLORS = [0xf4f1e6, 0xe9c74a, 0xb9a1d6, 0xe48d7a]; // white, yellow, lilac, coral
const STEM_COLOR = 0x5f8247; // flower stems
const BENCH_AT_MM = [east(139), -33]; // bench south of the pond, facing it
const BENCH_MM = [7.5, 2.4, 0.35, 2.1, 2.2]; // seat length, depth, slat thickness, seat height, back height
const BENCH_COLOR = 0x8c6c4a; // timber slats
const BENCH_LEG_COLOR = 0x4c4f52; // iron legs
const BENCH_BACK_TILT = 0.18; // back planks lean back, away from the seat
const BENCH_BACK_GAP_MM = 0.08; // back planks sit just clear of the iron posts' seat side
export const STONES = [[east(128.8), -26.5], [east(131.8), -29.5], [east(135.1), -31.6], [east(133.6), -36]]; // stepping stones to the bench
const STONE_MM = [1.5, 0.22]; // stepping stone radius and height
const DUCKS = [[east(137.2), -10.5, 0.6, 0x8a7a66, 0x2f6b45], [east(141.5), -18, 2.4, 0xf2efe6, 0xf2efe6]]; // ducks: x, y, heading, body, head
const DUCK_MM = [1.05, 0.55, 0.4]; // body radius, head radius, beak length
const DUCK_BEAK_COLOR = 0xe0a43a; // orange beak
const TRUNK_MM = [0.55, 5.5]; // trunk radius and height
const CANOPY_MM = [3.6, 2.6]; // canopy sphere sizes, main and second
const INLAY_MM = [1.1, 0.12]; // buried line width, height over the plinth
const RISER_MM = 0.5; // buried line's riser out from the Core's face
const TURN_MM = east(120); // where the inner line turns, when a straight run cannot fit
const TURN_PAST_FACE_MM = 1.5; // the inner turn stays at least this far past the Core's face
const ROUTE_CLEAR_MM = 2; // a straight run keeps this far from the other line and the pump
const ROUTE_STUB_MM = 1; // water rises at least this far north out of the pump
const GRASS_STEPS = 16; // rolls the grass edge takes, so later rolls stay put
const BLOB_STEPS = 72; // grass outline points along each side
const BLOB_SPAN_MM = 58; // grass half length along the edge, tips included
const BLOB_ROUND_MM = 12; // the grass ends round off over this run
const BLOB_EDGE_MM = 0.2; // the inner edge stays at least this far past the cells
const BLOB_WAVES = [[1.5, 0.5], [4, 0.32], [9, 0.18]]; // inner edge waves: per length, share of the wobble
const LINE_DROP_MM = 0.9; // a line slopes down off the grass over this run
const GRASS_COLOR = 0x95ad70; // grass, a soft green
const ROCK_COLORS = [0xa9a49b, 0x9a958d, 0xb6b1a7]; // rock greys
const SLAB_COLOR = 0xaaa59c; // the flat rock
const PUMP_COLOR = 0x5d6a63; // pump housing
const PIPE_COLOR = 0x7b8087; // pump pipe, steel
const PANEL_COLOR = '#1c2944'; // solar cells
const PANEL_LINE_COLOR = '#9ea8b8'; // cell lines
const LEG_COLOR = 0x8a8f93; // panel legs
const BUSH_COLORS = [0x6f9152, 0x5f8247, 0x7fa05c]; // bush greens
const TRUNK_COLOR = 0x7a5c44; // tree trunks
const CANOPY_COLORS = [0x5e8448, 0x6f9653]; // tree canopies
const INLAY_COLORS = { water: 0x5f87a6, power: 0x1f1f1f }; // buried lines, the pipe and wire tints
const ROUGHNESS = 0.85; // matte, like the concrete
const SEGMENTS = 40; // pond roundness
const SCENE_SEED = 0x51e7; // fixed rolls for rock and bush shapes

const material = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: ROUGHNESS, metalness: 0, clippingPlanes: sectionPlanes, ...extra });

// Fixed rolls, so every player's scene is the same
function sceneRng() {
  let state = SCENE_SEED;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const shaded = (mesh) => {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
};

// Grass inner edge as plan points, south to north: soft waves past the cells, ends curving round to the plinth edge
export function grassEdge(roll = sceneRng()) {
  const rolls = Array.from({ length: GRASS_STEPS + 1 }, () => roll());
  const points = [];
  for (let step = 0; step <= BLOB_STEPS; step++) {
    const along = -BLOB_SPAN_MM + (2 * BLOB_SPAN_MM * step) / BLOB_STEPS;
    const share = step / BLOB_STEPS;
    const wave = BLOB_WAVES.reduce((sum, [count, part], index) => sum + part * (0.5 + 0.5 * Math.sin(Math.PI * 2 * (count * share + rolls[index]))), 0);
    let inner = SCENE_EDGE_MM + BLOB_EDGE_MM + wave * SCENE_WOBBLE_MM;
    const outer = Math.sqrt(SCENE_RADIUS_MM * SCENE_RADIUS_MM - along * along);
    const past = Math.abs(along) - (BLOB_SPAN_MM - BLOB_ROUND_MM);
    if (past > 0) inner = Math.max(inner, outer - (outer - inner) * Math.sqrt(Math.max(0, 1 - (past / BLOB_ROUND_MM) ** 2)));
    points.push([inner, along]);
  }
  return points;
}

// Grass inner edge x at plan y, or Infinity off the patch
function edgeAt(edge, y) {
  if (y < edge[0][1] || y > edge.at(-1)[1]) return Infinity;
  const index = Math.min(edge.length - 2, Math.floor(((y - edge[0][1]) / (edge.at(-1)[1] - edge[0][1])) * (edge.length - 1)));
  const [[x0, y0], [x1, y1]] = [edge[index], edge[index + 1]];
  return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
}

// Ground height under a plan point: the grass top on the patch, else the plinth
export function groundAt(point, edge = grassEdge()) {
  return point[0] >= edgeAt(edge, point[1]) && Math.hypot(point[0], point[1]) <= SCENE_RADIUS_MM ? GRASS_TOP_MM : 0;
}

// A buried line's points with heights: along the grass, then down its edge onto the plinth
export function linePath(points, edge = grassEdge()) {
  const path = [[...points[0], groundAt(points[0], edge)]];
  for (let index = 1; index < points.length; index++) {
    const [from, to] = [points[index - 1], points[index]];
    const [fromZ, toZ] = [groundAt(from, edge), groundAt(to, edge)];
    if (fromZ !== toZ) {
      let [low, high] = [0, 1];
      const at = (share) => [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
      for (let step = 0; step < 30; step++) {
        const middle = (low + high) / 2;
        if (groundAt(at(middle), edge) === fromZ) low = middle;
        else high = middle;
      }
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const drop = Math.min(1 - low, LINE_DROP_MM / Math.max(length, 1e-9));
      // The slope always sits on the plinth side of the edge
      if (fromZ > toZ) path.push([...at(low), fromZ], [...at(low + drop), toZ]);
      else path.push([...at(Math.max(0, low - drop)), fromZ], [...at(low), toZ]);
    }
    path.push([...to, toZ]);
  }
  return path;
}

// Grass: the scene's ground, a soft blob inside the plinth edge
function grass(roll) {
  const shape = new THREE.Shape();
  const edge = grassEdge(roll);
  edge.forEach(([inner, along], step) => (step === 0 ? shape.moveTo(inner, along) : shape.lineTo(inner, along)));
  // Back along the plinth edge; the tips already meet it
  for (let step = edge.length - 2; step >= 1; step--) {
    const along = edge[step][1];
    shape.lineTo(Math.sqrt(SCENE_RADIUS_MM * SCENE_RADIUS_MM - along * along), along);
  }
  // The pond is a hole in the grass
  const hole = new THREE.Path();
  hole.absellipse(POND_AT_MM[0], POND_AT_MM[1], POND_RADIUS_MM[0], POND_RADIUS_MM[1], 0, Math.PI * 2, false, 0);
  shape.holes.push(hole);
  const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: GRASS_MM, bevelEnabled: false }), material(GRASS_COLOR));
  mesh.position.z = KEEP_OUT_MM - GRASS_MM / 2;
  mesh.receiveShadow = true;
  return mesh;
}

// A low rough rock
function rock(size, color, roll) {
  const mesh = shaded(new THREE.Mesh(new THREE.IcosahedronGeometry(size, 0), material(color, { flatShading: true })));
  mesh.scale.set(1 + roll() * 0.3, 1 + roll() * 0.3, ROCK_FLAT);
  mesh.rotation.z = roll() * Math.PI;
  return mesh;
}

// Pond: still water in the grass, ringed with rocks
function pond(roll) {
  const group = new THREE.Group();
  // Still water on a dark bed, both over the plinth so the surface shows
  const bed = new THREE.Mesh(new THREE.CircleGeometry(1, SEGMENTS), material(POND_BED_COLOR));
  bed.scale.set(POND_RADIUS_MM[0], POND_RADIUS_MM[1], 1);
  bed.position.set(POND_AT_MM[0], POND_AT_MM[1], POND_BED_MM);
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, SEGMENTS), material(POND_COLOR, { roughness: POND_ROUGHNESS, transparent: true, opacity: 0.82 }));
  water.scale.set(POND_RADIUS_MM[0] * 1.02, POND_RADIUS_MM[1] * 1.02, 1);
  water.position.set(POND_AT_MM[0], POND_AT_MM[1], GRASS_TOP_MM - POND_SINK_MM);
  water.receiveShadow = true;
  group.add(bed, water);
  for (let index = 0; index < POND_ROCKS; index++) {
    const angle = (index / POND_ROCKS) * Math.PI * 2 + roll() * 0.4;
    const size = ROCK_MM[0] + roll() * (ROCK_MM[1] - ROCK_MM[0]);
    const stone = rock(size, ROCK_COLORS[index % ROCK_COLORS.length], roll);
    stone.position.set(POND_AT_MM[0] + Math.cos(angle) * (POND_RADIUS_MM[0] + size * 0.4), POND_AT_MM[1] + Math.sin(angle) * (POND_RADIUS_MM[1] + size * 0.4), GRASS_MM);
    group.add(stone);
  }
  return group;
}

// Pump: a small housing at the pond's edge, its pipe dipping into the water
function pump() {
  const group = new THREE.Group();
  const housing = shaded(new THREE.Mesh(new THREE.BoxGeometry(...PUMP_MM), material(PUMP_COLOR)));
  housing.position.z = PUMP_MM[2] / 2 + GRASS_MM;
  const cap = shaded(new THREE.Mesh(new THREE.CylinderGeometry(PUMP_CAP_MM[0], PUMP_CAP_MM[0], PUMP_CAP_MM[1], 12), material(PIPE_COLOR)));
  cap.rotation.x = Math.PI / 2;
  cap.position.z = PUMP_MM[2] + GRASS_MM + PUMP_CAP_MM[1] / 2;
  const pipe = shaded(new THREE.Mesh(new THREE.CylinderGeometry(PUMP_PIPE_MM[0], PUMP_PIPE_MM[0], PUMP_PIPE_MM[1], 8), material(PIPE_COLOR)));
  pipe.rotation.z = Math.PI / 2;
  pipe.position.set(PUMP_MM[0] / 2 + PUMP_PIPE_MM[1] / 2 - 0.3, -0.4, GRASS_MM + PUMP_PIPE_MM[0] + 0.2);
  group.add(housing, cap, pipe);
  group.position.set(PUMP_AT_MM[0], PUMP_AT_MM[1], 0);
  return group;
}

let panelTexture = null;
// Solar cells with their grid, drawn once
function cellTexture() {
  if (panelTexture || typeof document === 'undefined') return panelTexture;
  const canvas = document.createElement('canvas');
  canvas.width = PANEL_TEXTURE_PX;
  canvas.height = PANEL_TEXTURE_PX;
  const paint = canvas.getContext('2d');
  paint.fillStyle = PANEL_COLOR;
  paint.fillRect(0, 0, PANEL_TEXTURE_PX, PANEL_TEXTURE_PX);
  paint.fillStyle = PANEL_LINE_COLOR;
  for (let line = 0; line <= PANEL_CELLS[0]; line++) paint.fillRect(Math.min(PANEL_TEXTURE_PX - PANEL_LINE_PX, (line * PANEL_TEXTURE_PX) / PANEL_CELLS[0] - PANEL_LINE_PX / 2), 0, PANEL_LINE_PX, PANEL_TEXTURE_PX);
  for (let line = 0; line <= PANEL_CELLS[1]; line++) paint.fillRect(0, Math.min(PANEL_TEXTURE_PX - PANEL_LINE_PX, (line * PANEL_TEXTURE_PX) / PANEL_CELLS[1] - PANEL_LINE_PX / 2), PANEL_TEXTURE_PX, PANEL_LINE_PX);
  panelTexture = new THREE.CanvasTexture(canvas);
  panelTexture.colorSpace = THREE.SRGBColorSpace;
  return panelTexture;
}

// Room under each panel top over its leg, mm
export function panelLegRoom() {
  const surface = (x) => PANEL_RISE_MM - x * Math.tan(PANEL_TILT) + PANEL_MM[2] / 2 / Math.cos(PANEL_TILT);
  return [[1, PANEL_LEG_MM[1]], [-1, PANEL_LEG_MM[2]]].map(([side, tall]) => {
    const corners = [side * PANEL_MM[0] * PANEL_LEG_AT - PANEL_LEG_MM[0], side * PANEL_MM[0] * PANEL_LEG_AT + PANEL_LEG_MM[0]];
    return Math.min(...corners.map(surface)) - tall;
  });
}

// Two slanted panels on legs, standing on a flat rock
function solar(roll) {
  const group = new THREE.Group();
  const outline = new THREE.Shape();
  for (let corner = 0; corner < SLAB_SIDES; corner++) {
    const angle = (corner / SLAB_SIDES) * Math.PI * 2;
    const reach = 0.85 + roll() * 0.15;
    const point = [Math.cos(angle) * SLAB_MM[0] * reach, Math.sin(angle) * SLAB_MM[1] * reach];
    if (corner === 0) outline.moveTo(...point);
    else outline.lineTo(...point);
  }
  const slab = shaded(new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: SLAB_MM[2], bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.6, bevelSegments: 1 }), material(SLAB_COLOR, { flatShading: true })));
  slab.position.z = GRASS_MM;
  group.add(slab);
  const top = GRASS_MM + SLAB_MM[2] + 0.5;
  const texture = cellTexture();
  const face = material(texture ? 0xffffff : 0x1c2944, texture ? { map: texture } : {});
  const back = material(LEG_COLOR);
  for (const along of PANEL_ALONG_MM) {
    const panel = shaded(new THREE.Mesh(new THREE.BoxGeometry(PANEL_MM[0], PANEL_MM[1], PANEL_MM[2]), [back, back, back, back, face, back]));
    panel.rotation.y = PANEL_TILT;
    panel.position.set(0, along, top + PANEL_RISE_MM);
    group.add(panel);
    for (const [depth, tall] of [[PANEL_MM[0] * PANEL_LEG_AT, PANEL_LEG_MM[1]], [-PANEL_MM[0] * PANEL_LEG_AT, PANEL_LEG_MM[2]]]) {
      const leg = shaded(new THREE.Mesh(new THREE.BoxGeometry(PANEL_LEG_MM[0] * 2, PANEL_LEG_MM[0] * 2, tall), back));
      leg.position.set(depth, along, top + tall / 2);
      group.add(leg);
    }
  }
  group.position.set(SLAB_AT_MM[0], SLAB_AT_MM[1], 0);
  return group;
}

// Gap between the Core's two ports, and so between the two buried lines all the way
export function laneGap() {
  const ports = instanceMounts(coreInstance([0, 0]));
  const water = ports.find((port) => port.type === 'water-out');
  const power = ports.find((port) => port.type === 'power');
  return Math.abs(power.position[1] - water.position[1]);
}

// Power box right of the pump, under the panels
export const inverterAt = () => [PUMP_AT_MM[0] + INVERTER_EAST_MM, PUMP_AT_MM[1] + 2 * laneGap()];

// Panels' cable: one straight run to the power box
export function panelCable() {
  const at = inverterAt();
  return [[at[0], SLAB_AT_MM[1] - SLAB_MM[1] * CABLE_START_MM], [at[0], at[1] + INVERTER_MM[1] / 2]];
}

function inverter() {
  const group = new THREE.Group();
  const at = inverterAt();
  const box = shaded(new THREE.Mesh(new THREE.BoxGeometry(...INVERTER_MM), material(INVERTER_COLOR)));
  box.position.set(at[0], at[1], GRASS_MM + INVERTER_MM[2] / 2);
  group.add(box);
  const points = panelCable();
  for (let index = 1; index < points.length; index++) {
    const [from, to] = [points[index - 1], points[index]];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const cable = new THREE.Mesh(new THREE.BoxGeometry(length + CABLE_MM, CABLE_MM, CABLE_MM), material(CABLE_COLOR));
    cable.position.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, GRASS_TOP_MM + CABLE_MM / 2);
    cable.rotation.z = Math.atan2(to[1] - from[1], to[0] - from[0]);
    group.add(cable);
  }
  return group;
}

// Reeds: thin stems at the pond edge, some with seed heads
function reeds(roll) {
  const group = new THREE.Group();
  const stemMaterials = REED_COLORS.map((color) => material(color));
  const headMaterial = material(REED_HEAD_COLOR);
  for (const [atX, atY, count] of REEDS) {
    for (let index = 0; index < count; index++) {
      const tall = REED_MM[1] + roll() * (REED_MM[2] - REED_MM[1]);
      const stem = new THREE.Group();
      const blade = shaded(new THREE.Mesh(new THREE.CylinderGeometry(REED_MM[0] * 0.5, REED_MM[0], tall, 5), stemMaterials[index % stemMaterials.length]));
      blade.rotation.x = Math.PI / 2;
      blade.position.z = tall / 2;
      stem.add(blade);
      if (index % 3 === 0) {
        const head = shaded(new THREE.Mesh(new THREE.CylinderGeometry(REED_HEAD_MM[0], REED_HEAD_MM[0], REED_HEAD_MM[1], 7), headMaterial));
        head.rotation.x = Math.PI / 2;
        head.position.z = tall - REED_HEAD_MM[1];
        stem.add(head);
      }
      stem.position.set(atX + (roll() - 0.5) * 2 * REED_MM[3], atY + (roll() - 0.5) * 2 * REED_MM[3], GRASS_MM);
      stem.rotation.set((roll() - 0.5) * 0.25, (roll() - 0.5) * 0.25, 0);
      group.add(stem);
    }
  }
  return group;
}

// A spot on the grass clear of the pond, the panels, the bench, the stones and the pump
function openGrass(point) {
  const [x, y] = point;
  const pond = ((x - POND_AT_MM[0]) / (POND_RADIUS_MM[0] + 2.5)) ** 2 + ((y - POND_AT_MM[1]) / (POND_RADIUS_MM[1] + 2.5)) ** 2 > 1;
  const slab = Math.hypot(x - SLAB_AT_MM[0], y - SLAB_AT_MM[1]) > Math.max(SLAB_MM[0], SLAB_MM[1]) + 1.5;
  const bench = Math.abs(x - BENCH_AT_MM[0]) > BENCH_MM[0] / 2 + 1.5 || Math.abs(y - BENCH_AT_MM[1]) > BENCH_MM[1] + 1.5;
  const stones = STONES.every(([stoneX, stoneY]) => Math.hypot(x - stoneX, y - stoneY) > STONE_MM[0] + 1);
  const box = inverterAt();
  const works = x > box[0] + 3 || y < PUMP_AT_MM[1] - 3 || y > box[1] + 3;
  const cable = Math.abs(x - box[0]) > 1.5 || y < box[1] || y > SLAB_AT_MM[1];
  const trees = TREES.every(([treeX, treeY]) => Math.hypot(x - treeX, y - treeY) > 2);
  const grassy = groundAt([x - 1, y]) > 0 && groundAt([x + 1, y + Math.sign(y)]) > 0;
  return grassy && pond && slab && bench && stones && works && cable && trees;
}

// Wildflowers: small blooms on short stems over the grass
function flowers(roll) {
  const group = new THREE.Group();
  const stemMaterial = material(STEM_COLOR);
  const blooms = FLOWER_COLORS.map((color) => material(color));
  let placed = 0;
  for (let tries = 0; placed < FLOWERS && tries < FLOWERS * 20; tries++) {
    const y = -SCENE_SPAN_MM + 3 + roll() * (2 * SCENE_SPAN_MM - 6);
    const outer = Math.sqrt(SCENE_RADIUS_MM * SCENE_RADIUS_MM - y * y) - 2;
    const x = SCENE_EDGE_MM + 2 + roll() * Math.max(0, outer - SCENE_EDGE_MM - 2);
    if (!openGrass([x, y])) continue;
    const tall = FLOWER_MM[1] + roll() * (FLOWER_MM[2] - FLOWER_MM[1]);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, tall, 4), stemMaterial);
    stem.rotation.x = Math.PI / 2;
    stem.position.set(x, y, GRASS_MM + tall / 2);
    const bloom = new THREE.Mesh(new THREE.IcosahedronGeometry(FLOWER_MM[0], 0), blooms[placed % blooms.length]);
    bloom.position.set(x, y, GRASS_MM + tall);
    group.add(stem, bloom);
    placed++;
  }
  return group;
}

// Bench facing the pond, back planks before the posts
export function bench() {
  const group = new THREE.Group();
  const [length, depth, slat, seat, back] = BENCH_MM;
  const wood = material(BENCH_COLOR);
  const iron = material(BENCH_LEG_COLOR);
  for (let index = 0; index < 3; index++) {
    const board = shaded(new THREE.Mesh(new THREE.BoxGeometry(length, depth / 3.4, slat), wood));
    board.position.set(0, -depth / 2 + (depth / 3) * (index + 0.5), seat);
    group.add(board);
  }
  const postFront = -depth / 2 - slat / 2;
  for (let index = 0; index < 2; index++) {
    const board = shaded(new THREE.Mesh(new THREE.BoxGeometry(length, slat, depth / 3.4), wood));
    board.position.set(0, postFront + slat / 2 + BENCH_BACK_GAP_MM + (depth / 6.8) * Math.sin(BENCH_BACK_TILT), seat + back * (0.45 + index * 0.4));
    board.rotation.x = BENCH_BACK_TILT;
    board.userData.backPlank = true;
    group.add(board);
  }
  for (const side of [-1, 1]) {
    const leg = shaded(new THREE.Mesh(new THREE.BoxGeometry(slat, depth, seat), iron));
    leg.position.set(side * (length / 2 - 0.8), 0, seat / 2);
    const upright = shaded(new THREE.Mesh(new THREE.BoxGeometry(slat, slat, back + seat), iron));
    upright.position.set(side * (length / 2 - 0.8), -depth / 2 - slat, (back + seat) / 2);
    upright.userData.post = true;
    group.add(leg, upright);
  }
  group.position.set(BENCH_AT_MM[0], BENCH_AT_MM[1], GRASS_MM);
  return group;
}

// Stepping stones across the grass to the bench
function stones(roll) {
  const group = new THREE.Group();
  STONES.forEach(([atX, atY], index) => {
    const stone = shaded(new THREE.Mesh(new THREE.CylinderGeometry(STONE_MM[0], STONE_MM[0] * 1.05, STONE_MM[1], 9), material(ROCK_COLORS[index % ROCK_COLORS.length], { flatShading: true })));
    stone.rotation.x = Math.PI / 2;
    stone.scale.set(1 + roll() * 0.25, 1, 0.85 + roll() * 0.25);
    stone.position.set(atX, atY, GRASS_TOP_MM + STONE_MM[1] / 2 - 0.05);
    group.add(stone);
  });
  return group;
}

// Two small ducks on the water
function ducks() {
  const group = new THREE.Group();
  const [body, head, beak] = DUCK_MM;
  for (const [atX, atY, heading, bodyColor, headColor] of DUCKS) {
    const duck = new THREE.Group();
    const hull = shaded(new THREE.Mesh(new THREE.SphereGeometry(body, 12, 8), material(bodyColor)));
    hull.scale.set(1.5, 1, 0.75);
    hull.position.z = body * 0.45;
    const crown = shaded(new THREE.Mesh(new THREE.SphereGeometry(head, 10, 8), material(headColor)));
    crown.position.set(body * 1.15, 0, body * 1.25);
    const bill = new THREE.Mesh(new THREE.BoxGeometry(beak, head * 0.7, head * 0.35), material(DUCK_BEAK_COLOR));
    bill.position.set(body * 1.15 + head + beak * 0.3, 0, body * 1.15);
    const tail = shaded(new THREE.Mesh(new THREE.ConeGeometry(body * 0.45, body * 0.9, 6), material(bodyColor)));
    tail.rotation.z = Math.PI / 2;
    tail.position.set(-body * 1.5, 0, body * 0.75);
    duck.add(hull, crown, bill, tail);
    duck.rotation.z = heading;
    duck.position.set(atX, atY, GRASS_TOP_MM - POND_SINK_MM);
    group.add(duck);
  }
  return group;
}

// Bushes: a few round clumps
function bushes(roll) {
  const group = new THREE.Group();
  for (const [atX, atY, count] of BUSHES) {
    for (let index = 0; index < count; index++) {
      const size = BUSH_MM[0] + roll() * (BUSH_MM[1] - BUSH_MM[0]);
      const clump = shaded(new THREE.Mesh(new THREE.IcosahedronGeometry(size, 1), material(BUSH_COLORS[index % BUSH_COLORS.length], { flatShading: true })));
      clump.position.set(atX + (roll() - 0.5) * 3, atY + (roll() - 0.5) * 3, GRASS_MM + size * 0.7);
      group.add(clump);
    }
  }
  return group;
}

// Small trees: a trunk and two canopy clumps
function trees() {
  const group = new THREE.Group();
  for (const [atX, atY, scale] of TREES) {
    const tree = new THREE.Group();
    const trunk = shaded(new THREE.Mesh(new THREE.CylinderGeometry(TRUNK_MM[0] * 0.8, TRUNK_MM[0], TRUNK_MM[1], 8), material(TRUNK_COLOR)));
    trunk.rotation.x = Math.PI / 2;
    trunk.position.z = TRUNK_MM[1] / 2;
    const main = shaded(new THREE.Mesh(new THREE.IcosahedronGeometry(CANOPY_MM[0], 1), material(CANOPY_COLORS[0], { flatShading: true })));
    main.position.z = TRUNK_MM[1] + CANOPY_MM[0] * 0.6;
    const second = shaded(new THREE.Mesh(new THREE.IcosahedronGeometry(CANOPY_MM[1], 1), material(CANOPY_COLORS[1], { flatShading: true })));
    second.position.set(CANOPY_MM[1] * 0.6, -CANOPY_MM[1] * 0.4, TRUNK_MM[1] + CANOPY_MM[0] * 1.2);
    tree.add(trunk, main, second);
    tree.scale.setScalar(scale);
    tree.position.set(atX, atY, GRASS_MM);
    group.add(tree);
  }
  return group;
}

// A flat strip along plan points, lying on the grass or the plinth under them
function inlay(points, color) {
  const group = new THREE.Group();
  const path = linePath(points);
  for (let index = 1; index < path.length; index++) {
    const [from, to] = [new THREE.Vector3(...path[index - 1]), new THREE.Vector3(...path[index])];
    const length = from.distanceTo(to);
    if (length <= 0) continue;
    const flat = from.z === to.z;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(length + (flat ? INLAY_MM[0] : 0), INLAY_MM[0], INLAY_MM[1]), material(color));
    const along = to.clone().sub(from).normalize();
    const side = new THREE.Vector3(-along.y, along.x, 0).normalize();
    strip.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, side, along.clone().cross(side)));
    strip.position.copy(from.clone().add(to).multiplyScalar(0.5)).add(new THREE.Vector3(0, 0, INLAY_MM[1] / 2));
    strip.receiveShadow = true;
    group.add(strip);
  }
  return group;
}

// The buried line's rise up the Core's face to its port
function riser(port, color) {
  const height = port.position[2];
  const strip = new THREE.Mesh(new THREE.BoxGeometry(RISER_MM, INLAY_MM[0], height), material(color));
  strip.position.set(port.position[0] + (port.normal[0] * RISER_MM) / 2, port.position[1] + (port.normal[1] * RISER_MM) / 2, height / 2);
  return strip;
}

// Shortest distance between two plan segments, 0 when they cross
function segmentGap([a, b], [c, d]) {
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
const segmentsOf = (points) => points.slice(1).map((point, index) => [points[index], point]);

// Least space between two plan lines
export function linesGap(one, other) {
  return Math.min(...segmentsOf(one).flatMap((a) => segmentsOf(other).map((b) => segmentGap(a, b))));
}

// Old route with turns, for a Core the straight line cannot reach cleanly
function turnedRoutes(water, power, powerFrom, pumpSide) {
  const gap = laneGap();
  const waterFrom = [PUMP_AT_MM[0], powerFrom[1] - gap];
  const face = Math.max(water.position[0], power.position[0]);
  const inner = Math.max(TURN_MM, face + TURN_PAST_FACE_MM);
  const north = water.position[1] > waterFrom[1];
  const [waterTurn, powerTurn] = north ? [inner, inner + gap] : [inner + gap, inner];
  const path = (from, turn, port) => [from, [turn, from[1]], [turn, port.position[1]], [port.position[0], port.position[1]]];
  return { water: { points: [pumpSide, ...path(waterFrom, waterTurn, water)], port: water }, power: { points: path(powerFrom, powerTurn, power), port: power }, straight: false };
}

// Buried line routes to the Core, side by side
// Power runs straight from the box; water leaves the pump north, then runs parallel one gap south
export function utilityRoutes(cell) {
  const ports = instanceMounts(coreInstance(cell));
  const water = ports.find((port) => port.type === 'water-out');
  const power = ports.find((port) => port.type === 'power');
  const box = inverterAt();
  const powerFrom = [box[0] - INVERTER_MM[0] / 2, box[1]];
  const pumpSide = [PUMP_AT_MM[0], PUMP_AT_MM[1] + PUMP_MM[1] / 2];
  const end = (port) => [port.position[0], port.position[1]];
  const [toX, toY] = end(water);
  const slope = (toY - powerFrom[1] + laneGap()) / (toX - powerFrom[0]);
  const waterFrom = [PUMP_AT_MM[0], powerFrom[1] - laneGap() + slope * (PUMP_AT_MM[0] - powerFrom[0])];
  const routes = { water: { points: [pumpSide, waterFrom, end(water)], port: water }, power: { points: [powerFrom, end(power)], port: power }, straight: true };
  const pump = [[PUMP_AT_MM[0] - PUMP_MM[0] / 2, PUMP_AT_MM[1] + PUMP_MM[1] / 2], [PUMP_AT_MM[0] + PUMP_MM[0] / 2, PUMP_AT_MM[1] + PUMP_MM[1] / 2]];
  const clear = waterFrom[1] - pumpSide[1] >= ROUTE_STUB_MM && linesGap(routes.water.points, routes.power.points) >= ROUTE_CLEAR_MM && linesGap(pump, routes.power.points) >= ROUTE_CLEAR_MM;
  return clear ? routes : turnedRoutes(water, power, powerFrom, pumpSide);
}

// The Arcology's plinth: the starting scene at the east edge, its two buried lines to the Core; render only, never picked
export function createCoreSite(view) {
  const group = new THREE.Group();
  group.visible = false;
  view.scene.add(group);
  const roll = sceneRng();
  group.add(grass(roll), pond(roll), pump(), inverter(), solar(roll), bushes(roll), trees(), reeds(roll), flowers(roll), bench(), stones(roll), ducks());
  const lines = new THREE.Group();
  group.add(lines);
  let shownAt = null;

  return {
    group,
    // cell: the Core's cell, or null to hide
    set(cell) {
      const key = cell ? cell.join(',') : null;
      if (key === shownAt) return;
      shownAt = key;
      group.visible = !!cell;
      for (const child of [...lines.children]) {
        lines.remove(child);
        child.traverse((part) => part.geometry && part.geometry.dispose());
      }
      if (cell) {
        const routes = utilityRoutes(cell);
        for (const type of ['water', 'power']) {
          lines.add(inlay(routes[type].points, INLAY_COLORS[type]));
          lines.add(riser(routes[type].port, INLAY_COLORS[type]));
        }
      }
      view.requestRender();
    },
  };
}
