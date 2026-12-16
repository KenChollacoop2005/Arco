// The sticker bag badge: a clear zip-top bag holding three leaf stickers, built from shapes
import { STICKER_STYLES, STICKERS } from './stickerart.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const BAG_VIEW = [256, 300]; // bag drawing box
const BAG_BODY = [34, 40, 188, 236, 10]; // bag x, y, width, height, corner radius
const BAG_INSIDE = [36, 111, 184, 163, 8]; // sticker clip: inside the walls, below the label
const BAG_TINT = ['#dde7ec', 0.85]; // blue-grey plastic, back layer
const BAG_HAZE = ['#dfe8ec', 0.18]; // plastic film over the stickers
const BAG_EDGE = ['#8a9ca5', 2.5]; // bag outline colour and width
const BAG_SEAM = '#9fb0b8'; // seal strip edge and creases
const SEAL = [34, 40, 188, 20, 8]; // zip seal strip
const SEAL_LINES = [['#3b6fd1', 50, 3], ['#e0b93a', 55, 2.2]]; // blue and yellow zip lines: colour, y, width
const LABEL = [50, 70, 156, 40, 3]; // write-on label strip
const LABEL_RULES = [84, 94, 104]; // faint rules on the label
const MARKER = ['#141414', 3.6]; // black marker ink and line width
const MARKER_SPOT = [101, 83, -6]; // label writing: x, top, tilt degrees
const MARKER_GLYPHS = [ // "4.20" in marker strokes, 20 units tall: x offset, path
  [0, 'M9.5 20.4 L9 0.3 L0.2 13.4 L13.2 12.8'],
  [17, 'M0.4 19.6 L0.9 20.1'],
  [22, 'M0.4 5.2 C1.6 -0.4 11.6 -1.2 11.2 5.4 C10.8 10.6 2.4 14.2 0.2 20 L12.6 19.6'],
  [39, 'M6.3 0.2 C-0.6 0.4 -0.4 20.6 6.2 20.2 C12.8 19.8 12.6 -0.2 6.3 0.2 Z'],
];
const CREASES = ['M202 150 Q192 210 206 246', 'M94 268 Q124 256 154 270', 'M60 236 Q70 212 58 186']; // faint folds in the film
const CREASE_LOOK = [0.45, 1.3]; // crease opacity and width
const GLINTS = [['M48 130 L74 256', 7, 0.75], ['M64 136 L86 210', 3, 0.55], ['M200 66 L210 92', 3, 0.45]]; // white glints: path, width, opacity
const SHEEN = { strength: 0.4, follow: 0.4, glare: 0.22 }; // the pin sleeve's sheen at 40%, moving the same share
const SHEEN_STOPS = [[0, 0], [0.22, 0], [0.4, 0.75], [0.5, 1], [0.6, 0.6], [0.8, 0], [1, 0]]; // a wider, softer band than the sleeve's
const SMALL_SIZE = 32; // below this, no creases, glints or label rules

let bagCount = 0; // ids for each drawing's gradient and clip

function svgNode(tag, attributes = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

const rect = ([x, y, width, height, radius], attributes) => svgNode('rect', { x, y, width, height, rx: radius, ...attributes });

// One leaf sticker at its leaf base
function stickerGroup(sticker, index) {
  const group = svgNode('g', { class: 'bag-sticker', 'data-index': index });
  for (const [style, turn, d] of sticker.paths) {
    const [fill, stroke, width, ends] = STICKER_STYLES[style];
    group.append(svgNode('path', { d, ...(turn ? { transform: `rotate(${turn})` } : {}), fill, stroke, 'stroke-width': width, [`stroke-line${ends}`]: 'round' }));
  }
  return group;
}

// Leaf base spots and turns of the stickers, as {x, y, turn}
export function placeStickers(svg, poses) {
  svg.querySelectorAll('.bag-sticker').forEach((group, index) => {
    const pose = poses[index];
    if (pose) group.setAttribute('transform', `translate(${pose.x.toFixed(2)} ${pose.y.toFixed(2)}) rotate(${pose.turn.toFixed(2)})`);
  });
}

// The film's sheen follows a spot on the bag, share across and down, like the pin sleeve's glare
export function bagLight(svg, across, down) {
  const sheen = svg.querySelector('.bag-sheen');
  if (!sheen) return;
  const dx = (across - 0.5) * BAG_VIEW[0] * SHEEN.follow;
  const dy = (down - 0.5) * BAG_VIEW[1] * SHEEN.follow;
  sheen.setAttribute('gradientTransform', `translate(${dx.toFixed(1)} ${dy.toFixed(1)})`);
}

// Layers: bag back, stickers inside the walls, the film (haze, creases, glints, sheen), then label, seal and outline on top
export function bagSvg({ size = 96 } = {}) {
  const id = `bag-${++bagCount}`;
  const small = size < SMALL_SIZE;
  const svg = svgNode('svg', { class: 'badge-art is-bag', viewBox: `0 0 ${BAG_VIEW[0]} ${BAG_VIEW[1]}`, width: size, height: size, 'aria-hidden': 'true' });
  const defs = svgNode('defs');
  const clip = svgNode('clipPath', { id: `${id}-inside` });
  clip.append(rect(BAG_INSIDE));
  const [left, top, width, height] = BAG_BODY;
  const sheen = svgNode('linearGradient', { id: `${id}-sheen`, class: 'bag-sheen', gradientUnits: 'userSpaceOnUse', x1: left, y1: top, x2: left + width, y2: top + height });
  for (const [offset, opacity] of SHEEN_STOPS) sheen.append(svgNode('stop', { offset, 'stop-color': '#fff', 'stop-opacity': (opacity * SHEEN.glare * SHEEN.strength).toFixed(3) }));
  defs.append(clip, sheen);
  svg.append(defs, rect(BAG_BODY, { fill: BAG_TINT[0], 'fill-opacity': BAG_TINT[1], class: 'bag-back' }));
  const stickers = svgNode('g', { class: 'bag-stickers', 'clip-path': `url(#${id}-inside)` });
  stickers.append(...STICKERS.map(stickerGroup));
  svg.append(stickers);
  placeStickers(svg, STICKERS);
  const film = svgNode('g', { class: 'bag-film', 'pointer-events': 'none' });
  film.append(rect(BAG_BODY, { fill: BAG_HAZE[0], 'fill-opacity': BAG_HAZE[1] }));
  if (!small) {
    for (const d of CREASES) film.append(svgNode('path', { d, fill: 'none', stroke: BAG_SEAM, 'stroke-opacity': CREASE_LOOK[0], 'stroke-width': CREASE_LOOK[1], 'stroke-linecap': 'round' }));
    for (const [d, lineWidth, opacity] of GLINTS) film.append(svgNode('path', { d, stroke: '#fff', 'stroke-opacity': opacity, 'stroke-width': lineWidth, 'stroke-linecap': 'round' }));
  }
  film.append(rect(BAG_BODY, { fill: `url(#${id}-sheen)` }));
  svg.append(film);
  // Label: a white write-on strip with "4.20" in marker
  const label = svgNode('g', { class: 'bag-label' });
  label.append(rect(LABEL, { fill: '#fff', 'fill-opacity': 0.92, stroke: '#c9d3d8', 'stroke-width': 1.5 }));
  if (!small) for (const y of LABEL_RULES) label.append(svgNode('line', { x1: LABEL[0] + 8, y1: y, x2: LABEL[0] + LABEL[2] - 8, y2: y, stroke: '#dbe2e6', 'stroke-width': 1 }));
  const [markX, markTop, markTilt] = MARKER_SPOT;
  const writing = svgNode('g', { transform: `translate(${markX} ${markTop}) rotate(${markTilt})`, fill: 'none', stroke: MARKER[0], 'stroke-width': MARKER[1], 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  for (const [x, d] of MARKER_GLYPHS) writing.append(svgNode('path', { d, transform: `translate(${x} 0)` }));
  label.append(writing);
  // Zip seal: a strip with a blue and a thinner yellow line
  const seal = svgNode('g', { class: 'bag-seal' });
  seal.append(rect(SEAL, { fill: '#f4f7f8', 'fill-opacity': 0.9, stroke: BAG_SEAM, 'stroke-width': 2.5 }));
  for (const [colour, y, lineWidth] of SEAL_LINES) seal.append(svgNode('line', { x1: left + 6, y1: y, x2: left + width - 6, y2: y, stroke: colour, 'stroke-width': lineWidth }));
  svg.append(label, seal, rect(BAG_BODY, { fill: 'none', stroke: BAG_EDGE[0], 'stroke-width': BAG_EDGE[1], class: 'bag-outline' }));
  bagLight(svg, 0.5, 0.5);
  return svg;
}
