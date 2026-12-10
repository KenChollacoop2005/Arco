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
const PIN_EDGE = 7; // die-cut metal border round the art, units
const PIN_LINE = 2; // gold lines between enamel areas, units
const PIN_TENTACLE = 2.4; // enamel inside a thin tentacle, units
const PIN_SIDE_OFFSET = [0.7, 1.5]; // metal side showing under the edge, units
const PIN_TILT_DEG = 7; // most a pin tilts under the pointer
const PIN_SHINE_SPAN = 46; // half length of the metal shine gradient, units
const PIN_GLOSS_FOLLOW = 0.35; // enamel gloss moves this share of the metal shine
const PIN_GLOSS_REACH = 10; // furthest the enamel gloss moves, units
const PIN_REST = [0.3, 0.22]; // shine spot with no pointer, share across and down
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

// Jellyfish pin outline parts: bell, oral arms, heart, thin tentacles
const JELLY_BELL = 'M16 48C14 26 30 12 46 12C62 12 76 24 74 46Q68.2 56 62.4 47.5Q56.6 56 50.8 47.5Q45 56 39.2 47.5Q33.4 56 27.6 47.5Q21.8 56 16 48Z';
const JELLY_ARMS = [
  'M30 50C24 62 26 76 40 86C54 95 76 94 92 98C100 100 105 95 99 90C93 86 85 90 77 86C63 80 49 79 43 69C39 62 40 56 42 50Z',
  'M48 50C50 60 56 67 68 71C80 75 92 73 102 79C108 83 106 90 100 88C95 86 93 82 85 82C71 82 57 78 51 70C47 64 45 58 45 50Z',
];
const JELLY_HEART = 'M95 37C87 31 81 26 81 19.5C81 14.5 84.5 11 89 11C92 11 94 13 95 15.5C96 13 98 11 101 11C105.5 11 109 14.5 109 19.5C109 26 103 31 95 37Z';
const JELLY_TENTACLES = [
  'M20 52C15 72 20 92 36 103C50 112 70 112 88 109',
  'M62 50C70 58 81 62 94 62C102 62 108 65 111 71',
  'M70 47C78 50 88 50 98 48C105 47 110 50 112 55',
];
const JELLY_SMALL_TENTACLES = [0, 1]; // thin tentacles kept at small sizes
const JELLY_CLOVER = 'M46 33C40 27 40 22 46 22C52 22 52 27 46 33ZM46 33C40 39 35 39 35 33C35 27 40 27 46 33ZM46 33C52 39 57 39 57 33C57 27 52 27 46 33Z';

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

// Gradients of a pin: gold metal, moving shine, lemon and red enamel
function pinDefs(defs) {
  const ids = { gold: nextId('pin-gold'), shine: nextId('pin-shine'), lemon: nextId('pin-lemon'), red: nextId('pin-red'), clip: nextId('pin-enamel') };
  const gold = svgNode('linearGradient', { id: ids.gold, x1: 0, y1: 0, x2: 1, y2: 1 });
  PIN_GOLD.forEach((colour, index) => gold.append(svgNode('stop', { offset: `${(index / (PIN_GOLD.length - 1)) * 100}%`, 'stop-color': colour })));
  const shine = svgNode('linearGradient', { id: ids.shine, class: 'pin-shine', gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: VIEW, y2: VIEW });
  for (const [offset, opacity] of [[0, 0], [0.4, 0], [0.48, 0.75], [0.5, 1], [0.53, 0.6], [0.62, 0], [1, 0]]) shine.append(svgNode('stop', { offset, 'stop-color': '#fffef6', 'stop-opacity': opacity }));
  const enamel = (id, [lit, body, shade]) => {
    const gradient = svgNode('linearGradient', { id, x1: 0.1, y1: 0, x2: 0.8, y2: 1 });
    gradient.append(svgNode('stop', { offset: '0%', 'stop-color': lit }), svgNode('stop', { offset: '45%', 'stop-color': body }), svgNode('stop', { offset: '100%', 'stop-color': shade }));
    return gradient;
  };
  defs.append(gold, shine, enamel(ids.lemon, PIN_LEMON), enamel(ids.red, PIN_RED));
  return ids;
}

// Die-cut enamel pin: gold edge following the art, enamel fills, gold lines, a moving shine and a softer enamel gloss
function enamelPin(group, defs, parts, small) {
  const ids = pinDefs(defs);
  const areas = parts.areas;
  const tentacles = small ? parts.tentacles.filter((unused, index) => parts.smallTentacles.includes(index)) : parts.tentacles;
  const outline = (attributes) => {
    const layer = svgNode('g', { 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...attributes });
    for (const area of areas) layer.append(svgNode('path', { d: area.d }));
    for (const d of tentacles) layer.append(svgNode('path', { d, fill: 'none' }));
    return layer;
  };
  group.append(
    outline({ fill: PIN_SIDE, stroke: PIN_SIDE, 'stroke-width': PIN_EDGE, transform: `translate(${PIN_SIDE_OFFSET[0]} ${PIN_SIDE_OFFSET[1]})` }),
    outline({ fill: `url(#${ids.gold})`, stroke: `url(#${ids.gold})`, 'stroke-width': PIN_EDGE, class: 'pin-metal' }),
  );
  const clip = svgNode('clipPath', { id: ids.clip });
  const enamel = svgNode('g', { stroke: `url(#${ids.gold})`, 'stroke-width': PIN_LINE, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
  for (const area of areas) {
    enamel.append(svgNode('path', { d: area.d, fill: `url(#${area.red ? ids.red : ids.lemon})` }));
    clip.append(svgNode('path', { d: area.d }));
  }
  for (const d of tentacles) enamel.append(svgNode('path', { d, fill: 'none', stroke: `url(#${ids.lemon})`, 'stroke-width': PIN_TENTACLE }));
  if (!small && parts.lines) for (const d of parts.lines) enamel.append(svgNode('path', { d, fill: 'none' }));
  defs.append(clip);
  group.append(enamel);
  // Softer enamel gloss, clipped to the enamel
  const gloss = svgNode('g', { 'clip-path': `url(#${ids.clip})` });
  const glossMove = svgNode('g', { class: 'pin-gloss', fill: '#fff', stroke: 'none' });
  for (const d of parts.gloss) glossMove.append(svgNode('path', { d, opacity: 0.42 }));
  gloss.append(glossMove);
  group.append(gloss);
  // Bright metal shine over the edge and the lines
  const shine = outline({ fill: 'none', stroke: `url(#${ids.shine})`, 'stroke-width': PIN_EDGE, class: 'pin-glint' });
  for (const area of areas) shine.append(svgNode('path', { d: area.d, fill: 'none', 'stroke-width': PIN_LINE }));
  if (!small && parts.lines) for (const d of parts.lines) shine.append(svgNode('path', { d, fill: 'none', 'stroke-width': PIN_LINE }));
  group.append(shine);
}

// PLAYER ONE: a lemon jellyfish with curling arms and a small red heart
function playerOneArt(group, defs, small) {
  enamelPin(group, defs, {
    areas: [...JELLY_ARMS.map((d) => ({ d })), { d: JELLY_BELL }, { d: JELLY_HEART, red: true }],
    tentacles: JELLY_TENTACLES,
    smallTentacles: JELLY_SMALL_TENTACLES,
    lines: ['M22 45C21 29 33 19 46 19C59 19 70 28 69 44', JELLY_CLOVER],
    gloss: ['M24 36C26 25 34 18 44 17C37 21 31 28 29 38Z', 'M86 15C88 13 91 13 92 15C90 16 88 17 87 19Z', 'M44 74C50 82 62 86 76 87C64 89 50 86 43 78Z'],
  }, small);
}

// Any other pin: a round enamel disc with its first letter
function plainPin(group, defs, badge, small) {
  const letter = String(badge.name || badge.id || '').toUpperCase().slice(0, 1);
  enamelPin(group, defs, { areas: [{ d: 'M60 14A46 46 0 1 1 59.9 14Z' }], tentacles: [], smallTentacles: [], gloss: ['M26 50C28 34 40 22 56 20C44 28 36 38 32 54Z'] }, small);
  group.append(svgNode('text', { x: CENTRE, y: CENTRE + 14, class: 'badge-letter', 'font-size': 40, 'text-anchor': 'middle', fill: PIN_SIDE, stroke: 'none' }, letter));
}

const PIN_ART = { 'player-one': playerOneArt }; // pin art id to its drawing

// Pointer over a pin: the shine follows, the pin tilts a little; back to rest on leave
function followPointer(svg) {
  const rest = () => {
    pinLight(svg, ...PIN_REST);
    svg.style.transform = '';
  };
  svg.addEventListener('pointermove', (event) => {
    const box = svg.getBoundingClientRect();
    if (!box.width) return;
    const across = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    const down = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height));
    pinLight(svg, across, down);
    svg.style.transform = `perspective(400px) rotateX(${((0.5 - down) * 2 * PIN_TILT_DEG).toFixed(1)}deg) rotateY(${((across - 0.5) * 2 * PIN_TILT_DEG).toFixed(1)}deg)`;
  });
  svg.addEventListener('pointerleave', rest);
  rest();
}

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
    followPointer(svg);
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
