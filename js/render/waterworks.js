import * as THREE from '../../vendor/three/three.module.min.js';
import { CELL_MM, PLINTH_DIAMETER_CELLS, STREAM_CHANNEL_MM, STREAM_SINK_MM } from '../config.js';
import { pourQuads, flowShape, flowFade } from '../core/falls.js';
import { hashString } from '../core/rng.js';
import { cellInPlinth } from '../core/grid.js';
import { sharedUniforms, sectionPlanes, PLINTH_COLOR, PLINTH_ROUGHNESS } from './materials.js';
import { plinthEdgeMm, PLINTH_TOP_BEVEL_MM } from './scene.js';
import { createLandings, intoStream } from './landings.js';

const RIM_MM = (PLINTH_DIAMETER_CELLS * CELL_MM) / 2; // plinth radius
const CHANNEL_MM = STREAM_CHANNEL_MM; // stream width
const FLOW_SPEED = 0.9; // ripple speed, cycles per second
const RIPPLE_MM = 9; // ripple spacing along the flow
const STREAK_MM = 4.3; // fine streak spacing along the flow
const STREAK_SPEED = 1.7; // streak speed, cycles per second
const STREAK_MIX = 0.08; // streak strength
const STREAK_WOBBLE = 2; // streak phase wobble
export const STREAM_COLOR = 0x6fa7bd; // stream water
export const STREAM_OPACITY = 0.85; // stream water opacity
const POUR_LOOK = { runoff: [0xcfe6ee, 0.75], disposal: [0x5c5a33, 0.9], archway: [0xcfe6ee, 0.75] }; // clear runoff, murky brown-green sewage, older arch pours as runoff
const BANK_COLOR = 0x8a857b; // edging stones and lintel
const FALL_GAP_MM = 0.5; // fall stands off the plinth wall
const STREAM_SLICES = 6; // strips across the channel, to follow the rim
const CHANNEL_SINK_MM = [STREAM_SINK_MM, 4]; // water surface and channel floor under the deck
const EDGE_MM = [1.4, 1]; // edging stone width and thickness, lintel thickness too
const LINTEL_DEEP_MM = 0.4 * CELL_MM; // lintel depth along the stream
const LINTEL_CHAMFER_MM = 0.3; // chamfer on the lintel's top front edge
const RIM_KEEP_MM = 2.5; // solid deck kept inside the rim wall behind a rim culvert
const CUT_PAST_MM = 10; // plinth cut runs this far past the rim wall
const TUNNEL_SHADES = [[0x3a3833, 0x5a5650], [0x111110, 0x1c1b19], [0x040404, 0x060606]]; // wall and ceiling shade at the mouth, partway in, at the back
const TUNNEL_MID = 0.35; // where the partway shade sits, share of the tunnel depth
const VEILS = [[0.25, 0.4], [0.5, 0.45], [0.75, 0.5]]; // dark veils across the opening: depth share, opacity
const GRATE = { bars: 6, setBack: 1, side: 0.35, color: 0x2b2d30 }; // steel grate inside the mouth
const FOAM_MM = [0.3 * CELL_MM, 0.5]; // foam band length past the mouth, start under the lintel
const FOAM_SPEED = 0.35; // foam fleck drift, cycles per second
const FOAM_FLECK = [7, 1.1, 1.6]; // fleck scale across, fleck stretch along in mm, ripple spacing in mm
const FOAM_MIX = [0.22, 0.5, 0.12]; // white wash, fleck and ripple strength
const FOAM_LIFT_MM = 0.03; // foam over the water surface
const STAIN_MM = [0.5 * CELL_MM, 0.45]; // wet stain length past the mouth and strongest opacity
const STAIN_COLOR = 0x45423c; // wet stain on the channel walls
const WALL_COLOR = 0xa3a29e; // channel walls, plinth concrete in shade
const FLOOR_COLOR = 0x6e7470; // channel floor under the water
const SKIN_MM = 0.02; // stain and ceiling skins off their faces
const OFF_BOX = [1e6, 1e6 + 1]; // plinth cut parked away when there is no stream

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

// Foam at the culvert mouth: aAlong is mm past the mouth, aFade the share across
function foamShader() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: sharedUniforms.uTime, uEffects: sharedUniforms.uEffects },
    vertexShader: `attribute float aAlong;
attribute float aFade;
varying float vAlong;
varying float vAcross;
void main() {
  vAlong = aAlong;
  vAcross = aFade;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `uniform float uTime;
uniform float uEffects;
varying float vAlong;
varying float vAcross;
void main() {
  float drift = uTime * uEffects;
  float fade = 1.0 - smoothstep(0.0, ${FOAM_MM[0].toFixed(2)}, vAlong);
  vec2 spot = vec2(vAcross * ${FOAM_FLECK[0].toFixed(1)}, vAlong / ${FOAM_FLECK[1].toFixed(2)} - drift * ${FOAM_SPEED.toFixed(2)} * 6.2831853);
  float noise = sin(spot.x * 2.7 + sin(spot.y * 1.9) * 2.0) * sin(spot.y * 3.3 + sin(spot.x * 1.7) * 1.6);
  float fleck = smoothstep(0.45, 0.85, noise);
  float band = 0.5 + 0.5 * sin((vAlong / ${FOAM_FLECK[2].toFixed(2)} - drift * ${FOAM_SPEED.toFixed(2)} * 2.0) * 6.2831853);
  gl_FragColor = vec4(vec3(1.0), fade * (${FOAM_MIX[0].toFixed(2)} + ${FOAM_MIX[1].toFixed(2)} * fleck + ${FOAM_MIX[2].toFixed(2)} * band));
}`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

// Mesh from quads of world points, optional colour per corner
function quadMesh(quads, material, colors = null) {
  const positions = [];
  const shades = [];
  quads.forEach((quad, order) => {
    for (const corner of [0, 1, 2, 0, 2, 3]) {
      positions.push(...quad[corner]);
      if (colors) shades.push(...colors[order][corner]);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (colors) geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, colors[0][0].length));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

// Linear rgb of a hex colour, with optional alpha
const shadeOf = (hex, alpha = null) => {
  const rgb = new THREE.Color(hex).toArray();
  return alpha === null ? rgb : [...rgb, alpha];
};

// Stream and pours; render only, never picked or exported
export function createWaterworks(view, light = () => false) {
  const group = new THREE.Group();
  view.scene.add(group);
  const streamMaterial = flowMaterial(STREAM_COLOR, STREAM_OPACITY);
  const pourMaterials = Object.fromEntries(Object.entries(POUR_LOOK).map(([family, [color, opacity]]) => [family, flowMaterial(color, opacity, true)]));
  const stoneMaterial = new THREE.MeshStandardMaterial({ color: BANK_COLOR, roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const wallMaterial = new THREE.MeshStandardMaterial({ color: WALL_COLOR, roughness: PLINTH_ROUGHNESS, side: THREE.DoubleSide });
  const floorMaterial = new THREE.MeshStandardMaterial({ color: FLOOR_COLOR, roughness: PLINTH_ROUGHNESS, side: THREE.DoubleSide });
  const tunnelMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const stainMaterial = new THREE.MeshBasicMaterial({ color: STAIN_COLOR, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const veilMaterials = VEILS.map(([, opacity]) => new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
  const grateMaterial = new THREE.MeshStandardMaterial({ color: GRATE.color, roughness: 0.5, metalness: 0.6 });
  const foamMaterial = foamShader();
  const landings = createLandings(light);
  let streamShown = null;
  // Plinth cut under the channel: a box, clipped only inside all five planes
  const cutPlanes = [0, 1, 2, 3, 4].map(() => new THREE.Plane());
  view.plinth.material.clippingPlanes = cutPlanes;
  view.plinth.material.clipIntersection = true;
  const setCut = ([lowX, highX], [lowY, highY], lowZ) => {
    cutPlanes[0].set(new THREE.Vector3(1, 0, 0), -highX);
    cutPlanes[1].set(new THREE.Vector3(-1, 0, 0), lowX);
    cutPlanes[2].set(new THREE.Vector3(0, 1, 0), -highY);
    cutPlanes[3].set(new THREE.Vector3(0, -1, 0), lowY);
    cutPlanes[4].set(new THREE.Vector3(0, 0, -1), lowZ);
  };
  setCut(OFF_BOX, OFF_BOX, 0);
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

  // Sunk channel from a flush culvert to the rim wall, then the fall
  function setStream(record) {
    streamShown = record;
    drop('stream');
    falls.stream = [];
    setCut(OFF_BOX, OFF_BOX, 0);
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
      const [sink, floor] = CHANNEL_SINK_MM;
      const [edgeWide, edgeThick] = EDGE_MM;
      const half = CHANNEL_MM / 2;
      const outer = half + edgeWide;
      const wall = plinthEdgeMm();
      const top = wall - PLINTH_TOP_BEVEL_MM;
      const out = wall + FALL_GAP_MM;
      // A stream that starts at the last cell on its line starts just inside the rim wall
      const before = [...record.cells[0]];
      before[axis] = firstCell - flow;
      const fromRim = !cellInPlinth(...before);
      const kept = wall - RIM_KEEP_MM;
      const back = fromRim ? -Math.min(rimAt(-outer, kept), rimAt(outer, kept)) : upstream;
      const front = back + LINTEL_DEEP_MM;
      const deep = front - back;
      const alongRange = [back * flow, (wall + CUT_PAST_MM) * flow].sort((first, second) => first - second);
      const crossRange = [lineAt - half, lineAt + half];
      setCut(axis === 0 ? alongRange : crossRange, axis === 0 ? crossRange : alongRange, -floor);

      // Water from the back of the tunnel to just past the wall, then down
      const shape = flowShape(hashString(`stream:${record.line}:${record.flow}:${record.cells.length}`));
      const edge = (across) => {
        const lipEnd = rimAt(across, out);
        const surface = lipEnd - back;
        return [
          { point: point(back, across, -sink), along: 0, fade: 1 },
          ...[0, shape.fadeStart, shape.length].map((mark) => ({ point: point(lipEnd, across, -sink - mark), along: surface + mark, fade: flowFade(mark, shape) })),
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
      falls.stream = [{ top: point(rimAt(0, out), 0, -sink), foot: point(rimAt(0, out), 0, -sink - shape.fadeStart), out: outward }];

      // Channel floor and walls, each running to the rim wall
      const acrossAt = (slice) => -half + (slice / STREAM_SLICES) * CHANNEL_MM;
      const floorQuads = [];
      for (let slice = 0; slice < STREAM_SLICES; slice++) {
        const [left, right] = [acrossAt(slice), acrossAt(slice + 1)];
        floorQuads.push([point(front, left, -floor), point(rimAt(left, wall), left, -floor), point(rimAt(right, wall), right, -floor), point(front, right, -floor)]);
      }
      const floorMesh = quadMesh(floorQuads, floorMaterial);
      floorMesh.receiveShadow = true;
      keep('stream', floorMesh);
      const wallQuads = [];
      const stoneQuads = [];
      const stainQuads = [];
      for (const sign of [-1, 1]) {
        const inner = sign * half;
        const rim = outer * sign;
        const end = rimAt(inner, wall);
        wallQuads.push([point(front, inner, -floor), point(end, inner, -floor), point(end, inner, -edgeThick), point(front, inner, -edgeThick)]);
        stoneQuads.push([point(front, inner, -edgeThick), point(end, inner, -edgeThick), point(end, inner, 0), point(front, inner, 0)]);
        stoneQuads.push([point(front, inner, 0), point(rimAt(inner, top), inner, 0), point(rimAt(rim, top), rim, 0), point(front, rim, 0)]);
        const skin = inner - sign * SKIN_MM;
        stainQuads.push([point(front, skin, -sink), point(front + STAIN_MM[0], skin, -sink), point(front + STAIN_MM[0], skin, -edgeThick), point(front, skin, -edgeThick)]);
      }
      const wallMesh = quadMesh(wallQuads, wallMaterial);
      wallMesh.receiveShadow = true;
      keep('stream', wallMesh);

      // Flush lintel: top level with the deck, chamfered front edge
      const profile = [[back, -edgeThick], [front, -edgeThick], [front, -LINTEL_CHAMFER_MM], [front - LINTEL_CHAMFER_MM, 0], [back, 0]];
      profile.forEach(([near, low], order) => {
        const [far, high] = profile[(order + 1) % profile.length];
        stoneQuads.push([point(near, -outer, low), point(far, -outer, high), point(far, outer, high), point(near, outer, low)]);
      });
      for (const across of [-outer, outer]) {
        stoneQuads.push(profile.slice(0, 4).map(([near, low]) => point(near, across, low)));
        stoneQuads.push([0, 3, 4, 4].map((corner) => point(profile[corner][0], across, profile[corner][1])));
      }
      const stoneMesh = quadMesh(stoneQuads, stoneMaterial);
      stoneMesh.castShadow = true;
      stoneMesh.receiveShadow = true;
      keep('stream', stoneMesh);

      // Tunnel under the lintel: unlit, darker further in
      const depths = [front, front - TUNNEL_MID * deep, back];
      const tunnelQuads = [];
      const tunnelColors = [];
      const band = (corners, shades) => {
        tunnelQuads.push(corners);
        tunnelColors.push(shades.map((hex) => shadeOf(hex)));
      };
      const ceiling = -edgeThick - SKIN_MM;
      for (let row = 0; row < depths.length - 1; row++) {
        const [near, far] = [depths[row], depths[row + 1]];
        const [nearShade, farShade] = [TUNNEL_SHADES[row], TUNNEL_SHADES[row + 1]];
        for (const across of [-half, half]) band([point(near, across, -floor), point(far, across, -floor), point(far, across, ceiling), point(near, across, ceiling)], [nearShade[0], farShade[0], farShade[0], nearShade[0]]);
        band([point(near, -half, ceiling), point(far, -half, ceiling), point(far, half, ceiling), point(near, half, ceiling)], [nearShade[1], farShade[1], farShade[1], nearShade[1]]);
        band([point(near, -half, -floor), point(far, -half, -floor), point(far, half, -floor), point(near, half, -floor)], [nearShade[0], farShade[0], farShade[0], nearShade[0]]);
      }
      const backShade = TUNNEL_SHADES[TUNNEL_SHADES.length - 1][0];
      band([point(back, -half, -floor), point(back, half, -floor), point(back, half, ceiling), point(back, -half, ceiling)], [backShade, backShade, backShade, backShade]);
      keep('stream', quadMesh(tunnelQuads, tunnelMaterial, tunnelColors));
      VEILS.forEach(([share], order) => {
        const at = front - share * deep;
        const veil = quadMesh([[point(at, -half, -sink + SKIN_MM), point(at, half, -sink + SKIN_MM), point(at, half, ceiling), point(at, -half, ceiling)]], veilMaterials[order]);
        veil.renderOrder = 2;
        keep('stream', veil);
      });

      // Steel grate bars set back inside the mouth
      const matrix = new THREE.Matrix4();
      const grate = new THREE.InstancedMesh(cube, grateMaterial, GRATE.bars);
      const barAt = front - GRATE.setBack;
      for (let bar = 0; bar < GRATE.bars; bar++) {
        const across = -half + ((bar + 1) / (GRATE.bars + 1)) * CHANNEL_MM;
        const size = [0, 0, floor - edgeThick];
        size[axis] = GRATE.side;
        size[cross] = GRATE.side;
        matrix.makeScale(...size).setPosition(...point(barAt, across, -(floor + edgeThick) / 2));
        grate.setMatrixAt(bar, matrix);
      }
      grate.instanceMatrix.needsUpdate = true;
      keep('stream', grate);

      // Wet stain on the walls and foam where the water comes out
      const stainColors = stainQuads.map(() => [shadeOf(0xffffff, STAIN_MM[1]), shadeOf(0xffffff, 0), shadeOf(0xffffff, 0), shadeOf(0xffffff, STAIN_MM[1])]);
      const stain = quadMesh(stainQuads, stainMaterial, stainColors);
      stain.renderOrder = 1;
      keep('stream', stain);
      const foamZ = -sink + FOAM_LIFT_MM;
      const foamStart = front - FOAM_MM[1];
      const foamEnd = front + FOAM_MM[0];
      const foam = new THREE.Mesh(
        quadGeometry([[
          { point: point(foamStart, -half, foamZ), along: foamStart - front, fade: 0 },
          { point: point(foamEnd, -half, foamZ), along: foamEnd - front, fade: 0 },
          { point: point(foamEnd, half, foamZ), along: foamEnd - front, fade: 1 },
          { point: point(foamStart, half, foamZ), along: foamStart - front, fade: 1 },
        ]]),
        foamMaterial
      );
      foam.renderOrder = 1;
      keep('stream', foam);
    }
    refreshFlowing();
  }

  // Pours from the stubs, as the analysis worker traced them
  function setPours(traced) {
    drop('pours');
    const pours = traced.map((pour) => intoStream(pour, streamShown, CHANNEL_SINK_MM[0]));
    const byFamily = {};
    for (const pour of pours) {
      const look = POUR_LOOK[pour.look] ? pour.look : pour.family;
      (byFamily[look] = byFamily[look] || []).push(...pourQuads(pour));
    }
    falls.pours = pours.filter((pour) => pour.drop > 0).map((pour) => ({ top: pour.points[0], foot: pour.points[1], out: [0, 0, 0] }));
    for (const [family, quads] of Object.entries(byFamily)) keep('pours', new THREE.Mesh(quadGeometry(quads), pourMaterials[family]));
    for (const mesh of landings.meshes(pours)) keep('pours', mesh);
    refreshFlowing();
  }

  return {
    group,
    warm: [streamMaterial, ...Object.values(pourMaterials), ...landings.warm, stoneMaterial, wallMaterial, floorMaterial, tunnelMaterial, stainMaterial, foamMaterial, ...veilMaterials].map((material) => ({ material, kind: 'mesh' })).concat([{ material: grateMaterial, kind: 'instanced' }]),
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
