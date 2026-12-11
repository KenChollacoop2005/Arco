import { COPY } from './copy.js';
import { writtenLine } from '../core/signature.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const INK = '#1d1e20'; // outline ink, as the title
const COVER = '#56624c'; // notebook cloth, muted olive
const SPINE = '#46513e'; // notebook spine, darker cloth
const PAGES = '#f3eee0'; // page block edge
const LABEL = '#efe9d8'; // cover label paper
const BAND = '#26282a'; // elastic band
const STICKER = '#ece5d2'; // sprout sticker paper
const SPROUT = '#6f9a4f'; // sprout leaves
const SOIL = '#7a5a3c'; // soil under the sprout
const WOOD = '#b07a45'; // trowel handle
const WOOD_GRAIN = '#8a5a30'; // handle grain lines
const STEEL = '#b4bbc0'; // trowel blade
const STEEL_DARK = '#8e969b'; // ferrule and blade ridge
const STAMP = '#3b4247'; // stamped blade letters
const LABEL_TEXT_UNITS = 0.36; // written label size, font units to view box
const NOTEBOOK_VIEW = [84, 104]; // notebook drawing box
const TROWEL_VIEW = [150, 50]; // trowel drawing box
const ART_SCALE = 1.34; // drawn size on screen, times the view box

function svgNode(tag, attributes = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

// One written word centred on x, baseline at y
function written(text, x, y, scale) {
  const line = writtenLine(text);
  return svgNode('path', { d: line.d, transform: `translate(${x - (line.width * scale) / 2} ${y}) scale(${scale})`, fill: 'none', stroke: INK, 'stroke-width': 1.1 / scale, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
}

// Hardback field notebook with a written label and a sprout sticker
export function notebookSvg() {
  const svg = svgNode('svg', { class: 'farm-art-svg', viewBox: `0 0 ${NOTEBOOK_VIEW[0]} ${NOTEBOOK_VIEW[1]}`, width: NOTEBOOK_VIEW[0] * ART_SCALE, height: NOTEBOOK_VIEW[1] * ART_SCALE, 'aria-hidden': 'true' });
  svg.append(
    svgNode('rect', { x: 7, y: 5, width: 72, height: 94, rx: 3, fill: PAGES, stroke: INK, 'stroke-width': 1.2 }),
    svgNode('path', { d: 'M76 12V92M78 14V90', stroke: '#cfc7b2', 'stroke-width': 0.6 }),
    svgNode('rect', { x: 3, y: 3, width: 72, height: 94, rx: 4, fill: COVER, stroke: INK, 'stroke-width': 1.4 }),
    svgNode('path', { d: 'M14 3V97', stroke: INK, 'stroke-width': 0.8 }),
    svgNode('path', { d: 'M7 3H14V97H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z', fill: SPINE }),
    svgNode('path', { d: 'M3.6 30H14M3.6 70H14', stroke: '#3a4434', 'stroke-width': 0.8 }),
    svgNode('rect', { x: 21, y: 15, width: 44, height: 31, rx: 1.5, fill: LABEL, stroke: INK, 'stroke-width': 0.8 }),
    written(COPY.farmJournalCoverTop, 43, 26.5, LABEL_TEXT_UNITS),
    written(COPY.farmJournalCoverBottom, 43, 38.5, LABEL_TEXT_UNITS),
    svgNode('circle', { cx: 40, cy: 71, r: 12, fill: STICKER, stroke: '#bfb397', 'stroke-width': 0.8 }),
    svgNode('path', { d: 'M33 78.5Q40 75.5 47 78.5', fill: 'none', stroke: SOIL, 'stroke-width': 1.6, 'stroke-linecap': 'round' }),
    svgNode('path', { d: 'M40 77.5C40 73 40 70 40.5 66', fill: 'none', stroke: SPROUT, 'stroke-width': 1.3, 'stroke-linecap': 'round' }),
    svgNode('path', { d: 'M40.3 69C36 69.5 33.2 66.5 33.5 62.5C37.5 62.5 40 65 40.3 69Z', fill: SPROUT, stroke: INK, 'stroke-width': 0.6 }),
    svgNode('path', { d: 'M40.6 66.5C44.5 66.8 47.5 64 47.4 60C43.5 60 41 62.5 40.6 66.5Z', fill: SPROUT, stroke: INK, 'stroke-width': 0.6 }),
    svgNode('rect', { x: 64, y: 3, width: 3.4, height: 94, fill: BAND }),
  );
  return svg;
}

// Garden trowel, wooden handle, Garden mode stamped on the blade
export function trowelSvg() {
  const svg = svgNode('svg', { class: 'farm-art-svg', viewBox: `0 0 ${TROWEL_VIEW[0]} ${TROWEL_VIEW[1]}`, width: TROWEL_VIEW[0] * ART_SCALE, height: TROWEL_VIEW[1] * ART_SCALE, 'aria-hidden': 'true' });
  const stamp = svgNode('text', { x: 113, y: 27.8, 'text-anchor': 'middle', fill: STAMP, 'font-size': 7, 'letter-spacing': 0.3, class: 'farm-stamp' });
  stamp.textContent = COPY.farmTrowelStamp;
  svg.append(
    svgNode('path', { d: 'M6 18.5Q4 25 6 31.5L58 30Q61 25 58 20Z', fill: WOOD, stroke: INK, 'stroke-width': 1.3, 'stroke-linejoin': 'round' }),
    svgNode('path', { d: 'M18 22.5Q34 21.5 52 23M22 27.5Q38 28.5 54 27', fill: 'none', stroke: WOOD_GRAIN, 'stroke-width': 0.7, 'stroke-linecap': 'round' }),
    svgNode('circle', { cx: 12, cy: 25, r: 2.2, fill: '#f4f1ea', stroke: INK, 'stroke-width': 0.9 }),
    svgNode('path', { d: 'M58 19.5H70L72 22V28L70 30.5H58Z', fill: STEEL_DARK, stroke: INK, 'stroke-width': 1.2, 'stroke-linejoin': 'round' }),
    svgNode('path', { d: 'M62 19.5V30.5M66 19.5V30.5', stroke: INK, 'stroke-width': 0.5 }),
    svgNode('path', { d: 'M72 23.2H81V26.8H72Z', fill: STEEL_DARK, stroke: INK, 'stroke-width': 1 }),
    svgNode('path', { d: 'M80 19C93 7 122 5 148 25C122 45 93 43 80 31Q77.5 25 80 19Z', fill: STEEL, stroke: INK, 'stroke-width': 1.4, 'stroke-linejoin': 'round' }),
    svgNode('path', { d: 'M84 21.3Q114 20.5 141 25', fill: 'none', stroke: STEEL_DARK, 'stroke-width': 0.6 }),
    svgNode('path', { d: 'M88 13Q100 9.5 112 10', fill: 'none', stroke: '#e6eaec', 'stroke-width': 1.4, 'stroke-linecap': 'round' }),
    stamp,
  );
  return svg;
}

// Bottom right of the Arcology: the notebook and the trowel; their owners add the clicks
export function setupFarmCorner({ host }) {
  const corner = document.createElement('div');
  corner.className = 'farm-corner arcology-only';
  const make = (className, tip, art) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `farm-button ${className}`;
    button.dataset.tip = tip;
    button.setAttribute('aria-label', tip);
    const holder = document.createElement('span');
    holder.className = 'farm-art';
    holder.append(art);
    button.append(holder);
    return button;
  };
  const notebook = make('farm-notebook', COPY.farmJournalTip, notebookSvg());
  const trowel = make('farm-trowel', COPY.farmGardenTip, trowelSvg());
  trowel.setAttribute('aria-pressed', 'false');
  notebook.setAttribute('aria-pressed', 'false');
  corner.append(notebook, trowel);
  host.append(corner);
  return { notebook, trowel, element: corner };
}
