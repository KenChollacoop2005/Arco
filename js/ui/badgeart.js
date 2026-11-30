import { sketchRng, inkCircle, sketchWeight } from '../core/sketch.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const VIEW = 120; // badge drawing box
const CENTRE = VIEW / 2; // badge centre
const STAMP_TILT_DEG = 9; // largest seeded tilt of a pressed stamp
const STAMP_GAP_NOISE = 0.85; // speckle frequency of missing ink
const STAMP_WARP = 1.8; // edge wobble of the pressed ink
const SMALL_SIZE = 32; // below this, rings and mark only
const PENCIL = '#9b988f'; // empty slot pencil grey

let uniqueCount = 0; // ids for filters and text paths
const nextId = (prefix) => `${prefix}-${++uniqueCount}`;

function svgNode(tag, attributes = {}, text) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  if (text !== undefined) element.textContent = text;
  return element;
}

// Ink speckle and edge wobble of a rubber stamp, seeded
function stampFilter(id, seed) {
  const filter = svgNode('filter', { id, x: '-10%', y: '-10%', width: '120%', height: '120%' });
  filter.append(
    svgNode('feTurbulence', { type: 'fractalNoise', baseFrequency: STAMP_GAP_NOISE, numOctaves: 2, seed, result: 'grain' }),
    svgNode('feColorMatrix', { in: 'grain', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -2.4 0 0 0 2.05', result: 'speckle' }),
    svgNode('feComposite', { in: 'SourceGraphic', in2: 'speckle', operator: 'in', result: 'inked' }),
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

// Architect's seal for the Creator: ringed lettering round a block on a round plinth
function creatorArt(group, defs, small) {
  group.append(
    svgNode('circle', { cx: CENTRE, cy: CENTRE, r: 56, fill: 'none', 'stroke-width': 3.4 }),
    svgNode('circle', { cx: CENTRE, cy: CENTRE, r: 50.5, fill: 'none', 'stroke-width': 1.1 }),
    svgNode('circle', { cx: CENTRE, cy: CENTRE, r: 34, fill: 'none', 'stroke-width': 1.1 }),
  );
  if (!small) ringText(group, 41, 'ARCO · CREATOR · MADE ARCO · EST 2026 ·', 9.5, defs);
  const building = svgNode('g', { 'stroke-width': 1.4, 'stroke-linejoin': 'miter' });
  building.append(
    svgNode('ellipse', { cx: CENTRE, cy: 76, rx: 25, ry: 5.5, fill: 'none' }),
    svgNode('path', { d: 'M35 76v3.4a25 5.5 0 0 0 50 0V76', fill: 'none' }),
    svgNode('rect', { x: 47, y: 52, width: 11, height: 24, fill: 'none' }),
    svgNode('rect', { x: 58, y: 44, width: 12, height: 32, class: 'badge-fill' }),
    svgNode('rect', { x: 70, y: 60, width: 8, height: 16, fill: 'none' }),
    svgNode('path', { d: 'M43 44h30v5H43z', fill: 'none' }),
    svgNode('path', { d: 'M50 57h5M50 63h5M50 69h5M72 65h4M72 70h4', fill: 'none', 'stroke-width': 1 }),
  );
  group.append(building);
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

const ART = { creator: creatorArt }; // badge art id to its drawing

// A badge pressed into the paper as a stamp: seeded tilt and ink per placement key
export function badgeSvg(badge, { size = 96, key = badge.id } = {}) {
  const rng = sketchRng(`badge:${badge.id}:${key}`);
  const small = size < SMALL_SIZE;
  const svg = svgNode('svg', { class: 'badge-art', viewBox: `0 0 ${VIEW} ${VIEW}`, width: size, height: size, 'aria-hidden': 'true' });
  const defs = svgNode('defs');
  svg.append(defs);
  const ink = badge.colour && /^#[0-9a-f]{6}$/i.test(badge.colour) ? badge.colour : 'currentColor';
  const tilt = rng.range(-STAMP_TILT_DEG, STAMP_TILT_DEG);
  const group = svgNode('g', { stroke: ink, fill: ink, transform: `rotate(${tilt.toFixed(1)} ${CENTRE} ${CENTRE})` });
  if (!small) {
    const filterId = nextId('stamp');
    defs.append(stampFilter(filterId, Math.floor(rng.range(1, 999))));
    group.setAttribute('filter', `url(#${filterId})`);
  }
  (ART[badge.art] || ((target, holder) => plainSeal(target, holder, badge, small)))(group, defs, small);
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
