import { sketchRng, sketchWeight, inkLine, smoothPath } from './sketch.js';

export const TITLE_VIEW = [1000, 470]; // title art view box, units
export const TITLE_CAP = 150; // capline of the letters
export const TITLE_BASE = 390; // baseline of the letters
export const TITLE_LETTER_W = 170; // letter width
export const TITLE_LETTER_GAP = 40; // space between letters
export const TITLE_LEFT = 100; // left edge of the A
export const TITLE_INK = 22; // bold letter stroke
export const TITLE_ECHO = 2.4; // second pass beside a bold stroke
export const TITLE_ECHO_SHIFT = [3, -4]; // second pass offset, units
export const TITLE_PENCIL = 1.4; // construction lines
export const TITLE_WIRE = 2.4; // wireframe edges of an unfinished stroke
export const TITLE_DIM = 1.6; // dimension lines
export const TITLE_WIRE_OFFSET = 12; // half width of a wireframe stroke
export const TITLE_INK_RUN = [3, 12]; // bold strokes run past their ends
export const TITLE_GUIDE_RUN = [10, 40]; // construction lines run past
export const TITLE_TICK = 9; // dimension end slash half length
export const TITLE_SEED = 'arco-title'; // strokes draw the same every load

const W = TITLE_LETTER_W;
const T = TITLE_CAP;
const B = TITLE_BASE;
const letterX = (index) => TITLE_LEFT + index * (W + TITLE_LETTER_GAP);

// Bold letter strokes as centre lines, one list per letter
function letterLines() {
  const [a, r, c, o] = [0, 1, 2, 3].map(letterX);
  const bevel = 22;
  return {
    A: [[a, B, a + W / 2, T], [a + W / 2, T, a + W, B], [a + W * 0.24, B - 86, a + W * 0.76, B - 86]],
    R: [[r, T, r, B], [r, T, r + W - bevel - 10, T], [r + W - bevel - 10, T, r + W - 10, T + bevel], [r + W - 10, T + bevel, r + W - 10, T + 98], [r + W - 10, T + 98, r + W - bevel - 10, T + 120], [r + W - bevel - 10, T + 120, r, T + 120]],
    C: [[c + bevel, T, c + W, T], [c, T + bevel, c + bevel, T], [c, T + bevel, c, B - bevel], [c, B - bevel, c + bevel, B], [c + bevel, B, c + W, B], [c + W, T, c + W, T + 44], [c + W, B, c + W, B - 44]],
    O: [[o + bevel, T, o + W - bevel, T], [o + W - bevel, T, o + W, T + bevel], [o + W, T + bevel, o + W, (T + B) / 2], [o, T + bevel, o + bevel, T], [o, T + bevel, o, B - bevel], [o, B - bevel, o + bevel, B], [o + bevel, B, o + W / 2, B]],
  };
}

// Unfinished strokes: two edges with braces, the R leg and the O's lower right
function wireLines() {
  const r = letterX(1);
  const o = letterX(3);
  const bevel = 22;
  return [
    { from: [r + 78, T + 120], to: [r + W, B], braces: 5 },
    { from: [o + W / 2, B], to: [o + W - bevel, B], braces: 2 },
    { from: [o + W - bevel, B], to: [o + W, B - bevel], braces: 0 },
    { from: [o + W, B - bevel], to: [o + W, (T + B) / 2], braces: 3 },
  ];
}

// Seeded strokes of the ARCO title: kind ink, echo, pencil, wire or dim; order is draw-in order
export function titleStrokes(seed = TITLE_SEED) {
  const rng = sketchRng(seed);
  const strokes = [];
  let order = 0;
  const add = (kind, d, width, step = true) => {
    strokes.push({ kind, d, width: sketchWeight(rng, width), order });
    if (step) order++;
  };
  const [viewW] = TITLE_VIEW;

  // Construction first: capline, baseline, midline, letter edges
  for (const y of [T, B]) add('pencil', inkLine(rng, 45, y, viewW - 45, y, { overshoot: TITLE_GUIDE_RUN, bow: 0.002 }), TITLE_PENCIL, false);
  add('pencil', inkLine(rng, 70, (T + B) / 2, viewW - 70, (T + B) / 2, { overshoot: TITLE_GUIDE_RUN, bow: 0.002 }), TITLE_PENCIL * 0.8);
  for (let index = 0; index < 4; index++) {
    for (const x of [letterX(index), letterX(index) + W]) add('pencil', inkLine(rng, x, T - 30, x, B + 26, { overshoot: [4, 18], bow: 0.004 }), TITLE_PENCIL * 0.8, false);
  }
  // The A's legs carried on as construction past the apex
  add('pencil', inkLine(rng, letterX(0) + W / 2, T, letterX(0) + W * 0.68, T - 50, { overshoot: [0, 6] }), TITLE_PENCIL);
  order++;

  // Bold letters, each stroke with a thin second pass beside it
  for (const lines of Object.values(letterLines())) {
    for (const [x1, y1, x2, y2] of lines) {
      add('ink', inkLine(rng, x1, y1, x2, y2, { overshoot: TITLE_INK_RUN, bow: 0.01 }), TITLE_INK, false);
      add('echo', inkLine(rng, x1 + TITLE_ECHO_SHIFT[0], y1 + TITLE_ECHO_SHIFT[1], x2 + TITLE_ECHO_SHIFT[0], y2 + TITLE_ECHO_SHIFT[1], { overshoot: TITLE_INK_RUN, bow: 0.014 }), TITLE_ECHO);
    }
  }

  // Wireframe: both edges of the stroke, braced across
  for (const wire of wireLines()) {
    const [x1, y1] = wire.from;
    const [x2, y2] = wire.to;
    const length = Math.hypot(x2 - x1, y2 - y1);
    const nx = (-(y2 - y1) / length) * TITLE_WIRE_OFFSET;
    const ny = ((x2 - x1) / length) * TITLE_WIRE_OFFSET;
    add('wire', inkLine(rng, x1 + nx, y1 + ny, x2 + nx, y2 + ny, { overshoot: [2, 10] }), TITLE_WIRE, false);
    add('wire', inkLine(rng, x1 - nx, y1 - ny, x2 - nx, y2 - ny, { overshoot: [2, 10] }), TITLE_WIRE);
    for (let brace = 0; brace < wire.braces; brace++) {
      const t0 = brace / wire.braces;
      const t1 = (brace + 1) / wire.braces;
      const side = brace % 2 === 0 ? 1 : -1;
      add('wire', inkLine(rng, x1 + (x2 - x1) * t0 + nx * side, y1 + (y2 - y1) * t0 + ny * side, x1 + (x2 - x1) * t1 - nx * side, y1 + (y2 - y1) * t1 - ny * side, { overshoot: [0, 3] }), TITLE_WIRE * 0.6, false);
    }
    order++;
  }

  // Scaffold growing out of the A's apex, with a small block on top
  const apex = letterX(0) + W / 2;
  const poles = [apex - 22, apex + 22];
  const levels = [T - 4, T - 34, T - 64, T - 94];
  for (const x of poles) add('scaffold', inkLine(rng, x, T + 18, x, levels[3] - 6, { overshoot: [0, 5] }), TITLE_PENCIL * 1.5, false);
  order++;
  for (let index = 1; index < levels.length; index++) {
    add('scaffold', inkLine(rng, poles[0] - 6, levels[index], poles[1] + 6, levels[index], { overshoot: [0, 4] }), TITLE_PENCIL * 1.3, false);
    const [from, to] = index % 2 ? poles : [...poles].reverse();
    add('scaffold', inkLine(rng, from, levels[index - 1], to, levels[index], { overshoot: [0, 2] }), TITLE_PENCIL, false);
  }
  order++;
  const block = [poles[0] - 4, levels[3] - 30, poles[1] - poles[0] + 18, 30];
  for (const d of [
    inkLine(rng, block[0], block[1] + block[3], block[0], block[1], { overshoot: [0, 4] }),
    inkLine(rng, block[0], block[1], block[0] + block[2], block[1], { overshoot: [1, 6] }),
    inkLine(rng, block[0] + block[2], block[1], block[0] + block[2], block[1] + block[3], { overshoot: [0, 4] }),
  ]) add('ink', d, TITLE_INK * 0.28, false);
  add('pencil', inkLine(rng, block[0] + 8, block[1] + 10, block[0] + block[2] - 8, block[1] + 10, { overshoot: [0, 2] }), TITLE_PENCIL, false);
  order++;

  // Dimensions: width under the word, height down the left side
  const right = letterX(3) + W;
  const dimY = B + 46;
  for (const x of [TITLE_LEFT, right]) {
    add('dim', inkLine(rng, x, B + 14, x, dimY + 14, { overshoot: [0, 3] }), TITLE_DIM * 0.7, false);
    add('dim', inkLine(rng, x - TITLE_TICK, dimY + TITLE_TICK, x + TITLE_TICK, dimY - TITLE_TICK, { overshoot: [0, 1] }), TITLE_DIM * 1.4, false);
  }
  add('dim', inkLine(rng, TITLE_LEFT, dimY, right, dimY, { overshoot: [8, 16], bow: 0.002 }), TITLE_DIM);
  const dimX = TITLE_LEFT - 46;
  for (const y of [T, B]) {
    add('dim', inkLine(rng, TITLE_LEFT - 14, y, dimX - 14, y, { overshoot: [0, 3] }), TITLE_DIM * 0.7, false);
    add('dim', inkLine(rng, dimX - TITLE_TICK, y + TITLE_TICK, dimX + TITLE_TICK, y - TITLE_TICK, { overshoot: [0, 1] }), TITLE_DIM * 1.4, false);
  }
  add('dim', inkLine(rng, dimX, T, dimX, B, { overshoot: [8, 16], bow: 0.002 }), TITLE_DIM);
  // A compass arc swung from the C's corner, left unfinished
  const arcCentre = [letterX(2), B];
  const arc = [];
  for (let step = 0; step <= 8; step++) {
    const angle = -Math.PI / 2 + (step / 8) * (Math.PI * 0.42);
    arc.push([arcCentre[0] + Math.cos(angle) * 120 * (1 + rng.range(-0.01, 0.01)), arcCentre[1] + Math.sin(angle) * 120]);
  }
  add('pencil', smoothPath(arc), TITLE_PENCIL * 0.8);

  return {
    strokes,
    steps: order,
    labels: [
      { key: 'width', x: (TITLE_LEFT + right) / 2, y: dimY - 8, rotate: 0 },
      { key: 'height', x: dimX - 8, y: (T + B) / 2, rotate: -90 },
    ],
  };
}
