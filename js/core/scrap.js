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

export const PAPER_TONE = [[240, 248], [237, 245], [228, 238]]; // clean cut paper red, green, blue ranges
export const PAPER_FIBRES = [14, 26]; // faint fibres on clean paper
export const PAPER_WEAR = [5, 10]; // worn corner size, units
export const PAPER_INSET = [[0, 12], [0, 16]]; // clean paper size change across and down, units
export const PENCIL_MARKS = ['tick', 'cross', 'dash', 'ring', 'number']; // small pencil details
export const NOTEBOOK_TONE = [[230, 240], [228, 237], [216, 228]]; // recycled paper red, green, blue ranges
export const NOTEBOOK_RULE = [[17, 22], [13, 17]]; // ruled line and grid spacing ranges, units
export const NOTEBOOK_CHANCE = { grid: 0.4, margin: 0.5, hole: 0.45, smudge: 0.5, print: 0.45 }; // odds of each notebook detail
export const NOTEBOOK_FLECKS = [10, 22]; // recycled flecks
export const CARD_KRAFT = [[176, 196], [134, 152], [88, 104]]; // kraft card red, green, blue ranges
export const CARD_VELVET = ['#1f2f5c', '#24483a', '#5c1f2c', '#3e2752', '#1d4a52']; // velvet card colours
export const CARD_VELVET_CHANCE = 0.5; // share of players whose cards are velvet
export const CARD_CRINKLES = [1, 2]; // crinkle highlights in the sleeve

const toneOf = (rng, ranges) => `rgb(${ranges.map(([low, high]) => Math.round(rng.range(low, high))).join(', ')})`;
// A spot away from the badge in the middle
function edgeSpot(rng, w, h, m, pad) {
  const side = Math.floor(rng.range(0, 4));
  const along = (span) => rng.range(m + pad, span - m - pad);
  const near = (span, far) => (far ? span - m - pad - rng.range(0, 14) : m + pad + rng.range(0, 14));
  return side < 2 ? [along(w), near(h, side === 1)] : [near(w, side === 3), along(h)];
}

// Clean cut paper for a stamp: straight edges, one softly worn corner, an off-white tone, fibres and one pencil mark
export function cutPaper(key) {
  const rng = sketchRng(`paper:${key}`);
  const [w, h] = SCRAP_VIEW;
  const m = SCRAP_MARGIN;
  const [ix, iy] = PAPER_INSET.map(([low, high]) => rng.range(low, high));
  const box = [m + ix, m + iy, w - m - ix, h - m - iy];
  const worn = Math.floor(rng.range(0, 4));
  const wear = rng.range(PAPER_WEAR[0], PAPER_WEAR[1]);
  const corners = [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]];
  const outline = [];
  corners.forEach((corner, index) => {
    if (index !== worn) {
      outline.push(corner);
      return;
    }
    // Worn corner: a soft rounded cut with a little fray
    const before = corners[(index + 3) % 4];
    const after = corners[(index + 1) % 4];
    const toward = (to, distance) => {
      const length = Math.hypot(to[0] - corner[0], to[1] - corner[1]);
      return [corner[0] + ((to[0] - corner[0]) / length) * distance, corner[1] + ((to[1] - corner[1]) / length) * distance];
    };
    for (let step = 0; step <= 4; step++) {
      const t = step / 4;
      const from = toward(before, wear * (1 - t));
      const to = toward(after, wear * t);
      const bow = Math.sin(t * Math.PI) * wear * 0.35 + rng.range(-0.5, 0.5);
      const mid = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
      outline.push([mid[0] + ((w / 2 - mid[0]) / w) * bow, mid[1] + ((h / 2 - mid[1]) / h) * bow]);
    }
  });
  const fibres = Array.from({ length: between(rng, PAPER_FIBRES) }, () => ({
    x: round(rng.range(box[0] + 6, box[2] - 6)),
    y: round(rng.range(box[1] + 6, box[3] - 6)),
    length: round(rng.range(4, 12)),
    angle: round(rng.range(0, 180)),
    bend: round(rng.range(-2, 2)),
    opacity: round(rng.range(0.08, 0.2) * 100) / 100,
  }));
  const [x, y] = edgeSpot(rng, w, h, m + ix, 22);
  return {
    outline: outline.map(([px, py]) => [round(px), round(py)]),
    box: box.map(round),
    worn,
    tone: toneOf(rng, PAPER_TONE),
    fibres,
    mark: { kind: PENCIL_MARKS[Math.floor(rng.range(0, PENCIL_MARKS.length))], x: round(x), y: round(y), turn: round(rng.range(-20, 20)), number: 1 + Math.floor(rng.range(0, 9)) },
    tilt: round(rng.range(-SCRAP_TILT_DEG, SCRAP_TILT_DEG) * 0.6),
  };
}

// Recycled notebook paper for a sticker: ruled lines or a grid, maybe a margin, a punched hole, a smudge or print showing through
export function notebookPage(key) {
  const rng = sketchRng(`notebook:${key}`);
  const [w, h] = SCRAP_VIEW;
  const m = SCRAP_MARGIN;
  const grid = rng.next() < NOTEBOOK_CHANCE.grid;
  const spacing = round(rng.range(...NOTEBOOK_RULE[grid ? 1 : 0]));
  const margin = rng.next() < NOTEBOOK_CHANCE.margin ? round(m + rng.range(30, 44)) : null;
  const holeCorner = Math.floor(rng.range(0, 4));
  const hole = rng.next() < NOTEBOOK_CHANCE.hole ? { x: round(holeCorner % 3 === 0 ? m + rng.range(14, 20) : w - m - rng.range(14, 20)), y: round(holeCorner < 2 ? m + rng.range(14, 22) : h - m - rng.range(14, 22)), r: round(rng.range(6, 8.5)) } : null;
  const [sx, sy] = edgeSpot(rng, w, h, m, 40);
  const smudge = rng.next() < NOTEBOOK_CHANCE.smudge ? { x: round(sx), y: round(sy), rx: round(rng.range(16, 30)), ry: round(rng.range(7, 13)), turn: round(rng.range(-40, 40)) } : null;
  const printTop = rng.range(m + 30, h - m - 120);
  const print = rng.next() < NOTEBOOK_CHANCE.print ? Array.from({ length: 4 + Math.floor(rng.range(0, 4)) }, (unused, line) => ({ y: round(printTop + line * 11), x: round(m + 30 + rng.range(0, 10)), width: round(rng.range(90, 200)) })) : [];
  const flecks = Array.from({ length: between(rng, NOTEBOOK_FLECKS) }, () => ({ x: round(rng.range(m + 4, w - m - 4)), y: round(rng.range(m + 4, h - m - 4)), r: round(rng.range(0.5, 1.3)), opacity: round(rng.range(0.15, 0.4) * 100) / 100 }));
  return { box: [m, m, w - m, h - m], grid, spacing, margin, hole, smudge, print, flecks, tone: toneOf(rng, NOTEBOOK_TONE), tilt: round(rng.range(-SCRAP_TILT_DEG, SCRAP_TILT_DEG)) };
}

// Retail pin card: kraft or velvet by player, a hanging slot, a small ARCO mark, a clear sleeve with crinkles
export function pinCard(key, playerKey) {
  const owner = sketchRng(`card:${playerKey}`);
  const velvet = owner.next() < CARD_VELVET_CHANCE;
  const colour = velvet ? CARD_VELVET[Math.floor(owner.range(0, CARD_VELVET.length))] : toneOf(owner, CARD_KRAFT);
  const rng = sketchRng(`card:${key}`);
  const [w, h] = SCRAP_VIEW;
  const m = SCRAP_MARGIN;
  const box = [m + 4, m, w - m - 4, h - m];
  const sleeve = [box[0] + 16, box[1] + 50, box[2] - 16, box[3] - 30];
  const crinkles = Array.from({ length: between(rng, CARD_CRINKLES) }, () => {
    const start = [rng.range(sleeve[0] + 10, sleeve[2] - 60), rng.range(sleeve[1] + 10, sleeve[3] - 40)];
    const points = [start];
    for (let step = 0; step < 5; step++) {
      const last = points.at(-1);
      points.push([last[0] + rng.range(6, 12), last[1] + rng.range(-6, 9)]);
    }
    return points.map(([x, y]) => [round(x), round(y)]);
  });
  return { box, sleeve, velvet, colour, slot: { x: round(w / 2), y: round(box[1] + 22) }, crinkles, glare: round(rng.range(-0.15, 0.15) * 100) / 100, tilt: round(rng.range(-SCRAP_TILT_DEG, SCRAP_TILT_DEG) * 0.5) };
}
