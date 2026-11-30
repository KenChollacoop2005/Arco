import { sketchRng, sketchWeight, inkLine, smoothPath } from './sketch.js';

export const TITLE_VIEW = [1000, 470]; // title art view box, units
export const TITLE_CAP = 150; // capline of the letters
export const TITLE_BASE = 390; // baseline of the letters
export const TITLE_LETTER_W = 170; // letter width
export const TITLE_LETTER_GAP = 40; // space between letters
export const TITLE_LEFT = 100; // left edge of the A
export const TITLE_STROKE = 40; // one even letter stroke weight
export const TITLE_CHAMFER = 40; // cut corner on R, C and O
export const TITLE_A_APEX = 16; // half width of the A's flat apex
export const TITLE_A_BAR = 100; // A crossbar top, above the baseline
export const TITLE_R_BOWL = 132; // R bowl height from the capline
export const TITLE_R_LEG = 108; // R leg start, from the stem's left edge
export const TITLE_FORM_CUT = [84, 92]; // O corner left as formwork, width and height
export const TITLE_OUTLINE = 1.2; // outline traced before a letter fills
export const TITLE_FORM_LINE = 2.6; // formwork outline
export const TITLE_SCAFFOLD_LINE = 2.2; // scaffold tubes
export const TITLE_SCAFFOLD = { left: 914, right: 954, levels: 3, lift: 46 }; // scaffold poles and lifts beside the O
export const TITLE_PENCIL = 1.4; // construction lines
export const TITLE_DIM = 1.6; // dimension lines
export const TITLE_GUIDE_RUN = [10, 40]; // construction lines run past
export const TITLE_TICK = 9; // dimension end slash half length
export const TITLE_SEED = 'arco-title'; // strokes draw the same every load

const W = TITLE_LETTER_W;
const T = TITLE_CAP;
const B = TITLE_BASE;
const S = TITLE_STROKE;
const CH = TITLE_CHAMFER;
const INNER_CH = Math.max(0, CH - S * (2 - Math.SQRT2)); // chamfer left on the inside edge
const letterX = (index) => TITLE_LEFT + index * (W + TITLE_LETTER_GAP);
const round = (value) => Math.round(value * 10) / 10;

// Closed polygon outlines as one path; holes fill even-odd
const polygonPath = (rings) => rings.map((ring) => `M${ring.map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}Z`).join('');

// x on the line through two points at height y
const xAt = ([x1, y1], [x2, y2], y) => x1 + ((x2 - x1) * (y - y1)) / (y2 - y1);

// Where two lines cross, each given by two points
function crossing([p1, p2], [p3, p4]) {
  const d = (p1[0] - p2[0]) * (p3[1] - p4[1]) - (p1[1] - p2[1]) * (p3[0] - p4[0]);
  const a = p1[0] * p2[1] - p1[1] * p2[0];
  const b = p3[0] * p4[1] - p3[1] * p4[0];
  return [(a * (p3[0] - p4[0]) - (p1[0] - p2[0]) * b) / d, (a * (p3[1] - p4[1]) - (p1[1] - p2[1]) * b) / d];
}

// A line moved sideways by its perpendicular distance
function offsetLine([p1, p2], distance) {
  const length = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
  const nx = (-(p2[1] - p1[1]) / length) * distance;
  const ny = ((p2[0] - p1[0]) / length) * distance;
  return [[p1[0] + nx, p1[1] + ny], [p2[0] + nx, p2[1] + ny]];
}

function letterA(a) {
  const cx = a + W / 2;
  const left = [[a, B], [cx - TITLE_A_APEX, T]];
  const right = [[cx + TITLE_A_APEX, T], [a + W, B]];
  const leftIn = offsetLine(left, S);
  const rightIn = offsetLine(right, S);
  const barTop = B - TITLE_A_BAR;
  const barBottom = barTop + S;
  const outer = [
    left[0], left[1], right[0], right[1],
    [xAt(...rightIn, B), B], [xAt(...rightIn, barBottom), barBottom],
    [xAt(...leftIn, barBottom), barBottom], [xAt(...leftIn, B), B],
  ];
  const counter = [crossing(leftIn, rightIn), [xAt(...rightIn, barTop), barTop], [xAt(...leftIn, barTop), barTop]];
  return [outer, counter];
}

function letterR(r) {
  const bowl = T + TITLE_R_BOWL;
  const legTop = [r + TITLE_R_LEG, bowl];
  const legLine = [legTop, [r + W, B]];
  const legIn = offsetLine(legLine, S);
  const outer = [
    [r, B], [r, T], [r + W - CH, T], [r + W, T + CH], [r + W, bowl - CH], [r + W - CH, bowl],
    legTop, [r + W, B], [xAt(...legIn, B), B], [xAt(...legIn, bowl), bowl], [r + S, bowl], [r + S, B],
  ];
  const hole = [
    [r + S, T + S], [r + W - S - INNER_CH, T + S], [r + W - S, T + S + INNER_CH],
    [r + W - S, bowl - S - INNER_CH], [r + W - S - INNER_CH, bowl - S], [r + S, bowl - S],
  ];
  return [outer, hole];
}

function letterC(c) {
  return [[
    [c + W, T], [c + CH, T], [c, T + CH], [c, B - CH], [c + CH, B], [c + W, B],
    [c + W, B - S], [c + S + INNER_CH, B - S], [c + S, B - S - INNER_CH],
    [c + S, T + S + INNER_CH], [c + S + INNER_CH, T + S], [c + W, T + S],
  ]];
}

// The O as one solid piece with its lower right corner still in formwork
function letterO(o) {
  const [cutW, cutH] = TITLE_FORM_CUT;
  const cutX = o + W - cutW;
  const cutY = B - cutH;
  const solid = [
    [o + CH, T], [o + W - CH, T], [o + W, T + CH], [o + W, cutY], [o + W - S, cutY],
    [o + W - S, T + S + INNER_CH], [o + W - S - INNER_CH, T + S], [o + S + INNER_CH, T + S], [o + S, T + S + INNER_CH],
    [o + S, B - S - INNER_CH], [o + S + INNER_CH, B - S], [cutX, B - S], [cutX, B], [o + CH, B], [o, B - CH], [o, T + CH],
  ];
  const form = [
    [cutX, B - S], [cutX, B], [o + W - CH, B], [o + W, B - CH], [o + W, cutY], [o + W - S, cutY],
    [o + W - S, B - S - INNER_CH], [o + W - S - INNER_CH, B - S],
  ];
  return { solid: [solid], form };
}

// Seeded strokes of the ARCO title: kind ink (filled), echo, pencil, wire, scaffold or dim; order is draw-in order
export function titleStrokes(seed = TITLE_SEED) {
  const rng = sketchRng(seed);
  const strokes = [];
  let order = 0;
  const add = (kind, d, width, step = true, fill = false) => {
    strokes.push({ kind, d, width: sketchWeight(rng, width), order, ...(fill ? { fill: true } : {}) });
    if (step) order++;
  };
  const crisp = (kind, points, width, step = false) => add(kind, polygonPath([points]).replace(/Z$/, ''), width, step);
  const [viewW] = TITLE_VIEW;

  // Construction first: capline, baseline, midline, letter edges
  for (const y of [T, B]) add('pencil', inkLine(rng, 45, y, viewW - 45, y, { overshoot: TITLE_GUIDE_RUN, bow: 0.002 }), TITLE_PENCIL, false);
  add('pencil', inkLine(rng, 70, (T + B) / 2, viewW - 70, (T + B) / 2, { overshoot: TITLE_GUIDE_RUN, bow: 0.002 }), TITLE_PENCIL * 0.8);
  for (let index = 0; index < 4; index++) {
    for (const x of [letterX(index), letterX(index) + W]) add('pencil', inkLine(rng, x, T - 30, x, B + 26, { overshoot: [4, 18], bow: 0.004 }), TITLE_PENCIL * 0.8, false);
  }
  // The A's legs carried on as construction past the apex
  const apex = letterX(0) + W / 2;
  add('pencil', inkLine(rng, apex - TITLE_A_APEX, T, apex - TITLE_A_APEX * 3.2, T - 54, { overshoot: [0, 6] }), TITLE_PENCIL, false);
  add('pencil', inkLine(rng, apex + TITLE_A_APEX, T, apex + TITLE_A_APEX * 3.2, T - 54, { overshoot: [0, 6] }), TITLE_PENCIL);

  // Letters: a thin outline traced, then the solid fill
  const o = letterO(letterX(3));
  const letters = [letterA(letterX(0)), letterR(letterX(1)), letterC(letterX(2)), o.solid];
  for (const rings of letters) {
    const d = polygonPath(rings);
    add('echo', d, TITLE_OUTLINE, false);
    add('ink', d, TITLE_OUTLINE, true, true);
  }

  // Formwork on the O's corner: crisp outline, board joints, all closed
  add('wire', polygonPath([o.form]), TITLE_FORM_LINE, false, true);
  const [cutW, cutH] = TITLE_FORM_CUT;
  const formRight = letterX(3) + W;
  const midJoint = (formRight - cutW + formRight - CH) / 2;
  crisp('wire', [[midJoint, B - S], [midJoint, B]], TITLE_FORM_LINE * 0.45);
  crisp('wire', [[formRight - S, (B - cutH + B - CH) / 2], [formRight, (B - cutH + B - CH) / 2]], TITLE_FORM_LINE * 0.45);
  const innerCorner = [formRight - S - INNER_CH / 2, B - S - INNER_CH / 2];
  const outerCorner = [formRight - CH / 2, B - CH / 2];
  crisp('wire', [innerCorner, outerCorner], TITLE_FORM_LINE * 0.45);
  order++;

  // Scaffold beside the formwork: poles, lifts, braces, ties, every end on a node
  const { left, right, levels, lift } = TITLE_SCAFFOLD;
  const lifts = Array.from({ length: levels + 1 }, (unused, index) => B - index * lift);
  for (const x of [left, right]) crisp('scaffold', [[x, B], [x, lifts[levels]]], TITLE_SCAFFOLD_LINE);
  for (const y of lifts) crisp('scaffold', [[left, y], [right, y]], TITLE_SCAFFOLD_LINE);
  for (let index = 0; index < levels; index++) {
    const [from, to] = index % 2 ? [left, right] : [right, left];
    crisp('scaffold', [[from, lifts[index]], [to, lifts[index + 1]]], TITLE_SCAFFOLD_LINE * 0.7);
  }
  for (const y of lifts.slice(1, 3)) crisp('scaffold', [[formRight, y], [left, y]], TITLE_SCAFFOLD_LINE * 0.7);
  crisp('scaffold', [[left - 8, B], [right + 8, B]], TITLE_SCAFFOLD_LINE * 1.3, true);

  // Dimensions: width under the word, height down the left side
  const dimRight = letterX(3) + W;
  const dimY = B + 46;
  for (const x of [TITLE_LEFT, dimRight]) {
    add('dim', inkLine(rng, x, B + 14, x, dimY + 14, { overshoot: [0, 3] }), TITLE_DIM * 0.7, false);
    add('dim', inkLine(rng, x - TITLE_TICK, dimY + TITLE_TICK, x + TITLE_TICK, dimY - TITLE_TICK, { overshoot: [0, 1] }), TITLE_DIM * 1.4, false);
  }
  add('dim', inkLine(rng, TITLE_LEFT, dimY, dimRight, dimY, { overshoot: [8, 16], bow: 0.002 }), TITLE_DIM);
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
      { key: 'width', x: (TITLE_LEFT + dimRight) / 2, y: dimY - 8, rotate: 0 },
      { key: 'height', x: dimX - 8, y: (T + B) / 2, rotate: -90 },
    ],
  };
}
