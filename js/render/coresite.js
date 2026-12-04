import * as THREE from '../../vendor/three/three.module.min.js';
import { CELL_MM } from '../config.js';
import { sectionPlanes } from './materials.js';
import { flowMaterial, STREAM_COLOR, STREAM_OPACITY } from './waterworks.js';

const POND_AT_MM = [-140, -16]; // pond centre, in the free ring past the last cells
const POND_RADIUS_MM = [11, 8]; // pond half length and half width
const POND_RIM_MM = 1.4; // concrete kerb round the pond
const POND_KERB_MM = 1.2; // kerb height over the plinth
const POND_WATER_MM = 0.02; // water surface over the kerb top
const SOLAR_AT_MM = [16, -141]; // solar array centre, in the free ring past the last cells
const SOLAR_PANELS = 3; // panels in the row
const SOLAR_PANEL_MM = [6.4, 9, 0.5]; // panel width, depth, thickness
const SOLAR_GAP_MM = 1; // space between panels
const SOLAR_TILT = 0.45; // panel tilt toward the plinth edge, radians
const SOLAR_POST_MM = [0.5, 3.2]; // post half width, height under the panel middle
const INLAY_MM = [1.1, 0.12]; // inlaid line width, height over the plinth
const INLAY_GAP_MM = 2.2; // water and power lines kept this far apart where they run together
const KERB_COLOR = 0xd9d5cc; // pond kerb, close to the plinth
const PANEL_COLOR = 0x2f3b47; // solar cells
const FRAME_COLOR = 0x8a8f93; // posts and frames
const INLAY_COLORS = { water: 0x5f87a6, power: 0x1f1f1f }; // inlaid lines, the pipe and wire tints
const ROUGHNESS = 0.85; // matte, like the concrete
const SEGMENTS = 40; // pond roundness

const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: ROUGHNESS, metalness: 0, clippingPlanes: sectionPlanes });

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

// Pond: a kerbed oval of still water
function pond() {
  const group = new THREE.Group();
  const kerb = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, POND_KERB_MM, SEGMENTS), material(KERB_COLOR));
  kerb.rotation.x = Math.PI / 2;
  kerb.scale.set(POND_RADIUS_MM[0] + POND_RIM_MM, 1, POND_RADIUS_MM[1] + POND_RIM_MM);
  kerb.position.z = POND_KERB_MM / 2;
  kerb.receiveShadow = true;
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, SEGMENTS), flowMaterial(STREAM_COLOR, STREAM_OPACITY, true));
  water.scale.set(POND_RADIUS_MM[0], POND_RADIUS_MM[1], 1);
  water.position.z = POND_KERB_MM + POND_WATER_MM;
  water.renderOrder = 1;
  group.add(kerb, water);
  group.position.set(POND_AT_MM[0], POND_AT_MM[1], 0);
  return group;
}

// Solar array: a short row of tilted panels on posts
function solar() {
  const group = new THREE.Group();
  const [width, depth, thick] = SOLAR_PANEL_MM;
  const span = SOLAR_PANELS * width + (SOLAR_PANELS - 1) * SOLAR_GAP_MM;
  for (let index = 0; index < SOLAR_PANELS; index++) {
    const centreX = -span / 2 + width / 2 + index * (width + SOLAR_GAP_MM);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(width, depth, thick), material(PANEL_COLOR));
    panel.position.set(centreX, 0, SOLAR_POST_MM[1]);
    panel.rotation.x = -SOLAR_TILT;
    panel.castShadow = true;
    const post = new THREE.Mesh(new THREE.BoxGeometry(SOLAR_POST_MM[0] * 2, SOLAR_POST_MM[0] * 2, SOLAR_POST_MM[1]), material(FRAME_COLOR));
    post.position.set(centreX, 0, SOLAR_POST_MM[1] / 2);
    group.add(panel, post);
  }
  group.position.set(SOLAR_AT_MM[0], SOLAR_AT_MM[1], 0);
  return group;
}

// Plan route from a feed to the Core: along x, then along y, offset so the two lines stay apart
function route(from, to, offset) {
  return [[from[0], from[1]], [to[0] + offset, from[1]], [to[0] + offset, to[1]]];
}

// The Arcology's plinth: pond and solar array at the edge, their lines inlaid to the Core; render only
export function createCoreSite(view) {
  const group = new THREE.Group();
  group.visible = false;
  view.scene.add(group);
  group.add(pond(), solar());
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
        const core = [(cell[0] + 0.5) * CELL_MM, (cell[1] + 0.5) * CELL_MM];
        const pondEdge = [POND_AT_MM[0] + POND_RADIUS_MM[0] + POND_RIM_MM, POND_AT_MM[1]];
        const solarEdge = [SOLAR_AT_MM[0], SOLAR_AT_MM[1] + SOLAR_PANEL_MM[1] / 2];
        lines.add(inlay(route(pondEdge, core, -INLAY_GAP_MM / 2), INLAY_COLORS.water));
        lines.add(inlay([[solarEdge[0], solarEdge[1]], [solarEdge[0], core[1] - INLAY_GAP_MM / 2], [core[0] + INLAY_GAP_MM / 2, core[1] - INLAY_GAP_MM / 2]], INLAY_COLORS.power));
      }
      view.requestRender();
    },
  };
}
