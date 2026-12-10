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
export const PENCIL_MARKS = ['tick', 'cross', 'dash', 'number']; // small pencil details
export const PENCIL_REACH = 10; // half size of a pencil mark, units
export const SCRAP_ART_SHARE = { pin: 0.6, other: 0.66 }; // art width share of the scrap, as in css/profile.css
export const SCRAP_PIN_DROP = 0.06; // pin art pushed down, share of the scrap width, as in css/profile.css
export const SCRAP_ART_PAD = 4; // clear gap kept round the art for paper marks, units
export const NOTEBOOK_SMUDGE = [[12, 22], [6, 10]]; // smudge half width and half height ranges, units
export const NOTEBOOK_PRINT_GAP = 11; // print through line spacing, units
export const MARK_TRIES = 40; // spots tried before a mark falls back or is left out
export const NOTEBOOK_TONE = [[230, 240], [228, 237], [216, 228]]; // recycled paper red, green, blue ranges
export const NOTEBOOK_RULE = [[17, 22], [13, 17]]; // ruled line and grid spacing ranges, units
export const NOTEBOOK_CHANCE = { grid: 0.4, margin: 0.5, hole: 0.45, smudge: 0.5, print: 0.45 }; // odds of each notebook detail
export const NOTEBOOK_FLECKS = [10, 22]; // recycled flecks
export const CARD_KRAFT = [[176, 196], [134, 152], [88, 104]]; // kraft card red, green, blue ranges
export const CARD_VELVET = ['#1f2f5c', '#24483a', '#5c1f2c', '#3e2752', '#1d4a52']; // velvet card colours
export const CARD_VELVET_CHANCE = 0.5; // share of players whose cards are velvet
export const CARD_CRINKLES = [1, 2]; // soft crinkle bands in the sleeve
export const CARD_CRINKLE_LENGTH = [60, 100]; // crinkle band length range, units

// The badge art's box in scrap units: centred, square; a pin's sits lower
export function artBox(style) {
  const [w, h] = SCRAP_VIEW;
  const size = w * (style === 'pin' ? SCRAP_ART_SHARE.pin : SCRAP_ART_SHARE.other);
  const top = style === 'pin' ? w * SCRAP_PIN_DROP : 0;
  const middle = top + (h - top) / 2;
  return [(w - size) / 2, middle - size / 2, (w + size) / 2, middle + size / 2];
}

// True when a mark of this reach at x, y stays off the art and its gap
export const clearOfArt = (art, x, y, reach = 0) => {
  const gap = SCRAP_ART_PAD + reach;
  return x < art[0] - gap || x > art[2] + gap || y < art[1] - gap || y > art[3] + gap;
};

// A spot on the paper clear of the art, or null when none was found
function marginSpot(rng, box, art, reach) {
  for (let tries = 0; tries < MARK_TRIES; tries++) {
    const x = rng.range(box[0] + reach, box[2] - reach);
    const y = rng.range(box[1] + reach, box[3] - reach);
    if (clearOfArt(art, x, y, reach)) return [x, y];
  }
  return null;
}

const toneOf = (rng, ranges) => `rgb(${ranges.map(([low, high]) => Math.round(rng.range(low, high))).join(', ')})`;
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
  const art = artBox('stamp');
  const fibres = Array.from({ length: between(rng, PAPER_FIBRES) }, () => {
    const length = rng.range(4, 12);
    const spot = marginSpot(rng, [box[0] + 6, box[1] + 6, box[2] - 6, box[3] - 6], art, length / 2);
    return spot && { x: round(spot[0]), y: round(spot[1]), length: round(length), angle: round(rng.range(0, 180)), bend: round(rng.range(-2, 2)), opacity: round(rng.range(0.08, 0.2) * 100) / 100 };
  }).filter(Boolean);
  const [x, y] = marginSpot(rng, box, art, PENCIL_REACH) || [w / 2, (box[1] + art[1]) / 2];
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
  const art = artBox('sticker');
  const page = [m, m, w - m, h - m];
  const [rx, ry] = NOTEBOOK_SMUDGE.map((range) => rng.range(...range));
  const smudgeAt = marginSpot(rng, page, art, rx);
  const smudge = rng.next() < NOTEBOOK_CHANCE.smudge && smudgeAt ? { x: round(smudgeAt[0]), y: round(smudgeAt[1]), rx: round(rx), ry: round(ry), turn: round(rng.range(-40, 40)) } : null;
  // Print through sits in the band above or below the art
  const below = rng.next() < 0.5;
  const band = below ? [art[3] + SCRAP_ART_PAD + 3, page[3] - 6] : [page[1] + 6, art[1] - SCRAP_ART_PAD - 3];
  const lines = Math.min(4 + Math.floor(rng.range(0, 4)), Math.floor((band[1] - band[0]) / NOTEBOOK_PRINT_GAP) + 1);
  const print = rng.next() < NOTEBOOK_CHANCE.print && lines > 0 ? Array.from({ length: lines }, (unused, line) => ({ y: round(band[0] + line * NOTEBOOK_PRINT_GAP), x: round(m + 30 + rng.range(0, 10)), width: round(rng.range(90, 200)) })) : [];
  const flecks = Array.from({ length: between(rng, NOTEBOOK_FLECKS) }, () => {
    const r = rng.range(0.5, 1.3);
    const spot = marginSpot(rng, [m + 4, m + 4, w - m - 4, h - m - 4], art, r);
    return spot && { x: round(spot[0]), y: round(spot[1]), r: round(r), opacity: round(rng.range(0.15, 0.4) * 100) / 100 };
  }).filter(Boolean);
  return { box: [m, m, w - m, h - m], grid, spacing, margin, hole, smudge, print, flecks, tone: toneOf(rng, NOTEBOOK_TONE), tilt: round(rng.range(-SCRAP_TILT_DEG, SCRAP_TILT_DEG)) };
}

// Retail pin card: kraft or velvet by player, a hanging slot, a small ARCO mark, a clear sleeve with soft crinkle bands
export function pinCard(key, playerKey) {
  const owner = sketchRng(`card:${playerKey}`);
  const velvet = owner.next() < CARD_VELVET_CHANCE;
  const colour = velvet ? CARD_VELVET[Math.floor(owner.range(0, CARD_VELVET.length))] : toneOf(owner, CARD_KRAFT);
  const rng = sketchRng(`card:${key}`);
  const [w, h] = SCRAP_VIEW;
  const m = SCRAP_MARGIN;
  const box = [m + 4, m, w - m - 4, h - m];
  const sleeve = [box[0] + 16, box[1] + 50, box[2] - 16, box[3] - 30];
  const crinkles = Array.from({ length: between(rng, CARD_CRINKLES) }, () => ({
    x: round(rng.range(sleeve[0] + 30, sleeve[2] - 30)), y: round(rng.range(sleeve[1] + 30, sleeve[3] - 30)),
    angle: round(rng.range(-50, 50)), length: round(rng.range(...CARD_CRINKLE_LENGTH)),
  }));
  return { box, sleeve, velvet, colour, slot: { x: round(w / 2), y: round(box[1] + 22) }, crinkles, glare: round(rng.range(-0.15, 0.15) * 100) / 100, tilt: round(rng.range(-SCRAP_TILT_DEG, SCRAP_TILT_DEG) * 0.5) };
}
