import * as THREE from '../../vendor/three/three.module.min.js';
import { RARITY_COLOURS, STORY_MM } from '../config.js';
import { footprintOutline } from '../core/grid.js';
import { makeRng } from '../core/rng.js';
import { featureEdges, featureGroups, isWalled, outlineSides, sideViews } from '../core/revealshape.js';
import { createModuleMaterials } from './materials.js';
import { SHOWROOM_RADIUS_MM } from './showroom.js';

const STAKE_MM = [0.9, 7]; // survey stake width and height
const STAKE_OUT_MM = 1.6; // stakes sit this far outside each corner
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
const CLOTH_COLOUR = 0xe8e1d2; // wall-less cloth panels
const CLOTH_OPACITY = 0.86; // wall-less cloth panels let a little through
const SETTLE_LIFT_MM = 7; // the plain top drops from this high
const TRUCK_COLOUR = 0xdcd6c8; // truck body
const TRUCK_BED_COLOUR = 0x8f8a80; // tipper bed
const WHEEL_COLOUR = 0x26262a; // tyres
const TRUCK_MM = { cab: [8, 9, 8], bed: [15, 9, 2.4], wheel: 2.3, side: 3 }; // truck parts
const TIP_DEG = 42; // bed tip angle
const PILE_GAP_MM = 15; // the bed's back stops this far past the build
const LOAD_CHUNKS = 11; // material blocks in the load
const LOAD_MM = [3.6, 2.4]; // material block size range
const LOAD_COLOUR = 0xb9c3d3; // material with a slight blue sheen
const SHEEN = [0.12, 0.42]; // material sheen range
const SHEEN_HZ = 1.8; // material sheen rate
const SPARKLES = 16; // sparkle particles over the material and the beam frame
const SPARKLE_PX = 4; // sparkle size on screen
const SPARKLE_HZ = 2.6; // sparkle twinkle rate
const GOLD_SPARK = 0xffd36a; // golden sparkles
const BLUE_SPARK = 0xbfd8ff; // blue sparkles
const CRANE_COLOUR = 0xe0b23a; // tower crane yellow
const CRANE_MM = { mast: 3.2, above: 30, jibBack: 14, weight: [6, 5, 4], jibSize: 2.4 }; // crane sizes
const CRANE_SWING = 1.9; // jib start angle away from the build, radians
const CRANE_RING = 0.86; // crane foot, share of the plinth radius
const CRANE_ANGLE = Math.PI / 2; // crane stands top right on screen
const HANG_MM = 22; // slab height above its seat while swinging
const GILT_COLOUR = 0xf0c24f; // gilded beam frame
const GILT_METAL = 0.25; // beam sheen without an environment map
const GILT_GLOW = [0.3, 0.7]; // beam self glow range so it shimmers gold
const BEAM_MM = 1.6; // beam frame size
const WORKERS = 3; // workers hammering on the top
const WORKER_MM = { body: 0.9, tall: 3.2, head: 0.75 }; // worker sizes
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
const SPOT_OUT_MM = 190; // spotlight sources, far off screen
const SPOT_HIGH_MM = 170; // spotlight source height
const SPOT_RADIUS_MM = 13; // spotlight pool size at the source's distance
const SPOT_OPACITY = 0.17; // spotlight beam strength
const SPOT_FROM_MM = 120; // spotlights first aim this far off the piece
const SPOT_SWAY_MM = 7; // spotlight drift over the piece
const ENTER_MM = 34; // trucks and cranes start this far off the plinth

const clamp = (value) => Math.min(1, Math.max(0, value));
const span = (share, from, to) => clamp((share - from) / (to - from));
const ease = (share) => share * share * (3 - 2 * share);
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

// Stage props of the Permit Delivery reveal in the showroom scene; every stage is timed by the caller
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
  let bands = 1;
  let walled = true;
  let edges = [];
  let groups = [];
  let crown = 0;
  let pour = 0;
  const rise = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);

  const solid = (colour, extra = {}) => keep(new THREE.MeshStandardMaterial({ color: colour, roughness: 0.8, transparent: true, ...extra }));
  const box = (dims, material) => new THREE.Mesh(keep(new THREE.BoxGeometry(...dims)), material);
  const at = (x, y, z = 0) => [x + frame.offset[0], y + frame.offset[1], z];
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
    if (parts.top) parts.top.mesh.userData.setPour(share);
  }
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
  // Twinkling points in one colour around a few spots; returns points and a tick
  function sparkles(rng, colour, spread) {
    const geometry = keep(new THREE.BufferGeometry());
    const spots = Array.from({ length: SPARKLES }, () => [rng.range(-spread[0], spread[0]), rng.range(-spread[1], spread[1]), rng.range(0, spread[2])]);
    const phases = spots.map(() => rng.next());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(spots.flat(), 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(SPARKLES * 3).fill(0), 3));
    const material = keep(new THREE.PointsMaterial({ size: SPARKLE_PX, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const points = new THREE.Points(geometry, material);
    const tint = new THREE.Color(colour);
    return {
      points,
      tick(now, strength) {
        const colours = geometry.getAttribute('color');
        phases.forEach((phase, index) => {
          const glint = Math.max(0, Math.sin(((now / 1000) * SPARKLE_HZ + phase) * Math.PI * 2)) ** 6 * strength;
          colours.setXYZ(index, tint.r * glint, tint.g * glint, tint.b * glint);
        });
        colours.needsUpdate = true;
      },
    };
  }
  // Wall height for a rise share: floor band by floor band, bottom to top
  function bandRise(share) {
    if (share >= 1) return topCut;
    const band = Math.floor(share * bands);
    return ((band + ease(clamp((share * bands - band) / BAND_FILL))) / bands) * topCut;
  }

  // Stakes: every post pops up at once, a beat, then the strings snap tight
  function buildStakes() {
    const group = new THREE.Group();
    const centre = [size[0] / 2, size[1] / 2];
    const stakes = outline.map(([x, y]) => {
      const out = Math.hypot(x - centre[0], y - centre[1]) || 1;
      return [x + ((x - centre[0]) / out) * STAKE_OUT_MM, y + ((y - centre[1]) / out) * STAKE_OUT_MM];
    });
    const stakeMaterial = solid(STAKE_COLOUR);
    const posts = stakes.map(([x, y]) => {
      const post = box([STAKE_MM[0], STAKE_MM[0], STAKE_MM[1]], stakeMaterial);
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
      play(share, now) {
        for (const post of posts) post.scale.z = Math.max(0.001, backOut(span(share, 0, 0.35)));
        strings.visible = share >= 0.62;
        if (!strings.visible) return;
        const since = (share - 0.62) * 3;
        const twang = STRING_SNAP_MM * Math.exp(-STRING_DAMP * since) * Math.cos((now / 1000) * STRING_HZ * Math.PI * 2);
        const spots = geometry.getAttribute('position');
        ends.forEach(([from, to], index) => {
          const middle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, from[2] + twang];
          spots.setXYZ(index * 4, ...from);
          spots.setXYZ(index * 4 + 1, ...middle);
          spots.setXYZ(index * 4 + 2, ...middle);
          spots.setXYZ(index * 4 + 3, ...to);
        });
        spots.needsUpdate = true;
      },
    };
  }

  // Frame: the pillars sketch up together at their own rates, then the top outline sketches across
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

  // Detail: the module's own edges, bottom to top; wall-less pieces draw each side's view on the cloth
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

  // Cloth panels that stand in for walls on a wall-less piece
  function buildCloth() {
    const group = new THREE.Group();
    const material = solid(CLOTH_COLOUR, { roughness: 1, side: THREE.DoubleSide, opacity: CLOTH_OPACITY, depthWrite: false });
    material.userData.opacity = CLOTH_OPACITY;
    for (const side of outlineSides(outline)) {
      const panel = new THREE.Mesh(keep(new THREE.PlaneGeometry(side.size, topCut)), material);
      panel.geometry.rotateX(Math.PI / 2);
      panel.geometry.translate(0, 0, topCut / 2);
      panel.rotation.z = Math.atan2(side.to[1] - side.from[1], side.to[0] - side.from[0]);
      panel.position.set(...at((side.from[0] + side.to[0]) / 2 + side.out[0] * CLOTH_OUT_MM, (side.from[1] + side.to[1]) / 2 + side.out[1] * CLOTH_OUT_MM));
      group.add(panel);
    }
    group.scale.z = 0.001;
    return group;
  }

  // Truck from the bottom right; the load slides out of the tipped bed into a pile that feeds the walls
  function buildTruck(seed) {
    const rng = makeRng(seed * 131 + 5);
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
    // The load: a heap of blocks resting on the bed floor
    const loadMaterial = solid(LOAD_COLOUR, { emissive: new THREE.Color(RARITY_COLOURS.rare), emissiveIntensity: SHEEN[0], metalness: 0.35, roughness: 0.35 });
    const load = new THREE.Group();
    const heap = TRUCK_MM.bed[1] / 2 - 1;
    for (let index = 0; index < LOAD_CHUNKS; index++) {
      const chunk = box([rng.range(...LOAD_MM), rng.range(...LOAD_MM), rng.range(...LOAD_MM)], loadMaterial);
      const ring = index === 0 ? 0 : rng.range(0.3, 1) * heap;
      const angle = rng.next() * Math.PI * 2;
      chunk.position.set(Math.cos(angle) * ring, Math.sin(angle) * ring, LOAD_MM[0] / 2 + (index === 0 ? LOAD_MM[0] * 0.8 : 0));
      chunk.rotation.z = rng.next() * Math.PI;
      load.add(chunk);
    }
    const glints = sparkles(rng, BLUE_SPARK, [heap, heap, LOAD_MM[0] * 2.5]);
    load.add(glints.points);
    const stop = size[0] / 2 + PILE_GAP_MM;
    const startX = SHOWROOM_RADIUS_MM + ENTER_MM;
    const floorBed = TRUCK_MM.bed[2]; // load sits on the bed floor
    const rest = [stop - heap - 1.5, 0, 0];
    group.add(truck, load);
    return {
      group,
      // share of the stage; p: where the check ends; left: rise share for the pile
      play(share, now, p, left) {
        const enter = ease(span(share, p, p + 0.16));
        const leave = span(share, p + 0.42, p + 0.62);
        truck.position.x = startX + (stop - startX) * enter + (startX - stop) * leave * leave;
        const tip = -THREE.MathUtils.degToRad(TIP_DEG) * (ease(span(share, p + 0.16, p + 0.26)) - ease(span(share, p + 0.34, p + 0.42)));
        bed.rotation.y = tip;
        fade(truck, span(share, p, p + 0.04) * (1 - span(share, p + 0.56, p + 0.62)));
        // On the bed the load rides the bed frame; past the back it drops to the pile
        const slide = ease(span(share, p + 0.2, p + 0.3));
        const local = TRUCK_MM.bed[0] / 2 - (TRUCK_MM.bed[0] / 2 + heap + 1) * slide;
        const angle = share < p + 0.3 ? tip : 0;
        const onBed = [truck.position.x + local * Math.cos(angle) + floorBed * Math.sin(angle), 0, TRUCK_MM.wheel - local * Math.sin(angle) + floorBed * Math.cos(angle)];
        const drop = ease(span(share, p + 0.29, p + 0.33));
        load.position.set(onBed[0] + (rest[0] - onBed[0]) * drop, 0, onBed[2] + (rest[2] - onBed[2]) * drop);
        load.rotation.y = angle * (1 - drop);
        const shrink = 1 - 0.95 * clamp(left);
        load.scale.setScalar(Math.max(0.001, shrink));
        fade(load, span(share, p, p + 0.04) * (left >= 1 ? 0 : 1));
        loadMaterial.emissiveIntensity = SHEEN[0] + (SHEEN[1] - SHEEN[0]) * (0.5 + 0.5 * Math.sin((now / 1000) * SHEEN_HZ * Math.PI * 2));
        glints.tick(now, share > p ? shrink : 0);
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
      quiet() { sparkMaterial.opacity = 0; },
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

  // The top: a copy of the piece above the cut, in a holder that settles or rides the crane hook
  function buildTop(gilded, seed) {
    const holder = new THREE.Group();
    const keepAbove = new THREE.Plane(new THREE.Vector3(0, 0, 1), -topCut);
    const material = keep(createModuleMaterials().lit);
    material.clippingPlanes = [keepAbove];
    const mesh = showroom.pieceCopy(material);
    if (mesh) {
      mesh.userData.setPour(pour);
      keep({ dispose: mesh.userData.dispose });
      holder.add(mesh);
    }
    let gilt = null;
    let glints = null;
    if (gilded) {
      gilt = new THREE.Group();
      const giltMaterial = solid(GILT_COLOUR, { metalness: GILT_METAL, roughness: 0.35, emissive: new THREE.Color(GILT_COLOUR), emissiveIntensity: GILT_GLOW[0] });
      for (const side of outlineSides(outline)) {
        const beam = box([side.size + BEAM_MM, BEAM_MM, BEAM_MM], giltMaterial);
        beam.rotation.z = Math.atan2(side.to[1] - side.from[1], side.to[0] - side.from[0]);
        beam.position.set(...at((side.from[0] + side.to[0]) / 2, (side.from[1] + side.to[1]) / 2, topCut + BEAM_MM / 2));
        gilt.add(beam);
      }
      glints = sparkles(makeRng(seed * 59 + 1), GOLD_SPARK, [size[0] / 2 + 2, size[1] / 2 + 2, TOP_SLAB_MM + 4]);
      glints.points.position.set(...at(size[0] / 2, size[1] / 2, topCut));
      holder.add(gilt, glints.points);
      gilt.userData.material = giltMaterial;
    }
    // Lift of the holder; the clip follows so only the top shows
    const place = (x, y, lift, turn = 0) => {
      holder.position.set(x, y, lift);
      holder.rotation.z = turn;
      keepAbove.constant = -(topCut + lift);
    };
    place(0, 0, HANG_MM);
    holder.visible = false;
    return { holder, mesh, gilt, glints, place };
  }

  // Crane from the top right: lowers the gilded top, workers hammer it home
  function buildCrane(seed) {
    const rng = makeRng(seed * 31 + 7);
    const group = new THREE.Group();
    const base = [Math.cos(CRANE_ANGLE) * SHOWROOM_RADIUS_MM * CRANE_RING, Math.sin(CRANE_ANGLE) * SHOWROOM_RADIUS_MM * CRANE_RING];
    const mastTall = frame.height + HANG_MM + CRANE_MM.above;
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
    const crew = Array.from({ length: WORKERS }, () => worker(rng));
    const workers = new THREE.Group();
    outlineSides(outline).slice(0, WORKERS).forEach((side, index) => {
      const middle = [(side.from[0] + side.to[0]) / 2 - side.out[0] * 2.5, (side.from[1] + side.to[1]) / 2 - side.out[1] * 2.5];
      crew[index].figure.position.set(...at(...middle, frame.height));
      crew[index].figure.rotation.z = Math.atan2(side.out[1], side.out[0]);
      workers.add(crew[index].figure);
    });
    group.add(tower, workers);
    fade(workers, 0);
    const swing = (amount) => { jib.rotation.z = toward + CRANE_SWING * amount; };
    // Hook point for a hang height above the seat; the top rides it
    function hang(lift) {
      const point = new THREE.Vector3(reach, 0, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), jib.rotation.z);
      if (parts.top) parts.top.place(base[0] + point.x, base[1] + point.y, lift, jib.rotation.z - toward);
      const cableEnd = cableGeometry.getAttribute('position');
      cableEnd.setZ(1, frame.height + lift + BEAM_MM - mastTall);
      cableEnd.needsUpdate = true;
    }
    return {
      group,
      play(share, now, p) {
        tower.scale.z = Math.max(0.001, ease(span(share, p, p + 0.12)));
        fade(tower, span(share, p, p + 0.05));
        swing(1 - ease(span(share, p + 0.06, p + 0.3)));
        if (share < p) return;
        if (parts.top) parts.top.holder.visible = true;
        const lower = ease(span(share, p + 0.3, p + 0.52));
        if (share < p + 0.56) hang(HANG_MM * (1 - lower));
        else {
          if (parts.top) parts.top.place(0, 0, 0);
          const cableEnd = cableGeometry.getAttribute('position');
          cableEnd.setZ(1, frame.height + BEAM_MM - mastTall + (mastTall - frame.height) * ease(span(share, 0.56, 0.8)) * 0.7);
          cableEnd.needsUpdate = true;
        }
        fade(workers, span(share, p + 0.52, p + 0.58));
        if (share > p + 0.56) for (const one of crew) one.strike(now);
      },
      leave(share) {
        for (const one of crew) one.quiet();
        fade(workers, 1 - span(share, 0, 0.3));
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

  // Unveiling: cloth drops over the finished piece, spotlights sweep in, the cloth whips away
  function buildUnveil() {
    const group = new THREE.Group();
    const top = Math.max(frame.height, crown, 1);
    const clothGeometry = keep(new THREE.BoxGeometry(size[0] + VEIL_MARGIN_MM * 2, size[1] + VEIL_MARGIN_MM * 2, top + 4, 24, 24, 16));
    const spots = clothGeometry.getAttribute('position');
    for (let index = 0; index < spots.count; index++) {
      const [x, y, z] = [spots.getX(index), spots.getY(index), spots.getZ(index)];
      const angle = Math.atan2(y, x);
      const hang = 0.5 - z / (top + 4);
      spots.setX(index, x + Math.cos(angle) * Math.sin(angle * VEIL_FOLDS) * VEIL_FOLD_MM * hang);
      spots.setY(index, y + Math.sin(angle) * Math.sin(angle * VEIL_FOLDS) * VEIL_FOLD_MM * hang);
    }
    clothGeometry.translate(0, 0, -(top + 4) / 2);
    clothGeometry.computeVertexNormals();
    const cloth = new THREE.Mesh(clothGeometry, solid(VEIL_COLOUR, { roughness: 1, side: THREE.DoubleSide }));
    const drape = new THREE.Group();
    drape.add(cloth);
    drape.visible = false;
    // Spotlights fixed top left and top right on screen, sources off screen
    const beams = [[-1, 0], [0, 1]].map(([x, y], index) => {
      const source = new THREE.Vector3(x * SPOT_OUT_MM, y * SPOT_OUT_MM, top + SPOT_HIGH_MM);
      const material = keep(new THREE.MeshBasicMaterial({ color: 0xfff4d8, transparent: true, opacity: SPOT_OPACITY, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      material.userData.opacity = SPOT_OPACITY;
      const geometry = keep(new THREE.ConeGeometry(SPOT_RADIUS_MM / source.length(), 1, 28, 1, true));
      geometry.rotateX(-Math.PI / 2);
      geometry.translate(0, 0, 0.5);
      const holder = new THREE.Group();
      holder.add(new THREE.Mesh(geometry, material));
      holder.position.copy(source);
      holder.visible = false;
      // First aim: well off the piece, away from the other light
      const from = new THREE.Vector3(index === 0 ? 0 : SPOT_FROM_MM, index === 0 ? -SPOT_FROM_MM : 0, 0);
      return { holder, source, from, sway: index ? 1 : -1 };
    });
    for (const beam of beams) group.add(beam.holder);
    group.add(drape);
    const aimAt = (beam, share, now) => {
      const settle = ease(span(share, 0.3, 0.55));
      const drift = Math.sin((now / 1000) * 1.3 * beam.sway) * SPOT_SWAY_MM;
      const aim = new THREE.Vector3(beam.from.x * (1 - settle) + drift * settle, beam.from.y * (1 - settle) - drift * settle, top * 0.4);
      beam.holder.lookAt(aim);
      // The beam ends where it meets the plinth top
      const reach = beam.source.z / Math.max(1e-3, beam.source.z - aim.z);
      beam.holder.scale.setScalar(aim.sub(beam.source).length() * reach);
    };
    return {
      group,
      beams,
      play(share, now) {
        const fall = span(share, 0.12, 0.3);
        drape.visible = share >= 0.12 && share < 0.95;
        const whip = ease(span(share, 0.78, 0.93));
        drape.position.set(whip * 40, -whip * 12, top + 4 + VEIL_DROP_MM * (1 - fall) ** 2 + whip * 34);
        drape.scale.z = Math.max(0.001, 0.3 + 0.7 * ease(fall));
        drape.rotation.set(whip * 1.1, -whip * 0.8, whip * 0.6);
        fade(drape, 1 - span(share, 0.86, 0.95));
        for (const beam of beams) {
          aimAt(beam, share, now);
          fade(beam.holder, span(share, 0.3, 0.38));
        }
      },
      dim(share, now) {
        for (const beam of beams) {
          aimAt(beam, 1, now);
          fade(beam.holder, 1 - share);
        }
      },
    };
  }

  function tick(now) {
    clock += last ? (now - last) * rate() : 0;
    last = now;
    for (const act of acts) act.run(clamp((clock - act.start) / Math.max(1, act.ms)), clock);
  }
  const stopFrames = showroom.onFrame(tick);
  const timed = (ms, run) => acts.push({ start: clock, ms, run });
  // Ends every running act at its last frame, then forgets it
  function settleActs() {
    for (const act of acts) act.run(1, clock);
    acts.length = 0;
  }

  // Starts one stage; beat carries seed, and for a check: pass and pulse (ms)
  function play(phase, ms, beat = {}) {
    const seed = beat.seed || 1;
    const p = beat.pulse ? clamp(beat.pulse / Math.max(1, ms)) : 0;
    if (phase === 'stakes') {
      parts.stakes = buildStakes();
      root.add(parts.stakes.group);
      timed(ms, parts.stakes.play);
    } else if (phase === 'frame') {
      parts.frame = buildFrame(seed);
      root.add(parts.frame.group);
      timed(ms, parts.frame.draw);
    } else if (phase === 'detail') {
      parts.detail = buildDetail(seed);
      root.add(parts.detail.group);
      timed(ms, parts.detail.draw);
    } else if (phase === 'walls') {
      settleActs();
      const start = beat.pass ? p + 0.28 : p;
      if (!walled) {
        parts.cloth = buildCloth();
        root.add(parts.cloth);
      }
      if (beat.pass) {
        parts.truck = buildTruck(seed);
        root.add(parts.truck.group);
      }
      setPour(WALL_POUR[0]);
      rise.constant = 0;
      timed(ms, (share, now) => {
        const grown = span(share, start, 0.98);
        const height = bandRise(grown);
        rise.constant = height;
        if (share >= start) setPour(WALL_POUR[0] + (WALL_POUR[1] - WALL_POUR[0]) * grown);
        if (parts.cloth) parts.cloth.scale.z = Math.max(0.001, height / Math.max(1, topCut));
        if (parts.stakes) fade(parts.stakes.group, 1 - span(share, 0, 0.4));
        if (parts.frame) parts.frame.alpha(1 - 0.6 * grown);
        if (parts.detail && walled) parts.detail.alpha(1 - 0.75 * grown);
        if (parts.truck) parts.truck.play(share, now, p, grown);
      });
    } else if (phase === 'top') {
      settleActs();
      if (parts.truck) parts.truck.group.visible = false;
      if (parts.stakes) parts.stakes.group.visible = false;
      rise.constant = topCut;
      parts.top = buildTop(beat.pass, seed);
      root.add(parts.top.holder);
      if (beat.pass) {
        parts.crane = buildCrane(seed);
        root.add(parts.crane.group);
      }
      const start = beat.check ? p : 0;
      timed(ms, (share, now) => {
        const sketchLeft = 1 - span(share, 0, 0.7);
        if (parts.frame) parts.frame.alpha(0.4 * sketchLeft);
        if (parts.detail) parts.detail.alpha((walled ? 0.25 : 1) * sketchLeft);
        if (parts.cloth) fade(parts.cloth, 1 - span(share, 0, 0.6));
        if (parts.crane) {
          parts.crane.play(share, now, p);
          const { gilt, glints } = parts.top;
          gilt.userData.material.emissiveIntensity = GILT_GLOW[0] + (GILT_GLOW[1] - GILT_GLOW[0]) * (0.5 + 0.5 * Math.sin((now / 1000) * SHEEN_HZ * Math.PI * 2));
          glints.tick(now, share > p ? 1 : 0);
          return;
        }
        if (share < start) return;
        parts.top.holder.visible = true;
        const drop = span(share, start, 1);
        parts.top.place(0, 0, SETTLE_LIFT_MM * (1 - backOut(drop)));
      });
    } else if (phase === 'features') {
      settleActs();
      const { top, crane } = parts;
      if (top) {
        top.place(0, 0, 0);
        if (top.mesh) top.mesh.visible = false;
      }
      rise.constant = 1e5;
      for (const part of ['frame', 'detail', 'cloth']) if (parts[part]) (parts[part].group || parts[part]).visible = false;
      parts.features = buildFeatures();
      root.add(parts.features.group);
      const { pops } = parts.features;
      let set = false;
      timed(ms, (share, now) => {
        if (!set) setPour(FEATURE_POUR[0] + (FEATURE_POUR[1] - FEATURE_POUR[0]) * share);
        pops.forEach((mesh, index) => {
          const from = (index / Math.max(1, pops.length)) * POP_SPREAD;
          const grow = span(share, from, from + POP_MS_SHARE);
          mesh.visible = grow > 0;
          mesh.scale.setScalar(Math.max(0.001, backOut(grow)));
        });
        if (crane) crane.leave(share);
        if (top && top.gilt) {
          fade(top.gilt, 1 - span(share, 0, 0.7));
          top.glints.tick(now, 1 - share);
        }
        // The real piece takes over once every feature is on
        if (share >= 1 && !set) {
          set = true;
          setPour(null);
          parts.features.group.visible = false;
          if (top) top.holder.visible = false;
        }
      });
    } else if (phase === 'unveil') {
      settleActs();
      if (parts.crane) parts.crane.group.visible = false;
      parts.unveil = buildUnveil();
      root.add(parts.unveil.group);
      timed(ms, parts.unveil.play);
    } else if (phase === 'drawer' && parts.unveil) {
      settleActs();
      const { unveil } = parts;
      timed(ms, (share, now) => unveil.dim(share, now));
    }
  }

  // Every prop gone and the piece whole
  function clear() {
    acts.length = 0;
    for (const name of Object.keys(parts)) delete parts[name];
    root.clear();
    rise.constant = 1e5;
  }

  return {
    // Shape of the piece now on the plinth: outline, edges, walls, feature groups
    begin(variant) {
      clear();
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
      if (arrays) for (let at = 2; at < arrays.positions.length; at += 3) crown = Math.max(crown, arrays.positions[at]);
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
