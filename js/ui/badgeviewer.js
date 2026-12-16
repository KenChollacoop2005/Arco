import { COPY } from './copy.js';
import { badgeSvg, pinLight } from './badgeart.js';
import { placeStickers, bagLight } from './bagart.js';
import { STICKERS } from './stickerart.js';
import { bagBodies, bagGravity, shakeBag, stepBag, stickerPose } from '../core/bagphysics.js';
import { scrapShape, scrapPath, scrapKey, scrapDrag, scrapZoom, cutPaper, notebookPage, pinCard, SCRAP_VIEW, SCRAP_WHEEL_RATE } from '../core/scrap.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const DRAG_SLOP_PX = 4; // movement before a press counts as a drag
const VIEWER_BADGE_SIZE = 200; // badge on the scrap, px
const PAPER = '#ecdfbd'; // map paper
const PAPER_EDGE = '#5a4530'; // scrap outline ink
const STAIN = '#7a5a32'; // tea and coffee stains
const GRANTED_DATE = { month: 'short', day: 'numeric', year: 'numeric' }; // date under the name
const CUT_EDGE = '#b9b3a4'; // clean paper edge line
const FIBRE = '#8d8574'; // paper fibres
const PENCIL_MARK = '#6f6b63'; // pencil on clean paper
const RULE = '#8fb3cf'; // notebook rules and grid
const RULE_OPACITY = [0.45, 0.3]; // ruled lines, grid lines
const MARGIN_LINE = '#d98a8a'; // notebook margin
const PRINT_THROUGH = '#5d5a55'; // print showing through from the back
const CARD_MARK = { kraft: '#4b3420', velvet: '#e9dcc0' }; // printed ARCO mark on each card
const SLEEVE_GLARE_FOLLOW = 0.4; // sleeve glare moves this share of the pin shine
const SLEEVE_OPACITY = [0.1, 0.22]; // sleeve body and glare band
const CRINKLE_WIDE = 22; // crinkle band width, units
const CRINKLE_OPACITY = 0.07; // crinkle band peak, white
const CRINKLE_BLUR = 4; // crinkle band softening, units

let viewerCount = 0; // ids for gradients and clips

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function svgNode(tag, attributes = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));

// The worn paper scrap as SVG; the light gradient follows the tilt
function scrapSvg(shape) {
  const id = `scrap-${++viewerCount}`;
  const [w, h] = SCRAP_VIEW;
  const svg = svgNode('svg', { class: 'badge-scrap-paper', viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' });
  const defs = svgNode('defs');
  const outline = scrapPath(shape.outline);
  const clip = svgNode('clipPath', { id: `${id}-clip` });
  clip.append(svgNode('path', { d: outline }));
  const paper = svgNode('radialGradient', { id: `${id}-paper`, cx: '50%', cy: '42%', r: '70%' });
  paper.append(svgNode('stop', { offset: '0%', 'stop-color': '#f6ecd2' }), svgNode('stop', { offset: '100%', 'stop-color': PAPER }));
  const light = svgNode('linearGradient', { id: `${id}-light`, class: 'badge-scrap-light', x1: '0.5', y1: '0', x2: '0.5', y2: '1' });
  light.append(svgNode('stop', { offset: '0%', 'stop-color': '#fff', 'stop-opacity': 0.28 }), svgNode('stop', { offset: '100%', 'stop-color': '#000', 'stop-opacity': 0.22 }));
  const blot = svgNode('filter', { id: `${id}-blot`, x: '-30%', y: '-30%', width: '160%', height: '160%' });
  blot.append(svgNode('feTurbulence', { type: 'fractalNoise', baseFrequency: 0.06, numOctaves: 2, seed: 7 }), svgNode('feDisplacementMap', { in: 'SourceGraphic', scale: 14 }));
  defs.append(clip, paper, light, blot);
  svg.append(defs, svgNode('path', { d: outline, fill: `url(#${id}-paper)` }));
  const inside = svgNode('g', { 'clip-path': `url(#${id}-clip)` });
  for (const stain of shape.stains) {
    inside.append(svgNode('circle', { cx: stain.x, cy: stain.y, r: stain.r, fill: STAIN, opacity: stain.opacity, filter: `url(#${id}-blot)` }));
    inside.append(svgNode('circle', { cx: stain.x, cy: stain.y, r: stain.r * 0.92, fill: 'none', stroke: STAIN, 'stroke-width': 1, opacity: stain.opacity * 1.6, filter: `url(#${id}-blot)` }));
  }
  for (const spot of shape.spots) inside.append(svgNode('circle', { cx: spot.x, cy: spot.y, r: spot.r, fill: PAPER_EDGE, opacity: 0.55 }));
  inside.append(svgNode('path', { d: outline, fill: 'none', stroke: STAIN, 'stroke-width': 14, opacity: 0.16 }));
  inside.append(svgNode('rect', { x: 0, y: 0, width: w, height: h, fill: `url(#${id}-light)` }));
  svg.append(inside);
  for (const hole of shape.pinholes) {
    svg.append(svgNode('circle', { cx: hole.x, cy: hole.y, r: hole.r + 1.4, fill: 'none', stroke: STAIN, 'stroke-width': 1, opacity: 0.45 }));
    svg.append(svgNode('circle', { cx: hole.x, cy: hole.y, r: hole.r, fill: '#17130e' }));
  }
  svg.append(svgNode('path', { d: outline, fill: 'none', stroke: PAPER_EDGE, 'stroke-width': 2.2, 'stroke-linejoin': 'round' }));
  return svg;
}

// Light overlay that follows the tilt, shared by every background
function lightGradient(defs, id) {
  const light = svgNode('linearGradient', { id: `${id}-light`, class: 'badge-scrap-light', x1: '0.5', y1: '0', x2: '0.5', y2: '1' });
  light.append(svgNode('stop', { offset: '0%', 'stop-color': '#fff', 'stop-opacity': 0.24 }), svgNode('stop', { offset: '100%', 'stop-color': '#000', 'stop-opacity': 0.18 }));
  defs.append(light);
}

const outlinePath = (points) => `M${points.map(([x, y]) => `${x} ${y}`).join('L')}Z`;
const boxPath = ([left, top, right, bottom], radius = 0) => (radius ? `M${left + radius} ${top}H${right - radius}Q${right} ${top} ${right} ${top + radius}V${bottom - radius}Q${right} ${bottom} ${right - radius} ${bottom}H${left + radius}Q${left} ${bottom} ${left} ${bottom - radius}V${top + radius}Q${left} ${top} ${left + radius} ${top}Z` : `M${left} ${top}H${right}V${bottom}H${left}Z`);

// A pencil detail: tick, cross, dash, ring or a number
function pencilMark(mark) {
  const group = svgNode('g', { transform: `translate(${mark.x} ${mark.y}) rotate(${mark.turn})`, stroke: PENCIL_MARK, fill: 'none', 'stroke-width': 1.3, 'stroke-linecap': 'round', opacity: 0.55 });
  const shapes = {
    tick: [['path', { d: 'M-6 0L-2 5L7 -6' }]],
    cross: [['path', { d: 'M-5 -5L5 5M5 -5L-5 5' }]],
    dash: [['path', { d: 'M-9 0Q0 -2 9 1' }]],
  };
  if (mark.kind === 'number') {
    const label = svgNode('text', { 'font-size': 13, 'text-anchor': 'middle', y: 4, fill: PENCIL_MARK, stroke: 'none', class: 'badge-pencil-number' });
    label.textContent = String(mark.number);
    group.append(label);
  } else for (const [tag, attributes] of shapes[mark.kind]) group.append(svgNode(tag, attributes));
  return group;
}

// Clean cut paper for stamps: crisp edges, one worn corner, fibres and a pencil mark
function paperSvg(shape) {
  const id = `paper-${++viewerCount}`;
  const [w, h] = SCRAP_VIEW;
  const svg = svgNode('svg', { class: 'badge-scrap-paper', viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' });
  const defs = svgNode('defs');
  const outline = outlinePath(shape.outline);
  const clip = svgNode('clipPath', { id: `${id}-clip` });
  clip.append(svgNode('path', { d: outline }));
  defs.append(clip);
  lightGradient(defs, id);
  svg.append(defs, svgNode('path', { d: outline, fill: shape.tone }));
  const inside = svgNode('g', { 'clip-path': `url(#${id}-clip)` });
  for (const fibre of shape.fibres) {
    const half = fibre.length / 2;
    inside.append(svgNode('path', { d: `M${-half} 0Q0 ${fibre.bend} ${half} 0`, transform: `translate(${fibre.x} ${fibre.y}) rotate(${fibre.angle})`, fill: 'none', stroke: FIBRE, 'stroke-width': 0.5, opacity: fibre.opacity }));
  }
  inside.append(pencilMark(shape.mark), svgNode('rect', { x: 0, y: 0, width: w, height: h, fill: `url(#${id}-light)` }));
  svg.append(inside, svgNode('path', { d: outline, fill: 'none', stroke: CUT_EDGE, 'stroke-width': 0.8, 'stroke-linejoin': 'miter' }));
  return svg;
}

// Recycled notebook paper for stickers: rules or a grid, maybe a margin, a hole, a smudge, print through
function notebookSvg(shape) {
  const id = `notebook-${++viewerCount}`;
  const [w, h] = SCRAP_VIEW;
  const [left, top, right, bottom] = shape.box;
  const svg = svgNode('svg', { class: 'badge-scrap-paper', viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' });
  const defs = svgNode('defs');
  const mask = svgNode('mask', { id: `${id}-hole` });
  mask.append(svgNode('rect', { x: 0, y: 0, width: w, height: h, fill: '#fff' }));
  if (shape.hole) mask.append(svgNode('circle', { cx: shape.hole.x, cy: shape.hole.y, r: shape.hole.r, fill: '#000' }));
  const blur = svgNode('filter', { id: `${id}-soft`, x: '-50%', y: '-50%', width: '200%', height: '200%' });
  blur.append(svgNode('feGaussianBlur', { stdDeviation: 4 }));
  defs.append(mask, blur);
  lightGradient(defs, id);
  svg.append(defs);
  const sheet = svgNode('g', { mask: `url(#${id}-hole)` });
  sheet.append(svgNode('path', { d: boxPath(shape.box), fill: shape.tone }));
  for (const line of shape.print) sheet.append(svgNode('rect', { x: right - (line.x - left) - line.width, y: line.y, width: line.width, height: 3.2, fill: PRINT_THROUGH, opacity: 0.07 }));
  for (let y = top + shape.spacing * 2; y < bottom - 4; y += shape.spacing) sheet.append(svgNode('line', { x1: left, y1: y, x2: right, y2: y, stroke: RULE, 'stroke-width': 0.8, opacity: RULE_OPACITY[shape.grid ? 1 : 0] }));
  if (shape.grid) for (let x = left + shape.spacing; x < right - 4; x += shape.spacing) sheet.append(svgNode('line', { x1: x, y1: top, x2: x, y2: bottom, stroke: RULE, 'stroke-width': 0.8, opacity: RULE_OPACITY[1] }));
  if (shape.margin) sheet.append(svgNode('line', { x1: shape.margin, y1: top, x2: shape.margin, y2: bottom, stroke: MARGIN_LINE, 'stroke-width': 1, opacity: 0.6 }));
  for (const fleck of shape.flecks) sheet.append(svgNode('circle', { cx: fleck.x, cy: fleck.y, r: fleck.r, fill: FIBRE, opacity: fleck.opacity }));
  if (shape.smudge) sheet.append(svgNode('ellipse', { cx: shape.smudge.x, cy: shape.smudge.y, rx: shape.smudge.rx, ry: shape.smudge.ry, transform: `rotate(${shape.smudge.turn} ${shape.smudge.x} ${shape.smudge.y})`, fill: '#8a857a', opacity: 0.12, filter: `url(#${id}-soft)` }));
  sheet.append(svgNode('rect', { x: left, y: top, width: right - left, height: bottom - top, fill: `url(#${id}-light)` }));
  sheet.append(svgNode('path', { d: boxPath(shape.box), fill: 'none', stroke: CUT_EDGE, 'stroke-width': 0.8 }));
  if (shape.hole) sheet.append(svgNode('circle', { cx: shape.hole.x, cy: shape.hole.y, r: shape.hole.r + 0.6, fill: 'none', stroke: CUT_EDGE, 'stroke-width': 0.8 }));
  svg.append(sheet);
  return svg;
}

// Retail pin card: kraft or velvet, a hanging slot, the printed mark
function cardSvg(shape) {
  const id = `card-${++viewerCount}`;
  const [w, h] = SCRAP_VIEW;
  const svg = svgNode('svg', { class: 'badge-scrap-paper', viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' });
  const defs = svgNode('defs');
  const mask = svgNode('mask', { id: `${id}-slot` });
  const { x, y } = shape.slot;
  mask.append(svgNode('rect', { x: 0, y: 0, width: w, height: h, fill: '#fff' }), svgNode('path', { d: `M${x - 16} ${y}A5 5 0 0 1 ${x - 11} ${y - 5}H${x - 6}A6 6 0 0 1 ${x + 6} ${y - 5}H${x + 11}A5 5 0 0 1 ${x + 11} ${y + 5}H${x - 11}A5 5 0 0 1 ${x - 16} ${y}Z`, fill: '#000' }));
  const grain = svgNode('filter', { id: `${id}-grain`, x: 0, y: 0, width: '100%', height: '100%' });
  grain.append(
    svgNode('feTurbulence', { type: 'fractalNoise', baseFrequency: shape.velvet ? 1.4 : 0.9, numOctaves: 2, seed: 3, result: 'noise' }),
    svgNode('feColorMatrix', { in: 'noise', type: 'matrix', values: shape.velvet ? '0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0.35 0 0 0 -0.1' : '0 0 0 0 0.2  0 0 0 0 0.12  0 0 0 0 0.05  0.5 0 0 0 -0.12', result: 'specks' }),
    svgNode('feComposite', { in: 'specks', in2: 'SourceGraphic', operator: 'in' }),
  );
  const nap = svgNode('radialGradient', { id: `${id}-nap`, cx: '35%', cy: '30%', r: '85%' });
  nap.append(svgNode('stop', { offset: '0%', 'stop-color': '#fff', 'stop-opacity': shape.velvet ? 0.16 : 0.08 }), svgNode('stop', { offset: '100%', 'stop-color': '#000', 'stop-opacity': shape.velvet ? 0.35 : 0.12 }));
  defs.append(mask, grain, nap);
  lightGradient(defs, id);
  svg.append(defs);
  const card = svgNode('g', { mask: `url(#${id}-slot)` });
  const body = boxPath(shape.box, 9);
  card.append(svgNode('path', { d: body, fill: shape.colour }), svgNode('path', { d: body, fill: shape.colour, filter: `url(#${id}-grain)` }), svgNode('path', { d: body, fill: `url(#${id}-nap)` }));
  const ink = shape.velvet ? CARD_MARK.velvet : CARD_MARK.kraft;
  const mark = svgNode('text', { x: w / 2, y: shape.box[3] - 13, 'text-anchor': 'middle', 'font-size': 8.5, fill: ink, opacity: 0.75, class: 'badge-card-mark' });
  mark.textContent = 'ARCO';
  card.append(mark, svgNode('line', { x1: w / 2 - 14, y1: shape.box[3] - 24, x2: w / 2 + 14, y2: shape.box[3] - 24, stroke: ink, 'stroke-width': 0.7, opacity: 0.5 }));
  card.append(svgNode('path', { d: body, fill: `url(#${id}-light)` }), svgNode('path', { d: body, fill: 'none', stroke: '#000', 'stroke-opacity': 0.25, 'stroke-width': 1 }));
  svg.append(card);
  return svg;
}

// Clear plastic sleeve over the pin: faint body, a glare band that moves gently, soft crinkle bands; no hard lines
function sleeveSvg(shape) {
  const id = `sleeve-${++viewerCount}`;
  const [w, h] = SCRAP_VIEW;
  const [left, top, right, bottom] = shape.sleeve;
  const svg = svgNode('svg', { class: 'badge-scrap-sleeve', viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' });
  const defs = svgNode('defs');
  const glare = svgNode('linearGradient', { id: `${id}-glare`, class: 'sleeve-glare', gradientUnits: 'userSpaceOnUse', x1: left, y1: top, x2: right, y2: bottom });
  for (const [offset, opacity] of [[0, 0], [0.3 + shape.glare, 0], [0.38 + shape.glare, SLEEVE_OPACITY[1]], [0.44 + shape.glare, 0.04], [0.56 + shape.glare, 0.1], [0.62 + shape.glare, 0], [1, 0]]) glare.append(svgNode('stop', { offset: Math.min(1, Math.max(0, offset)), 'stop-color': '#fff', 'stop-opacity': opacity }));
  const band = svgNode('linearGradient', { id: `${id}-band`, x1: 0, y1: 0, x2: 0, y2: 1 });
  for (const [offset, opacity] of [[0, 0], [0.5, CRINKLE_OPACITY], [1, 0]]) band.append(svgNode('stop', { offset, 'stop-color': '#fff', 'stop-opacity': opacity }));
  const soft = svgNode('filter', { id: `${id}-soft`, x: '-20%', y: '-60%', width: '140%', height: '220%' });
  soft.append(svgNode('feGaussianBlur', { stdDeviation: CRINKLE_BLUR }));
  defs.append(glare, band, soft);
  svg.append(defs);
  const body = boxPath(shape.sleeve, 3);
  svg.append(
    svgNode('path', { d: body, fill: '#eef4f6', opacity: SLEEVE_OPACITY[0] }),
    svgNode('path', { d: body, fill: `url(#${id}-glare)` }),
  );
  for (const crinkle of shape.crinkles) {
    svg.append(svgNode('rect', { x: crinkle.x - crinkle.length / 2, y: crinkle.y - CRINKLE_WIDE / 2, width: crinkle.length, height: CRINKLE_WIDE, rx: CRINKLE_WIDE / 2, fill: `url(#${id}-band)`, filter: `url(#${id}-soft)`, transform: `rotate(${crinkle.angle} ${crinkle.x} ${crinkle.y})` }));
  }
  return svg;
}

// Moves the sleeve glare gently with the pin's light spot
function sleeveLight(sleeve, across, down) {
  const glare = sleeve && sleeve.querySelector('.sleeve-glare');
  if (!glare) return;
  const [w, h] = SCRAP_VIEW;
  const dx = (across - 0.5) * w * SLEEVE_GLARE_FOLLOW;
  const dy = (down - 0.5) * h * SLEEVE_GLARE_FOLLOW;
  glare.setAttribute('gradientTransform', `translate(${dx.toFixed(1)} ${dy.toFixed(1)})`);
}

// Background by badge family: wax seals parchment, stamps clean paper, stickers notebook paper, pins a card
function backgroundOf(badge, playerId) {
  const key = scrapKey(playerId, badge);
  if (badge.style === 'seal') {
    const shape = scrapShape(key);
    return { paper: scrapSvg(shape), tilt: shape.tilt };
  }
  if (badge.style === 'sticker') {
    const shape = notebookPage(key);
    return { paper: notebookSvg(shape), tilt: shape.tilt };
  }
  if (badge.style === 'pin') {
    const shape = pinCard(key, playerId);
    return { paper: cardSvg(shape), sleeve: sleeveSvg(shape), tilt: shape.tilt };
  }
  // The bag is the badge: no paper behind it, hanging straight so its stickers fall straight down
  if (badge.style === 'bag') return { paper: null, tilt: 0 };
  const shape = cutPaper(key);
  return { paper: paperSvg(shape), tilt: shape.tilt };
}

// Badge viewer on a seeded background of the badge's family
// Drag turns the scrap and it stays put; wheel or pinch zooms
export function setupBadgeViewer({ host = document.body } = {}) {
  const viewer = node('div', 'badge-viewer');
  viewer.hidden = true;
  viewer.setAttribute('role', 'dialog');
  viewer.setAttribute('aria-modal', 'true');
  host.append(viewer);
  let returnTo = null;
  let scrap = null;
  let gradient = null;
  let sleeve = null;
  let pinArt = null;
  let bag = null;
  let rest = 0;
  let turn = { rotateX: 0, rotateY: 0 };
  let zoom = 1;
  const pointers = new Map();
  let grab = null;
  let dragged = false;

  function lean(rotateX, rotateY) {
    if (!scrap) return;
    turn = { rotateX, rotateY };
    scrap.style.transform = `rotateX(${rotateX}deg) rotateY(${rotateY}deg) rotate(${rest}deg)`;
    if (gradient) {
      gradient.setAttribute('x1', String(0.5 - rotateY / 60));
      gradient.setAttribute('y1', String(-rotateX / 60));
      gradient.setAttribute('x2', String(0.5 + rotateY / 60));
      gradient.setAttribute('y2', String(1 + rotateX / 60));
    }
    if (pinArt) {
      const across = 0.5 + rotateY / 60;
      const down = 0.5 - rotateX / 60;
      pinLight(pinArt, across, down);
      sleeveLight(sleeve, across, down);
    }
    if (bag) bagLight(bag.art, 0.5 + rotateY / 60, 0.5 - rotateX / 60);
  }

  // Bag stickers: a drag shakes them, then they fall with the bag's turn until still
  function shake(from, to) {
    if (!bag || bag.still) return;
    shakeBag(bag.bodies, to.rotateX - from.rotateX, to.rotateY - from.rotateY);
    bag.shaken = performance.now();
    if (!bag.frame) {
      bag.last = bag.shaken;
      bag.frame = requestAnimationFrame(tumble);
    }
  }
  function tumble(now) {
    if (!bag) return;
    const moving = stepBag(bag.bodies, bagGravity(turn.rotateY), (now - bag.last) / 1000, (now - bag.shaken) / 1000);
    bag.last = now;
    placeStickers(bag.art, bag.bodies.map(stickerPose));
    bag.frame = moving ? requestAnimationFrame(tumble) : 0;
  }

  function open(badge, playerId, from = null) {
    returnTo = from;
    const background = backgroundOf(badge, playerId);
    rest = background.tilt;
    const stage = node('div', 'badge-viewer-stage');
    scrap = node('div', `badge-scrap is-${badge.style || 'stamp'}`);
    const paper = background.paper;
    gradient = paper ? paper.querySelector('.badge-scrap-light') : null;
    sleeve = background.sleeve || null;
    const art = node('div', 'badge-scrap-art');
    const drawn = badgeSvg(badge, { size: VIEWER_BADGE_SIZE, key: `viewer:${playerId}` });
    pinArt = badge.style === 'pin' ? drawn : null;
    // Each opening starts from the resting layout; reduced motion keeps the stickers still
    bag = badge.style === 'bag' ? { art: drawn, bodies: bagBodies(STICKERS), frame: 0, last: 0, shaken: 0, still: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches } : null;
    art.append(drawn);
    scrap.append(...(paper ? [paper] : []), art, ...(sleeve ? [sleeve] : []));
    stage.append(scrap);
    const words = node('div', 'badge-viewer-words');
    const title = node('h2', 'badge-viewer-name', badge.name);
    title.id = `badge-viewer-title-${viewerCount}`;
    viewer.setAttribute('aria-labelledby', title.id);
    words.append(title, node('p', 'badge-viewer-date', fill(COPY.profileGranted, { date: new Date(badge.granted).toLocaleDateString('en-US', GRANTED_DATE) })), node('p', 'badge-viewer-text', badge.description || ''));
    const shut = node('button', 'badge-viewer-close', COPY.pageClose);
    shut.type = 'button';
    shut.addEventListener('click', close);
    viewer.replaceChildren(node('div', 'badge-viewer-light'), shut, stage, words);
    viewer.hidden = false;
    zoom = 1;
    setZoom(1);
    lean(0, 0);
    shut.focus();
  }

  function close() {
    if (viewer.hidden) return;
    viewer.hidden = true;
    viewer.replaceChildren();
    scrap = null;
    gradient = null;
    sleeve = null;
    pinArt = null;
    if (bag && bag.frame) cancelAnimationFrame(bag.frame);
    bag = null;
    pointers.clear();
    grab = null;
    if (returnTo && returnTo.focus) returnTo.focus();
    returnTo = null;
  }

  // Zoom resizes the scrap instead of scaling it, so the art stays sharp
  function setZoom(factor) {
    zoom = scrapZoom(zoom, factor);
    if (scrap) scrap.style.setProperty('--scrap-zoom', String(zoom));
  }

  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  // One pointer turns from where the press began; two pinch
  function startGrab() {
    const [first] = pointers.values();
    grab = pointers.size === 2 ? { pinch: spread(), zoom } : { x: first.x, y: first.y, turn };
  }

  viewer.addEventListener('pointerdown', (event) => {
    if (!scrap || event.target.closest('.badge-viewer-close, .badge-viewer-words')) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (viewer.setPointerCapture) viewer.setPointerCapture(event.pointerId);
    dragged = false;
    startGrab();
    scrap.classList.add('is-turning');
  });
  viewer.addEventListener('pointermove', (event) => {
    if (!scrap || !pointers.has(event.pointerId) || !grab) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (grab.pinch) {
      zoom = grab.zoom;
      setZoom(spread() / grab.pinch);
      dragged = true;
      return;
    }
    const dx = event.clientX - grab.x;
    const dy = event.clientY - grab.y;
    if (Math.hypot(dx, dy) > DRAG_SLOP_PX) dragged = true;
    const next = scrapDrag(grab.turn, dx, dy);
    const from = turn;
    lean(next.rotateX, next.rotateY);
    shake(from, turn);
  });
  const release = (event) => {
    if (!pointers.delete(event.pointerId)) return;
    if (pointers.size) startGrab();
    else {
      grab = null;
      if (scrap) scrap.classList.remove('is-turning');
    }
  };
  viewer.addEventListener('pointerup', release);
  viewer.addEventListener('pointercancel', release);
  viewer.addEventListener('wheel', (event) => {
    if (!scrap) return;
    event.preventDefault();
    setZoom(Math.exp(-event.deltaY * SCRAP_WHEEL_RATE));
  }, { passive: false });
  // A click on the dark closes it, unless it ended a drag
  viewer.addEventListener('click', (event) => {
    if (dragged) {
      dragged = false;
      return;
    }
    if (event.target === viewer || event.target.classList.contains('badge-viewer-stage')) close();
  });
  // Esc closes the viewer before the sheet under it
  window.addEventListener('keydown', (event) => {
    if (viewer.hidden || event.key !== 'Escape') return;
    event.stopImmediatePropagation();
    event.preventDefault();
    close();
  }, true);
  return { open, close, isOpen: () => !viewer.hidden };
}
