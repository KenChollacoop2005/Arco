import * as THREE from '../../vendor/three/three.module.min.js';
import { sectionPlanes } from './materials.js';
import { withCaution } from './caution.js';
import { pathTube } from './tubes.js';
import { PORT_STEM_MM } from '../config.js';
import { segmentSketch, pairsOf } from '../core/linesketch.js';

const LIFT_MM = 0.35; // glyphs sit this far off their wall
const MAX_MARKS = 600; // ports drawn at once
const MARK_ORDER = 3; // drawn after modules
const POWER_COLOR = 0xf2c230; // power plate
const BOLT_COLOR = 0x2b2a27; // bolt on the power plate
const WATER_COLOR = 0x2f7fc4; // water spout and ring
const SIGN_COLOR = 0xffffff; // plus and minus on water ports
const LINE_COLOR = 0x8a7f72; // plain line hooks
const PLATE_MM = 1.7; // power plate radius
const SUN_MM = [1.15, 1.45, 2.05]; // source disc radius, rays from and to
const SUN_RAYS = 8; // rays round a power source
const SUN_RAY_WIDE = 0.38; // source ray width
const RELAY_MM = 2; // relay diamond half diagonal
const DROP_MM = 1.3; // water source drop radius
const DROP_TIP = 1.8; // drop tip height, share of its radius
const DROP_SHOULDER = 0.9; // drop side bulge, share of its radius
const DROP_SHOULDER_HEIGHT = 0.45; // drop side control height, share of the tip
const OUTLET_MM = 1.6; // water out disc radius
const INLET_MM = [0.85, 1.7]; // water in ring inner and outer radius
const SIGN_MM = [1.3, 0.32]; // plus and minus bar length and width
const HOOK_MM = 0.9; // plain line hook radius
const SHAPE_SEGMENTS = 12; // curve steps per glyph shape
const HINT_RAYS = 4; // ticks round a source hint
const HINT_RAY_MM = 0.3; // source tick length past the ring
const HINT_DIAMOND_MM = 1.3; // relay hint half diagonal
const HINT_DROP_MM = 0.85; // water source hint drop radius
const HINT_SIGN_MM = [0.9, 0.2]; // plus and minus inside a hint ring
const SCALES = { shown: 1.15, lit: 1.45, start: 1.6, hover: 1.8 }; // glyph size per state
const STEM_MM = PORT_STEM_MM; // port stem radius
const STEM_SIDES = 16; // facets round a port stem
const STEM_COLOR = 0x9a9893; // matte grey stem
const STEM_ROUGHNESS = 0.95; // stem stays matte
const RING_MM = [0.95, 1.25]; // faint type ring on the stem end, inner and outer radius
const RING_LIFT_MM = 0.02; // ring sits this far off the stem end
const RING_MUTE = 0.55; // ring colour pulled this far toward the stem grey
const DIM_TINT = 0.55; // shown but not in play
const GHOST_MM = 1.1; // ghost pivot radius
const PREVIEW_MM = 0.5; // preview segment radius
const PLACED_MM = 0.6; // placed segment radius in the overlay
const PREVIEW_OPACITY = 0.55; // preview and ghost see-through
const OK_COLOR = 0x2f9e5a; // valid preview
const BAD_COLOR = 0xc0392b; // refused preview
const DEEP_BAD_COLOR = 0x7a0f0a; // refused click pulse
const SKETCH_COLOR = 0x3a3833; // pencil stroke of a fresh segment
const SELECTED_COLOR = 0xd3302a; // glow round the selected line
const SELECTED_MM = 2.4; // selected glow radius
const SELECTED_OPACITY = 0.38; // selected glow see-through
const TILT_COLORS = { up: 0xd08a2a, down: 0x4f86b0, side: 0x8b9296 }; // pipe segment cost tint; climbs also striped
const PLAIN_PIPE_COLOR = 0x8b9296; // every pipe segment with plain lines on
const WIRE_DRAW_COLOR = 0x2b2a27; // placed wire segments
const LINE_DRAW_COLOR = 0x5d554b; // placed plain line segments
const BUILD_PACE = 1.5; // build animation slowed by this factor
const SKETCH_MS = 140 * BUILD_PACE; // rough lines and rings drawn in
const DOODLE_MS = 110 * BUILD_PACE; // quick doodle over them
const FILL_MS = 150 * BUILD_PACE; // material fills in and sets
const BUILD_MS = SKETCH_MS + DOODLE_MS + FILL_MS; // whole build of one segment
const SKETCH_OPACITY = 0.85; // pencil marks before they fade
const FILL_FROM = 0.6; // fill opacity as it starts
const FILL_STEPS = 5; // tube rebuilds during the fill
const SHAKE_MS = 320; // refused click shake
const SHAKE_MM = 0.9; // shake sideways reach
const SHAKE_WAVES = 4; // shake swings
const TUBE_SIDES = 8; // facets on overlay tubes

// Glyph colour per port type, for the inspector dots
export const PORT_COLORS = { power: POWER_COLOR, 'water-out': WATER_COLOR, 'water-in': WATER_COLOR, line: LINE_COLOR };
// Colour family per skin
const SKIN_COLORS = { 'power-source': POWER_COLOR, 'power-relay': POWER_COLOR, power: POWER_COLOR, 'water-source': WATER_COLOR, 'water-out': WATER_COLOR, 'water-in': WATER_COLOR, line: LINE_COLOR };

// Flat shapes in a frame where +z leaves the wall and +y is up
function boltShape() {
  const shape = new THREE.Shape();
  const points = [[0.25, 1.1], [-0.55, -0.05], [0.0, -0.05], [-0.25, -1.1], [0.55, 0.15], [0.0, 0.15]];
  shape.moveTo(...points[0]);
  for (const point of points.slice(1)) shape.lineTo(...point);
  shape.closePath();
  return shape;
}

const discShape = (radius) => new THREE.Shape().absarc(0, 0, radius, 0, Math.PI * 2, false);

function polygonShape(points) {
  const shape = new THREE.Shape();
  shape.moveTo(...points[0]);
  for (const point of points.slice(1)) shape.lineTo(...point);
  shape.closePath();
  return shape;
}

const diamondShape = (radius) => polygonShape([[0, radius], [radius, 0], [0, -radius], [-radius, 0]]);
const barShape = (wide, tall) => polygonShape([[-wide / 2, -tall / 2], [wide / 2, -tall / 2], [wide / 2, tall / 2], [-wide / 2, tall / 2]]);

// Water drop: point up, round below, centred on its box
function dropShape(radius) {
  const tip = radius * DROP_TIP;
  const shift = (tip - radius) / 2;
  const shape = new THREE.Shape();
  shape.moveTo(0, tip - shift);
  shape.quadraticCurveTo(radius * DROP_SHOULDER, tip * DROP_SHOULDER_HEIGHT - shift, radius, -shift);
  shape.absarc(0, -shift, radius, 0, Math.PI, true);
  shape.quadraticCurveTo(-radius * DROP_SHOULDER, tip * DROP_SHOULDER_HEIGHT - shift, 0, tip - shift);
  return shape;
}

// Outline: a shape with a smaller copy of itself as its hole
function outlineShape(make, outer, inner) {
  const shape = make(outer);
  shape.holes.push(make(inner));
  return shape;
}

// Short rays round a centre, from one radius to another
const turned = (points, turn) => points.map(([x, y]) => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]);
const raysAround = (count, from, to, wide) => Array.from({ length: count }, (unused, index) => polygonShape(turned([[-wide / 2, from], [wide / 2, from], [wide / 2, to], [-wide / 2, to]], (index / count) * Math.PI * 2)));

const flat = (shapes, z = 0) => new THREE.ShapeGeometry(shapes, SHAPE_SEGMENTS).translate(0, 0, z);
const plusShapes = (long, thin) => [barShape(long, thin), barShape(thin, long)];

// Full skins, shown on hover, with Show lines and while drawing
// Shapes of each full skin: flat shapes, colour and lift, shared by the 3D glyphs and the 2D icons
function skinShapes() {
  return {
    'power-source': [{ shapes: [discShape(SUN_MM[0]), ...raysAround(SUN_RAYS, SUN_MM[1], SUN_MM[2], SUN_RAY_WIDE)], color: POWER_COLOR }],
    'power-relay': [
      { shapes: diamondShape(RELAY_MM), color: POWER_COLOR },
      { shapes: boltShape(), color: BOLT_COLOR, z: 0.05 },
    ],
    power: [
      { shapes: discShape(PLATE_MM), color: POWER_COLOR },
      { shapes: boltShape(), color: BOLT_COLOR, z: 0.05 },
    ],
    'water-source': [{ shapes: dropShape(DROP_MM), color: WATER_COLOR }],
    'water-out': [
      { shapes: discShape(OUTLET_MM), color: WATER_COLOR },
      { shapes: plusShapes(SIGN_MM[0], SIGN_MM[1]), color: SIGN_COLOR, z: 0.05 },
    ],
    'water-in': [
      { shapes: outlineShape(discShape, INLET_MM[1], INLET_MM[0]), color: WATER_COLOR },
      { shapes: barShape(SIGN_MM[0], SIGN_MM[1]), color: WATER_COLOR, z: 0.03 },
    ],
    line: [{ shapes: discShape(HOOK_MM), color: LINE_COLOR }],
  };
}
const glyphParts = () => Object.fromEntries(Object.entries(skinShapes()).map(([skin, parts]) => [skin, parts.map((part) => ({ geometry: flat(part.shapes, part.z || 0), color: part.color }))]));

// A skin as 2D paths for an SVG icon: y flipped for the screen, holes by even-odd fill
export function skinIconPaths(skin) {
  const toPath = (points) => `M${points.map((point) => `${point.x.toFixed(2)},${(-point.y).toFixed(2)}`).join(' L')} Z`;
  return (skinShapes()[skin] || []).map((part) => ({
    color: `#${part.color.toString(16).padStart(6, '0')}`,
    d: [part.shapes].flat().map((shape) => {
      const { shape: outer, holes } = shape.extractPoints(SHAPE_SEGMENTS);
      return [outer, ...holes].map(toPath).join(' ');
    }).join(' '),
  }));
}

// Idle hints on the stem end: the skin's outline, small and muted
function hintParts() {
  const [inner, outer] = RING_MM;
  const ring = () => outlineShape(discShape, outer, inner);
  return {
    'power-source': [ring(), ...raysAround(HINT_RAYS, outer, outer + HINT_RAY_MM, outer - inner)],
    'power-relay': [outlineShape(diamondShape, HINT_DIAMOND_MM, HINT_DIAMOND_MM - (outer - inner) * Math.SQRT2)],
    power: [ring()],
    'water-source': [outlineShape(dropShape, HINT_DROP_MM, HINT_DROP_MM - (outer - inner))],
    'water-out': [ring(), ...plusShapes(HINT_SIGN_MM[0], HINT_SIGN_MM[1])],
    'water-in': [ring(), barShape(HINT_SIGN_MM[0], HINT_SIGN_MM[1])],
    line: [ring()],
  };
}

// One port as the game draws it: stem, then its full skin; +z leaves the wall
export function portModel(skin, stemMm) {
  const group = new THREE.Group();
  const geometries = [];
  const materials = [];
  const stemGeometry = new THREE.CylinderGeometry(STEM_MM, STEM_MM, stemMm, STEM_SIDES).rotateX(Math.PI / 2).translate(0, 0, stemMm / 2);
  const stemMaterial = new THREE.MeshStandardMaterial({ color: STEM_COLOR, roughness: STEM_ROUGHNESS, metalness: 0 });
  group.add(new THREE.Mesh(stemGeometry, stemMaterial));
  geometries.push(stemGeometry);
  materials.push(stemMaterial);
  for (const part of glyphParts()[skin]) {
    const material = new THREE.MeshBasicMaterial({ color: part.color, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(part.geometry, material);
    mesh.position.z = stemMm + LIFT_MM;
    mesh.scale.setScalar(SCALES.shown);
    group.add(mesh);
    geometries.push(part.geometry);
    materials.push(material);
  }
  group.userData.dispose = () => {
    for (const item of [...geometries, ...materials]) item.dispose();
  };
  return group;
}

// Port glyphs, depth tested like strings, plus the line drawing overlay
// still() true skips the segment build (reduced motion, Skip animation)
export function createPortMarks(view, still = () => false) {
  const group = new THREE.Group();
  view.scene.add(group);
  const parts = glyphParts();
  const meshes = {};
  for (const [type, list] of Object.entries(parts)) {
    meshes[type] = list.map((part) => {
      const material = new THREE.MeshBasicMaterial({ color: part.color, side: THREE.DoubleSide, clippingPlanes: sectionPlanes });
      const mesh = new THREE.InstancedMesh(part.geometry, material, MAX_MARKS);
      mesh.count = 0;
      mesh.renderOrder = MARK_ORDER;
      mesh.frustumCulled = false;
      group.add(mesh);
      return mesh;
    });
  }
  // Stems and their faint skin hints, always shown
  const stemGeometry = new THREE.CylinderGeometry(1, 1, 1, STEM_SIDES, 1, false).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const stems = new THREE.InstancedMesh(stemGeometry, new THREE.MeshStandardMaterial({ color: STEM_COLOR, roughness: STEM_ROUGHNESS, metalness: 0, clippingPlanes: sectionPlanes }), MAX_MARKS);
  const hints = {};
  for (const [skin, shapes] of Object.entries(hintParts())) {
    const color = new THREE.Color(SKIN_COLORS[skin]).lerp(new THREE.Color(STEM_COLOR), RING_MUTE);
    hints[skin] = new THREE.InstancedMesh(flat(shapes), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, clippingPlanes: sectionPlanes }), MAX_MARKS);
  }
  for (const mesh of [stems, ...Object.values(hints)]) {
    mesh.count = 0;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  const matrix = new THREE.Matrix4();
  const basis = new THREE.Matrix4();
  const out = new THREE.Vector3();
  const up = new THREE.Vector3();
  const across = new THREE.Vector3();
  const spot = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const tint = new THREE.Color();

  // Overlay: placed segments, preview, ghost pivot, selected line
  const overlay = new THREE.Group();
  overlay.renderOrder = MARK_ORDER;
  group.add(overlay);
  const tubeMaterial = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, clippingPlanes: sectionPlanes });
  const previewPlain = tubeMaterial(OK_COLOR, PREVIEW_OPACITY);
  const previewClimb = withCaution(tubeMaterial(OK_COLOR, PREVIEW_OPACITY));
  const preview = new THREE.Mesh(new THREE.BufferGeometry(), previewPlain);
  const climbs = (segment) => segment.type === 'water' && segment.tilt === 'up';
  const ghost = new THREE.Mesh(new THREE.SphereGeometry(GHOST_MM, 16, 12), tubeMaterial(OK_COLOR, PREVIEW_OPACITY));
  const selected = new THREE.Mesh(new THREE.BufferGeometry(), tubeMaterial(SELECTED_COLOR, SELECTED_OPACITY));
  for (const mesh of [preview, ghost, selected]) {
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = MARK_ORDER;
    overlay.add(mesh);
  }
  let placed = [];
  let previewState = null;
  let shakeStart = -Infinity;

  function setTube(mesh, points, radius) {
    mesh.geometry.dispose();
    const geometry = points ? pathTube(points, radius, TUBE_SIDES) : null;
    mesh.geometry = geometry || new THREE.BufferGeometry();
    mesh.visible = !!geometry;
  }

  // Plain lines: one colour per kind, no cost tints or climb stripes
  let plainLines = false;
  function colorOf(segment) {
    if (segment.type === 'water') return plainLines ? PLAIN_PIPE_COLOR : TILT_COLORS[segment.tilt] || TILT_COLORS.side;
    return segment.type === 'line' ? LINE_DRAW_COLOR : WIRE_DRAW_COLOR;
  }

  // One placed segment's build: rough lines and rings, a doodle, then the fill sets
  function stagePlaced(segment, now) {
    const age = still() ? BUILD_MS : now - segment.born;
    const sketching = age < SKETCH_MS;
    const doodling = !sketching && age < SKETCH_MS + DOODLE_MS;
    const filling = !sketching && !doodling && age < BUILD_MS;
    const share = filling ? (age - SKETCH_MS - DOODLE_MS) / FILL_MS : 1;
    // Pencil marks draw in by range, then fade as the fill comes
    const marks = segment.marks;
    marks.visible = age < BUILD_MS;
    if (marks.visible) {
      const shown = sketching ? segment.sketchCount * (age / SKETCH_MS) : doodling ? segment.sketchCount + (segment.totalCount - segment.sketchCount) * ((age - SKETCH_MS) / DOODLE_MS) : segment.totalCount;
      marks.geometry.setDrawRange(0, Math.floor(shown / 2) * 2);
      marks.material.opacity = SKETCH_OPACITY * (filling ? 1 - share : 1);
    }
    const key = sketching || doodling ? 'marks' : filling ? `fill${Math.ceil(share * FILL_STEPS)}` : 'final';
    if (segment.stage === key) return age < BUILD_MS;
    segment.stage = key;
    if (key === 'marks') {
      setTube(segment.mesh, null, PLACED_MM);
      return true;
    }
    setTube(segment.mesh, segment.points, PLACED_MM * (filling ? Math.max(share, 1 / FILL_STEPS) : 1));
    segment.mesh.material = segment.climb || segment.plain;
    segment.mesh.material.color.setHex(colorOf(segment));
    segment.mesh.material.opacity = filling ? FILL_FROM + (1 - FILL_FROM) * share : 1;
    segment.mesh.material.transparent = segment.mesh.material.opacity < 1;
    return age < BUILD_MS;
  }

  // Pencil marks of a new segment, in drawing order
  function sketchMarks(segment) {
    const sketch = segmentSketch(segment.from, segment.to, PLACED_MM, segment.key);
    const first = pairsOf([...sketch.strokes, ...sketch.rings]);
    const all = [...first, ...pairsOf(sketch.doodle)];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(all, 3));
    const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: SKETCH_COLOR, transparent: true, opacity: SKETCH_OPACITY, depthWrite: false, clippingPlanes: sectionPlanes }));
    lines.frustumCulled = false;
    lines.renderOrder = MARK_ORDER;
    return { lines, sketchCount: first.length / 3, totalCount: all.length / 3 };
  }

  // Refused click: the preview swings sideways and pulses deep red
  function stagePreview(now) {
    if (!previewState) return false;
    const age = now - shakeStart;
    const shaking = age < SHAKE_MS;
    const swing = shaking ? Math.sin((age / SHAKE_MS) * Math.PI * 2 * SHAKE_WAVES) * SHAKE_MM * (1 - age / SHAKE_MS) : 0;
    const { from, to, ok, tilt, type, wrap } = previewState;
    const side = [-(to[1] - from[1]), to[0] - from[0], 0];
    const flat = Math.hypot(side[0], side[1]) || 1;
    const shift = [(side[0] / flat) * swing, (side[1] / flat) * swing, flat < 1e-6 ? swing : 0];
    const moved = (point) => point.map((value, axis) => value + shift[axis]);
    // A corner bend shows the line wrapping round the edge
    setTube(preview, wrap ? [moved(from), moved(to), moved(wrap)] : [moved(from), moved(to)], PREVIEW_MM);
    ghost.position.set(...moved(to));
    ghost.visible = previewState.showGhost;
    const base = ok ? (type === 'water' ? TILT_COLORS[tilt] || OK_COLOR : OK_COLOR) : BAD_COLOR;
    const pulse = shaking ? 1 - age / SHAKE_MS : 0;
    tint.setHex(base).lerp(new THREE.Color(DEEP_BAD_COLOR), pulse);
    preview.material = ok && type === 'water' && tilt === 'up' ? previewClimb : previewPlain;
    preview.material.color.copy(tint);
    preview.material.opacity = ok ? PREVIEW_OPACITY : PREVIEW_OPACITY + (1 - PREVIEW_OPACITY) * pulse;
    ghost.material.color.setHex(ok ? OK_COLOR : BAD_COLOR).lerp(new THREE.Color(DEEP_BAD_COLOR), pulse);
    return shaking;
  }

  view.onFrame((delta, now) => {
    let busy = false;
    for (const segment of placed) busy = stagePlaced(segment, now) || busy;
    busy = stagePreview(now) || busy;
    return busy;
  });

  return {
    // ports: [{position, normal, type, skin, state, stem}], state one of idle, shown, dim, lit, start, hover
    setPorts(ports, { idleRings = true } = {}) {
      const counts = {};
      for (const skin of Object.keys(meshes)) counts[skin] = 0;
      const hinted = {};
      for (const skin of Object.keys(hints)) hinted[skin] = 0;
      let stemCount = 0;
      for (const port of ports.slice(0, MAX_MARKS)) {
        const skin = meshes[port.skin] ? port.skin : port.type;
        const list = meshes[skin];
        if (!list) continue;
        out.set(port.normal[0], port.normal[1], port.normal[2]).normalize();
        up.set(0, 0, 1);
        if (Math.abs(out.z) > 0.9) up.set(0, 1, 0);
        across.crossVectors(up, out).normalize();
        up.crossVectors(out, across).normalize();
        basis.makeBasis(across, up, out);
        turn.setFromRotationMatrix(basis);
        const length = port.stem ? port.stem.length : 0;
        // Stem from the wall to its end, skin hint on the end
        spot.set(...port.position);
        size.set(STEM_MM, STEM_MM, Math.max(length, RING_LIFT_MM));
        stems.setMatrixAt(stemCount, matrix.compose(spot, turn, size));
        spot.set(port.position[0] + out.x * (length + RING_LIFT_MM), port.position[1] + out.y * (length + RING_LIFT_MM), port.position[2] + out.z * (length + RING_LIFT_MM));
        size.set(1, 1, 1);
        if (idleRings || port.state !== 'idle') hints[skin].setMatrixAt(hinted[skin]++, matrix.compose(spot, turn, size));
        stemCount++;
        if (port.state === 'idle') continue;
        // Full icon on the stem end
        const scale = SCALES[port.state] || 1;
        const lift = length + LIFT_MM;
        spot.set(port.position[0] + out.x * lift, port.position[1] + out.y * lift, port.position[2] + out.z * lift);
        size.set(scale, scale, scale);
        matrix.compose(spot, turn, size);
        const order = counts[skin]++;
        tint.setRGB(1, 1, 1).multiplyScalar(port.state === 'dim' ? DIM_TINT : 1);
        for (const mesh of list) {
          mesh.setMatrixAt(order, matrix);
          mesh.setColorAt(order, tint);
        }
      }
      stems.count = stemCount;
      stems.instanceMatrix.needsUpdate = true;
      for (const [skin, mesh] of Object.entries(hints)) {
        mesh.count = hinted[skin];
        mesh.instanceMatrix.needsUpdate = true;
      }
      for (const [skin, list] of Object.entries(meshes)) {
        for (const mesh of list) {
          mesh.count = counts[skin];
          mesh.instanceMatrix.needsUpdate = true;
          if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        }
      }
      view.requestRender();
    },
    // Preview from the last point to the ghost; null hides it
    setPreview(state) {
      previewState = state;
      if (!state) {
        preview.visible = false;
        ghost.visible = false;
      }
      stagePreview(performance.now());
      view.requestRender();
    },
    // Refused click on the current preview
    shake() {
      shakeStart = performance.now();
      view.requestRender();
    },
    // Placed segments of the line being drawn: [{from, to, type, tilt, key}]
    setPlaced(segments) {
      const now = performance.now();
      const keep = new Map(placed.map((segment) => [segment.key, segment]));
      const next = [];
      for (const segment of segments) {
        const old = keep.get(segment.key);
        if (old) {
          keep.delete(segment.key);
          next.push(old);
          continue;
        }
        const plain = tubeMaterial(colorOf(segment));
        const climb = climbs(segment) && !plainLines ? withCaution(tubeMaterial(colorOf(segment))) : null;
        const mesh = new THREE.Mesh(new THREE.BufferGeometry(), plain);
        mesh.frustumCulled = false;
        mesh.renderOrder = MARK_ORDER;
        overlay.add(mesh);
        const { lines, sketchCount, totalCount } = sketchMarks(segment);
        overlay.add(lines);
        next.push({ ...segment, points: [segment.from, segment.to], born: now, stage: null, mesh, plain, climb, marks: lines, sketchCount, totalCount });
      }
      for (const gone of keep.values()) {
        overlay.remove(gone.mesh);
        overlay.remove(gone.marks);
        gone.marks.geometry.dispose();
        gone.marks.material.dispose();
        gone.mesh.geometry.dispose();
        gone.plain.dispose();
        if (gone.climb) gone.climb.dispose();
      }
      placed = next;
      for (const segment of placed) stagePlaced(segment, now);
      view.requestRender();
    },
    setSelected(points) {
      setTube(selected, points, SELECTED_MM);
      view.requestRender();
    },
    setPlain(on) {
      plainLines = !!on;
    },
    colors: { power: POWER_COLOR, water: WATER_COLOR, tilt: TILT_COLORS },
  };
}
