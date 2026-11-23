import { makeRng, hashString } from './rng.js';

const STROKES = [2, 3]; // rough lines along a segment
const STROKE_PIECES = 6; // bends per rough line
const STROKE_SHIFT_MM = 0.35; // how far a rough line strays from the axis
const WOBBLE_MM = 0.25; // drift at each bend of a rough line
const OVERSHOOT_MM = [0.3, 1.4]; // rough line runs past each end
const RINGS = [2, 4]; // rough rings round a segment
const RING_RADIUS = [1.2, 1.8]; // ring radius over the tube radius
const RING_POINTS = 10; // points round a ring
const RING_JITTER_MM = 0.2; // ring radius wobble
const RING_TURN = [0.85, 1.12]; // share of a full turn a ring is drawn
const RING_TILT_MM = 0.5; // ring lean along the segment
const RING_END_SHARE = 0.08; // rings keep this share clear of each end
const DOODLE_PITCH_MM = 0.9; // doodle crossing spacing along the segment
const DOODLE_RADIUS = 0.85; // doodle reach over the tube radius
const DOODLE_JITTER_MM = 0.15; // doodle point wobble
const DOODLE_MIN = 4; // fewest doodle crossings
const DOODLE_SWING = 0.85; // half turns the doodle swings per crossing
const DOODLE_ANGLE_JITTER = 0.3; // doodle swing wobble, radians
const UPRIGHT_MIN = 0.9; // directions this upright take another helper axis
const SAME_MM = 1e-6; // segments shorter than this get no sketch

// Two unit vectors square to a direction
function frame(direction) {
  const helper = Math.abs(direction[2]) < UPRIGHT_MIN ? [0, 0, 1] : [1, 0, 0];
  const cross = (first, second) => [first[1] * second[2] - first[2] * second[1], first[2] * second[0] - first[0] * second[2], first[0] * second[1] - first[1] * second[0]];
  const unit = (vector) => vector.map((value) => value / Math.hypot(...vector));
  const side = unit(cross(direction, helper));
  return [side, cross(direction, side)];
}

// Pencil marks for a placed segment: rough lines, rings round it and a quick doodle
// Each a list of polylines; the same key always gives the same marks
export function segmentSketch(from, to, tubeMM, key = '') {
  const length = Math.hypot(...to.map((value, axis) => value - from[axis]));
  if (length < SAME_MM) return { strokes: [], rings: [], doodle: [] };
  const direction = to.map((value, axis) => (value - from[axis]) / length);
  const [side, lift] = frame(direction);
  const rng = makeRng(hashString(`${key}|${from.join(',')}|${to.join(',')}`));
  const at = (along, sideways, up) => from.map((value, axis) => value + direction[axis] * along + side[axis] * sideways + lift[axis] * up);
  const strokes = [];
  for (let count = rng.int(...STROKES), stroke = 0; stroke < count; stroke++) {
    const start = -rng.range(...OVERSHOOT_MM);
    const end = length + rng.range(...OVERSHOOT_MM);
    const base = [rng.range(-STROKE_SHIFT_MM, STROKE_SHIFT_MM), rng.range(-STROKE_SHIFT_MM, STROKE_SHIFT_MM)];
    const points = [];
    for (let piece = 0; piece <= STROKE_PIECES; piece++) {
      const along = start + ((end - start) * piece) / STROKE_PIECES;
      points.push(at(along, base[0] + rng.range(-WOBBLE_MM, WOBBLE_MM), base[1] + rng.range(-WOBBLE_MM, WOBBLE_MM)));
    }
    strokes.push(points);
  }
  const rings = [];
  for (let count = rng.int(...RINGS), ring = 0; ring < count; ring++) {
    const centre = length * rng.range(RING_END_SHARE, 1 - RING_END_SHARE);
    const radius = tubeMM * rng.range(...RING_RADIUS);
    const turn = Math.PI * 2 * rng.range(...RING_TURN);
    const startAngle = rng.range(0, Math.PI * 2);
    const lean = rng.range(-RING_TILT_MM, RING_TILT_MM);
    const points = [];
    for (let step = 0; step <= RING_POINTS; step++) {
      const angle = startAngle + (turn * step) / RING_POINTS;
      const reach = radius + rng.range(-RING_JITTER_MM, RING_JITTER_MM);
      points.push(at(centre + lean * Math.cos(angle), Math.cos(angle) * reach, Math.sin(angle) * reach));
    }
    rings.push(points);
  }
  const doodle = [];
  const crossings = Math.max(DOODLE_MIN, Math.round(length / DOODLE_PITCH_MM));
  const reach = tubeMM * DOODLE_RADIUS;
  for (let step = 0; step <= crossings; step++) {
    const angle = step * Math.PI * DOODLE_SWING + rng.range(-DOODLE_ANGLE_JITTER, DOODLE_ANGLE_JITTER);
    doodle.push(at((length * step) / crossings + rng.range(-DOODLE_JITTER_MM, DOODLE_JITTER_MM), Math.cos(angle) * reach, Math.sin(angle) * reach));
  }
  return { strokes, rings, doodle: [doodle] };
}

// Polylines as line segment pairs, flat [x, y, z, ...]
export function pairsOf(polylines) {
  const out = [];
  for (const line of polylines) for (let index = 1; index < line.length; index++) out.push(...line[index - 1], ...line[index]);
  return out;
}
