import { sketchRng } from './sketch.js';

export const SCRAP_VIEW = [300, 340]; // scrap drawing box, units
export const SCRAP_MARGIN = 22; // paper edge inside the box
export const SCRAP_STEP = 9; // spacing of edge points along a side
export const SCRAP_JAG = 2.6; // edge jitter either side, units
export const SCRAP_TORN = [1, 2]; // torn corners per scrap
export const SCRAP_TEAR = [26, 46]; // torn corner size, units
export const SCRAP_CUTS = [1, 3]; // small cuts into the edge
export const SCRAP_CUT_DEPTH = [9, 16]; // how far a cut runs in
export const SCRAP_STAINS = [2, 4]; // soft stains
export const SCRAP_STAIN_R = [10, 30]; // stain radius
export const SCRAP_SPOTS = [4, 9]; // small dark spots
export const SCRAP_PINHOLES = [1, 3]; // pin holes near the top
export const SCRAP_TILT_DEG = 4; // resting tilt either way
export const SCRAP_TURN_DEG = 28; // most a drag turns the scrap, never edge on
export const SCRAP_DRAG_DEG_PER_PX = 0.3; // turn per pixel dragged
export const SCRAP_ZOOM = [0.6, 2]; // smallest and largest zoom
export const SCRAP_WHEEL_RATE = 0.0015; // zoom change per wheel pixel

const round = (value) => Math.round(value * 10) / 10;
const between = (rng, [low, high]) => Math.round(rng.range(low, high + 0.999) - 0.5);

// Key of one player's grant of one badge, so everyone sees the same scrap
export const scrapKey = (playerId, badge) => `scrap:${playerId}:${badge.id}:${badge.granted}`;

// Points along one side, jittered across it, with cuts where asked
function side(rng, from, to, cuts) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const steps = Math.max(2, Math.round(length / SCRAP_STEP));
  const nx = -(to[1] - from[1]) / length;
  const ny = (to[0] - from[0]) / length;
  const points = [];
  for (let step = 0; step < steps; step++) {
    const t = step / steps;
    const jag = step === 0 ? 0 : rng.range(-SCRAP_JAG, SCRAP_JAG);
    points.push([from[0] + (to[0] - from[0]) * t + nx * jag, from[1] + (to[1] - from[1]) * t + ny * jag]);
    const cut = cuts.find((entry) => entry.step === step);
    if (cut) {
      const tip = (step + 0.5) / steps;
      points.push([from[0] + (to[0] - from[0]) * tip + nx * cut.depth, from[1] + (to[1] - from[1]) * tip + ny * cut.depth]);
    }
  }
  return points;
}

// Seeded worn paper scrap: outline, stains, spots, pin holes and tilt
export function scrapShape(key) {
  const rng = sketchRng(key);
  const [w, h] = SCRAP_VIEW;
  const m = SCRAP_MARGIN;
  const corners = [[m, m], [w - m, m], [w - m, h - m], [m, h - m]];
  const torn = new Set();
  const tornCount = between(rng, SCRAP_TORN);
  while (torn.size < tornCount) torn.add(Math.floor(rng.range(0, 4)));
  const tears = corners.map(() => rng.range(SCRAP_TEAR[0], SCRAP_TEAR[1]));
  const cutCount = between(rng, SCRAP_CUTS);
  const cutsBySide = [[], [], [], []];
  for (let index = 0; index < cutCount; index++) {
    const which = Math.floor(rng.range(0, 4));
    cutsBySide[which].push({ step: 3 + Math.floor(rng.range(0, 8)), depth: rng.range(SCRAP_CUT_DEPTH[0], SCRAP_CUT_DEPTH[1]) });
  }
  const outline = [];
  for (let index = 0; index < 4; index++) {
    const start = corners[index];
    const end = corners[(index + 1) % 4];
    const along = (point, toward, distance) => {
      const length = Math.hypot(toward[0] - point[0], toward[1] - point[1]);
      return [point[0] + ((toward[0] - point[0]) / length) * distance, point[1] + ((toward[1] - point[1]) / length) * distance];
    };
    const from = torn.has(index) ? along(start, end, tears[index]) : start;
    const to = torn.has((index + 1) % 4) ? along(end, start, tears[(index + 1) % 4] * rng.range(0.7, 1.2)) : end;
    outline.push(...side(rng, from, to, cutsBySide[index]));
    // A torn corner runs as a ragged diagonal to the next side
    if (torn.has((index + 1) % 4)) {
      const next = along(end, corners[(index + 2) % 4], tears[(index + 1) % 4]);
      const bites = 4;
      for (let bite = 0; bite < bites; bite++) {
        const t = bite / bites;
        const inward = rng.range(-1, 4);
        const x = to[0] + (next[0] - to[0]) * t;
        const y = to[1] + (next[1] - to[1]) * t;
        outline.push([x + (w / 2 - x) * inward / 100, y + (h / 2 - y) * inward / 100]);
      }
    }
  }
  const inside = (pad) => [rng.range(m + pad, w - m - pad), rng.range(m + pad, h - m - pad)];
  const stains = Array.from({ length: between(rng, SCRAP_STAINS) }, () => {
    const [x, y] = inside(30);
    return { x: round(x), y: round(y), r: round(rng.range(SCRAP_STAIN_R[0], SCRAP_STAIN_R[1])), opacity: round(rng.range(0.08, 0.2) * 100) / 100 };
  });
  const spots = Array.from({ length: between(rng, SCRAP_SPOTS) }, () => {
    const [x, y] = inside(12);
    return { x: round(x), y: round(y), r: round(rng.range(0.8, 2.2)) };
  });
  const pinholes = Array.from({ length: between(rng, SCRAP_PINHOLES) }, () => ({ x: round(rng.range(m + 30, w - m - 30)), y: round(rng.range(m + 8, m + 26)), r: round(rng.range(1.6, 2.6)) }));
  return {
    outline: outline.map(([x, y]) => [round(x), round(y)]),
    stains,
    spots,
    pinholes,
    tilt: round(rng.range(-SCRAP_TILT_DEG, SCRAP_TILT_DEG)),
  };
}

// Outline as one closed path
export const scrapPath = (outline) => `M${outline.map(([x, y]) => `${x} ${y}`).join('L')}Z`;

// A drag from a starting turn, clamped so the back never shows
export function scrapDrag(from, dx, dy, limit = SCRAP_TURN_DEG, rate = SCRAP_DRAG_DEG_PER_PX) {
  const clamp = (value) => Math.max(-limit, Math.min(limit, value));
  return { rotateY: round(clamp(from.rotateY + dx * rate)) + 0, rotateX: round(clamp(from.rotateX - dy * rate)) + 0 };
}

// Zoom times a factor, kept inside the limits
export function scrapZoom(zoom, factor, [low, high] = SCRAP_ZOOM) {
  return Math.round(Math.max(low, Math.min(high, zoom * factor)) * 1000) / 1000;
}
