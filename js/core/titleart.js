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
export const TITLE_FIRST_MS = 150; // the A starts after the guides, ms
export const TITLE_NEXT_AT = 0.4; // next letter starts this far into the last
export const TITLE_LETTERS = ['A', 'R', 'C', 'O']; // build order
export const TITLE_SEAM = 5; // pieces overlap so no seam shows
export const TITLE_R_FOLD_DEG = 55; // R leg starts tucked under the bowl
export const TITLE_C_SWING_DEG = 100; // C's curved side starts this far round
export const TITLE_C_RADIUS = 85; // compass radius from the C's centre
export const TITLE_CRANE = { jibY: 70, mastTop: 44, tip: 790, back: 976, drop: 55, hook: 10 }; // crane over the O, units
export const TITLE_SCRIBBLE = 9; // points in the R's pencil scribble
export const TITLE_SCRIBBLE_MARGIN = 7; // scribble keeps off the counter's edges
export const TITLE_MEASURE_STEP = 17; // spacing of measure ticks over the R

const W = TITLE_LETTER_W;
const T = TITLE_CAP;
const B = TITLE_BASE;
const S = TITLE_STROKE;
const CH = TITLE_CHAMFER;
const INNER_CH = Math.max(0, CH - S * (2 - Math.SQRT2)); // chamfer left on the inside edge
const letterX = (index) => TITLE_LEFT + index * (W + TITLE_LETTER_GAP);
const round = (value) => Math.round(value * 10) / 10;

// Smooth line that never leaves the hull of its points
function hullPath(points) {
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  let path = `M${round(points[0][0])} ${round(points[0][1])}`;
  for (let index = 1; index < points.length - 1; index++) {
    const [x, y] = mid(points[index], points[index + 1]);
    path += `Q${round(points[index][0])} ${round(points[index][1])} ${round(x)} ${round(y)}`;
  }
  const last = points[points.length - 1];
  return `${path}L${round(last[0])} ${round(last[1])}`;
}

// Point moved inside the R's counter, kept margin off every edge
function insideCounter([x, y], [left, top, right, bottom], margin) {
  const lean = margin * Math.SQRT2;
  const px = Math.min(Math.max(x, left + margin), right - margin);
  const py = Math.min(Math.max(y, top + margin), bottom - margin);
  const topCut = right - top - INNER_CH - lean;
  const bottomCut = right + bottom - INNER_CH - lean;
  return [Math.min(px, py + topCut, bottomCut - py), py];
}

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

// R as its body and its leg, which folds out last
function letterR(r) {
  const bowl = T + TITLE_R_BOWL;
  const legTop = [r + TITLE_R_LEG, bowl];
  const legLine = [legTop, [r + W, B]];
  const legIn = offsetLine(legLine, S);
  const body = [
    [r, B], [r, T], [r + W - CH, T], [r + W, T + CH], [r + W, bowl - CH], [r + W - CH, bowl],
    [r + S, bowl], [r + S, B],
  ];
  const hole = [
    [r + S, T + S], [r + W - S - INNER_CH, T + S], [r + W - S, T + S + INNER_CH],
    [r + W - S, bowl - S - INNER_CH], [r + W - S - INNER_CH, bowl - S], [r + S, bowl - S],
  ];
  const tuck = bowl - TITLE_SEAM;
  const leg = [[xAt(...legLine, tuck), tuck], [r + W, B], [xAt(...legIn, B), B], [xAt(...legIn, tuck), tuck]];
  const hinge = [(xAt(...legIn, bowl) + legTop[0]) / 2, bowl];
  return { body: [body, hole], leg: [leg], hinge, bowl, hole };
}

// The R's counter ring, for checks
export const titleCounter = () => letterR(letterX(1)).hole;

// C as its two arms and the curved side that swings into place
function letterC(c) {
  const split = c + S + INNER_CH;
  const lap = split + TITLE_SEAM;
  const side = [
    [lap, T], [c + CH, T], [c, T + CH], [c, B - CH], [c + CH, B], [lap, B],
    [lap, B - S], [c + S + INNER_CH, B - S], [c + S, B - S - INNER_CH],
    [c + S, T + S + INNER_CH], [c + S + INNER_CH, T + S], [lap, T + S],
  ];
  const arms = [[[split, T], [c + W, T], [c + W, T + S], [split, T + S]], [[split, B - S], [c + W, B - S], [c + W, B], [split, B]]];
  return { arms, side: [side], pivot: [c + TITLE_C_RADIUS, (T + B) / 2] };
}

// The O: its top lowered by the crane, the rest cast, the lower right corner still in formwork
function letterO(o) {
  const [cutW, cutH] = TITLE_FORM_CUT;
  const cutX = o + W - cutW;
  const cutY = B - cutH;
  const ty = T + S + INNER_CH;
  const top = [
    [o, T + CH], [o + CH, T], [o + W - CH, T], [o + W, T + CH], [o + W, ty], [o + W - S, ty],
    [o + W - S, T + S + INNER_CH], [o + W - S - INNER_CH, T + S], [o + S + INNER_CH, T + S], [o + S, T + S + INNER_CH], [o + S, ty], [o, ty],
  ];
  const lap = ty - TITLE_SEAM;
  const left = [[o, lap], [o + S, lap], [o + S, B - S - INNER_CH], [o + S + INNER_CH, B - S], [cutX, B - S], [cutX, B], [o + CH, B], [o, B - CH]];
  const right = [[o + W - S, lap], [o + W, lap], [o + W, cutY], [o + W - S, cutY]];
  const form = [
    [cutX, B - S], [cutX, B], [o + W - CH, B], [o + W, B - CH], [o + W, cutY], [o + W - S, cutY],
    [o + W - S, B - S - INNER_CH], [o + W - S - INNER_CH, B - S],
  ];
  return { top: [top], cast: [left, right], form };
}

// Seeded strokes of the ARCO title, built letter by letter
// Each stroke: kind, start (at, ms), length (dur, ms), motion (draw, drawfill, pour, turn, lower, reel)
export function titleStrokes(seed = TITLE_SEED) {
  const rng = sketchRng(seed);
  const strokes = [];
  let building = null;
  const add = (kind, d, width, at, dur, motion = 'draw', extra = {}) => {
    strokes.push({ kind, d, width: sketchWeight(rng, width), at: Math.round(at), dur: Math.round(dur), motion, ...extra, ...(building ? { letter: building } : {}) });
  };
  const crisp = (points) => polygonPath([points]).replace(/Z$/, '');
  const pencil = (x1, y1, x2, y2, options) => inkLine(rng, x1, y1, x2, y2, options);
  const [viewW] = TITLE_VIEW;
  const edges = (index, at) => {
    for (const x of [letterX(index), letterX(index) + W]) add('pencil', pencil(x, T - 30, x, B + 26, { overshoot: [4, 18], bow: 0.004 }), TITLE_PENCIL * 0.8, at, 300);
  };
  // Outline sketched, then the fill; a moving piece carries both
  const letter = (rings, at, sketchMs, fillAt, fillMs, motion = null, extra = {}) => {
    const d = polygonPath(rings);
    add('echo', d, TITLE_OUTLINE, at, sketchMs, motion || 'draw', extra);
    add('ink', d, TITLE_OUTLINE, fillAt, fillMs, motion || 'pour', { fill: true, ...extra });
  };

  // Shared guides: capline, baseline, midline
  for (const y of [T, B]) add('pencil', pencil(45, y, viewW - 45, y, { overshoot: TITLE_GUIDE_RUN, bow: 0.002 }), TITLE_PENCIL, 0, 500);
  add('pencil', pencil(70, (T + B) / 2, viewW - 70, (T + B) / 2, { overshoot: TITLE_GUIDE_RUN, bow: 0.002 }), TITLE_PENCIL * 0.8, 120, 500);

  // A: edges, apex lines and the height dimension, pencil outline, then the fill pours in
  building = 'A';
  const a = 0;
  edges(0, a);
  const apex = letterX(0) + W / 2;
  add('pencil', pencil(apex - TITLE_A_APEX, T, apex - TITLE_A_APEX * 3.2, T - 54, { overshoot: [0, 6] }), TITLE_PENCIL, a + 150, 300);
  add('pencil', pencil(apex + TITLE_A_APEX, T, apex + TITLE_A_APEX * 3.2, T - 54, { overshoot: [0, 6] }), TITLE_PENCIL, a + 200, 300);
  const dimX = TITLE_LEFT - 46;
  for (const y of [T, B]) {
    add('dim', pencil(TITLE_LEFT - 14, y, dimX - 14, y, { overshoot: [0, 3] }), TITLE_DIM * 0.7, a + 100, 250);
    add('dim', pencil(dimX - TITLE_TICK, y + TITLE_TICK, dimX + TITLE_TICK, y - TITLE_TICK, { overshoot: [0, 1] }), TITLE_DIM * 1.4, a + 300, 150);
  }
  add('dim', pencil(dimX, T, dimX, B, { overshoot: [8, 16], bow: 0.002 }), TITLE_DIM, a + 200, 400);
  letter(letterA(letterX(0)), a + 200, 450, a + 600, 380);

  // R: scribble and measure marks, body outline and fill, then the leg folds out
  building = 'R';
  const r = 0;
  const rx = letterX(1);
  const rLetter = letterR(rx);
  edges(1, r);
  const [holeLeft, holeTop] = rLetter.hole[0];
  const [holeRight, holeBottom] = [rLetter.hole[2][0], rLetter.hole[4][1]];
  const counterBox = [holeLeft, holeTop, holeRight, holeBottom];
  const scribble = Array.from({ length: TITLE_SCRIBBLE }, (unused, index) => insideCounter([
    holeLeft + 8 + ((holeRight - holeLeft - 16) * index) / (TITLE_SCRIBBLE - 1) + rng.range(-4, 4),
    index % 2 ? holeBottom - 8 + rng.range(-3, 2) : holeTop + 8 + rng.range(-2, 3),
  ], counterBox, TITLE_SCRIBBLE_MARGIN));
  add('pencil', hullPath(scribble), TITLE_PENCIL * 0.75, r + 60, 260, 'draw', { scribble: true });
  for (let x = rx; x <= rx + W + 0.5; x += TITLE_MEASURE_STEP) {
    const tall = Math.round((x - rx) / TITLE_MEASURE_STEP) % 5 === 0;
    add('dim', pencil(x, T - 6, x, T - (tall ? 18 : 12), { overshoot: [0, 1] }), TITLE_DIM * 0.6, r + 80 + ((x - rx) / W) * 220, 90);
  }
  const bowlDim = rx + W + 16;
  add('dim', pencil(bowlDim, T, bowlDim, rLetter.bowl, { overshoot: [4, 8] }), TITLE_DIM * 0.8, r + 200, 250);
  for (const y of [T, rLetter.bowl]) add('dim', pencil(bowlDim - TITLE_TICK * 0.7, y + TITLE_TICK * 0.7, bowlDim + TITLE_TICK * 0.7, y - TITLE_TICK * 0.7, { overshoot: [0, 1] }), TITLE_DIM * 1.2, r + 380, 120);
  letter(rLetter.body, r + 150, 350, r + 430, 260);
  letter(rLetter.leg, r + 640, 360, r + 640, 360, 'turn', { turn: TITLE_R_FOLD_DEG, origin: rLetter.hinge.map(round) });

  // C: arms cast, then the compass radius swings round and the curved side follows it into place
  building = 'C';
  const c = 0;
  const cx = letterX(2);
  const cLetter = letterC(cx);
  edges(2, c);
  letter(cLetter.arms, c + 80, 300, c + 300, 240);
  const [px, py] = cLetter.pivot;
  const swing = { turn: TITLE_C_SWING_DEG, origin: [round(px), round(py)] };
  const arc = [];
  for (let step = 0; step <= 12; step++) {
    const angle = Math.PI + ((TITLE_C_SWING_DEG + 4) * (1 - step / 12) - 4) * (Math.PI / 180);
    arc.push([px + Math.cos(angle) * TITLE_C_RADIUS * (1 + rng.range(-0.006, 0.006)), py + Math.sin(angle) * TITLE_C_RADIUS]);
  }
  add('pencil', crisp([[px - 6, py - 6], [px + 6, py + 6]]) + crisp([[px - 6, py + 6], [px + 6, py - 6]]), TITLE_PENCIL, c + 300, 150);
  add('pencil', smoothPath(arc), TITLE_PENCIL * 0.8, c + 360, 560, 'erase');
  add('pencil', crisp([[px, py], [cx - 10, py]]), TITLE_PENCIL * 0.8, c + 360, 560, 'turn', swing);
  letter(cLetter.side, c + 360, 560, c + 360, 560, 'turn', swing);

  // O: cast below, the formwork corner, the scaffold
  building = 'O';
  const o = 0;
  const ox = letterX(3);
  const oLetter = letterO(ox);
  edges(3, o);
  letter(oLetter.cast, o + 50, 350, o + 300, 280);
  add('wire', polygonPath([oLetter.form]), TITLE_FORM_LINE, o + 300, 400, 'drawfill', { fill: true });
  const [cutW, cutH] = TITLE_FORM_CUT;
  const formRight = ox + W;
  const midJoint = (formRight - cutW + formRight - CH) / 2;
  add('wire', crisp([[midJoint, B - S], [midJoint, B]]), TITLE_FORM_LINE * 0.45, o + 450, 150);
  add('wire', crisp([[formRight - S, (B - cutH + B - CH) / 2], [formRight, (B - cutH + B - CH) / 2]]), TITLE_FORM_LINE * 0.45, o + 480, 150);
  add('wire', crisp([[formRight - S - INNER_CH / 2, B - S - INNER_CH / 2], [formRight - CH / 2, B - CH / 2]]), TITLE_FORM_LINE * 0.45, o + 510, 150);
  const { left, right, levels, lift } = TITLE_SCAFFOLD;
  const lifts = Array.from({ length: levels + 1 }, (unused, index) => B - index * lift);
  for (const x of [left, right]) add('scaffold', crisp([[x, B], [x, lifts[levels]]]), TITLE_SCAFFOLD_LINE, o + 100, 300);
  lifts.forEach((y, index) => add('scaffold', crisp([[left, y], [right, y]]), TITLE_SCAFFOLD_LINE, o + 150 + index * 50, 150));
  for (let index = 0; index < levels; index++) {
    const [from, to] = index % 2 ? [left, right] : [right, left];
    add('scaffold', crisp([[from, lifts[index]], [to, lifts[index + 1]]]), TITLE_SCAFFOLD_LINE * 0.7, o + 200 + index * 50, 150);
  }
  for (const y of lifts.slice(1, 3)) add('scaffold', crisp([[formRight, y], [left, y]]), TITLE_SCAFFOLD_LINE * 0.7, o + 350, 150);
  add('scaffold', crisp([[left - 8, B], [right + 8, B]]), TITLE_SCAFFOLD_LINE * 1.3, o + 100, 200);

  // The tower carries on up as a crane mast, its jib out over the O
  const { jibY, mastTop, tip, back, drop, hook } = TITLE_CRANE;
  const towerTop = lifts[levels];
  const crane = o + 380;
  for (const x of [left, right]) add('scaffold', crisp([[x, towerTop], [x, jibY]]), TITLE_SCAFFOLD_LINE, crane, 220);
  for (let y = towerTop, flip = 0; y - lift / 2 >= jibY; y -= lift / 2, flip++) {
    add('scaffold', crisp(flip % 2 ? [[left, y], [right, y - lift / 2]] : [[right, y], [left, y - lift / 2]]), TITLE_SCAFFOLD_LINE * 0.6, crane + 60, 120);
  }
  const mast = (left + right) / 2;
  add('scaffold', crisp([[left, jibY], [mast, mastTop], [right, jibY]]), TITLE_SCAFFOLD_LINE, crane + 180, 150);
  add('scaffold', crisp([[tip, jibY], [back, jibY]]), TITLE_SCAFFOLD_LINE * 1.2, crane + 200, 220);
  add('scaffold', crisp([[tip, jibY], [mast, mastTop], [back, jibY]]), TITLE_SCAFFOLD_LINE * 0.6, crane + 260, 200);
  add('scaffold', polygonPath([[[back - 14, jibY], [back, jibY], [back, jibY + 14], [back - 14, jibY + 14]]]), TITLE_SCAFFOLD_LINE, crane + 260, 120, 'drawfill', { fill: true });
  const hookX = ox + W / 2;
  add('scaffold', polygonPath([[[hookX - 7, jibY - 3], [hookX + 7, jibY - 3], [hookX + 7, jibY + 4], [hookX - 7, jibY + 4]]]), TITLE_SCAFFOLD_LINE * 0.8, crane + 240, 120);

  // The crane lowers the top of the O; the cable pays out as it goes
  const cableTop = jibY + 4;
  const cableEnd = T - hook;
  const lower = o + 700;
  const lowerMs = 520;
  add('wire', crisp([[hookX, cableTop], [hookX, cableEnd]]), TITLE_FORM_LINE * 0.4, lower, lowerMs, 'reel', { reel: round((cableEnd - cableTop - drop) / (cableEnd - cableTop) * 1000) / 1000, origin: [hookX, cableTop] });
  const slings = `M${hookX - 6} ${cableEnd}L${hookX + 6} ${cableEnd}M${hookX - 6} ${cableEnd}L${hookX - 22} ${T}M${hookX + 6} ${cableEnd}L${hookX + 22} ${T}`;
  add('wire', slings, TITLE_FORM_LINE * 0.45, lower, lowerMs, 'lower', { drop });
  letter(oLetter.top, lower, lowerMs, lower, lowerMs, 'lower', { drop });

  // Width dimension under the word, drawn while the O goes up
  const dimRight = ox + W;
  const dimY = B + 46;
  for (const x of [TITLE_LEFT, dimRight]) {
    add('dim', pencil(x, B + 14, x, dimY + 14, { overshoot: [0, 3] }), TITLE_DIM * 0.7, o + 500, 200);
    add('dim', pencil(x - TITLE_TICK, dimY + TITLE_TICK, x + TITLE_TICK, dimY - TITLE_TICK, { overshoot: [0, 1] }), TITLE_DIM * 1.4, o + 750, 120);
  }
  add('dim', pencil(TITLE_LEFT, dimY, dimRight, dimY, { overshoot: [8, 16], bow: 0.002 }), TITLE_DIM, o + 550, 500);

  const labels = [
    { key: 'height', x: dimX - 8, y: (T + B) / 2, rotate: -90, at: a + 500, dur: 300, letter: 'A' },
    { key: 'width', x: (TITLE_LEFT + dimRight) / 2, y: dimY - 8, rotate: 0, at: o + 900, dur: 300, letter: 'O' },
  ];

  // Each letter starts part way into the one before it
  const items = [...strokes, ...labels];
  const span = (key) => Math.max(...items.filter((item) => item.letter === key).map((item) => item.at + item.dur));
  const starts = {};
  TITLE_LETTERS.forEach((key, index) => {
    const before = TITLE_LETTERS[index - 1];
    starts[key] = before ? Math.round(starts[before] + span(before) * TITLE_NEXT_AT) : TITLE_FIRST_MS;
  });
  const spans = Object.fromEntries(TITLE_LETTERS.map((key) => [key, span(key)]));
  for (const item of items) if (item.letter) item.at += starts[item.letter];
  const total = Math.max(...items.map((item) => item.at + item.dur));
  return { strokes, labels, total, starts, spans };
}
