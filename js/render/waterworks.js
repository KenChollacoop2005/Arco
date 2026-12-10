import * as THREE from '../../vendor/three/three.module.min.js';
import { CELL_MM, PLINTH_DIAMETER_CELLS } from '../config.js';
import { pourQuads, flowShape, flowFade } from '../core/falls.js';
import { hashString } from '../core/rng.js';
import { cellInPlinth } from '../core/grid.js';
import { sharedUniforms, sectionPlanes, PLINTH_COLOR, PLINTH_ROUGHNESS } from './materials.js';
import { PLINTH_RADIUS_MM, PLINTH_TOP_BEVEL_MM } from './scene.js';

const RIM_MM = (PLINTH_DIAMETER_CELLS * CELL_MM) / 2; // plinth radius
const CHANNEL_MM = 14; // stream width
const STREAM_LIFT_MM = 0.35; // water sits this far over the plinth top
const BANK_MM = [1.4, 0.7]; // bank strip width and height
const FLOW_SPEED = 0.9; // ripple speed, cycles per second
const RIPPLE_MM = 9; // ripple spacing along the flow
const STREAK_MM = 4.3; // fine streak spacing along the flow
const STREAK_SPEED = 1.7; // streak speed, cycles per second
const STREAK_MIX = 0.08; // streak strength
const STREAK_WOBBLE = 2; // streak phase wobble
export const STREAM_COLOR = 0x6fa7bd; // stream water
export const STREAM_OPACITY = 0.85; // stream water opacity
const POUR_LOOK = { runoff: [0xcfe6ee, 0.75], disposal: [0x5c5a33, 0.9] }; // clear runoff, murky brown-green sewage
const BANK_COLOR = 0x8a857b; // stream bank strips
const FALL_GAP_MM = 0.5; // fall stands off the plinth wall
const STREAM_SLICES = 6; // strips across the channel, to follow the rim
const CULVERT_MM = [3, 20, 8, 5.5, 2.4]; // headwall depth, width, height, opening side, opening recess
const CULVERT_CAP_MM = [0.8, 0.4]; // headwall coping height and overhang
const CULVERT_SINK_MM = 1.2; // culvert base under the plinth top, covers the bevel
const APRON_MM = [6, 0.2]; // apron length past the headwall and height
const CULVERT_DARK = 0x34332f; // shade inside the culvert opening

// Flowing water: ripples move with Effects on; clip follows the section cut
export function flowMaterial(color, opacity, clip = false) {
  return new THREE.ShaderMaterial({
    clipping: clip,
    clippingPlanes: clip ? sectionPlanes : null,
    uniforms: { uTime: sharedUniforms.uTime, uEffects: sharedUniforms.uEffects, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
    vertexShader: `attribute float aAlong;
attribute float aFade;
varying float vAlong;
varying float vFade;
#include <clipping_planes_pars_vertex>
void main() {
  vAlong = aAlong;
  vFade = aFade;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  #include <clipping_planes_vertex>
  gl_Position = projectionMatrix * mvPosition;
}`,
    fragmentShader: `uniform float uTime;
uniform float uEffects;
uniform vec3 uColor;
uniform float uOpacity;
varying float vAlong;
varying float vFade;
#include <clipping_planes_pars_fragment>
void main() {
  #include <clipping_planes_fragment>
  float ripple = 0.5 + 0.5 * sin((vAlong / ${RIPPLE_MM.toFixed(1)} - uTime * ${FLOW_SPEED.toFixed(2)} * uEffects) * 6.2831853);
  float streak = 0.5 + 0.5 * sin((vAlong / ${STREAK_MM.toFixed(1)} - uTime * ${STREAK_SPEED.toFixed(2)} * uEffects) * 6.2831853 + sin(vAlong * 0.37) * ${STREAK_WOBBLE.toFixed(1)});
  gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.2 * ripple + ${STREAK_MIX.toFixed(2)} * streak), uOpacity * vFade);
}`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

// Quads with along and fade per corner
export function quadGeometry(quads) {
  const positions = [];
  const along = [];
  const fade = [];
  const index = [];
  for (const quad of quads) {
    const base = positions.length / 3;
    for (const corner of quad) {
      positions.push(...corner.point);
      along.push(corner.along);
      fade.push(corner.fade);
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1));
  geometry.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1));
  geometry.setIndex(index);
  return geometry;
}

// Stream and pours; render only, never picked or exported
export function createWaterworks(view) {
  const group = new THREE.Group();
  view.scene.add(group);
  const streamMaterial = flowMaterial(STREAM_COLOR, STREAM_OPACITY);
  const pourMaterials = Object.fromEntries(Object.entries(POUR_LOOK).map(([family, [color, opacity]]) => [family, flowMaterial(color, opacity, true)]));
  const bankMaterial = new THREE.MeshStandardMaterial({ color: BANK_COLOR, roughness: 0.9 });
  const culvertMaterial = new THREE.MeshStandardMaterial({ color: PLINTH_COLOR, roughness: PLINTH_ROUGHNESS, metalness: 0 });
  const culvertDarkMaterial = new THREE.MeshStandardMaterial({ color: CULVERT_DARK, roughness: 1, metalness: 0 });
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const parts = { stream: [], pours: [] };
  let flowing = false;

  function drop(kind) {
    for (const mesh of parts[kind].splice(0)) {
      group.remove(mesh);
      if (mesh.geometry !== cube) mesh.geometry.dispose();
      if (mesh.isInstancedMesh) mesh.dispose();
    }
  }
  const keep = (kind, mesh) => {
    parts[kind].push(mesh);
    group.add(mesh);
  };
  // Falling sheets for droplets: top, foot, outward
  const falls = { stream: [], pours: [] };
  const refreshFlowing = () => {
    flowing = parts.stream.length > 0 || parts.pours.length > 0;
    view.requestRender();
  };

  // Channel from a culvert to the rim, over the lip and down the wall, with banks
  function setStream(record) {
    drop('stream');
    falls.stream = [];
    if (record && record.cells.length > 0) {
      const axis = record.alongX ? 0 : 1;
      const cross = 1 - axis;
      const flow = record.flow;
      const lineAt = (record.line + 0.5) * CELL_MM;
      const values = record.cells.map((cell) => cell[axis]);
      // Distances run downstream: world along is flow times distance
      const firstCell = flow > 0 ? Math.min(...values) : Math.max(...values);
      const upstream = flow > 0 ? firstCell * CELL_MM : -(firstCell + 1) * CELL_MM;
      const point = (distance, across, z) => {
        const out = [0, 0, z];
        out[axis] = flow * distance;
        out[cross] = lineAt + across;
        return out;
      };
      // Distance downstream where a line across the channel meets a circle
      const rimAt = (across, radius) => Math.sqrt(Math.max(0, radius * radius - (lineAt + across) ** 2));
      const [wallDeep, wallWide, wallTall, openSide, recess] = CULVERT_MM;
      const [capTall, capOver] = CULVERT_CAP_MM;
      const halfWall = wallWide / 2;
      // A stream that starts at the last cell on its line comes out of the rim wall
      const before = [...record.cells[0]];
      before[axis] = firstCell - flow;
      const fromRim = !cellInPlinth(...before);
      const outerHalf = halfWall + capOver;
      const back = fromRim ? capOver - Math.min(rimAt(-outerHalf, PLINTH_RADIUS_MM), rimAt(outerHalf, PLINTH_RADIUS_MM)) : upstream;
      const front = back + wallDeep;
      const start = front - recess;
      const top = PLINTH_RADIUS_MM - PLINTH_TOP_BEVEL_MM;
      const out = PLINTH_RADIUS_MM + FALL_GAP_MM;
      const half = CHANNEL_MM / 2;
      const shape = flowShape(hashString(`stream:${record.line}:${record.flow}:${record.cells.length}`));
      const marks = [0, shape.fadeStart, shape.length];
      const lipDrop = STREAM_LIFT_MM + PLINTH_TOP_BEVEL_MM;
      // Per slice edge: surface to the top bevel, lip to just past the wall, then the fall
      const edge = (across) => {
        const lipStart = rimAt(across, top);
        const lipEnd = rimAt(across, out);
        const surface = lipStart - start;
        const lip = surface + Math.hypot(lipEnd - lipStart, lipDrop);
        return [
          { point: point(start, across, STREAM_LIFT_MM), along: 0, fade: 1 },
          { point: point(lipStart, across, STREAM_LIFT_MM), along: surface, fade: 1 },
          ...marks.map((mark) => ({ point: point(lipEnd, across, -PLINTH_TOP_BEVEL_MM - mark), along: lip + mark, fade: flowFade(mark, shape) })),
        ];
      };
      const edges = [];
      for (let slice = 0; slice <= STREAM_SLICES; slice++) edges.push(edge(-half + (slice / STREAM_SLICES) * CHANNEL_MM));
      const quads = [];
      for (let slice = 0; slice < STREAM_SLICES; slice++) {
        const [left, right] = [edges[slice], edges[slice + 1]];
        for (let step = 0; step < left.length - 1; step++) quads.push([left[step], left[step + 1], right[step + 1], right[step]]);
      }
      keep('stream', new THREE.Mesh(quadGeometry(quads), streamMaterial));
      const outward = [0, 0, 0];
      outward[axis] = flow;
      falls.stream = [{ top: point(rimAt(0, out), 0, -PLINTH_TOP_BEVEL_MM), foot: point(rimAt(0, out), 0, -PLINTH_TOP_BEVEL_MM - shape.fadeStart), out: outward }];
      const matrix = new THREE.Matrix4();
      // A box from distances, offsets across and heights
      const boxAt = (mesh, order, [near, far], [left, right], [low, high]) => {
        const size = [0, 0, high - low];
        size[axis] = far - near;
        size[cross] = right - left;
        matrix.makeScale(...size).setPosition(...point((near + far) / 2, (left + right) / 2, (low + high) / 2));
        mesh.setMatrixAt(order, matrix);
      };
      const banks = new THREE.InstancedMesh(cube, bankMaterial, 2);
      [-1, 1].forEach((sign, order) => {
        // A bank stops where its outer corner meets the top bevel
        const inner = sign * half;
        const outer = inner + sign * BANK_MM[0];
        const end = Math.min(rimAt(inner, top), rimAt(outer, top));
        boxAt(banks, order, [front, end], sign < 0 ? [outer, inner] : [inner, outer], [0, BANK_MM[1]]);
      });
      banks.instanceMatrix.needsUpdate = true;
      keep('stream', banks);
      // Culvert mouth: piers, lintel, sill, coping and apron in plinth concrete
      const halfOpen = openSide / 2;
      const concreteParts = [
        [[back, front], [-halfWall, -halfOpen], [-CULVERT_SINK_MM, wallTall]],
        [[back, front], [halfOpen, halfWall], [-CULVERT_SINK_MM, wallTall]],
        [[back, front], [-halfOpen, halfOpen], [openSide, wallTall]],
        [[back, front], [-halfOpen, halfOpen], [-CULVERT_SINK_MM, 0]],
        [[fromRim ? back - capOver : back, front + capOver], [-outerHalf, outerHalf], [wallTall, wallTall + capTall]],
        [[front, front + APRON_MM[0]], [-halfWall, halfWall], [-CULVERT_SINK_MM, APRON_MM[1]]],
      ];
      const culvert = new THREE.InstancedMesh(cube, culvertMaterial, concreteParts.length);
      concreteParts.forEach((part, order) => boxAt(culvert, order, ...part));
      culvert.instanceMatrix.needsUpdate = true;
      culvert.castShadow = true;
      culvert.receiveShadow = true;
      keep('stream', culvert);
      const inside = new THREE.InstancedMesh(cube, culvertDarkMaterial, 1);
      boxAt(inside, 0, [back, start], [-halfOpen, halfOpen], [0, openSide]);
      inside.instanceMatrix.needsUpdate = true;
      keep('stream', inside);
    }
    refreshFlowing();
  }

  // Pours from the stubs, as the analysis worker traced them
  function setPours(pours) {
    drop('pours');
    const byFamily = {};
    for (const pour of pours) (byFamily[pour.family] = byFamily[pour.family] || []).push(...pourQuads(pour));
    falls.pours = pours.filter((pour) => pour.drop > 0).map((pour) => ({ top: pour.points[0], foot: pour.points[1], out: [0, 0, 0] }));
    for (const [family, quads] of Object.entries(byFamily)) keep('pours', new THREE.Mesh(quadGeometry(quads), pourMaterials[family]));
    refreshFlowing();
  }

  return {
    group,
    warm: [streamMaterial, ...Object.values(pourMaterials)].map((material) => ({ material, kind: 'mesh' })).concat([bankMaterial, culvertMaterial, culvertDarkMaterial].map((material) => ({ material, kind: 'instanced' }))),
    setStream,
    setPours,
    setShown(on) {
      group.visible = on;
      view.requestRender();
    },
    falls: () => [...falls.stream, ...falls.pours],
    // True when something flows on the plinth
    flowing: () => flowing && group.visible,
  };
}
