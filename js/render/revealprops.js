import * as THREE from '../../vendor/three/three.module.min.js';
import { RARITY_COLOURS, STORY_MM } from '../config.js';
import { footprintOutline } from '../core/grid.js';
import { makeRng } from '../core/rng.js';
import { popAt } from '../core/reveal.js';
import { brickSpots, clothPanels, featureEdges, featureGroups, isWalled, outlineSides, sideViews } from '../core/revealshape.js';
import { createModuleMaterials } from './materials.js';
import { SHOWROOM_RADIUS_MM } from './showroom.js';

const STAKE_MM = [0.9, 7]; // survey stake width and height
const STAKE_OUT_MM = 1.6; // stakes sit this far outside each corner
const POST_MM = 1.1; // cloth post width on a wall-less piece
const POST_OVER_MM = 0.6; // cloth posts stand this far above the cloth
const STRING_Z_MM = 4.2; // string line height
const STRING_SNAP_MM = 1.1; // string twang when it snaps tight
const STRING_HZ = 9; // string twang rate
const STRING_DAMP = 7; // how fast the twang dies
const PENCIL = 'vec3(0.93, 0.92, 0.88)'; // pencil on the dark stage
const STRING_COLOUR = 0xe9e3d3; // string line colour
const STAKE_COLOUR = 0xa8875a; // timber stake colour
const PILLAR_END = [0.5, 0.66]; // frame share where each pillar reaches the top
const TOP_START = 0.68; // frame share where the top outline starts
const OVERSHOOT_MM = [1.2, 3]; // top lines run past the corners
const SECOND_STROKE = 0.4; // chance a pillar is drawn twice
const STROKE_SHIFT_MM = 0.45; // offset of a second stroke
const DETAIL_STROKE = 0.25; // detail share one stroke takes to draw
const DETAIL_WEIGHT = [0.45, 0.85]; // detail stroke strength range
const TOP_SLAB_MM = 5; // the top that goes on last, from the roof line down
const BANDS_PER_STORY = 3; // wall bands per story
const BAND_FILL = 0.8; // share of a band's turn spent filling
const WALL_POUR = [0.3, 0.55]; // concrete pour share as the walls rise
const FEATURE_POUR = [0.6, 0.74]; // pour share while features pop, details still hidden
const CLOTH_OUT_MM = 1.4; // wall-less cloth panels sit this far outside
const CLOTH_OVER_MM = 1; // wall-less cloth stands this far above the piece
const CLOTH_COLOUR = 0xe8e1d2; // wall-less cloth panels
const CLOTH_OPACITY = 0.9; // wall-less cloth panels let a little through
const SETTLE_LIFT_MM = 7; // the plain top drops from this high
const TRUCK_COLOUR = 0xdcd6c8; // truck body
const TRUCK_BED_COLOUR = 0x8f8a80; // tipper bed
const WHEEL_COLOUR = 0x26262a; // tyres
const TRUCK_MM = { cab: [8, 9, 8], bed: [15, 9, 2.4], wheel: 2.3, side: 3 }; // truck parts
const TIP_DEG = 42; // bed tip angle
const PILE_GAP_MM = 15; // the bed's back stops this far past the build
const BRICK_MM = [2.6, 0.7, 1.2]; // a delivered brick in a wall
const PATCH_MM = [2.3, 0.04, 2]; // a brick patch sewn on cloth, nearly flat
const PATCH_SIZE = [0.55, 1.4]; // patch width and height spread
const PATCH_TILT = 0.5; // patch turn on the cloth, radians either way
const PATCH_TOP = 0.68; // patches stay below this share of the cloth
const BRICK_FACE_MM = 0.03; // wall brick faces sit this proud of the wall
const BRICK_PROUD = 0.12; // share of wall bricks that stick out
const BRICK_PROUD_MM = 0.25; // how far those bricks stick out
const PATCH_OUT_MM = 0.04; // patches sit this far outside the cloth
const BRICK_POP_MM = 0.8; // a wall brick grows in over this much rise
const PILE_BRICKS = 34; // bricks in the delivered pile
const PILE_HALF_MM = [5.5, 2.4]; // pile half length and half width
const PILE_TALL = 1 / 3; // pile height cap, share of the module height
const PILE_LAYERS = 4; // most brick layers in the pile
const PILE_FALLOFF = 0.62; // each layer up holds this share of the one below
const PILE_TURN = 0.6; // pile brick turn either way, radians
const BRICK_SHADES = { rare: [0x3d6fd1, 0x5c8be3], landmark: [0xd99a1e, 0xf2c85a], exotic: [0xc4513a, 0xdf6c52] }; // two close shades per tier
const SPARK_TINTS = { rare: 0xbfd8ff, landmark: 0xffd36a, exotic: 0xffa48c }; // sparkle colour per tier
const PEARL_TINTS = { rare: [0x9fe3e6, 0xc8b6f2], landmark: [0xfff1bd, 0xf3c2a2], exotic: [0xffc4d6, 0xffdcaa] }; // two sheen tints per tier
const PEARL_MIX = 0.45; // most a sheen tint takes over the brick colour
const SHEEN_HZ = 0.12; // sheen drift rate, slow
const SHEEN_WAVE_MM = 26; // sheen band width across the bricks
const SHEEN_SLANT = [0.8, 0.6, 0.5]; // sheen drift direction
const SHEEN_SECOND = [0.7, 1.3, 0.35]; // second tint: rate, width and offset shares
const SHEEN_GLOW = 0.16; // steady self glow of bricks and rim
const SHEEN_METAL = 0.3; // brick and rim metalness
const SHEEN_ROUGH = 0.4; // brick and rim roughness
const SPARKLES = 22; // sparkle particles per set
const SPARKLE_PX = 4; // sparkle size on screen
const SPARKLE_HZ = 0.6; // sparkle twinkle rate, slow
const SPARKLE_SOFT = 3; // twinkle curve, low is softer
const SPARKLE_PEAK = 0.6; // brightest sparkle
const CRANE_COLOUR = 0xe0b23a; // tower crane yellow
const CRANE_MM = { mast: 3.2, above: 30, jibBack: 14, weight: [6, 5, 4], jibSize: 2.4 }; // crane sizes
const CRANE_SWING = 1.9; // jib start angle away from the build, radians
const SWING_OVER = 0.05; // the jib runs this far past, then settles
const CRANE_RING = 0.86; // crane foot, share of the plinth radius
const CRANE_ANGLE = Math.PI / 2; // crane stands top right on screen
const HANG_MM = 22; // load height above its seat while swinging
const LOAD_SWAY = 0.05; // load swing on its cable, radians
const LOAD_SWAY_HZ = 0.9; // load swing rate
const RIM_MM = { wide: 1.1, tall: 1.9, sink: 0.6, out: 0.15, cap: 0.4 }; // golden rim lip round the roof
const STATUE_MM = { base: [7, 7, 2], column: [1, 1.3, 9], orb: 2.6, ring: [3.4, 0.35] }; // ornamental statue
const WORKERS = 3; // workers hammering on the top
const VEIL_WORKERS = 4; // workers hitting the unveiling cloth
const WORKER_MM = { body: 0.9, tall: 3.2, head: 0.75 }; // worker sizes
const WORKER_WALK_MM = 6; // workers walk this far as they leave
const HAT_COLOUR = 0xf2b134; // worker hard hat
const WORKER_COLOUR = 0x41505e; // worker overalls
const SKIN_COLOUR = 0xd9b08c; // worker face
const SPARK_COLOUR = 0xffc65a; // hammer sparks
const HAMMER_HZ = 3.1; // hammer strokes a second
const SPARKS = 7; // sparks per worker
const SPARK_PX = 4; // spark size on screen
const FEATURE_POPS = 10; // feature groups that pop one by one
const POP_SPREAD = 0.62; // features share over which pops start
const POP_MS_SHARE = 0.34; // features share one pop takes
const VEIL_COLOUR = 0x8e2f22; // unveiling cloth
const VEIL_MARGIN_MM = 4; // unveiling cloth past the piece
const VEIL_FOLDS = 9; // folds round the unveiling cloth
const VEIL_FOLD_MM = 2.2; // fold depth
const VEIL_DROP_MM = 46; // the cloth falls from this high
const VEIL_PULL = [1, 1]; // cloth pulled toward screen right, away from the centre
const VEIL_TIP = 1.9; // cloth turns this far over as it is pulled, radians
const VEIL_PULL_MM = [26, 10]; // cloth slides out and lifts this far
const BURSTS = 28; // particle bursts round the cloth
const BURST_BITS = 18; // particles per burst
const BURST_MS = 520; // one burst's life
const BURST_MM = 7; // how far burst particles fly
const BURST_PX = 5; // burst particle size on screen
const BURST_COLOURS = [RARITY_COLOURS.common, RARITY_COLOURS.rare, RARITY_COLOURS.landmark, RARITY_COLOURS.exotic]; // one picked per burst
const SPOT_OUT_MM = 190; // spotlight sources, far off screen
const SPOT_HIGH_MM = 170; // spotlight source height
const SPOT_RADIUS_MM = 13; // beam width at the piece
const SPOT_OPACITY = 0.2; // beam strength
const SPOT_OFF_MM = 320; // beams first aim this far off the piece, off screen
const SPOT_SWAY_MM = 5; // beam drift over the piece
const SPOT_LIGHT = 3.2; // spotlight strength on the piece
const SPOT_POOL_MM = 24; // light pool radius on the piece
const SPOT_PENUMBRA = 0.65; // soft pool edge
const SPOT_COLOUR = 0xfff4d8; // warm stage light
const ENTER_MM = 34; // trucks and cranes start this far off the plinth
const HIDE_MM = 1e5; // clip height that shows the whole piece
const ROOF_SKIN_MM = 0.05; // the carried top is cut just above the roof line

const clamp = (value) => Math.min(1, Math.max(0, value));
const span = (share, from, to) => clamp((share - from) / (to - from));
const ease = (share) => share * share * (3 - 2 * share);
const easeOut = (share) => 1 - (1 - share) ** 3;
const backOut = (share) => 1 + 2.7 * (share - 1) ** 3 + 1.7 * (share - 1) ** 2;

const PENCIL_VERTEX = `
attribute vec2 aLine;
varying vec2 vLine;
void main() {
  vLine = aLine;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const PENCIL_FRAGMENT = `
uniform float uDraw;
uniform float uAlpha;
varying vec2 vLine;
void main() {
  if (vLine.x > uDraw) discard;
  gl_FragColor = vec4(${PENCIL}, vLine.y * uAlpha);
}
`;
// Soft light cone, faded at edges and ends
const BEAM_VERTEX = `
varying float vAlong;
varying float vFacing;
void main() {
  vAlong = position.z;
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vFacing = abs(dot(normalize(normalMatrix * normal), normalize(-view.xyz)));
  gl_Position = projectionMatrix * view;
}
`;
const BEAM_FRAGMENT = `
uniform vec3 uColour;
uniform float uAlpha;
varying float vAlong;
varying float vFacing;
void main() {
  float ends = smoothstep(0.0, 0.2, vAlong) * (1.0 - smoothstep(0.5, 1.0, vAlong));
  gl_FragColor = vec4(uColour * uAlpha * ends * pow(vFacing, 1.6), 1.0);
}
`;

// Reveal stage props in the showroom, timed by the caller
// rate() reads the reward clock speed
export function createRevealProps(showroom, { rate = () => 1 } = {}) {
  const root = new THREE.Group();
  showroom.scene.add(root);
  const owned = [];
  const keep = (thing) => {
    owned.push(thing);
    return thing;
  };
  const acts = [];
  const parts = {};
  let clock = 0;
  let last = 0;
  let frame = { offset: [0, 0], height: 0 };
  let outline = [];
  let size = [0, 0];
  let topCut = 0;
  let wallTop = 0;
  let bands = 1;
  let walled = true;
  let edges = [];
  let groups = [];
  let crown = 0;
  let reach = [[0, 0], [0, 0]];
  let pour = 0;
  let tier = 'rare';
  const rise = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  const tinted = new Set(); // sets that follow the tier colour

  const solid = (colour, extra = {}) => keep(new THREE.MeshStandardMaterial({ color: colour, roughness: 0.8, transparent: true, ...extra }));
  const box = (dims, material) => new THREE.Mesh(keep(new THREE.BoxGeometry(...dims)), material);
  const at = (x, y, z = 0) => [x + frame.offset[0], y + frame.offset[1], z];
  const centre = () => at(size[0] / 2, size[1] / 2);
  // Opacity of every material under a group
  function fade(group, alpha) {
    group.visible = alpha > 0.001;
    group.traverse((child) => {
      if (!child.material || child.isPoints) return;
      const base = child.material.userData.opacity ?? 1;
      child.material.opacity = base * alpha;
    });
  }
  function setPour(share) {
    pour = share;
    showroom.setPour(share);
    if (parts.top && parts.top.mesh) parts.top.mesh.userData.setPour(share);
  }
  // Every tinted set takes the new tier colour at once
  function setTier(next) {
    tier = next;
    for (const set of tinted) set.tint(next);
  }
  // Step share of a beat; a missing step is done
  const stepper = (beat) => (name, t) => (beat.steps && beat.steps[name] ? span(t, ...beat.steps[name]) : 1);
  const begins = (beat, name) => (beat.steps && beat.steps[name] ? beat.steps[name][0] : 0);

  // Pencil strokes; meta per vertex is [draw time, weight]
  function pencil(positions, meta) {
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aLine', new THREE.Float32BufferAttribute(meta, 2));
    const material = keep(new THREE.ShaderMaterial({ uniforms: { uDraw: { value: 0 }, uAlpha: { value: 1 } }, vertexShader: PENCIL_VERTEX, fragmentShader: PENCIL_FRAGMENT, transparent: true, depthWrite: false }));
    const lines = new THREE.LineSegments(geometry, material);
    lines.renderOrder = 2;
    return { group: lines, draw: (share) => { material.uniforms.uDraw.value = share; }, alpha: (value) => { material.uniforms.uAlpha.value = value; } };
  }
  // Twinkling points at given spots, in the tier colour
  function sparkles(rng, spots) {
    const geometry = keep(new THREE.BufferGeometry());
    const picks = Array.from({ length: SPARKLES }, () => Math.floor(rng.next() * spots.length));
    const phases = picks.map(() => rng.next());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(picks.flatMap((pick) => spots[pick] || [0, 0, 0]), 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(SPARKLES * 3).fill(0), 3));
    const material = keep(new THREE.PointsMaterial({ size: SPARKLE_PX, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const points = new THREE.Points(geometry, material);
    points.renderOrder = 3;
    const colour = new THREE.Color(SPARK_TINTS[tier]);
    const set = { tint: (next) => colour.setHex(SPARK_TINTS[next]) };
    tinted.add(set);
    return {
      points,
      // shown(spot) says whether the spot's brick is up
      tick(now, strength, shown = () => true) {
        const colours = geometry.getAttribute('color');
        phases.forEach((phase, index) => {
          const glint = shown(picks[index]) ? (0.5 + 0.5 * Math.sin(((now / 1000) * SPARKLE_HZ + phase) * Math.PI * 2)) ** SPARKLE_SOFT * SPARKLE_PEAK * strength : 0;
          colours.setXYZ(index, colour.r * glint, colour.g * glint, colour.b * glint);
        });
        colours.needsUpdate = true;
      },
    };
  }
  // Pearl sheen: two soft tints drifting across, by spot
  const tintColour = new THREE.Color();
  function pearl(out, base, [x, y, z], now) {
    const [one, two] = PEARL_TINTS[tier];
    const drift = (now / 1000) * SHEEN_HZ;
    const across = (x * SHEEN_SLANT[0] + y * SHEEN_SLANT[1] + z * SHEEN_SLANT[2]) / SHEEN_WAVE_MM;
    const first = 0.5 + 0.5 * Math.sin((drift - across) * Math.PI * 2);
    const second = 0.5 + 0.5 * Math.sin((drift * SHEEN_SECOND[0] - across * SHEEN_SECOND[1] + SHEEN_SECOND[2]) * Math.PI * 2);
    out.setHex(base).lerp(tintColour.setHex(one), PEARL_MIX * first * first).lerp(tintColour.setHex(two), PEARL_MIX * second * second * 0.7);
    return out;
  }
  // Brick and rim material: steady glow, colour set by the sheen
  function gilt(colour = 0xffffff) {
    const material = solid(colour, { metalness: SHEEN_METAL, roughness: SHEEN_ROUGH, emissive: new THREE.Color(BRICK_SHADES[tier][0]), emissiveIntensity: SHEEN_GLOW });
    const set = { tint: (next) => material.emissive.setHex(BRICK_SHADES[next][0]) };
    tinted.add(set);
    return material;
  }
  // Instanced bricks: two close shades, each shown or hidden by scale
  function brickSet(count, dims, place) {
    const material = gilt();
    const mesh = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(...dims)), material, Math.max(1, count));
    mesh.count = count;
    mesh.frustumCulled = false;
    const shades = [];
    const rest = [];
    for (let index = 0; index < count; index++) {
      const { position, turn, tilt = 0, shade, scale = 1 } = place(index);
      rest.push({ position, turn, tilt, scale: Array.isArray(scale) ? scale : [scale, scale, scale] });
      shades.push(shade);
    }
    const matrix = new THREE.Matrix4();
    const turnAround = new THREE.Quaternion();
    const tiltAround = new THREE.Quaternion();
    const zAxis = new THREE.Vector3(0, 0, 1);
    const yAxis = new THREE.Vector3(0, 1, 0);
    const sized = new THREE.Vector3();
    const grown = new Array(count).fill(-1);
    // Grow one brick: 0 hidden, 1 full
    const grow = (index, share) => {
      if (grown[index] === share) return;
      grown[index] = share;
      const spot = rest[index];
      turnAround.setFromAxisAngle(zAxis, spot.turn).multiply(tiltAround.setFromAxisAngle(yAxis, spot.tilt));
      const scale = Math.max(0.001, share);
      matrix.compose(spot.position, turnAround, sized.set(spot.scale[0] * scale, spot.scale[1] * scale, spot.scale[2] * scale));
      mesh.setMatrixAt(index, matrix);
      mesh.instanceMatrix.needsUpdate = true;
    };
    const colour = new THREE.Color();
    const set = {
      tint(next) {
        for (let index = 0; index < count; index++) mesh.setColorAt(index, colour.setHex(BRICK_SHADES[next][shades[index]]));
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      },
    };
    tinted.add(set);
    set.tint(tier);
    for (let index = 0; index < count; index++) grow(index, 0);
    const spot = [0, 0, 0];
    // Sheen drifts across the bricks by their spots
    function sheen(now) {
      for (let index = 0; index < count; index++) mesh.setColorAt(index, pearl(colour, BRICK_SHADES[tier][shades[index]], rest[index].position.toArray(spot), now));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    return { mesh, material, grow, count, sheen };
  }

  // Wall height for a rise share, band by band
  function bandRise(share) {
    if (share >= 1) return wallTop;
    const band = Math.floor(share * bands);
    return ((band + ease(clamp((share * bands - band) / BAND_FILL))) / bands) * wallTop;
  }

  // Stakes pop, strings snap; cloth corners if wall-less
  function buildStakes() {
    const group = new THREE.Group();
    const middle = [size[0] / 2, size[1] / 2];
    const stakes = walled ? outline.map(([x, y]) => {
      const out = Math.hypot(x - middle[0], y - middle[1]) || 1;
      return [x + ((x - middle[0]) / out) * STAKE_OUT_MM, y + ((y - middle[1]) / out) * STAKE_OUT_MM];
    }) : clothPanels(outline, CLOTH_OUT_MM).posts;
    const stakeMaterial = solid(STAKE_COLOUR);
    const width = walled ? STAKE_MM[0] : POST_MM;
    const posts = stakes.map(([x, y]) => {
      const post = box([width, width, STAKE_MM[1]], stakeMaterial);
      post.geometry.translate(0, 0, STAKE_MM[1] / 2);
      post.position.set(...at(x, y));
      post.scale.z = 0.001;
      group.add(post);
      return post;
    });
    // Each string is two halves so its middle can twang
    const ends = stakes.map((point, index) => [at(...point, STRING_Z_MM), at(...stakes[(index + 1) % stakes.length], STRING_Z_MM)]);
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Array(ends.length * 12).fill(0), 3));
    const strings = new THREE.LineSegments(geometry, keep(new THREE.LineBasicMaterial({ color: STRING_COLOUR, transparent: true })));
    strings.visible = false;
    group.add(strings);
    return {
      group,
      // Posts rise to the cloth top
      raise(share) {
        const tall = STAKE_MM[1] + (wallTop + POST_OVER_MM - STAKE_MM[1]) * ease(share);
        for (const post of posts) post.scale.z = tall / STAKE_MM[1];
      },
      play(t, now, ms) {
        const share = t / ms;
        for (const post of posts) post.scale.z = Math.max(0.001, backOut(span(share, 0, 0.35)));
        strings.visible = share >= 0.62;
        if (!strings.visible) return;
        const since = (share - 0.62) * 3;
        const twang = STRING_SNAP_MM * Math.exp(-STRING_DAMP * since) * Math.cos((now / 1000) * STRING_HZ * Math.PI * 2);
        const spots = geometry.getAttribute('position');
        ends.forEach(([from, to], index) => {
          const half = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, from[2] + twang];
          spots.setXYZ(index * 4, ...from);
          spots.setXYZ(index * 4 + 1, ...half);
          spots.setXYZ(index * 4 + 2, ...half);
          spots.setXYZ(index * 4 + 3, ...to);
        });
        spots.needsUpdate = true;
      },
    };
  }

  // Frame: pillars sketch up, then the top outline
  function buildFrame(seed) {
    const rng = makeRng(seed * 7919 + 17);
    const positions = [];
    const meta = [];
    const stroke = (from, to, start, end, weight) => {
      positions.push(...from, ...to);
      meta.push(start, weight, end, weight);
    };
    for (const [x, y] of outline) {
      const end = PILLAR_END[0] + rng.next() * (PILLAR_END[1] - PILLAR_END[0]);
      const weight = rng.range(0.65, 1);
      stroke(at(x, y, 0), at(x, y, frame.height), 0, end, weight);
      if (rng.next() < SECOND_STROKE) {
        const shift = [rng.range(-STROKE_SHIFT_MM, STROKE_SHIFT_MM), rng.range(-STROKE_SHIFT_MM, STROKE_SHIFT_MM)];
        stroke(at(x + shift[0], y + shift[1], 0), at(x + shift[0] * 0.3, y + shift[1] * 0.3, frame.height), 0.04, end + 0.04, weight * 0.6);
      }
    }
    for (const side of outlineSides(outline)) {
      const direction = [(side.to[0] - side.from[0]) / side.size, (side.to[1] - side.from[1]) / side.size];
      const past = rng.range(...OVERSHOOT_MM);
      const before = rng.range(0, OVERSHOOT_MM[0]);
      const from = at(side.from[0] - direction[0] * before, side.from[1] - direction[1] * before, frame.height);
      const to = at(side.to[0] + direction[0] * past, side.to[1] + direction[1] * past, frame.height);
      stroke(from, to, TOP_START + rng.range(0, 0.05), 1, rng.range(0.6, 0.95));
    }
    return pencil(positions, meta);
  }

  // Detail: the mesh's edges, or side views on cloth
  function buildDetail(seed) {
    const rng = makeRng(seed * 4241 + 3);
    const strokes = walled ? edges : sideViews(edges, outline, CLOTH_OUT_MM + 0.2);
    const positions = [];
    const meta = [];
    strokes.forEach((edge, index) => {
      const start = (index / Math.max(1, strokes.length)) * (1 - DETAIL_STROKE);
      const weight = rng.range(...DETAIL_WEIGHT);
      positions.push(...at(edge[0], edge[1], edge[2]), ...at(edge[3], edge[4], edge[5]));
      meta.push(start, weight, start + DETAIL_STROKE, weight);
    });
    return pencil(positions, meta);
  }

  // Wall-less cloth panels, closed at the corners
  function buildCloth() {
    const group = new THREE.Group();
    const material = solid(CLOTH_COLOUR, { roughness: 1, side: THREE.DoubleSide, opacity: CLOTH_OPACITY, depthWrite: false });
    material.userData.opacity = CLOTH_OPACITY;
    for (const panel of clothPanels(outline, CLOTH_OUT_MM).panels) {
      const sheet = new THREE.Mesh(keep(new THREE.PlaneGeometry(panel.size, wallTop)), material);
      sheet.geometry.rotateX(Math.PI / 2);
      sheet.geometry.translate(0, 0, wallTop / 2);
      sheet.rotation.z = panel.turn;
      sheet.position.set(...at(...panel.centre));
      group.add(sheet);
    }
    group.scale.z = 0.001;
    return group;
  }

  // Delivered bricks flush in the walls, or thin cloth patches
  function buildWallBricks(seed) {
    const rng = makeRng(seed * 211 + 9);
    const spots = brickSpots(outline, walled ? wallTop : wallTop * PATCH_TOP, bands, seed);
    const set = brickSet(spots.length, walled ? BRICK_MM : PATCH_MM, (index) => {
      const spot = spots[index];
      const out = walled ? BRICK_FACE_MM - BRICK_MM[1] / 2 + (rng.next() < BRICK_PROUD ? BRICK_PROUD_MM : 0) : CLOTH_OUT_MM + PATCH_OUT_MM;
      const position = new THREE.Vector3(...at(spot.x + spot.normal[0] * out, spot.y + spot.normal[1] * out, spot.z));
      if (walled) return { position, turn: spot.turn, shade: spot.shade };
      return { position, turn: spot.turn, tilt: rng.range(-PATCH_TILT, PATCH_TILT), shade: spot.shade, scale: [rng.range(...PATCH_SIZE), 1, rng.range(...PATCH_SIZE)] };
    });
    const group = new THREE.Group();
    group.add(set.mesh);
    return {
      group,
      material: set.material,
      // Bricks up to this height are in the wall
      fill(top) {
        spots.forEach((spot, index) => set.grow(index, backOut(span(top, spot.z, spot.z + BRICK_POP_MM))));
      },
      tick: (now) => set.sheen(now),
    };
  }

  // Low wide brick pile, used up band by band
  function buildPile(seed) {
    const rng = makeRng(seed * 131 + 5);
    const layers = Math.max(1, Math.min(PILE_LAYERS, Math.floor((frame.height * PILE_TALL) / BRICK_MM[2])));
    const weights = Array.from({ length: layers }, (unused, layer) => PILE_FALLOFF ** layer);
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const counts = weights.map((weight) => Math.floor((PILE_BRICKS * weight) / total));
    counts[0] += PILE_BRICKS - counts.reduce((sum, count) => sum + count, 0);
    const places = [];
    counts.forEach((count, layer) => {
      const shrink = 1 - layer / (layers + 1);
      for (let index = 0; index < count; index++) {
        const ring = Math.sqrt(rng.next()) * shrink;
        const angle = rng.next() * Math.PI * 2;
        places.push({ position: new THREE.Vector3(Math.cos(angle) * ring * PILE_HALF_MM[0], Math.sin(angle) * ring * PILE_HALF_MM[1], BRICK_MM[2] * (layer + 0.5)), turn: rng.range(-PILE_TURN, PILE_TURN), shade: rng.next() < 0.5 ? 0 : 1 });
      }
    });
    // Top bricks go first
    const order = places.map((place, index) => index).sort((one, two) => places[two].position.z - places[one].position.z);
    const set = brickSet(PILE_BRICKS, BRICK_MM, (index) => places[index]);
    const group = new THREE.Group();
    group.add(set.mesh);
    for (let index = 0; index < PILE_BRICKS; index++) set.grow(index, 1);
    return {
      group,
      // used: share of the pile taken into the walls
      use(used) {
        const gone = used * PILE_BRICKS;
        order.forEach((index, rank) => set.grow(index, 1 - clamp(gone - rank)));
      },
      tick: (now) => set.sheen(now),
    };
  }

  // Truck from the bottom right tips the pile
  function buildTruck(seed, beat) {
    const step = stepper(beat);
    const group = new THREE.Group();
    const truck = new THREE.Group();
    const bodyMaterial = solid(TRUCK_COLOUR);
    const cab = box(TRUCK_MM.cab, bodyMaterial);
    cab.position.set(TRUCK_MM.bed[0] + TRUCK_MM.cab[0] / 2, 0, TRUCK_MM.wheel + TRUCK_MM.cab[2] / 2);
    const bed = new THREE.Group();
    const bedMaterial = solid(TRUCK_BED_COLOUR);
    const floor = box(TRUCK_MM.bed, bedMaterial);
    floor.position.set(TRUCK_MM.bed[0] / 2, 0, TRUCK_MM.bed[2] / 2);
    bed.add(floor);
    for (const side of [-1, 1]) {
      const wall = box([TRUCK_MM.bed[0], 0.6, TRUCK_MM.side], bedMaterial);
      wall.position.set(TRUCK_MM.bed[0] / 2, (side * TRUCK_MM.bed[1]) / 2, TRUCK_MM.side / 2 + TRUCK_MM.bed[2]);
      bed.add(wall);
    }
    bed.position.z = TRUCK_MM.wheel;
    const wheelMaterial = solid(WHEEL_COLOUR);
    for (const x of [3, TRUCK_MM.bed[0] - 2, TRUCK_MM.bed[0] + TRUCK_MM.cab[0] - 3]) {
      for (const side of [-1, 1]) {
        const wheel = new THREE.Mesh(keep(new THREE.CylinderGeometry(TRUCK_MM.wheel, TRUCK_MM.wheel, 1.4, 12)), wheelMaterial);
        wheel.position.set(x, (side * TRUCK_MM.bed[1]) / 2, TRUCK_MM.wheel);
        truck.add(wheel);
      }
    }
    truck.add(cab, bed);
    const pile = buildPile(seed);
    const heap = PILE_HALF_MM[0];
    const stop = size[0] / 2 + PILE_GAP_MM;
    const startX = SHOWROOM_RADIUS_MM + ENTER_MM;
    const rest = [stop - heap - 1.5, 0, 0];
    group.add(truck, pile.group);
    truck.position.x = startX;
    fade(truck, 0);
    pile.group.visible = false;
    return {
      group,
      pile,
      // used: share of the pile taken into the walls
      play(t, now, used) {
        const enter = easeOut(step('enter', t));
        const leave = step('leave', t) ** 2;
        truck.position.x = startX + (stop - startX) * enter + (startX - stop) * leave;
        const tip = -THREE.MathUtils.degToRad(TIP_DEG) * (ease(step('tip', t)) - ease(step('lower', t)));
        bed.rotation.y = tip;
        const arrived = t >= begins(beat, 'enter');
        fade(truck, arrived ? 1 - span(leave, 0.85, 1) : 0);
        // Load rides the bed, slides off the back
        const dump = step('dump', t);
        const slide = ease(span(dump, 0, 0.75));
        const local = TRUCK_MM.bed[0] / 2 - (TRUCK_MM.bed[0] / 2 + heap + 1) * slide;
        const angle = dump < 0.75 ? tip : 0;
        const onBed = [truck.position.x + local * Math.cos(angle) + TRUCK_MM.bed[2] * Math.sin(angle), 0, TRUCK_MM.wheel - local * Math.sin(angle) + TRUCK_MM.bed[2] * Math.cos(angle)];
        const drop = ease(span(dump, 0.7, 1));
        pile.group.visible = arrived && used < 1;
        pile.group.position.set(onBed[0] + (rest[0] - onBed[0]) * drop, 0, onBed[2] + (rest[2] - onBed[2]) * drop);
        pile.group.rotation.y = angle * (1 - drop);
        pile.use(used);
        pile.tick(now);
      },
    };
  }

  // A tiny worker with a hammer and sparks
  function worker(rng) {
    const figure = new THREE.Group();
    const body = new THREE.Mesh(keep(new THREE.CylinderGeometry(WORKER_MM.body * 0.8, WORKER_MM.body, WORKER_MM.tall, 8)), solid(WORKER_COLOUR));
    body.rotation.x = Math.PI / 2;
    body.position.z = WORKER_MM.tall / 2;
    const head = new THREE.Mesh(keep(new THREE.SphereGeometry(WORKER_MM.head, 10, 8)), solid(SKIN_COLOUR));
    head.position.z = WORKER_MM.tall + WORKER_MM.head * 0.8;
    const hat = new THREE.Mesh(keep(new THREE.SphereGeometry(WORKER_MM.head * 1.08, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)), solid(HAT_COLOUR));
    hat.rotation.x = Math.PI / 2;
    hat.position.z = head.position.z + 0.15;
    const arm = new THREE.Group();
    const hammer = box([0.35, 0.35, 2.2], solid(WORKER_COLOUR));
    hammer.position.z = 1.1;
    const hammerHead = box([1, 0.6, 0.6], solid(0x777777));
    hammerHead.position.z = 2.2;
    arm.add(hammer, hammerHead);
    arm.position.set(WORKER_MM.body, 0, WORKER_MM.tall * 0.8);
    figure.add(body, head, hat, arm);
    const sparkGeometry = keep(new THREE.BufferGeometry());
    sparkGeometry.setAttribute('position', new THREE.Float32BufferAttribute(new Array(SPARKS * 3).fill(0), 3));
    const sparkMaterial = keep(new THREE.PointsMaterial({ color: SPARK_COLOUR, size: SPARK_PX, sizeAttenuation: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    figure.add(new THREE.Points(sparkGeometry, sparkMaterial));
    const phase = rng.next();
    return {
      figure,
      quiet() {
        sparkMaterial.opacity = 0;
        arm.rotation.y = 0;
      },
      strike(now) {
        const stroke = ((now / 1000) * HAMMER_HZ + phase) % 1;
        arm.rotation.y = -1.6 + 1.9 * (stroke < 0.7 ? stroke / 0.7 : 1 - (stroke - 0.7) / 0.3);
        const burst = stroke > 0.6 && stroke < 0.85 ? 1 - (stroke - 0.6) / 0.25 : 0;
        sparkMaterial.opacity = burst;
        const spots = sparkGeometry.getAttribute('position');
        for (let index = 0; index < SPARKS; index++) spots.setXYZ(index, WORKER_MM.body + 2 + rng.range(-1.6, 1.6) * (1 - burst + 0.3), rng.range(-1.6, 1.6), rng.range(0, 2) * (1.2 - burst));
        spots.needsUpdate = true;
      },
    };
  }
  // Workers round an outline, facing in or out
  function crew(rng, count, out, z, facingIn, around = outline) {
    const sides = outlineSides(around);
    const group = new THREE.Group();
    const people = Array.from({ length: count }, (unused, index) => {
      const side = sides[index % sides.length];
      const along = count > sides.length ? 0.25 + 0.5 * (Math.floor(index / sides.length) % 2) : 0.5;
      const spot = [side.from[0] + (side.to[0] - side.from[0]) * along + side.out[0] * out, side.from[1] + (side.to[1] - side.from[1]) * along + side.out[1] * out];
      const one = worker(rng);
      one.figure.position.set(...at(...spot, z));
      one.figure.rotation.z = Math.atan2(side.out[1], side.out[0]) + (facingIn ? Math.PI : 0);
      one.home = one.figure.position.clone();
      one.away = new THREE.Vector3(side.out[0], side.out[1], 0).multiplyScalar(WORKER_WALK_MM);
      group.add(one.figure);
      return one;
    });
    fade(group, 0);
    return {
      group,
      people,
      hammer(now) {
        fade(group, 1);
        for (const one of people) one.strike(now);
      },
      // Workers walk outward and fade
      leave(share) {
        for (const one of people) {
          one.quiet();
          one.figure.position.copy(one.home).addScaledVector(one.away, ease(share));
        }
        fade(group, 1 - span(share, 0.4, 1));
      },
    };
  }

  // Raised rim lip round the roof edge
  function buildRim(seed) {
    const group = new THREE.Group();
    const capMaterial = gilt();
    const lips = [];
    const base = frame.height - RIM_MM.sink;
    const glintSpots = [];
    for (const side of outlineSides(outline)) {
      const length = side.size + 2 * (RIM_MM.wide + RIM_MM.out);
      const middle = [(side.from[0] + side.to[0]) / 2 + side.out[0] * (RIM_MM.out + RIM_MM.wide / 2), (side.from[1] + side.to[1]) / 2 + side.out[1] * (RIM_MM.out + RIM_MM.wide / 2)];
      const turn = Math.atan2(side.to[1] - side.from[1], side.to[0] - side.from[0]);
      const material = gilt();
      const lip = box([length, RIM_MM.wide, RIM_MM.tall], material);
      lips.push({ material, spot: at(...middle, base) });
      lip.rotation.z = turn;
      lip.position.set(...at(...middle, base + RIM_MM.tall / 2));
      const cap = box([length, RIM_MM.wide * 0.55, RIM_MM.cap], capMaterial);
      cap.rotation.z = turn;
      cap.position.set(...at(...middle, base + RIM_MM.tall + RIM_MM.cap / 2));
      group.add(lip, cap);
      for (let step = 0; step <= 6; step++) glintSpots.push(at(side.from[0] + ((side.to[0] - side.from[0]) * step) / 6 + side.out[0] * RIM_MM.out, side.from[1] + ((side.to[1] - side.from[1]) * step) / 6 + side.out[1] * RIM_MM.out, base + RIM_MM.tall + 0.4));
    }
    const glints = sparkles(makeRng(seed * 59 + 1), glintSpots);
    group.add(glints.points);
    return {
      group,
      // The same sheen as the bricks, side by side
      tick(now, strength) {
        for (const lip of lips) pearl(lip.material.color, BRICK_SHADES[tier][0], lip.spot, now);
        pearl(capMaterial.color, BRICK_SHADES[tier][1], centre(), now);
        glints.tick(now, strength);
      },
    };
  }

  // Ornamental statue for wall-less pieces
  function buildStatue(seed) {
    const group = new THREE.Group();
    const material = gilt();
    const [baseX, baseY, baseZ] = STATUE_MM.base;
    const plinth = box([baseX, baseY, baseZ], material);
    plinth.position.z = baseZ / 2;
    const [low, high, tall] = STATUE_MM.column;
    const column = new THREE.Mesh(keep(new THREE.CylinderGeometry(low, high, tall, 14)), material);
    column.rotation.x = Math.PI / 2;
    column.position.z = baseZ + tall / 2;
    const orb = new THREE.Mesh(keep(new THREE.SphereGeometry(STATUE_MM.orb, 18, 12)), material);
    orb.position.z = baseZ + tall + STATUE_MM.orb;
    const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(STATUE_MM.ring[0], STATUE_MM.ring[1], 8, 28)), material);
    ring.position.z = orb.position.z;
    ring.rotation.x = Math.PI / 2.6;
    group.add(plinth, column, orb, ring);
    const statueTall = orb.position.z + STATUE_MM.orb;
    const glints = sparkles(makeRng(seed * 61 + 3), [[0, 0, statueTall], [STATUE_MM.ring[0], 0, orb.position.z], [-STATUE_MM.ring[0], 0, orb.position.z], [0, 0, baseZ], [baseX / 2, baseY / 2, baseZ]]);
    group.add(glints.points);
    return {
      group,
      tall: statueTall,
      tick(now) {
        pearl(material.color, BRICK_SHADES[tier][0], centre(), now);
        glints.tick(now, 1);
      },
    };
  }

  // Triangles of the shell only, details left for the features
  function plainTriangles() {
    const arrays = showroom.pieceArrays();
    if (!arrays) return null;
    const corners = arrays.index ? arrays.index.length : arrays.positions.length / 3;
    const corner = (slot) => (arrays.index ? arrays.index[slot] : slot);
    const firsts = [];
    for (let first = 0; first + 2 < corners; first += 3) if (arrays.kinds[corner(first)] < 0.5) firsts.push(first);
    return firsts;
  }

  // Top copy with rim, or the statue
  function buildTop(gilded, seed) {
    const holder = new THREE.Group();
    const keepAbove = new THREE.Plane(new THREE.Vector3(0, 0, 1), -topCut);
    const keepBelow = new THREE.Plane(new THREE.Vector3(0, 0, -1), frame.height + ROOF_SKIN_MM);
    const restAbove = keepAbove.clone();
    const restBelow = keepBelow.clone();
    let mesh = null;
    let rim = null;
    let statue = null;
    if (walled) {
      const material = keep(createModuleMaterials().lit);
      material.clippingPlanes = [keepAbove, keepBelow];
      mesh = showroom.pieceCopy(material, plainTriangles());
      if (mesh) {
        mesh.userData.setPour(pour);
        keep({ dispose: mesh.userData.dispose });
        holder.add(mesh);
      }
      if (gilded) {
        rim = buildRim(seed);
        holder.add(rim.group);
      }
    } else if (gilded) {
      statue = buildStatue(seed);
      const [x, y] = centre();
      statue.group.position.set(x, y, wallTop);
      holder.add(statue.group);
    }
    // Lift of the holder; the clip follows so only the top shows
    const place = (x, y, lift, turn = 0, sway = 0) => {
      holder.position.set(x, y, lift);
      holder.rotation.set(sway, 0, turn);
      // Cuts move and tilt with the carried top
      holder.updateWorldMatrix(true, false);
      keepAbove.copy(restAbove).applyMatrix4(holder.matrixWorld);
      keepBelow.copy(restBelow).applyMatrix4(holder.matrixWorld);
    };
    place(0, 0, HANG_MM);
    holder.visible = false;
    return { holder, mesh, rim, statue, place };
  }

  // Crane from the top right lowers the top
  function buildCrane(seed, beat) {
    const step = stepper(beat);
    const rng = makeRng(seed * 31 + 7);
    const group = new THREE.Group();
    const base = [Math.cos(CRANE_ANGLE) * SHOWROOM_RADIUS_MM * CRANE_RING, Math.sin(CRANE_ANGLE) * SHOWROOM_RADIUS_MM * CRANE_RING];
    const mastTall = Math.max(frame.height, crown) + HANG_MM + CRANE_MM.above;
    const craneMaterial = solid(CRANE_COLOUR);
    const mast = box([CRANE_MM.mast, CRANE_MM.mast, mastTall], craneMaterial);
    mast.geometry.translate(0, 0, mastTall / 2);
    const tower = new THREE.Group();
    tower.position.set(base[0], base[1], 0);
    tower.add(mast);
    const reach = Math.hypot(...base);
    const jib = new THREE.Group();
    jib.position.z = mastTall;
    const arm = box([reach + 10 + CRANE_MM.jibBack, CRANE_MM.jibSize, CRANE_MM.jibSize], craneMaterial);
    arm.position.x = (reach + 10 - CRANE_MM.jibBack) / 2;
    const weight = box(CRANE_MM.weight, solid(0x6b6b6b));
    weight.position.set(-CRANE_MM.jibBack + CRANE_MM.weight[0] / 2, 0, -CRANE_MM.weight[2] / 2);
    const cableGeometry = keep(new THREE.BufferGeometry());
    cableGeometry.setAttribute('position', new THREE.Float32BufferAttribute([reach, 0, 0, reach, 0, -10], 3));
    const cable = new THREE.LineSegments(cableGeometry, keep(new THREE.LineBasicMaterial({ color: 0xdddddd, transparent: true })));
    jib.add(arm, weight, cable);
    tower.add(jib);
    const toward = Math.atan2(-base[1], -base[0]);
    // Workers on the roof, or outside the cloth
    const workers = walled ? crew(rng, WORKERS, -2.5, frame.height, false) : crew(rng, WORKERS, CLOTH_OUT_MM + 2.2, 0, true);
    group.add(tower, workers.group);
    const swing = (amount) => { jib.rotation.z = toward + CRANE_SWING * amount; };
    swing(1);
    tower.scale.z = 0.001;
    fade(tower, 0);
    const hookTop = walled ? frame.height + RIM_MM.tall : wallTop;
    // Load hangs from the hook with a little sway
    function hang(lift, sway) {
      const point = new THREE.Vector3(reach, 0, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), jib.rotation.z);
      const top = parts.top;
      const loadTop = top && top.statue ? top.statue.tall : 0;
      if (top) top.place(base[0] + point.x, base[1] + point.y, lift, jib.rotation.z - toward, sway);
      const cableEnd = cableGeometry.getAttribute('position');
      cableEnd.setZ(1, hookTop + loadTop + lift - mastTall);
      cableEnd.needsUpdate = true;
    }
    return {
      group,
      workers,
      play(t, now) {
        const up = step('rise', t);
        tower.scale.z = Math.max(0.001, ease(up));
        fade(tower, span(up, 0, 0.4));
        if (t < begins(beat, 'rise')) return;
        // Swing in with a small run past, then settle
        const turn = step('swing', t);
        swing(1 - ease(turn) - SWING_OVER * Math.sin(Math.PI * span(turn, 0.75, 1)));
        const top = parts.top;
        if (top) top.holder.visible = up >= 1;
        const lower = step('lower', t);
        const sway = LOAD_SWAY * Math.sin((now / 1000) * LOAD_SWAY_HZ * Math.PI * 2) * (span(turn, 0.3, 1) - span(turn, 0.95, 1) * 0.5) * (1 - ease(span(lower, 0, 0.7)));
        const statueDrop = top && top.statue ? top.statue.tall + wallTop : 0;
        if (lower < 1) hang(HANG_MM * (1 - ease(lower)) - statueDrop * ease(lower), sway);
        else {
          if (top && top.statue) top.holder.visible = false;
          else if (top) top.place(0, 0, 0);
          // The line holds where it set down, then reels in
          const landed = hookTop + (top && top.statue ? -wallTop : 0);
          const reel = ease(top && top.statue ? step('off', t) : step('hammer', t));
          const cableEnd = cableGeometry.getAttribute('position');
          cableEnd.setZ(1, landed + (hookTop + HANG_MM - landed) * reel - mastTall);
          cableEnd.needsUpdate = true;
        }
        // The statue fades as it passes below the cloth top
        if (top && top.statue) {
          top.statue.tick(now);
          fade(top.statue.group, 1 - span(lower, 0.55, 0.9));
        }
        if (top && top.rim) top.rim.tick(now, 1);
        const hammer = step('hammer', t);
        if (t >= begins(beat, 'hammer') && hammer < 1) workers.hammer(now);
        if (hammer >= 1) workers.leave(step('off', t));
      },
      leave(share) {
        workers.leave(1);
        swing(ease(span(share, 0, 0.5)));
        tower.scale.z = Math.max(0.001, 1 - ease(span(share, 0.3, 0.9)));
        fade(tower, 1 - span(share, 0.6, 1));
      },
    };
  }

  // Features: detail groups pop on one by one with a small bounce
  function buildFeatures() {
    const group = new THREE.Group();
    const material = keep(createModuleMaterials().lit);
    material.clippingPlanes = [];
    const pops = groups.map((part) => {
      const mesh = showroom.pieceCopy(material, part.triangles, part.centre);
      if (!mesh) return null;
      keep({ dispose: mesh.userData.dispose });
      mesh.scale.setScalar(0.001);
      mesh.visible = false;
      group.add(mesh);
      return mesh;
    }).filter(Boolean);
    return { group, pops };
  }

  // Bursts of particles round the cloth, each one colour
  function buildBursts(rng, top, from, to) {
    const count = BURSTS * BURST_BITS;
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Array(count * 3).fill(0), 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(count * 3).fill(0), 3));
    const material = keep(new THREE.PointsMaterial({ size: BURST_PX, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const points = new THREE.Points(geometry, material);
    points.renderOrder = 3;
    const half = [(reach[1][0] - reach[0][0]) / 2 + VEIL_MARGIN_MM, (reach[1][1] - reach[0][1]) / 2 + VEIL_MARGIN_MM];
    const [x0, y0] = at((reach[0][0] + reach[1][0]) / 2, (reach[0][1] + reach[1][1]) / 2);
    const bursts = Array.from({ length: BURSTS }, () => {
      const angle = rng.next() * Math.PI * 2;
      const reachOut = Math.min(half[0] / Math.max(1e-3, Math.abs(Math.cos(angle))), half[1] / Math.max(1e-3, Math.abs(Math.sin(angle))));
      const origin = new THREE.Vector3(x0 + Math.cos(angle) * reachOut, y0 + Math.sin(angle) * reachOut, rng.range(top * 0.15, top));
      const colour = new THREE.Color(BURST_COLOURS[Math.floor(rng.next() * BURST_COLOURS.length)]);
      const flights = Array.from({ length: BURST_BITS }, () => new THREE.Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-0.4, 1)).normalize().multiplyScalar(rng.range(0.4, 1) * BURST_MM));
      return { at: rng.range(from, Math.max(from, to - BURST_MS)), origin, colour, flights };
    });
    return {
      points,
      // t in ms from the unveil start
      tick(t) {
        const spots = geometry.getAttribute('position');
        const colours = geometry.getAttribute('color');
        bursts.forEach((burst, index) => {
          const age = (t - burst.at) / BURST_MS;
          const live = age >= 0 && age <= 1;
          const strength = live ? (1 - age) ** 1.5 : 0;
          burst.flights.forEach((flight, bit) => {
            const slot = index * BURST_BITS + bit;
            const travel = live ? easeOut(age) : 0;
            spots.setXYZ(slot, burst.origin.x + flight.x * travel, burst.origin.y + flight.y * travel, burst.origin.z + flight.z * travel);
            colours.setXYZ(slot, burst.colour.r * strength, burst.colour.g * strength, burst.colour.b * strength);
          });
        });
        spots.needsUpdate = true;
        colours.needsUpdate = true;
      },
    };
  }

  // Off screen spotlights: soft beams, real light pools
  function buildSpots() {
    const group = new THREE.Group();
    const top = Math.max(frame.height, crown, 1);
    const beams = [[-1, 0], [0, 1]].map(([x, y], index) => {
      const source = new THREE.Vector3(x * SPOT_OUT_MM, y * SPOT_OUT_MM, top + SPOT_HIGH_MM);
      const material = keep(new THREE.ShaderMaterial({
        uniforms: { uColour: { value: new THREE.Color(SPOT_COLOUR) }, uAlpha: { value: 0 } },
        vertexShader: BEAM_VERTEX, fragmentShader: BEAM_FRAGMENT,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
      }));
      const geometry = keep(new THREE.ConeGeometry(1, 1, 36, 1, true));
      geometry.rotateX(-Math.PI / 2);
      geometry.translate(0, 0, 0.5);
      const cone = new THREE.Mesh(geometry, material);
      cone.renderOrder = 4;
      const holder = new THREE.Group();
      holder.add(cone);
      holder.position.copy(source);
      const light = new THREE.SpotLight(SPOT_COLOUR, 0, 0, Math.atan(SPOT_POOL_MM / source.length()), SPOT_PENUMBRA, 0);
      light.position.copy(source);
      group.add(holder, light, light.target);
      // First aim is off screen
      const off = new THREE.Vector3(index === 0 ? -SPOT_OFF_MM * 0.3 : SPOT_OFF_MM, index === 0 ? -SPOT_OFF_MM : SPOT_OFF_MM * 0.3, 0);
      return { holder, cone, material, light, source, off, sway: index ? 1 : -1 };
    });
    const [x0, y0] = centre();
    return {
      group,
      // settle 0 off screen to 1 on the piece
      aim(settle, strength, now) {
        for (const beam of beams) {
          const drift = Math.sin((now / 1000) * 1.3 * beam.sway) * SPOT_SWAY_MM * settle;
          const aim = new THREE.Vector3(x0 + beam.off.x * (1 - settle) + drift, y0 + beam.off.y * (1 - settle) - drift, top * 0.45 * settle);
          beam.holder.lookAt(aim);
          const length = aim.distanceTo(beam.source);
          beam.holder.scale.set(SPOT_RADIUS_MM, SPOT_RADIUS_MM, length);
          beam.material.uniforms.uAlpha.value = SPOT_OPACITY * strength;
          beam.light.target.position.copy(aim);
          beam.light.intensity = SPOT_LIGHT * strength * settle;
          beam.holder.visible = strength > 0.001;
        }
      },
    };
  }

  // Unveil: cloth drops, workers hit it, pulled away
  function buildUnveil(seed, beat) {
    const step = stepper(beat);
    const rng = makeRng(seed * 977 + 13);
    const group = new THREE.Group();
    const top = Math.max(frame.height, crown, wallTop, 1) + (parts.top && parts.top.rim ? RIM_MM.tall : 0);
    const tall = top + 4;
    const width = [reach[1][0] - reach[0][0] + VEIL_MARGIN_MM * 2, reach[1][1] - reach[0][1] + VEIL_MARGIN_MM * 2];
    const clothGeometry = keep(new THREE.BoxGeometry(width[0], width[1], tall, 24, 24, 16));
    const spots = clothGeometry.getAttribute('position');
    for (let index = 0; index < spots.count; index++) {
      const [x, y, z] = [spots.getX(index), spots.getY(index), spots.getZ(index)];
      const angle = Math.atan2(y, x);
      const hang = 0.5 - z / tall;
      spots.setX(index, x + Math.cos(angle) * Math.sin(angle * VEIL_FOLDS) * VEIL_FOLD_MM * hang);
      spots.setY(index, y + Math.sin(angle) * Math.sin(angle * VEIL_FOLDS) * VEIL_FOLD_MM * hang);
    }
    clothGeometry.computeVertexNormals();
    // Cloth turns outward on its bottom edge
    const pull = new THREE.Vector3(VEIL_PULL[0], VEIL_PULL[1], 0).normalize();
    const edge = (Math.abs(pull.x) * width[0]) / 2 + (Math.abs(pull.y) * width[1]) / 2;
    const tipAxis = new THREE.Vector3(0, 0, 1).cross(pull).normalize();
    const cloth = new THREE.Mesh(clothGeometry, solid(VEIL_COLOUR, { roughness: 1, side: THREE.DoubleSide }));
    cloth.position.set(-pull.x * edge, -pull.y * edge, tall / 2);
    const pivot = new THREE.Group();
    pivot.add(cloth);
    const [x0, y0] = at((reach[0][0] + reach[1][0]) / 2, (reach[0][1] + reach[1][1]) / 2);
    const pivotHome = new THREE.Vector3(x0 + pull.x * edge, y0 + pull.y * edge, 0);
    pivot.position.copy(pivotHome);
    pivot.visible = false;
    const box2 = [reach[0], [reach[1][0], reach[0][1]], reach[1], [reach[0][0], reach[1][1]]];
    const helpers = crew(rng, VEIL_WORKERS, VEIL_MARGIN_MM + 2.2, 0, true, box2);
    const bursts = buildBursts(rng, top, begins(beat, 'hits'), begins(beat, 'off'));
    const spots3 = parts.spots;
    group.add(pivot, helpers.group, bursts.points);
    let swapped = false;
    return {
      group,
      play(t, now) {
        const leave = step('leave', t);
        if (parts.crane) parts.crane.leave(leave);
        if (parts.stakes && walled) fade(parts.stakes.group, 1 - leave);
        // The cloth drops from above
        const fall = step('drop', t);
        pivot.visible = t >= begins(beat, 'drop');
        const pulled = step('pull', t);
        pivot.position.copy(pivotHome);
        pivot.position.z = VEIL_DROP_MM * (1 - fall) ** 2;
        cloth.scale.z = Math.max(0.001, 0.3 + 0.7 * ease(fall));
        cloth.position.z = (tall * cloth.scale.z) / 2 + tall * (1 - cloth.scale.z);
        // Under the cloth: finished piece, props gone
        if (fall >= 1 && !swapped) {
          swapped = true;
          finishUnder();
        }
        // Workers hit the cloth; bursts go off round it
        const hits = step('hits', t);
        if (t >= begins(beat, 'hits') && hits < 1) helpers.hammer(now);
        if (hits >= 1) helpers.leave(step('off', t));
        bursts.tick(t);
        // Pulled away: slides out, lifts and turns over outward
        pivot.quaternion.setFromAxisAngle(tipAxis, VEIL_TIP * ease(pulled));
        pivot.position.addScaledVector(pull, VEIL_PULL_MM[0] * ease(pulled));
        pivot.position.z += VEIL_PULL_MM[1] * Math.sin(Math.PI * 0.5 * pulled);
        fade(pivot, pivot.visible ? 1 - span(pulled, 0.6, 1) : 0);
        if (pulled >= 1) pivot.visible = false;
        // Beams sweep in as the cloth drops
        const lit = span(t, begins(beat, 'drop'), begins(beat, 'hits') + 400);
        if (spots3) spots3.aim(ease(lit), span(lit, 0, 0.3), now);
      },
      dim(share, now) {
        if (spots3) spots3.aim(1, 1 - share, now);
      },
    };
  }

  // Finished piece in place of the build props
  function showFinished() {
    setPour(null);
    rise.constant = HIDE_MM;
    if (parts.features) parts.features.group.visible = false;
    if (parts.top && parts.top.mesh) parts.top.mesh.visible = false;
  }
  function fadeBuild(share, now) {
    const left = 1 - share;
    if (parts.bricks) {
      parts.bricks.tick(now);
      parts.bricks.material.opacity = left;
      parts.bricks.material.emissiveIntensity = SHEEN_GLOW * left;
      parts.bricks.group.visible = left > 0.001;
    }
    if (parts.top && parts.top.rim) {
      fade(parts.top.rim.group, left);
      parts.top.rim.tick(now, left);
    }
    if (parts.cloth) fade(parts.cloth, left);
    if (parts.stakes) fade(parts.stakes.group, left);
  }
  function finishUnder() {
    showFinished();
    fadeBuild(1, 0);
    if (parts.crane) parts.crane.group.visible = false;
  }

  function tick(now) {
    clock += last ? (now - last) * rate() : 0;
    last = now;
    for (const act of acts) act.run(Math.min(act.ms, Math.max(0, clock - act.start)), clock, act.ms);
  }
  const stopFrames = showroom.onFrame(tick);
  const timed = (ms, run) => acts.push({ start: clock, ms: Math.max(1, ms), run });
  // Ends every running act at its last frame, then forgets it
  function settleActs() {
    for (const act of acts) act.run(act.ms, clock, act.ms);
    acts.length = 0;
  }
  // Tier change at a check's pop
  function onPop(beat, run) {
    const pop = popAt(beat);
    let popped = false;
    return (t) => {
      if (popped || pop === null || t < pop) return;
      popped = true;
      run();
    };
  }

  // Starts one stage; beat has seed, steps, check and pass
  function play(phase, ms, beat = {}) {
    const seed = beat.seed || 1;
    const step = stepper(beat);
    if (phase === 'stakes') {
      parts.stakes = buildStakes();
      root.add(parts.stakes.group);
      timed(ms, (t, now) => parts.stakes.play(t, now, ms));
    } else if (phase === 'frame') {
      parts.frame = buildFrame(seed);
      root.add(parts.frame.group);
      timed(ms, (t) => parts.frame.draw(t / ms));
    } else if (phase === 'detail') {
      parts.detail = buildDetail(seed);
      root.add(parts.detail.group);
      timed(ms, (t) => parts.detail.draw(t / ms));
    } else if (phase === 'walls') {
      settleActs();
      if (!walled) {
        parts.cloth = buildCloth();
        root.add(parts.cloth);
      }
      if (beat.pass) {
        setTier('rare');
        parts.truck = buildTruck(seed, beat);
        root.add(parts.truck.group);
        parts.bricks = buildWallBricks(seed);
        root.add(parts.bricks.group);
      }
      setPour(WALL_POUR[0]);
      rise.constant = 0;
      timed(ms, (t, now) => {
        const grown = step('rise', t);
        const height = bandRise(grown);
        rise.constant = Math.min(height, walled ? topCut : HIDE_MM);
        if (t >= begins(beat, 'rise')) setPour(WALL_POUR[0] + (WALL_POUR[1] - WALL_POUR[0]) * grown);
        if (parts.cloth) parts.cloth.scale.z = Math.max(0.001, height / Math.max(1, wallTop));
        if (parts.stakes && !walled) parts.stakes.raise(step('pause', t));
        if (parts.frame) parts.frame.alpha(1 - 0.6 * grown);
        if (parts.detail && walled) parts.detail.alpha(1 - 0.75 * grown);
        if (parts.truck) parts.truck.play(t, now, grown);
        if (parts.bricks) {
          parts.bricks.fill(height);
          parts.bricks.tick(now, 1);
        }
      });
    } else if (phase === 'top') {
      settleActs();
      if (parts.truck) parts.truck.group.visible = false;
      rise.constant = walled ? topCut : HIDE_MM;
      parts.top = buildTop(!!beat.pass, seed);
      root.add(parts.top.holder);
      if (beat.pass) {
        parts.crane = buildCrane(seed, beat);
        root.add(parts.crane.group);
      }
      const popped = onPop(beat, () => setTier('landmark'));
      timed(ms, (t, now) => {
        popped(t);
        // The carried top keeps the walls' pour
        if (parts.top.mesh) parts.top.mesh.userData.setPour(pour);
        const sketchLeft = 1 - span(t / ms, 0, 0.7);
        if (parts.frame) parts.frame.alpha(0.4 * sketchLeft);
        if (parts.detail) parts.detail.alpha((walled ? 0.25 : 1) * sketchLeft);
        if (parts.bricks) parts.bricks.tick(now, 1);
        if (parts.crane) return parts.crane.play(t, now);
        if (t < begins(beat, 'settle') || !walled) return;
        parts.top.holder.visible = true;
        parts.top.place(0, 0, SETTLE_LIFT_MM * (1 - backOut(step('settle', t))));
      });
    } else if (phase === 'features') {
      settleActs();
      const { top } = parts;
      if (top) {
        if (top.statue) top.holder.visible = false;
        else top.place(0, 0, 0);
        if (top.mesh) top.mesh.visible = false;
      }
      rise.constant = HIDE_MM;
      for (const part of ['frame', 'detail']) if (parts[part]) parts[part].group.visible = false;
      parts.features = buildFeatures();
      root.add(parts.features.group);
      const { pops } = parts.features;
      timed(ms, (t, now) => {
        const share = t / ms;
        setPour(FEATURE_POUR[0] + (FEATURE_POUR[1] - FEATURE_POUR[0]) * share);
        pops.forEach((mesh, index) => {
          const from = (index / Math.max(1, pops.length)) * POP_SPREAD;
          const grow = span(share, from, from + POP_MS_SHARE);
          mesh.visible = grow > 0;
          mesh.scale.setScalar(Math.max(0.001, backOut(grow)));
        });
        if (parts.bricks) parts.bricks.tick(now, 1);
        if (top && top.rim) top.rim.tick(now, 1);
      });
    } else if (phase === 'check') {
      settleActs();
      const popped = onPop(beat, () => setTier('exotic'));
      timed(ms, (t, now) => {
        popped(t);
        if (parts.bricks) parts.bricks.tick(now, 1);
        if (parts.top && parts.top.rim) parts.top.rim.tick(now, 1);
      });
    } else if (phase === 'finish') {
      settleActs();
      showFinished();
      timed(ms, (t, now) => {
        const share = step('fade', t);
        fadeBuild(ease(share), now);
        if (parts.crane) parts.crane.leave(share);
      });
    } else if (phase === 'unveil') {
      settleActs();
      parts.unveil = buildUnveil(seed, beat);
      root.add(parts.unveil.group);
      timed(ms, (t, now) => {
        if (parts.bricks && t < begins(beat, 'pull')) parts.bricks.tick(now, 1);
        if (parts.top && parts.top.rim && t < begins(beat, 'pull')) parts.top.rim.tick(now, 1);
        parts.unveil.play(t, now);
      });
    } else if (phase === 'drawer' && parts.unveil) {
      settleActs();
      const { unveil } = parts;
      timed(ms, (t, now) => unveil.dim(t / ms, now));
    }
  }

  // Every prop gone and the piece whole
  function clear() {
    acts.length = 0;
    for (const name of Object.keys(parts)) delete parts[name];
    tinted.clear();
    root.clear();
    rise.constant = HIDE_MM;
  }

  return {
    // Shape of the piece now on the plinth: outline, edges, walls, feature groups
    begin(variant) {
      clear();
      tier = 'rare';
      frame = showroom.pieceFrame();
      outline = footprintOutline(variant.fp);
      size = [Math.max(...outline.map((point) => point[0])), Math.max(...outline.map((point) => point[1]))];
      topCut = Math.max(1, frame.height - TOP_SLAB_MM);
      bands = Math.max(BANDS_PER_STORY, Math.round((frame.height / STORY_MM) * BANDS_PER_STORY));
      const arrays = showroom.pieceArrays();
      walled = arrays ? isWalled(arrays, outline, frame.height) : true;
      edges = arrays ? featureEdges(arrays) : [];
      groups = arrays ? featureGroups(arrays, FEATURE_POPS) : [];
      crown = 0;
      // Piece reach, past the footprint where parts stick out
      reach = [[0, 0], [size[0], size[1]]];
      if (arrays) {
        for (let index = 0; index + 2 < arrays.positions.length; index += 3) {
          const [x, y, z] = [arrays.positions[index], arrays.positions[index + 1], arrays.positions[index + 2]];
          crown = Math.max(crown, z);
          reach = [[Math.min(reach[0][0], x), Math.min(reach[0][1], y)], [Math.max(reach[1][0], x), Math.max(reach[1][1], y)]];
        }
      }
      wallTop = walled ? topCut : Math.max(frame.height, crown) + CLOTH_OVER_MM;
      // Lights added off now, so shaders rebuild early
      parts.spots = buildSpots();
      parts.spots.aim(0, 0, 0);
      root.add(parts.spots.group);
      rise.constant = 0;
      showroom.clipPiece([rise]);
      return { walled, edges: edges.length, features: groups.length };
    },
    play,
    clear,
    dispose() {
      clear();
      stopFrames();
      showroom.clipPiece(null);
      showroom.scene.remove(root);
      for (const thing of owned) thing.dispose();
      owned.length = 0;
    },
  };
}
