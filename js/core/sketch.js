import { hashString, makeRng } from './rng.js';

export const SKETCH_BOW = 0.012; // line bow as a share of its length
export const SKETCH_OVERSHOOT = [0.6, 2.4]; // ruled lines run past corners, in units
export const SKETCH_WEIGHT = [0.8, 1.25]; // stroke weight spread around the base
export const SKETCH_RADIUS_JITTER = 0.018; // circle radius wobble as a share
export const SKETCH_CIRCLE_POINTS = 14; // points around a hand drawn circle
export const SKETCH_CIRCLE_OVERLAP = [0.08, 0.22]; // circle end runs past its start, in turns

const round = (value) => Math.round(value * 10) / 10;

// Seeded random stream for one drawn element, from its key
export const sketchRng = (key) => makeRng(hashString(String(key)));

// Uneven stroke weight for one stroke
export const sketchWeight = (rng, base) => round(base * rng.range(SKETCH_WEIGHT[0], SKETCH_WEIGHT[1]) * 100) / 100;

// One ruled line, slightly bowed, running a little past both ends
export function inkLine(rng, x1, y1, x2, y2, { overshoot = SKETCH_OVERSHOOT, bow = SKETCH_BOW } = {}) {
  const length = Math.hypot(x2 - x1, y2 - y1) || 1;
  const dx = (x2 - x1) / length;
  const dy = (y2 - y1) / length;
  const before = rng.range(overshoot[0], overshoot[1]);
  const after = rng.range(overshoot[0], overshoot[1]);
  const sx = x1 - dx * before;
  const sy = y1 - dy * before;
  const ex = x2 + dx * after;
  const ey = y2 + dy * after;
  const lean = rng.range(-1, 1) * bow * length;
  const along = rng.range(0.35, 0.65);
  const cx = sx + (ex - sx) * along - dy * lean;
  const cy = sy + (ey - sy) * along + dx * lean;
  return `M${round(sx)} ${round(sy)}Q${round(cx)} ${round(cy)} ${round(ex)} ${round(ey)}`;
}

// Box as four separate ruled lines whose corners cross
export function inkRect(rng, x, y, width, height, options = {}) {
  return [
    inkLine(rng, x, y, x + width, y, options),
    inkLine(rng, x + width, y, x + width, y + height, options),
    inkLine(rng, x + width, y + height, x, y + height, options),
    inkLine(rng, x, y + height, x, y, options),
  ];
}

// Circle drawn in one stroke that overlaps where it started
export function inkCircle(rng, cx, cy, radius, { jitter = SKETCH_RADIUS_JITTER } = {}) {
  const start = rng.range(0, Math.PI * 2);
  const turn = (1 + rng.range(SKETCH_CIRCLE_OVERLAP[0], SKETCH_CIRCLE_OVERLAP[1])) * Math.PI * 2;
  const count = Math.round(SKETCH_CIRCLE_POINTS * (turn / (Math.PI * 2)));
  const drift = rng.range(-1, 1) * jitter * radius;
  const points = [];
  for (let index = 0; index <= count; index++) {
    const angle = start + (turn * index) / count;
    const r = radius * (1 + rng.range(-jitter, jitter)) + (drift * index) / count;
    points.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
  }
  return smoothPath(points);
}

// Catmull-Rom through the points as cubic curves
export function smoothPath(points) {
  let path = `M${round(points[0][0])} ${round(points[0][1])}`;
  for (let index = 0; index < points.length - 1; index++) {
    const before = points[Math.max(0, index - 1)];
    const from = points[index];
    const to = points[index + 1];
    const after = points[Math.min(points.length - 1, index + 2)];
    const c1 = [from[0] + (to[0] - before[0]) / 6, from[1] + (to[1] - before[1]) / 6];
    const c2 = [to[0] - (after[0] - from[0]) / 6, to[1] - (after[1] - from[1]) / 6];
    path += `C${round(c1[0])} ${round(c1[1])} ${round(c2[0])} ${round(c2[1])} ${round(to[0])} ${round(to[1])}`;
  }
  return path;
}

// Quick check mark in a size by size box
export function inkTick(rng, x, y, size) {
  const jog = () => rng.range(-0.06, 0.06) * size;
  const low = [x + size * 0.38 + jog(), y + size * 0.86 + jog()];
  return `M${round(x + size * 0.08 + jog())} ${round(y + size * 0.52 + jog())}Q${round(x + size * 0.28)} ${round(y + size * 0.66)} ${round(low[0])} ${round(low[1])}Q${round(x + size * 0.6)} ${round(y + size * 0.36)} ${round(x + size * 0.96 + jog())} ${round(y + size * 0.08 + jog())}`;
}
