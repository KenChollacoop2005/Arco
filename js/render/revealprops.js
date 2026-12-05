import * as THREE from '../../vendor/three/three.module.min.js';
import { RARITY_COLOURS } from '../config.js';
import { footprintOutline } from '../core/grid.js';
import { makeRng } from '../core/rng.js';
import { sketchStrokes } from './sketch.js';
import { SHOWROOM_RADIUS_MM } from './showroom.js';

const STAKE_MM = [0.9, 7]; // survey stake width and height
const STAKE_OUT_MM = 1.6; // stakes sit this far outside each corner
const STRING_Z_MM = 4.2; // string line height
const DIM_OFFSET_MM = 9; // dimension line distance from the footprint
const DIM_TICK_MM = 2.2; // dimension tick half length
const DIM_PAST_MM = 2; // extension line past the dimension line
const PENCIL = 'vec3(0.93, 0.92, 0.88)'; // pencil on the dark stage
const STRING_COLOUR = 0xe9e3d3; // string line colour
const STAKE_COLOUR = 0xa8875a; // timber stake colour
const DIM_COLOUR = 0x7f9cf0; // drafting blue on dark
const TRUCK_COLOUR = 0xdcd6c8; // truck body
const TRUCK_BED_COLOUR = 0x8f8a80; // tipper bed
const WHEEL_COLOUR = 0x26262a; // tyres
const CRANE_COLOUR = 0xe0b23a; // tower crane yellow
const GILT_COLOUR = 0xf0c24f; // gilded beam
const GILT_METAL = 0.25; // beam sheen without an environment map
const GILT_GLOW = 0.4; // beam self glow so it reads gold
const CLOTH_COLOUR = 0x8e2f22; // unveiling cloth
const SCAFFOLD_COLOUR = 0xb9b4a8; // scaffold tubes
const SPARK_COLOUR = 0xffc65a; // hammer sparks
const HAT_COLOUR = 0xf2b134; // worker hard hat
const WORKER_COLOUR = 0x41505e; // worker overalls
const SKIN_COLOUR = 0xd9b08c; // worker face
const TRUCK_MM = { cab: [8, 9, 8], bed: [15, 9, 2.4], wheel: 2.3, side: 3 }; // truck parts
const TIP_DEG = 42; // bed tip angle
const PALLET_MM = [8, 8, 3.5]; // material pallet
const SHIMMER_HZ = 2.2; // pallet shimmer rate
const SHIMMER_GLOW = [0.35, 1.1]; // pallet glow range
const CRANE_MM = { mast: 3.2, above: 30, jibBack: 14, weight: [6, 5, 4], jibSize: 2.4 }; // crane sizes
const CRANE_SWING = 2.4; // jib start angle away from the build, radians
const CRANE_RING = 0.86; // crane foot, share of the plinth radius
const SPOT_RING = 0.7; // spotlight feet, share of the plinth radius
const BEAM_MM = [3, 3]; // beam depth and height
const BEAM_HANG_MM = 18; // beam height above the top while swinging
const WORKERS = 3; // workers on the beam
const WORKER_MM = { body: 0.9, tall: 3.2, head: 0.75 }; // worker sizes
const HAMMER_HZ = 3.1; // hammer strokes a second
const SPARKS = 7; // sparks per worker
const SPARK_PX = 4; // spark size on screen
const SCAFFOLD_GAP_MM = 7; // scaffold distance from the piece, outside the cloth
const SCAFFOLD_STEP_MM = 12.5; // tube spacing
const CLOTH_MARGIN_MM = 4; // cloth past the piece
const CLOTH_FOLDS = 9; // folds round the cloth
const CLOTH_FOLD_MM = 2.2; // fold depth
const SPOT_HIGH_MM = 55; // spotlight height above the top
const SPOT_RADIUS_MM = 12; // spotlight pool size
const SPOT_OPACITY = 0.16; // spotlight beam strength
const SPOT_SWEEP = 0.5; // spotlight sweep, radians
const ENTER_MM = 34; // trucks and cranes start this far off the plinth

const clamp = (value) => Math.min(1, Math.max(0, value));
const span = (share, from, to) => clamp((share - from) / (to - from));
const ease = (share) => share * share * (3 - 2 * share);

const SKETCH_VERTEX = `
attribute vec2 aLine;
varying vec2 vLine;
void main() {
  vLine = aLine;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const SKETCH_FRAGMENT = `
uniform float uDraw;
uniform float uAlpha;
varying vec2 vLine;
void main() {
  if (vLine.x > uDraw) discard;
  gl_FragColor = vec4(${PENCIL}, vLine.y * uAlpha);
}
`;

// Stage props of the Permit Delivery reveal in the showroom scene; every act is timed by the caller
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
  let clock = 0;
  let last = 0;
  let frame = { offset: [0, 0], height: 0 };
  let outline = [];
  let size = [0, 0];
  let sketch = null;

  const solid = (colour, extra = {}) => keep(new THREE.MeshStandardMaterial({ color: colour, roughness: 0.8, transparent: true, ...extra }));
  const box = (dims, material) => new THREE.Mesh(keep(new THREE.BoxGeometry(...dims)), material);
  // Opacity of every material under a group
  function fade(group, alpha) {
    group.visible = alpha > 0.001;
    group.traverse((child) => {
      if (!child.material || child.isPoints) return;
      const base = child.material.userData.opacity ?? 1;
      child.material.opacity = base * alpha;
    });
  }
  // Line pairs that draw in along their order
  function drawnLines(pairs, colour) {
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pairs.flat(2), 3));
    const lines = new THREE.LineSegments(geometry, keep(new THREE.LineBasicMaterial({ color: colour, transparent: true })));
    lines.userData.draw = (share) => geometry.setDrawRange(0, Math.round(pairs.length * clamp(share)) * 2);
    lines.userData.draw(0);
    return lines;
  }
  const at = (x, y, z = 0) => [x + frame.offset[0], y + frame.offset[1], z];

  // Survey: stakes at the corners, string between them, dimension lines on two sides
  function buildSurvey() {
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
    const strings = drawnLines(stakes.map((point, index) => [at(...point, STRING_Z_MM), at(...stakes[(index + 1) % stakes.length], STRING_Z_MM)]), STRING_COLOUR);
    const below = -DIM_OFFSET_MM;
    const right = size[0] + DIM_OFFSET_MM;
    const lift = 0.3;
    const tick = (x, y) => [at(x - DIM_TICK_MM, y - DIM_TICK_MM, lift), at(x + DIM_TICK_MM, y + DIM_TICK_MM, lift)];
    const dims = drawnLines([
      [at(0, 0, lift), at(0, below - DIM_PAST_MM, lift)], [at(size[0], 0, lift), at(size[0], below - DIM_PAST_MM, lift)],
      [at(0, below, lift), at(size[0], below, lift)], tick(0, below), tick(size[0], below),
      [at(size[0], 0, lift), at(right + DIM_PAST_MM, 0, lift)], [at(size[0], size[1], lift), at(right + DIM_PAST_MM, size[1], lift)],
      [at(right, 0, lift), at(right, size[1], lift)], tick(right, 0), tick(right, size[1]),
    ], DIM_COLOUR);
    group.add(strings, dims);
    return {
      group,
      play(share) {
        posts.forEach((post, index) => { post.scale.z = Math.max(0.001, ease(span(share, index * 0.07, index * 0.07 + 0.16))); });
        strings.userData.draw(span(share, 0.32, 0.62));
        dims.userData.draw(span(share, 0.55, 0.95));
      },
    };
  }

  // Pencil frame: the same strokes as the Sandbox build sketch
  function buildSketch(seed) {
    const positions = [];
    const meta = [];
    sketchStrokes(outline, frame.height, makeRng(seed * 7919 + 17), (x, y, z) => at(x, y, z), (from, to, slot, nextSlot, weight) => {
      positions.push(...from, ...to);
      meta.push(slot, weight, nextSlot, weight);
    });
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aLine', new THREE.Float32BufferAttribute(meta, 2));
    const material = keep(new THREE.ShaderMaterial({ uniforms: { uDraw: { value: 0 }, uAlpha: { value: 1 } }, vertexShader: SKETCH_VERTEX, fragmentShader: SKETCH_FRAGMENT, transparent: true, depthWrite: false }));
    const lines = new THREE.LineSegments(geometry, material);
    lines.renderOrder = 2;
    return { group: lines, play: (share) => { material.uniforms.uDraw.value = share; }, alpha: (value) => { material.uniforms.uAlpha.value = value; } };
  }

  // Delivery: a tipper backs onto the plinth, tips a shimmering pallet at the build and drives off
  function buildDelivery() {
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
    const glow = new THREE.Color(RARITY_COLOURS.rare);
    const palletMaterial = solid(0x9fc0ff, { emissive: glow, emissiveIntensity: SHIMMER_GLOW[0], metalness: 0.4, roughness: 0.3 });
    const pallet = box(PALLET_MM, palletMaterial);
    pallet.geometry.translate(0, 0, PALLET_MM[2] / 2);
    const stop = size[0] / 2 + 5;
    const restX = size[0] / 2 + PALLET_MM[0] / 2 + 1;
    const startX = SHOWROOM_RADIUS_MM + ENTER_MM;
    group.add(truck, pallet);
    return {
      group,
      pallet,
      play(share, now) {
        const enter = ease(span(share, 0, 0.3));
        const leave = span(share, 0.72, 1);
        truck.position.x = startX + (stop - startX) * enter + (startX - stop) * leave * leave;
        bed.rotation.y = -THREE.MathUtils.degToRad(TIP_DEG) * (ease(span(share, 0.32, 0.5)) - ease(span(share, 0.6, 0.7)));
        fade(truck, span(share, 0, 0.1) * (1 - span(share, 0.9, 1)));
        // The pallet rides the bed, then slides off onto the plinth
        const slide = ease(span(share, 0.42, 0.6));
        const onBed = (TRUCK_MM.wheel + TRUCK_MM.bed[2]) * (1 - slide);
        pallet.position.set(truck.position.x + (TRUCK_MM.bed[0] / 2) * (1 - slide) + (restX - truck.position.x) * slide, 0, onBed);
        if (share >= 0.6) pallet.position.set(restX, 0, 0);
        pallet.rotation.y = bed.rotation.y * (1 - slide);
        palletMaterial.emissiveIntensity = SHIMMER_GLOW[0] + (SHIMMER_GLOW[1] - SHIMMER_GLOW[0]) * (0.5 + 0.5 * Math.sin((now / 1000) * SHIMMER_HZ * Math.PI * 2));
        fade(pallet, span(share, 0, 0.1));
      },
      leave(share, now) {
        palletMaterial.emissiveIntensity = SHIMMER_GLOW[1] * (1 - share) + 0.2 * Math.sin(now / 200);
        pallet.scale.setScalar(Math.max(0.001, 1 - ease(span(share, 0, 0.6))));
        pallet.position.x = restX - (restX - size[0] / 4) * ease(span(share, 0, 0.6));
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
    const sparks = new THREE.Points(sparkGeometry, sparkMaterial);
    figure.add(sparks);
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

  // Crane: swings a gilded beam over the build and lowers it; workers hammer with sparks
  function buildCrane(seed) {
    const rng = makeRng(seed * 31 + 7);
    const group = new THREE.Group();
    const top = frame.height;
    const corner = rng.next() * Math.PI * 2;
    const base = [Math.cos(corner) * SHOWROOM_RADIUS_MM * CRANE_RING, Math.sin(corner) * SHOWROOM_RADIUS_MM * CRANE_RING];
    const mastTall = top + CRANE_MM.above;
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
    const beamMaterial = solid(GILT_COLOUR, { metalness: GILT_METAL, roughness: 0.35, emissive: new THREE.Color(GILT_COLOUR), emissiveIntensity: GILT_GLOW });
    const beamLong = Math.max(size[0], size[1]) * 0.9;
    const beam = box([beamLong, ...BEAM_MM], beamMaterial);
    beam.geometry.translate(0, 0, BEAM_MM[1] / 2);
    const crew = Array.from({ length: WORKERS }, () => worker(rng));
    const workers = new THREE.Group();
    crew.forEach((one, index) => {
      one.figure.position.set(((index - (WORKERS - 1) / 2) * beamLong) / WORKERS, (index % 2 ? 1 : -1) * (BEAM_MM[0] / 2 + WORKER_MM.body + 0.4), top);
      one.figure.rotation.z = index % 2 ? Math.PI : 0;
      workers.add(one.figure);
    });
    workers.rotation.z = toward;
    group.add(tower, beam, workers);
    fade(workers, 0);
    const swing = (amount) => { jib.rotation.z = toward + CRANE_SWING * amount; };
    // Hook point in plinth space for a beam height
    function hang(z) {
      const point = new THREE.Vector3(reach, 0, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), jib.rotation.z);
      beam.position.set(base[0] + point.x, base[1] + point.y, z);
      beam.rotation.z = jib.rotation.z;
      const cableEnd = cableGeometry.getAttribute('position');
      cableEnd.setZ(1, z + BEAM_MM[1] - mastTall);
      cableEnd.needsUpdate = true;
    }
    return {
      group,
      play(share, now) {
        tower.scale.z = Math.max(0.001, ease(span(share, 0, 0.14)));
        fade(tower, span(share, 0, 0.1));
        swing(1 - ease(span(share, 0.12, 0.42)));
        const lower = ease(span(share, 0.42, 0.66));
        hang(top + BEAM_HANG_MM * (1 - lower));
        // The hook lets go and rises once the beam sits
        if (share > 0.72) {
          const cableEnd = cableGeometry.getAttribute('position');
          cableEnd.setZ(1, top + BEAM_MM[1] - mastTall + (mastTall - top) * ease(span(share, 0.72, 0.9)) * 0.7);
          cableEnd.needsUpdate = true;
        }
        fade(beam, span(share, 0.1, 0.2));
        fade(workers, span(share, 0.6, 0.7));
        if (share > 0.62) for (const one of crew) one.strike(now);
      },
      leave(share) {
        for (const one of crew) one.quiet();
        fade(workers, 1 - span(share, 0, 0.3));
        for (const one of crew) one.figure.position.z = frame.height + span(share, 0, 0.3) * 4;
        fade(beam, 1 - span(share, 0.1, 0.5));
        swing(ease(span(share, 0, 0.45)));
        tower.scale.z = Math.max(0.001, 1 - ease(span(share, 0.35, 0.85)));
        fade(tower, 1 - span(share, 0.6, 0.9));
      },
    };
  }

  // Unveiling: scaffold rises, cloth drapes, spotlights sweep, the cloth whips away
  function buildUnveil() {
    const group = new THREE.Group();
    const top = frame.height;
    const low = [-SCAFFOLD_GAP_MM, -SCAFFOLD_GAP_MM];
    const high = [size[0] + SCAFFOLD_GAP_MM, size[1] + SCAFFOLD_GAP_MM];
    const pairs = [];
    const posts = [];
    for (const [axis, from, to, fixed] of [[0, low[0], high[0], low[1]], [0, low[0], high[0], high[1]], [1, low[1], high[1], low[0]], [1, low[1], high[1], high[0]]]) {
      const steps = Math.max(1, Math.round((to - from) / SCAFFOLD_STEP_MM));
      for (let step = 0; step <= steps; step++) {
        const along = from + ((to - from) * step) / steps;
        posts.push(axis === 0 ? [along, fixed] : [fixed, along]);
      }
      for (let z = SCAFFOLD_STEP_MM / 2; z <= top + 2; z += SCAFFOLD_STEP_MM / 2) pairs.push(axis === 0 ? [at(from, fixed, z), at(to, fixed, z)] : [at(fixed, from, z), at(fixed, to, z)]);
    }
    for (const [x, y] of posts) pairs.unshift([at(x, y, 0), at(x, y, top + 3)]);
    const scaffold = drawnLines(pairs, SCAFFOLD_COLOUR);
    scaffold.userData.draw(1);
    const tubes = new THREE.Group();
    tubes.add(scaffold);
    // Cloth: a box with soft folds, hung from the top
    const clothGeometry = keep(new THREE.BoxGeometry(size[0] + CLOTH_MARGIN_MM * 2, size[1] + CLOTH_MARGIN_MM * 2, top + 4, 24, 24, 16));
    const spots = clothGeometry.getAttribute('position');
    for (let index = 0; index < spots.count; index++) {
      const [x, y, z] = [spots.getX(index), spots.getY(index), spots.getZ(index)];
      const angle = Math.atan2(y, x);
      const hang = 0.5 - z / (top + 4);
      spots.setX(index, x + Math.cos(angle) * Math.sin(angle * CLOTH_FOLDS) * CLOTH_FOLD_MM * hang);
      spots.setY(index, y + Math.sin(angle) * Math.sin(angle * CLOTH_FOLDS) * CLOTH_FOLD_MM * hang);
    }
    clothGeometry.translate(0, 0, -(top + 4) / 2);
    clothGeometry.computeVertexNormals();
    const cloth = new THREE.Mesh(clothGeometry, solid(CLOTH_COLOUR, { roughness: 1, side: THREE.DoubleSide, flatShading: false }));
    const drape = new THREE.Group();
    drape.position.set(...at(size[0] / 2, size[1] / 2, top + 4));
    drape.add(cloth);
    // Spotlights: two soft beams from above the plinth edge that sweep across the piece
    const beams = [-1, 1].map((side) => {
      const source = new THREE.Vector3(side * SHOWROOM_RADIUS_MM * SPOT_RING, -SHOWROOM_RADIUS_MM * SPOT_RING * 0.6, top + SPOT_HIGH_MM);
      const tall = source.length();
      const material = keep(new THREE.MeshBasicMaterial({ color: 0xfff4d8, transparent: true, opacity: SPOT_OPACITY, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      material.userData.opacity = SPOT_OPACITY;
      const geometry = keep(new THREE.ConeGeometry(SPOT_RADIUS_MM, tall, 28, 1, true));
      geometry.rotateX(-Math.PI / 2);
      geometry.translate(0, 0, tall / 2);
      const holder = new THREE.Group();
      holder.add(new THREE.Mesh(geometry, material));
      holder.position.copy(source);
      return { holder, side };
    });
    for (const beam of beams) group.add(beam.holder);
    group.add(tubes, drape);
    // Beam aimed at a point that sweeps over the piece
    const aim = (beam, now) => {
      const sweep = (now / 1000) * SPOT_SWEEP * 2 * beam.side + beam.side;
      beam.holder.lookAt(Math.sin(sweep) * size[0] * 0.6, Math.cos(sweep * 1.3) * size[1] * 0.5, top * 0.4);
    };
    return {
      group,
      play(share, now) {
        tubes.scale.z = Math.max(0.001, ease(span(share, 0, 0.2)));
        fade(tubes, span(share, 0, 0.08));
        drape.scale.z = Math.max(0.001, ease(span(share, 0.2, 0.4)));
        fade(drape, span(share, 0.2, 0.26));
        const whip = ease(span(share, 0.8, 0.95));
        drape.position.set(...at(size[0] / 2 + whip * 40, size[1] / 2 - whip * 12, top + 4 + whip * 34));
        drape.rotation.set(whip * 1.1, -whip * 0.8, whip * 0.6);
        if (whip > 0) fade(drape, 1 - span(share, 0.86, 0.95));
        for (const beam of beams) {
          aim(beam, now);
          fade(beam.holder, span(share, 0.3, 0.42));
        }
      },
      leave(share, now) {
        tubes.scale.z = Math.max(0.001, 1 - ease(span(share, 0.15, 0.7)));
        fade(tubes, 1 - span(share, 0.5, 0.75));
        for (const beam of beams) {
          aim(beam, now);
          fade(beam.holder, 1 - span(share, 0, 0.35));
        }
      },
    };
  }

  const builders = { survey: buildSurvey, delivery: buildDelivery, crane: buildCrane, unveil: buildUnveil };
  const parts = new Map();

  function tick(now) {
    clock += last ? (now - last) * rate() : 0;
    last = now;
    for (const act of acts) {
      const share = clamp((clock - act.start) / Math.max(1, act.ms));
      act.run(share, clock);
    }
  }
  const stopFrames = showroom.onFrame(tick);

  // Starts a timed act: survey, sketch, delivery, crane, unveil, or fill (the props leave)
  function play(phase, ms, seed = 1) {
    if (phase === 'sketch') {
      sketch = buildSketch(seed);
      root.add(sketch.group);
      acts.push({ start: clock, ms, run: sketch.play });
      return;
    }
    if (phase === 'fill') {
      // Each prop ends its own act, then leaves
      for (const act of acts) if (act.part) act.run(1, clock);
      const kept = acts.filter((act) => !act.part);
      acts.length = 0;
      acts.push(...kept);
      for (const part of parts.values()) if (part.leave) acts.push({ start: clock, ms, run: part.leave });
      const survey = parts.get('survey');
      acts.push({ start: clock, ms, run(share) {
        showroom.setPour(share);
        if (sketch) sketch.alpha(1 - span(share, 0.35, 0.95));
        if (survey) fade(survey.group, 1 - span(share, 0, 0.5));
      } });
      return;
    }
    if (!builders[phase]) return;
    const part = builders[phase](seed);
    parts.set(phase, part);
    root.add(part.group);
    acts.push({ start: clock, ms, run: part.play, part: true });
  }

  return {
    // Frame of the piece now on the plinth, from its footprint
    begin(variant) {
      frame = showroom.pieceFrame();
      outline = footprintOutline(variant.fp);
      size = [Math.max(...outline.map((point) => point[0])), Math.max(...outline.map((point) => point[1]))];
    },
    play,
    // Every prop gone, as at the end
    clear() {
      acts.length = 0;
      parts.clear();
      sketch = null;
      root.clear();
    },
    dispose() {
      stopFrames();
      showroom.scene.remove(root);
      for (const thing of owned) thing.dispose();
      owned.length = 0;
    },
  };
}
