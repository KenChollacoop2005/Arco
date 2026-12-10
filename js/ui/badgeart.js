import { sketchRng, inkCircle, sketchWeight } from '../core/sketch.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const VIEW = 120; // badge drawing box
const CENTRE = VIEW / 2; // badge centre
const STAMP_TILT_DEG = 9; // largest seeded tilt of a pressed stamp
const STAMP_GAP_NOISE = 0.85; // speckle frequency of missing ink
const STAMP_WARP = 1.8; // edge wobble of the pressed ink
const SMALL_SIZE = 32; // below this, rings and mark only
const PENCIL = '#9b988f'; // empty slot pencil grey
const BLOT_NOISE = 0.06; // patchy ink: low frequency blotches
const BLOT_FLOOR = 0.35; // thinnest ink left in a blotch
const MISPRINT = [1.6, -1.2]; // second strike offset of a stamp, units
const MISPRINT_OPACITY = 0.3; // second strike ink
const CROWN_YELLOW = '#f2c12e'; // Creator crown, warm yellow, not metallic
const CROWN_SHADE = '#d9792a'; // crown shading, darker orange
const CROWN_SHINE = '#fff6d2'; // one shine streak
const STICKER_EDGE = '#ffffff'; // die cut white border of a sticker
const WAX = ['#93303a', '#6e1b24', '#4a0e15']; // oxblood wax: lit, body, edge
const WAX_PRESS = '#3d0a10'; // pressed ring, the deepest wax
const WAX_LIP = '#b0525a'; // raised lip catching the light
const WAX_GLOSS = 0.26; // gloss highlight strength
const WAX_EDGE_POINTS = 30; // points round the poured edge
const WAX_RADIUS = 52; // mean wax radius, units
const WAX_WOBBLE = 2.4; // edge unevenness either way, units
const WAX_DRIPS = [2, 4]; // poured lobes past the edge
const WAX_DRIP_REACH = 5.5; // furthest a lobe runs out, units
const MARKER = '#f3e5c2'; // warm cream marker
const MOSS = '#6f8b3a'; // leaf fill
const PIN_GOLD = ['#fff1bf', '#d9ac43', '#93641a', '#e6c066', '#6a4410']; // gold metal bands, light to dark
const PIN_SIDE = '#6e4a12'; // metal side under the die-cut edge
const PIN_LEMON = ['#fffbb4', '#fbe84f', '#e8b52c']; // lemon enamel: lit, body, warm golden shade
const PIN_RED = ['#f39a92', '#de5c5e', '#b33a41']; // soft red enamel: lit, body, shade
const PIN_BELL = ['#fffbd2', '#fbe35c', '#f0ad2c']; // bell enamel: light top, body, warm rim
const PIN_CREAM = ['#fffaf0', '#fde6c8', '#f2c79c']; // oral arm frills: cream to peach
const PIN_AMBER = ['#fff8b8', '#fbe24e', '#eeb431']; // tentacle enamel, golden yellow
const PIN_SPECKLE = ['#fffbe0', '#e7a52a']; // bell speckles, light and dark
const PIN_EDGE = 7; // die-cut metal border round the art, units
const PIN_LINE = 2; // gold lines between enamel areas, units
const PIN_TENTACLE = 2.4; // enamel inside a thin tentacle, units
const PIN_SIDE_OFFSET = [0.7, 1.5]; // metal side showing under the edge, units
const PIN_SHINE_SPAN = 46; // half length of the metal shine gradient, units
const PIN_GLOSS_FOLLOW = 0.35; // enamel gloss moves this share of the metal shine
const PIN_GLOSS_REACH = 10; // furthest the enamel gloss moves, units
const PIN_REST = [0.3, 0.22]; // shine spot at rest, share across and down
const PIN_HANG_SHARE = 0.3; // a pin hangs straighter than a pressed stamp, share of its tilt

let uniqueCount = 0; // ids for filters and text paths
const nextId = (prefix) => `${prefix}-${++uniqueCount}`;

function svgNode(tag, attributes = {}, text) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  if (text !== undefined) element.textContent = text;
  return element;
}

// Ink speckle, patchy blotches and edge wobble of a rubber stamp, seeded
function stampFilter(id, seed) {
  const filter = svgNode('filter', { id, x: '-10%', y: '-10%', width: '120%', height: '120%' });
  filter.append(
    svgNode('feTurbulence', { type: 'fractalNoise', baseFrequency: STAMP_GAP_NOISE, numOctaves: 2, seed, result: 'grain' }),
    svgNode('feColorMatrix', { in: 'grain', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -2.4 0 0 0 2.05', result: 'speckle' }),
    svgNode('feComposite', { in: 'SourceGraphic', in2: 'speckle', operator: 'in', result: 'speckled' }),
    svgNode('feTurbulence', { type: 'fractalNoise', baseFrequency: BLOT_NOISE, numOctaves: 1, seed: seed + 2, result: 'blot' }),
    svgNode('feColorMatrix', { in: 'blot', type: 'matrix', values: `0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.1 0 0 0 ${BLOT_FLOOR}`, result: 'patchy' }),
    svgNode('feComposite', { in: 'speckled', in2: 'patchy', operator: 'in', result: 'inked' }),
    svgNode('feTurbulence', { type: 'fractalNoise', baseFrequency: 0.05, numOctaves: 2, seed: seed + 1, result: 'warp' }),
    svgNode('feDisplacementMap', { in: 'inked', in2: 'warp', scale: STAMP_WARP, xChannelSelector: 'R', yChannelSelector: 'G' }),
  );
  return filter;
}

// Text set around a circle, filling it once
function ringText(group, radius, text, size, defs) {
  const id = nextId('ring');
  defs.append(svgNode('path', { id, d: `M${CENTRE} ${CENTRE - radius}a${radius} ${radius} 0 1 1 -0.01 0` }));
  const label = svgNode('text', { class: 'badge-ring-text', 'font-size': size, textLength: Math.round(2 * Math.PI * radius - size), lengthAdjust: 'spacing' });
  label.append(svgNode('textPath', { href: `#${id}` }, text));
  group.append(label);
}

// Creator seal: ringed lettering round a low-angle crown that breaks the inner ring
function creatorArt(group, defs, small) {
  group.append(
    svgNode('circle', { cx: CENTRE, cy: CENTRE, r: 56, fill: 'none', 'stroke-width': 3.4 }),
    svgNode('circle', { cx: CENTRE, cy: CENTRE, r: 50.5, fill: 'none', 'stroke-width': 1.1 }),
    svgNode('circle', { cx: CENTRE, cy: CENTRE, r: 34, fill: 'none', 'stroke-width': 1.1 }),
  );
  if (!small) ringText(group, 41, 'ARCO · CREATOR · MADE ARCO · EST 2026 ·', 9.5, defs);
  // Seen from below: the rim sags in the middle, the middle point stands tallest
  const crown = svgNode('g', { 'stroke-width': 1.5, 'stroke-linejoin': 'round' });
  const body = 'M27 78Q60 90 93 78L93 48L82 64L74 36L65 60L60 27L55 60L46 36L38 64L27 48Z';
  crown.append(
    svgNode('path', { d: 'M27 78Q60 90 93 78L93 84Q60 97 27 84Z', fill: CROWN_SHADE }),
    svgNode('path', { d: body, fill: CROWN_YELLOW }),
    svgNode('path', { d: 'M60 27L65 60L60 64ZM74 36L82 64L77 66ZM93 48L93 78L86 73Z', fill: CROWN_SHADE, stroke: 'none' }),
    svgNode('path', { d: 'M27 72Q60 84 93 72L93 78Q60 90 27 78Z', fill: CROWN_SHADE, stroke: 'none', opacity: 0.75 }),
    svgNode('path', { d: body, fill: 'none' }),
    svgNode('path', { d: 'M27 72Q60 84 93 72', fill: 'none', 'stroke-width': 1.1 }),
    svgNode('circle', { cx: 60, cy: 26.5, r: 2.6 }),
    svgNode('circle', { cx: 46, cy: 35.5, r: 2.1 }),
    svgNode('circle', { cx: 74, cy: 35.5, r: 2.1 }),
    svgNode('path', { d: 'M33 70Q36 56 41 49', fill: 'none', stroke: CROWN_SHINE, 'stroke-width': 2.6, 'stroke-linecap': 'round' }),
  );
  if (small) crown.setAttribute('stroke-width', 2.2);
  group.append(crown);
}

// Any other badge: double ring, its name round the edge, its first letter in the middle
function plainSeal(group, defs, badge, small) {
  group.append(
    svgNode('circle', { cx: CENTRE, cy: CENTRE, r: 56, fill: 'none', 'stroke-width': 3 }),
    svgNode('circle', { cx: CENTRE, cy: CENTRE, r: 36, fill: 'none', 'stroke-width': 1.1 }),
  );
  const name = String(badge.name || badge.id || '').toUpperCase();
  if (!small) ringText(group, 45, `${name} · ARCO · ${name} · ARCO ·`, 9, defs);
  group.append(svgNode('text', { x: CENTRE, y: CENTRE + 13, class: 'badge-letter', 'font-size': 38, 'text-anchor': 'middle' }, name.slice(0, 1)));
}

// Closed smooth curve through points, midpoint quadratics
function closedCurve(points) {
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const fixed = (value) => Math.round(value * 10) / 10;
  const start = mid(points.at(-1), points[0]);
  let path = `M${fixed(start[0])} ${fixed(start[1])}`;
  points.forEach((point, index) => {
    const end = mid(point, points[(index + 1) % points.length]);
    path += `Q${fixed(point[0])} ${fixed(point[1])} ${fixed(end[0])} ${fixed(end[1])}`;
  });
  return `${path}Z`;
}

// Poured wax: uneven edge with a few lobes, pressed ring, raised lip and a gloss
function waxSeal(group, defs, rng, small) {
  const dripCount = Math.round(rng.range(WAX_DRIPS[0], WAX_DRIPS[1]));
  const drips = Array.from({ length: dripCount }, () => ({ at: rng.range(0, Math.PI * 2), reach: rng.range(WAX_DRIP_REACH * 0.5, WAX_DRIP_REACH) }));
  const edge = Array.from({ length: WAX_EDGE_POINTS }, (unused, index) => {
    const angle = (index / WAX_EDGE_POINTS) * Math.PI * 2;
    const lobe = drips.reduce((sum, drip) => sum + drip.reach * Math.max(0, Math.cos(angle - drip.at)) ** 8, 0);
    const radius = WAX_RADIUS + rng.range(-WAX_WOBBLE, WAX_WOBBLE) + lobe;
    return [CENTRE + Math.cos(angle) * radius, CENTRE + Math.sin(angle) * radius];
  });
  const wax = nextId('wax');
  const body = svgNode('radialGradient', { id: wax, cx: '40%', cy: '36%', r: '68%' });
  body.append(svgNode('stop', { offset: '0%', 'stop-color': WAX[0] }), svgNode('stop', { offset: '62%', 'stop-color': WAX[1] }), svgNode('stop', { offset: '100%', 'stop-color': WAX[2] }));
  defs.append(body);
  group.append(svgNode('path', { d: closedCurve(edge), fill: `url(#${wax})`, stroke: WAX[2], 'stroke-width': 1.2, class: 'badge-wax' }));
  if (!small) {
    group.append(
      svgNode('circle', { cx: CENTRE, cy: CENTRE, r: 40, fill: WAX_PRESS, opacity: 0.28 }),
      svgNode('circle', { cx: CENTRE, cy: CENTRE, r: 40, fill: 'none', stroke: WAX_PRESS, 'stroke-width': 3, opacity: 0.7 }),
      svgNode('path', { d: 'M28 72A33 33 0 0 0 92 72', fill: 'none', stroke: WAX_LIP, 'stroke-width': 1.4, opacity: 0.55, 'stroke-linecap': 'round', transform: `translate(0 ${2.5})` }),
    );
  }
  group.append(svgNode('path', { d: 'M24 52Q30 30 52 22', fill: 'none', stroke: '#fff', 'stroke-width': small ? 5 : 4, 'stroke-linecap': 'round', opacity: WAX_GLOSS, class: 'badge-gloss' }));
  if (!small) group.append(svgNode('circle', { cx: 58, cy: 19, r: 1.8, fill: '#fff', opacity: WAX_GLOSS * 1.4 }));
}

// Groundbreaker: a sprout breaking a soil line, gone over in cream marker
function groundbreakerArt(group, defs, small) {
  const line = small ? 6 : 3.4;
  const marker = svgNode('g', { stroke: MARKER, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'badge-marker' });
  const leaves = 'M59 66C49 67 40 61 36 51C47 49 56 55 59 66ZM61 55C65 44 75 38 86 39C84 50 74 57 61 55Z';
  marker.append(svgNode('path', { d: leaves, fill: MOSS, 'stroke-width': small ? 4.5 : 2.6 }));
  marker.append(svgNode('path', { d: 'M60 81C60 72 59 64 61 54', 'stroke-width': line }));
  marker.append(svgNode('path', { d: small ? 'M30 82Q60 78 90 82' : 'M31 82Q42 78 52 81M68 81Q79 78 89 82', 'stroke-width': line }));
  if (!small) {
    marker.append(
      svgNode('path', { d: 'M52 81L56 76M68 81L64 76', 'stroke-width': 2 }),
      svgNode('path', { d: 'M38 90h5M54 92h4M70 89h6', 'stroke-width': 2.4, opacity: 0.85 }),
    );
  }
  group.append(marker);
}

// Pin outline helpers: smooth curves through points, tapering ribbons along a line
const CURVE_STEPS = 5; // samples per segment when a line is made dense
const fix1 = (value) => Math.round(value * 10) / 10;
const pointText = ([x, y]) => `${fix1(x)} ${fix1(y)}`;
// Catmull-Rom spline through points as cubic curves
function smoothPath(points, closed) {
  const count = points.length;
  const at = (index) => (closed ? points[(index + count) % count] : points[Math.max(0, Math.min(count - 1, index))]);
  let d = `M${pointText(points[0])}`;
  for (let index = 0; index < (closed ? count : count - 1); index++) {
    const [p0, p1, p2, p3] = [at(index - 1), at(index), at(index + 1), at(index + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${pointText(c1)} ${pointText(c2)} ${pointText(p2)}`;
  }
  return closed ? `${d}Z` : d;
}
// Points along the same spline, CURVE_STEPS per segment
function densePoints(points) {
  const at = (index) => points[Math.max(0, Math.min(points.length - 1, index))];
  const out = [];
  for (let index = 0; index < points.length - 1; index++) {
    const [p0, p1, p2, p3] = [at(index - 1), at(index), at(index + 1), at(index + 2)];
    for (let step = 0; step < CURVE_STEPS; step++) {
      const t = step / CURVE_STEPS;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([0, 1].map((axis) => 0.5 * (2 * p1[axis] + (-p0[axis] + p2[axis]) * t + (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * t2 + (-p0[axis] + 3 * p1[axis] - 3 * p2[axis] + p3[axis]) * t3)));
    }
  }
  out.push(points.at(-1));
  return out;
}
// Closed outline of a tentacle: width tapers from the root to a fine tip; frilled ones ripple on both edges
function ribbonPath({ line, width, frill = 0 }) {
  const spine = densePoints(line);
  const last = spine.length - 1;
  const sides = [[], []];
  spine.forEach((point, index) => {
    const before = spine[Math.max(0, index - 1)];
    const after = spine[Math.min(last, index + 1)];
    const length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
    const normal = [-(after[1] - before[1]) / length, (after[0] - before[0]) / length];
    const share = index / last;
    const half = (width / 2) * (1 - share * 0.94);
    sides.forEach((side, which) => {
      const ripple = frill ? 1 + frill * Math.sin(share * Math.PI * 9 + which * 1.7) : 1;
      const sign = which ? -1 : 1;
      side.push([point[0] + normal[0] * half * ripple * sign, point[1] + normal[1] * half * ripple * sign]);
    });
  });
  return smoothPath([...sides[0].slice(0, -1), spine[last], ...sides[1].slice(0, -1).reverse()], true);
}

// Jellyfish bell, drawn upright about its rim centre, then tilted and placed
const JELLY_TILT_DEG = 17; // bell tilted clockwise from upright
const JELLY_AT = [36, 54]; // rim centre on the pin
const JELLY_SCALE = [1, 1]; // bell drawing scale across and down
const JELLY_DOME = [[-23, 3], [-23.5, -6], [-22, -17], [-18.5, -29], [-12, -40], [-3, -47], [6, -49.5], [14, -46], [20, -37], [23.5, -24], [24.5, -11], [24, 3]]; // mushroom cap, left rim to right rim
const JELLY_SCALLOPS = [[22.2, 7.6], [19.6, 3.1], [16.4, 8.4], [13.1, 2.8], [10.3, 6.6], [6.9, 2.4], [3.4, 8.9], [-0.4, 3], [-3.3, 6.1], [-6.6, 2.5], [-10.2, 8.2], [-13.8, 2.9], [-16.6, 6.4], [-19.4, 2.6], [-21.6, 7.1]]; // uneven lobes, right to left
const JELLY_RIBS = [-0.82, -0.64, -0.46, -0.29, -0.12, 0.05, 0.22, 0.4, 0.57, 0.74]; // rib spots across the dome, left to right
const JELLY_SPECKLES = [[-12, -30, 1.1, 1], [-5, -38, 0.8, 1], [8, -40, 1, 1], [14, -26, 0.9, 1], [-16, -15, 1, 0], [-2, -21, 1.2, 1], [6, -12, 0.9, 0], [17, -10, 1, 0], [-9, -8, 0.8, 0], [2, -31, 0.7, 0]]; // x, y, radius, light (1) or dark (0)
const JELLY_TOP = [3, -49]; // dome top, for the enamel light
const tiltPoint = ([localX, localY]) => {
  const turn = (JELLY_TILT_DEG * Math.PI) / 180;
  const [x, y] = [localX * JELLY_SCALE[0], localY * JELLY_SCALE[1]];
  return [JELLY_AT[0] + x * Math.cos(turn) - y * Math.sin(turn), JELLY_AT[1] + x * Math.sin(turn) + y * Math.cos(turn)];
};
// Dome half width at a height, from the outline, for ribs that follow the curve
const domeHalf = (y) => 24 * Math.sqrt(Math.max(0, 1 - ((y - 2) / -52) ** 2));
const JELLY_BELL = smoothPath([...JELLY_DOME, ...JELLY_SCALLOPS].map(tiltPoint), true);
const JELLY_RIB_LINES = JELLY_RIBS.map((spot) => smoothPath([-44.5, -38, -28, -16, -5, 0.5].map((y, index) => [spot * domeHalf(y) * (index === 0 ? 0.55 : 0.95) + 2.5 * (1 - index / 5), y]).map(tiltPoint), false));
const JELLY_DOTS = JELLY_SPECKLES.map(([x, y, r, light]) => ({ at: tiltPoint([x, y]), r, light: light === 1 }));
const JELLY_BELL_AXIS = [tiltPoint(JELLY_TOP), tiltPoint([0, 4])];

// Oral arms: a ruffled curtain under the bell drifting down and right, back frill and front frill
const JELLY_FRILL_BACK = [[24, 56], [34, 59], [44, 62], [54, 64], [60, 68], [62, 75], [66, 80], [64, 87], [68, 92], [63, 97], [57, 96], [52, 101], [45, 97], [39, 99], [35, 93], [29, 93], [28, 86], [23, 83], [24, 76], [19, 72], [21, 64]]; // outline points
const JELLY_FRILL_FRONT = [[30, 60], [40, 63], [50, 66], [54, 72], [57, 78], [55, 84], [58, 89], [52, 91], [47, 94], [42, 90], [37, 92], [34, 86], [30, 84], [30, 77], [26, 72], [27, 65]]; // outline points
const JELLY_FOLDS = [[[30, 64], [34, 74], [40, 84], [45, 93]], [[38, 64], [44, 73], [49, 82], [53, 90]], [[46, 66], [51, 74], [56, 82], [60, 90]], [[25, 68], [28, 78], [33, 88]]]; // gold folds down the frills

// Tentacles from the rim, drifting right in a gentle current; widths at the root, frill for the ribbon ones
const JELLY_TENTACLE_LINES = [
  { line: [[15, 52], [10, 66], [10, 82], [15, 96], [25, 106], [38, 111], [50, 112], [56, 108], [52, 104]], width: 4 },
  { line: [[19, 54], [17, 68], [20, 82], [29, 93], [45, 101], [64, 106], [84, 109], [102, 110], [113, 106]], width: 3.8 },
  { line: [[23, 56], [24, 70], [32, 82], [47, 91], [65, 96], [84, 98], [100, 96]], width: 6.4, frill: 0.3 },
  { line: [[28, 57], [32, 70], [44, 80], [60, 86], [76, 89], [88, 89], [94, 85], [92, 80], [88, 82]], width: 3.6 },
  { line: [[33, 58], [41, 69], [55, 76], [72, 79], [90, 80], [105, 82], [114, 78]], width: 4 },
  { line: [[38, 60], [48, 66], [63, 69], [79, 69], [93, 70], [102, 73]], width: 6, frill: 0.32 },
  { line: [[43, 61], [54, 63], [69, 61], [85, 59], [100, 60], [112, 64], [115, 70]], width: 3.4 },
  { line: [[48, 62], [59, 60], [72, 55], [86, 52], [98, 52]], width: 3 },
  { line: [[53, 63], [61, 58], [71, 50], [83, 44], [96, 41], [106, 42], [109, 47], [105, 49]], width: 3 },
];
const JELLY_SMALL_TENTACLES = [0, 1, 2, 4, 5, 8]; // tentacles kept at small sizes
const JELLY_TENTACLES = JELLY_TENTACLE_LINES.map(ribbonPath);
const JELLY_HEART = 'M101 29C96 25.5 92 22.3 92 18.2C92 15 94.3 12.8 97.1 12.8C99 12.8 100.3 14 101 15.6C101.7 14 103 12.8 104.9 12.8C107.7 12.8 110 15 110 18.2C110 22.3 106 25.5 101 29Z'; // small heart, top right
const JELLY_EDGE = 3.4; // die-cut metal border round the jellyfish, units
const JELLY_LINE = 0.9; // fine gold lines on the jellyfish, units
const JELLY_RIB = 0.55; // gold rib lines on the bell, units

// Metal shine and enamel gloss follow a spot on the pin, share across and down
export function pinLight(svg, across, down) {
  const shine = svg.querySelector('.pin-shine');
  const gloss = svg.querySelector('.pin-gloss');
  if (!shine || !gloss) return;
  const [x, y] = [across * VIEW, down * VIEW];
  shine.setAttribute('x1', (x - PIN_SHINE_SPAN).toFixed(1));
  shine.setAttribute('y1', (y - PIN_SHINE_SPAN * 0.6).toFixed(1));
  shine.setAttribute('x2', (x + PIN_SHINE_SPAN).toFixed(1));
  shine.setAttribute('y2', (y + PIN_SHINE_SPAN * 0.6).toFixed(1));
  const reach = PIN_GLOSS_REACH * PIN_GLOSS_FOLLOW * 2;
  gloss.setAttribute('transform', `translate(${((across - 0.5) * reach).toFixed(2)} ${((down - 0.5) * reach).toFixed(2)})`);
}

// Gradients of a pin: gold metal, moving shine, enamels; the bell's light runs along its axis when given
function pinDefs(defs, bellAxis) {
  const ids = { gold: nextId('pin-gold'), shine: nextId('pin-shine'), lemon: nextId('pin-lemon'), red: nextId('pin-red'), cream: nextId('pin-cream'), amber: nextId('pin-amber'), bell: nextId('pin-bell'), clip: nextId('pin-enamel') };
  const gold = svgNode('linearGradient', { id: ids.gold, x1: 0, y1: 0, x2: 1, y2: 1 });
  PIN_GOLD.forEach((colour, index) => gold.append(svgNode('stop', { offset: `${(index / (PIN_GOLD.length - 1)) * 100}%`, 'stop-color': colour })));
  const shine = svgNode('linearGradient', { id: ids.shine, class: 'pin-shine', gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: VIEW, y2: VIEW });
  for (const [offset, opacity] of [[0, 0], [0.4, 0], [0.48, 0.75], [0.5, 1], [0.53, 0.6], [0.62, 0], [1, 0]]) shine.append(svgNode('stop', { offset, 'stop-color': '#fffef6', 'stop-opacity': opacity }));
  const enamel = (id, [lit, body, shade], axis) => {
    const gradient = svgNode('linearGradient', axis ? { id, gradientUnits: 'userSpaceOnUse', x1: axis[0][0], y1: axis[0][1], x2: axis[1][0], y2: axis[1][1] } : { id, x1: 0.1, y1: 0, x2: 0.8, y2: 1 });
    gradient.append(svgNode('stop', { offset: '0%', 'stop-color': lit }), svgNode('stop', { offset: '45%', 'stop-color': body }), svgNode('stop', { offset: '100%', 'stop-color': shade }));
    return gradient;
  };
  defs.append(gold, shine, enamel(ids.lemon, PIN_LEMON), enamel(ids.red, PIN_RED), enamel(ids.cream, PIN_CREAM), enamel(ids.amber, PIN_AMBER), enamel(ids.bell, PIN_BELL, bellAxis));
  return ids;
}

// Die-cut enamel pin: gold edge following the art, enamel fills, gold lines, a moving shine and a softer enamel gloss
// parts: areas [{d, fill, fine}], open tentacles, lines (strings or {d, width}), dots, gloss; edge and line widths
function enamelPin(group, defs, parts, small) {
  const ids = pinDefs(defs, parts.bellAxis);
  const edge = parts.edge || PIN_EDGE;
  const line = parts.line || PIN_LINE;
  const areas = small ? parts.areas.filter((area) => !area.fine) : parts.areas;
  const tentacles = small ? parts.tentacles.filter((unused, index) => parts.smallTentacles.includes(index)) : parts.tentacles;
  const lines = (!small && parts.lines ? parts.lines : []).map((entry) => (typeof entry === 'string' ? { d: entry, width: line } : entry));
  const outline = (attributes) => {
    const layer = svgNode('g', { 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...attributes });
    for (const area of areas) layer.append(svgNode('path', { d: area.d }));
    for (const d of tentacles) layer.append(svgNode('path', { d, fill: 'none' }));
    return layer;
  };
  group.append(
    outline({ fill: PIN_SIDE, stroke: PIN_SIDE, 'stroke-width': edge, transform: `translate(${PIN_SIDE_OFFSET[0]} ${PIN_SIDE_OFFSET[1]})` }),
    outline({ fill: `url(#${ids.gold})`, stroke: `url(#${ids.gold})`, 'stroke-width': edge, class: 'pin-metal' }),
  );
  const clip = svgNode('clipPath', { id: ids.clip });
  const enamel = svgNode('g', { stroke: `url(#${ids.gold})`, 'stroke-width': line, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
  for (const area of areas) {
    enamel.append(svgNode('path', { d: area.d, fill: `url(#${ids[area.fill || 'lemon']})` }));
    clip.append(svgNode('path', { d: area.d }));
  }
  for (const d of tentacles) enamel.append(svgNode('path', { d, fill: 'none', stroke: `url(#${ids.lemon})`, 'stroke-width': PIN_TENTACLE }));
  if (!small && parts.dots) for (const dot of parts.dots) enamel.append(svgNode('circle', { cx: fix1(dot.at[0]), cy: fix1(dot.at[1]), r: dot.r, fill: PIN_SPECKLE[dot.light ? 0 : 1], stroke: 'none' }));
  for (const entry of lines) enamel.append(svgNode('path', { d: entry.d, fill: 'none', 'stroke-width': entry.width }));
  defs.append(clip);
  group.append(enamel);
  // Softer enamel gloss, clipped to the enamel
  const gloss = svgNode('g', { 'clip-path': `url(#${ids.clip})` });
  const glossMove = svgNode('g', { class: 'pin-gloss', fill: '#fff', stroke: 'none' });
  for (const d of parts.gloss) glossMove.append(svgNode('path', { d, opacity: 0.42 }));
  gloss.append(glossMove);
  group.append(gloss);
  // Bright metal shine over the edge and the lines
  const shine = outline({ fill: 'none', stroke: `url(#${ids.shine})`, 'stroke-width': edge, class: 'pin-glint' });
  for (const area of areas) shine.append(svgNode('path', { d: area.d, fill: 'none', 'stroke-width': line }));
  for (const entry of lines) shine.append(svgNode('path', { d: entry.d, fill: 'none', 'stroke-width': entry.width }));
  group.append(shine);
}

// PLAYER ONE: a tall tilted jellyfish with a ribbed bell, ruffled frills and long drifting tentacles, and a small red heart
function playerOneArt(group, defs, small) {
  enamelPin(group, defs, {
    areas: [
      ...JELLY_TENTACLES.map((d, index) => ({ d, fill: 'amber', fine: !JELLY_SMALL_TENTACLES.includes(index) })),
      { d: smoothPath(JELLY_FRILL_BACK, true), fill: 'cream' },
      { d: smoothPath(JELLY_FRILL_FRONT, true), fill: 'cream' },
      { d: JELLY_BELL, fill: 'bell' },
      { d: JELLY_HEART, fill: 'red' },
    ],
    tentacles: [],
    smallTentacles: [],
    lines: [...JELLY_RIB_LINES.map((d) => ({ d, width: JELLY_RIB })), ...JELLY_FOLDS.map((points) => ({ d: smoothPath(points, false), width: JELLY_LINE * 0.8 }))],
    dots: JELLY_DOTS,
    bellAxis: JELLY_BELL_AXIS,
    edge: JELLY_EDGE,
    line: JELLY_LINE,
    gloss: [
      smoothPath([[-19, -20], [-16, -32], [-8, -42], [-12.5, -32], [-15.5, -20]].map(tiltPoint), true),
      'M95 15.5C96.5 14 98.5 14 99 15C97.5 15.6 96.5 16.6 96 18Z',
      smoothPath([[32, 66], [38, 74], [44, 82], [37, 76]], true),
    ],
  }, small);
}

// Any other pin: a round enamel disc with its first letter
function plainPin(group, defs, badge, small) {
  const letter = String(badge.name || badge.id || '').toUpperCase().slice(0, 1);
  enamelPin(group, defs, { areas: [{ d: 'M60 14A46 46 0 1 1 59.9 14Z' }], tentacles: [], smallTentacles: [], gloss: ['M26 50C28 34 40 22 56 20C44 28 36 38 32 54Z'] }, small);
  group.append(svgNode('text', { x: CENTRE, y: CENTRE + 14, class: 'badge-letter', 'font-size': 40, 'text-anchor': 'middle', fill: PIN_SIDE, stroke: 'none' }, letter));
}

const PIN_ART = { 'player-one': playerOneArt }; // pin art id to its drawing

const ART = { creator: creatorArt, groundbreaker: groundbreakerArt }; // badge art id to its drawing

// Badge as stamp, sticker or wax seal
export function badgeSvg(badge, { size = 96, key = badge.id } = {}) {
  const rng = sketchRng(`badge:${badge.id}:${key}`);
  const small = size < SMALL_SIZE;
  const sticker = badge.style === 'sticker';
  const seal = badge.style === 'seal';
  const pin = badge.style === 'pin';
  const svg = svgNode('svg', { class: `badge-art${sticker ? ' is-sticker' : ''}${seal ? ' is-seal' : ''}${pin ? ' is-pin' : ''}`, viewBox: `0 0 ${VIEW} ${VIEW}`, width: size, height: size, 'aria-hidden': 'true' });
  const defs = svgNode('defs');
  svg.append(defs);
  const ink = badge.colour && /^#[0-9a-f]{6}$/i.test(badge.colour) ? badge.colour : 'currentColor';
  const tilt = rng.range(-STAMP_TILT_DEG, STAMP_TILT_DEG);
  const draw = ART[badge.art] || ((target, holder, tiny) => plainSeal(target, holder, badge, tiny));
  const group = svgNode('g', { stroke: ink, fill: ink, transform: `rotate(${tilt.toFixed(1)} ${CENTRE} ${CENTRE})` });
  if (pin) {
    group.setAttribute('transform', `rotate(${(tilt * PIN_HANG_SHARE).toFixed(1)} ${CENTRE} ${CENTRE})`);
    (PIN_ART[badge.art] || ((target, holder, tiny) => plainPin(target, holder, badge, tiny)))(group, defs, small);
    svg.append(group);
    pinLight(svg, ...PIN_REST);
    return svg;
  }
  if (seal) {
    waxSeal(group, defs, sketchRng(`seal:${badge.id}`), small);
    draw(group, defs, small);
    svg.append(group);
    return svg;
  }
  if (sticker) {
    group.append(svgNode('circle', { cx: CENTRE, cy: CENTRE, r: 59, fill: STICKER_EDGE, stroke: 'none', class: 'badge-sticker-edge' }));
    draw(group, defs, small);
    svg.append(group);
    return svg;
  }
  if (!small) {
    const filterId = nextId('stamp');
    defs.append(stampFilter(filterId, Math.floor(rng.range(1, 999))));
    group.setAttribute('filter', `url(#${filterId})`);
    // Misprint: the stamp rocked and left a faint second ring
    group.append(svgNode('circle', { cx: CENTRE + MISPRINT[0], cy: CENTRE + MISPRINT[1], r: 56, fill: 'none', 'stroke-width': 2.4, opacity: MISPRINT_OPACITY }));
  }
  draw(group, defs, small);
  svg.append(group);
  return svg;
}

// Faint pencil ring where a showcase badge could go
export function emptySlotSvg(key, size = 96) {
  const rng = sketchRng(`slot:${key}`);
  const svg = svgNode('svg', { class: 'badge-art badge-empty', viewBox: `0 0 ${VIEW} ${VIEW}`, width: size, height: size, 'aria-hidden': 'true' });
  svg.append(
    svgNode('path', { d: inkCircle(rng, CENTRE, CENTRE, 54), fill: 'none', stroke: PENCIL, 'stroke-width': sketchWeight(rng, 1), 'stroke-dasharray': '5 4', 'stroke-linecap': 'round' }),
    svgNode('path', { d: inkCircle(rng, CENTRE, CENTRE, 36), fill: 'none', stroke: PENCIL, 'stroke-width': sketchWeight(rng, 0.7), opacity: 0.6, 'stroke-linecap': 'round' }),
  );
  return svg;
}

const BETA_VIEW = [150, 84]; // beta stamp drawing box
const BETA_TILT_DEG = -7; // beta stamp pressed at this angle
const BETA_SEED = 412; // fixed ink grain, the same every load

// Title stamp: a boxed BETA with the version under it, in rubber stamp ink
export function betaStampSvg(version, label = 'BETA') {
  const [w, h] = BETA_VIEW;
  const svg = svgNode('svg', { class: 'beta-stamp-art', viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' });
  const defs = svgNode('defs');
  const filterId = nextId('beta');
  defs.append(stampFilter(filterId, BETA_SEED));
  svg.append(defs);
  const group = svgNode('g', { stroke: 'currentColor', fill: 'currentColor', filter: `url(#${filterId})`, transform: `rotate(${BETA_TILT_DEG} ${w / 2} ${h / 2})` });
  group.append(
    svgNode('rect', { x: 6, y: 8, width: w - 12, height: h - 16, rx: 6, fill: 'none', 'stroke-width': 4 }),
    svgNode('rect', { x: 12, y: 14, width: w - 24, height: h - 28, rx: 3, fill: 'none', 'stroke-width': 1.3 }),
    svgNode('rect', { x: 6 + MISPRINT[0], y: 8 + MISPRINT[1], width: w - 12, height: h - 16, rx: 6, fill: 'none', 'stroke-width': 2, opacity: MISPRINT_OPACITY }),
    svgNode('text', { x: w / 2, y: 45, class: 'beta-stamp-word', 'font-size': 30, 'text-anchor': 'middle', stroke: 'none', textLength: w - 50, lengthAdjust: 'spacingAndGlyphs' }, label),
    svgNode('line', { x1: 24, y1: 51, x2: w - 24, y2: 51, 'stroke-width': 1.3 }),
    svgNode('text', { x: w / 2, y: 66, class: 'beta-stamp-version', 'font-size': 14, 'text-anchor': 'middle', stroke: 'none' }, `v${version}`),
  );
  svg.append(group);
  return svg;
}
