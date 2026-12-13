import { COPY } from './copy.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const INK = '#1d1e20'; // outline ink, as the title
const COVER = '#56624c'; // notebook cloth, muted olive
const SPINE = '#46513e'; // notebook spine, darker cloth
const PAGES = '#f3eee0'; // page block edge
const LABEL = '#efe9d8'; // cover label paper
const BAND = '#26282a'; // elastic band
const STICKER_AT = [40, 71]; // sprout sticker centre on the cover
const STICKER_SCALE = 12 / 56; // sticker drawing (radius 56 of 120) to the cover's 12
const WOOD = '#b07a45'; // trowel handle
const WOOD_GRAIN = '#8a5a30'; // handle grain lines
const STEEL = '#b4bbc0'; // trowel blade
const STEEL_DARK = '#8e969b'; // ferrule and blade ridge
const LABEL_TEXT_SIZE = 9.5; // cover label letters, view box units
const NOTEBOOK_VIEW = [84, 104]; // notebook drawing box
const TROWEL_VIEW = [150, 50]; // trowel drawing box
const ART_SCALE = 1.34; // drawn size on screen, times the view box
const NOTE_MS = 2500; // note beside an empty trowel stays this long

function svgNode(tag, attributes = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

// One word in the UI face, centred on x, baseline at y
function labelText(text, x, y) {
  const word = svgNode('text', { x, y, 'text-anchor': 'middle', fill: INK, 'font-size': LABEL_TEXT_SIZE, class: 'farm-cover-text' });
  word.textContent = text;
  return word;
}

// Ken's sprout sticker, drawn in a 120 box, set on the cover at its own colours and line weights
function sproutSticker() {
  const [x, y] = STICKER_AT;
  const group = svgNode('g', { transform: `translate(${x - 60 * STICKER_SCALE} ${y - 60 * STICKER_SCALE}) scale(${STICKER_SCALE})` });
  const line = { fill: 'none', stroke: '#2b2b28', 'stroke-linecap': 'round' };
  const edge = { stroke: '#2b2b28', 'stroke-width': 2.5, 'stroke-linejoin': 'round' };
  group.append(
    svgNode('circle', { cx: 60, cy: 60, r: 56, fill: '#f3ecd9', stroke: '#2b2b28', 'stroke-width': 3 }),
    svgNode('circle', { cx: 60, cy: 60, r: 49, fill: 'none', stroke: '#c9bd9c', 'stroke-width': 1.5, 'stroke-dasharray': '3 4' }),
    svgNode('path', { d: 'M60 86 C60 74 58 66 61 54', ...line, 'stroke-width': 9 }),
    svgNode('path', { d: 'M60 86 C60 74 58 66 61 54', ...line, stroke: '#5a9a48', 'stroke-width': 4 }),
    svgNode('path', { d: 'M30 88 Q60 80 90 88 Q86 96 60 96 Q34 96 30 88 Z', fill: '#7a5a3a', ...edge }),
    svgNode('path', { d: 'M61 56 C55 40 40 34 27 38 C30 52 44 60 61 56 Z', fill: '#6aa84f', ...edge }),
    svgNode('path', { d: 'M60 55 C48 48 40 43 32 40', ...line, stroke: '#3f7a3a', 'stroke-width': 1.8 }),
    svgNode('path', { d: 'M61 52 C64 34 78 25 94 27 C93 43 80 53 61 52 Z', fill: '#82bf5e', ...edge }),
    svgNode('path', { d: 'M62 51 C72 44 80 37 89 31', ...line, stroke: '#3f7a3a', 'stroke-width': 1.8 }),
  );
  return group;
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
    labelText(COPY.farmJournalCoverTop, 43, 28.5),
    labelText(COPY.farmJournalCoverBottom, 43, 40),
    sproutSticker(),
    svgNode('rect', { x: 64, y: 3, width: 3.4, height: 94, fill: BAND }),
  );
  return svg;
}

// Garden trowel, wooden handle, a plain blade with its centre line
export function trowelSvg() {
  const svg = svgNode('svg', { class: 'farm-art-svg', viewBox: `0 0 ${TROWEL_VIEW[0]} ${TROWEL_VIEW[1]}`, width: TROWEL_VIEW[0] * ART_SCALE, height: TROWEL_VIEW[1] * ART_SCALE, 'aria-hidden': 'true' });
  svg.append(
    svgNode('path', { d: 'M6 18.5Q4 25 6 31.5L58 30Q61 25 58 20Z', fill: WOOD, stroke: INK, 'stroke-width': 1.3, 'stroke-linejoin': 'round' }),
    svgNode('path', { d: 'M18 22.5Q34 21.5 52 23M22 27.5Q38 28.5 54 27', fill: 'none', stroke: WOOD_GRAIN, 'stroke-width': 0.7, 'stroke-linecap': 'round' }),
    svgNode('circle', { cx: 12, cy: 25, r: 2.2, fill: '#f4f1ea', stroke: INK, 'stroke-width': 0.9 }),
    svgNode('path', { d: 'M58 19.5H70L72 22V28L70 30.5H58Z', fill: STEEL_DARK, stroke: INK, 'stroke-width': 1.2, 'stroke-linejoin': 'round' }),
    svgNode('path', { d: 'M62 19.5V30.5M66 19.5V30.5', stroke: INK, 'stroke-width': 0.5 }),
    svgNode('path', { d: 'M72 23.2H81V26.8H72Z', fill: STEEL_DARK, stroke: INK, 'stroke-width': 1 }),
    svgNode('path', { d: 'M80 19C93 7 122 5 148 25C122 45 93 43 80 31Q77.5 25 80 19Z', fill: STEEL, stroke: INK, 'stroke-width': 1.4, 'stroke-linejoin': 'round' }),
    svgNode('path', { d: 'M84 21.3Q114 20.5 141 25', fill: 'none', stroke: STEEL_DARK, 'stroke-width': 0.6 }),
  );
  return svg;
}

// Top right of the Arcology, beside the right column: the notebook and the trowel; their owners add the clicks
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
  // Note beside the trowel when there is nothing to garden
  const note = document.createElement('span');
  note.className = 'farm-note';
  note.setAttribute('role', 'status');
  note.hidden = true;
  corner.append(notebook, trowel, note);
  host.append(corner);
  let noteTimer = 0;
  // No plots: the trowel stays solid and clickable, its label says what to do
  const setEmpty = (empty) => {
    trowel.classList.toggle('is-empty', empty);
    trowel.setAttribute('aria-disabled', String(empty));
    trowel.dataset.tip = empty ? COPY.farmNoPlots : COPY.farmGardenTip;
    trowel.setAttribute('aria-label', trowel.dataset.tip);
    if (!empty) note.hidden = true;
  };
  const nudge = () => {
    note.textContent = COPY.farmNoPlots;
    note.hidden = false;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      note.hidden = true;
    }, NOTE_MS);
  };
  return { notebook, trowel, element: corner, setEmpty, empty: () => trowel.classList.contains('is-empty'), nudge };
}
