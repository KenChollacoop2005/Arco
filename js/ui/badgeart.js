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

const ART = { creator: creatorArt, groundbreaker: groundbreakerArt }; // badge art id to its drawing

// A badge as a pressed stamp (seeded tilt, ink and a faint second strike), a die cut sticker or a wax seal
export function badgeSvg(badge, { size = 96, key = badge.id } = {}) {
  const rng = sketchRng(`badge:${badge.id}:${key}`);
  const small = size < SMALL_SIZE;
  const sticker = badge.style === 'sticker';
  const seal = badge.style === 'seal';
  const svg = svgNode('svg', { class: `badge-art${sticker ? ' is-sticker' : ''}${seal ? ' is-seal' : ''}`, viewBox: `0 0 ${VIEW} ${VIEW}`, width: size, height: size, 'aria-hidden': 'true' });
  const defs = svgNode('defs');
  svg.append(defs);
  const ink = badge.colour && /^#[0-9a-f]{6}$/i.test(badge.colour) ? badge.colour : 'currentColor';
  const tilt = rng.range(-STAMP_TILT_DEG, STAMP_TILT_DEG);
  const draw = ART[badge.art] || ((target, holder, tiny) => plainSeal(target, holder, badge, tiny));
  const group = svgNode('g', { stroke: ink, fill: ink, transform: `rotate(${tilt.toFixed(1)} ${CENTRE} ${CENTRE})` });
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
