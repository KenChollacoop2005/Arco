import * as THREE from '../../vendor/three/three.module.min.js';
import { instanceMounts } from '../core/mounts.js';
import { coreInstance } from '../core/arcology.js';
import { sectionPlanes } from './materials.js';
import { flowMaterial, STREAM_COLOR, STREAM_OPACITY } from './waterworks.js';

// The starting scene sits east of the cells, in the free ring at the plinth edge, the same for everyone
const SCENE_EDGE_MM = 127; // inner edge of the scene, just past the last cells
const SCENE_RADIUS_MM = 151; // outer edge, inside the plinth's bevel
const SCENE_SPAN_MM = 56; // scene half length along the edge
const SCENE_WOBBLE_MM = 1.4; // irregular inner edge of the grass
const GRASS_MM = 0.3; // grass patch thickness
const KEEP_OUT_MM = 0.2; // grass middle over the plinth, clear of its surface
const POND_AT_MM = [139, -14]; // pond centre
const POND_RADIUS_MM = [7.5, 12.5]; // pond half sizes across and along the edge
const POND_SINK_MM = 0.1; // water surface under the grass top
const GRASS_TOP_MM = KEEP_OUT_MM + GRASS_MM / 2; // grass top over the plinth
const POND_ROCKS = 9; // rocks round the pond
const ROCK_MM = [1.1, 2.1]; // pond rock sizes, smallest and largest
const ROCK_FLAT = 0.55; // rocks squashed to this share of their height
const PUMP_AT_MM = [130.5, -4]; // pump at the pond's west edge, toward the Core
const PUMP_MM = [3, 3, 2.6]; // pump housing size
const PUMP_CAP_MM = [1.1, 1.2]; // motor cap radius and height
const PUMP_PIPE_MM = [0.45, 4]; // pipe radius and length into the pond
const SLAB_AT_MM = [138, 30]; // flat rock the panels stand on
const SLAB_MM = [9, 8.5, 2.2]; // flat rock half sizes and height
const SLAB_SIDES = 7; // flat rock outline corners
const PANEL_MM = [7, 5.4, 0.45]; // slanted panel depth, width, thickness
const PANEL_ALONG_MM = [-3.1, 3.1]; // panel centres along the edge from the rock centre
const PANEL_TILT = 0.5; // panel slant toward the plinth edge, radians
const PANEL_LEG_MM = [0.35, 1.4, 3.6]; // leg half width, front height, back height
const PANEL_CELLS = [4, 3]; // solar cells across a panel's depth and width
const PANEL_TEXTURE_PX = 64; // panel texture size
const PANEL_LINE_PX = 3; // cell line width in the texture
const BUSHES = [[146.5, 6, 3], [131.5, 46, 3]]; // bush clusters: x, y, spheres
const BUSH_MM = [1.5, 2.3]; // bush sphere sizes
const TREES = [[142, -38, 1], [147.5, 17, 0.8]]; // small trees: x, y, scale
const TRUNK_MM = [0.55, 5.5]; // trunk radius and height
const CANOPY_MM = [3.6, 2.6]; // canopy sphere sizes, main and second
const INLAY_MM = [1.1, 0.12]; // buried line width, height over the plinth
const RISER_MM = 0.5; // buried line's riser out from the Core's face
const TURN_MM = [126, 122]; // where the two lines turn toward the Core, outer and inner
const TURN_PAST_FACE_MM = [4.5, 1.5]; // turns stay at least this far past the Core's face, outer and inner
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

// Grass: the scene's ground, an irregular patch inside the plinth edge
function grass(roll) {
  const shape = new THREE.Shape();
  const steps = 16;
  for (let step = 0; step <= steps; step++) {
    const along = -SCENE_SPAN_MM + (2 * SCENE_SPAN_MM * step) / steps;
    const inner = SCENE_EDGE_MM + roll() * SCENE_WOBBLE_MM;
    if (step === 0) shape.moveTo(inner, along);
    else shape.lineTo(inner, along);
  }
  for (let step = steps; step >= 0; step--) {
    const along = -SCENE_SPAN_MM + (2 * SCENE_SPAN_MM * step) / steps;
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
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, SEGMENTS), flowMaterial(STREAM_COLOR, STREAM_OPACITY, true));
  water.scale.set(POND_RADIUS_MM[0], POND_RADIUS_MM[1], 1);
  water.position.set(POND_AT_MM[0], POND_AT_MM[1], GRASS_TOP_MM - POND_SINK_MM);
  water.renderOrder = 1;
  group.add(water);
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
    panel.position.set(0, along, top + (PANEL_LEG_MM[1] + PANEL_LEG_MM[2]) / 2);
    group.add(panel);
    for (const [depth, tall] of [[PANEL_MM[0] * 0.35, PANEL_LEG_MM[1]], [-PANEL_MM[0] * 0.35, PANEL_LEG_MM[2]]]) {
      const leg = shaded(new THREE.Mesh(new THREE.BoxGeometry(PANEL_LEG_MM[0] * 2, PANEL_LEG_MM[0] * 2, tall), back));
      leg.position.set(depth, along, top + tall / 2);
      group.add(leg);
    }
  }
  group.position.set(SLAB_AT_MM[0], SLAB_AT_MM[1], 0);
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

// A flat strip along plan points, just over the plinth
function inlay(points, color) {
  const group = new THREE.Group();
  for (let index = 1; index < points.length; index++) {
    const [fromX, fromY] = points[index - 1];
    const [toX, toY] = points[index];
    const length = Math.hypot(toX - fromX, toY - fromY);
    if (length <= 0) continue;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(length + INLAY_MM[0], INLAY_MM[0], INLAY_MM[1]), material(color));
    strip.position.set((fromX + toX) / 2, (fromY + toY) / 2, INLAY_MM[1] / 2);
    strip.rotation.z = Math.atan2(toY - fromY, toX - fromX);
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

// Plan routes of the pump's water and the panels' power to the Core's ports, side by side and never crossing
export function utilityRoutes(cell) {
  const ports = instanceMounts(coreInstance(cell));
  const water = ports.find((port) => port.type === 'water-out');
  const power = ports.find((port) => port.type === 'power');
  const waterFrom = [PUMP_AT_MM[0] - PUMP_MM[0] / 2, PUMP_AT_MM[1]];
  const powerFrom = [SLAB_AT_MM[0] - SLAB_MM[0] * 0.8, SLAB_AT_MM[1]];
  // The line whose lane lies past the other's start turns further out, so neither crosses the other
  const below = Math.max(water.position[1], power.position[1]) < waterFrom[1];
  const face = Math.max(water.position[0], power.position[0]);
  const turns = TURN_MM.map((turn, index) => Math.max(turn, face + TURN_PAST_FACE_MM[index]));
  const [waterTurn, powerTurn] = below ? turns : [turns[1], turns[0]];
  const path = (from, turn, port) => [from, [turn, from[1]], [turn, port.position[1]], [port.position[0], port.position[1]]];
  return { water: { points: path(waterFrom, waterTurn, water), port: water }, power: { points: path(powerFrom, powerTurn, power), port: power } };
}

// The Arcology's plinth: the starting scene at the east edge, its two buried lines to the Core; render only, never picked
export function createCoreSite(view) {
  const group = new THREE.Group();
  group.visible = false;
  view.scene.add(group);
  const roll = sceneRng();
  group.add(grass(roll), pond(roll), pump(), solar(roll), bushes(roll), trees());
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
