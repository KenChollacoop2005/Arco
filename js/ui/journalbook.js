import { CROPS, CROP_IDS, isStarter } from '../core/crops.js';
import { writtenLine } from '../core/signature.js';
import { COPY } from './copy.js';
import { cropIcon, cropName, timeText } from './garden.js';
import { milestones, journalCount } from './journal.js';
import { notebookSvg } from './farmcorner.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const CROPS_PER_PAGE = 2; // discoveries on one page, one per half
const SKETCH_PX = 92; // crop sketch size on a page
const HEADING_PX = 34; // written heading height, capline to descender
const SMALL_HEADING_PX = 22; // written tier heading height
const TURN_MS = 200; // one page turn, half out and half in
const FLY_MS = 380; // notebook flight between the corner and the centre
const FLY_SCALE_AT_CENTRE = 3.2; // notebook size at the centre, times its corner size
const INK_LINE_WOBBLE = 1.4; // hand drawn progress line wobble, px
const INK_LINE_STEPS = 24; // points along the progress line
const DATE_STYLE = { month: 'short', day: 'numeric', year: 'numeric' };
const WRITTEN_BOX = [-22, 13]; // written text top and bottom in font units, so every heading shares one size

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));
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

// Words joined as "a, b and c"
function listText(words) {
  if (words.length < 2) return words.join('');
  return `${words.slice(0, -1).join(', ')} ${COPY.journalAnd} ${words.at(-1)}`;
}

// A crop's recipe in words, e.g. "Grown from wheat and mint, in shade"
export function recipeText(id) {
  const recipe = (CROPS[id] || {}).recipe;
  if (!recipe) return '';
  const parents = Object.entries(recipe.near).map(([crop, count]) => `${count > 1 ? `${count} ` : ''}${cropName(crop).toLowerCase()}`);
  const terms = [fill(COPY.journalRecipe, { parents: listText(parents) })];
  if (recipe.light) terms.push(COPY.journalLight[recipe.light]);
  if (recipe.height) terms.push(COPY.journalHeight[recipe.height]);
  if (recipe.plot) terms.push(COPY.journalPlot[recipe.plot]);
  return terms.join(', ');
}

// Tier number and name, e.g. "Tier 2 · Kitchen garden"
export const tierLine = (tier) => fill(COPY.journalTierLine, { tier, name: COPY.tierNames[tier] || '' });

// Next milestone and how many more finds it needs, or null when all are reached
export function nextMilestone(found) {
  const next = milestones().find((mark) => mark.count > found);
  return next ? { ...next, left: next.count - found } : null;
}

// The book's pages: contents, discoveries two to a page by tier, then progress on a spread
export function bookPages(crops) {
  const foundAt = new Map((crops.found || []).map((entry) => [entry.crop, entry.at]));
  const found = CROP_IDS.filter((id) => !isStarter(id) && foundAt.has(id)).sort((first, second) => CROPS[first].tier - CROPS[second].tier || CROP_IDS.indexOf(first) - CROP_IDS.indexOf(second));
  const pages = [{ kind: 'contents' }];
  if (found.length === 0) pages.push({ kind: 'crops', first: true, entries: [] });
  for (let start = 0; start < found.length; start += CROPS_PER_PAGE) {
    const entries = found.slice(start, start + CROPS_PER_PAGE).map((id, index, list) => ({ id, at: foundAt.get(id), tierHead: index === 0 || CROPS[list[index - 1]].tier !== CROPS[id].tier }));
    pages.push({ kind: 'crops', first: start === 0, entries });
  }
  // Progress opens on a left page, so it shares a spread with the milestones
  if (pages.length % 2 === 1) pages.push({ kind: 'blank' });
  pages.push({ kind: 'progress' }, { kind: 'milestones' });
  return pages;
}

// Written heading as a stroked SVG, sized by its height in px
function written(text, heightPx, className) {
  const line = writtenLine(text);
  const pad = 3;
  const box = [-pad, WRITTEN_BOX[0] - pad, line.width + pad * 2, WRITTEN_BOX[1] - WRITTEN_BOX[0] + pad * 2];
  const svg = svgNode('svg', { class: className, viewBox: box.join(' '), height: heightPx, width: (heightPx * box[2]) / box[3], role: 'img', 'aria-label': text });
  svg.append(svgNode('path', { d: line.d, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  return svg;
}

// Progress drawn as an ink line over a pencil guide
function inkLine(share) {
  const width = 300;
  const svg = svgNode('svg', { class: 'book-ink-line', viewBox: `0 0 ${width} 24`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const points = (to) => Array.from({ length: INK_LINE_STEPS + 1 }, (unused, index) => {
    const x = 4 + ((to - 4) * index) / INK_LINE_STEPS;
    return `${index ? 'L' : 'M'}${x.toFixed(1)} ${(12 + Math.sin(index * 1.7) * INK_LINE_WOBBLE * 0.5 + Math.sin(index * 0.6) * INK_LINE_WOBBLE).toFixed(1)}`;
  }).join('');
  svg.append(svgNode('path', { d: points(width - 4), class: 'book-ink-guide' }));
  for (const tick of [0.25, 0.5, 0.75]) svg.append(svgNode('path', { d: `M${4 + (width - 8) * tick} 7V17`, class: 'book-ink-guide' }));
  if (share > 0) {
    const end = 4 + (width - 8) * Math.min(1, share);
    svg.append(svgNode('path', { d: points(end), class: 'book-ink-fill' }));
    svg.append(svgNode('circle', { cx: end, cy: 12, r: 3.2, class: 'book-ink-blot' }));
  }
  return svg;
}

// Small drawn tick box, ticked when reached
function tickBox(reached) {
  const svg = svgNode('svg', { class: 'book-tick', viewBox: '0 0 20 20', width: 20, height: 20, 'aria-hidden': 'true' });
  svg.append(svgNode('path', { d: 'M3 4.2L16.6 3.4L16.2 16.8L3.4 16.4Z', class: 'book-tick-box' }));
  if (reached) svg.append(svgNode('path', { d: 'M5 10.5L8.6 14.5L18.5 1.5', class: 'book-tick-mark' }));
  return svg;
}

// Drawn arrow for turning pages
function arrowSvg(back) {
  const svg = svgNode('svg', { viewBox: '0 0 40 24', width: 40, height: 24, 'aria-hidden': 'true' });
  svg.append(svgNode('path', { d: back ? 'M36 12.5Q20 11 5 12M12 4.5L4.5 12L12.5 19.5' : 'M4 12.5Q20 11 35 12M28 4.5L35.5 12L27.5 19.5', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  return svg;
}

// One discovery: sketch, name, tier, grow time, date and recipe
function cropEntry(entry, likedBy) {
  const crop = CROPS[entry.id];
  const item = node('article', 'book-crop');
  const sketch = node('div', 'book-sketch');
  sketch.append(cropIcon(entry.id, SKETCH_PX));
  const text = node('div', 'book-crop-text');
  text.append(node('h4', 'book-crop-name', cropName(entry.id)), node('p', 'book-crop-tier', tierLine(crop.tier)));
  const facts = node('p', 'book-crop-facts');
  facts.append(node('span', '', fill(COPY.journalGrows, { time: timeText(crop.growMs) })), node('span', '', fill(COPY.journalFoundOn, { date: new Date(entry.at).toLocaleDateString('en-US', DATE_STYLE) })));
  text.append(facts, node('p', 'book-crop-recipe', recipeText(entry.id)));
  const fans = likedBy(entry.id);
  if (fans.length > 0) text.append(node('p', 'book-crop-liked', fill(COPY.journalLikedBy, { names: fans.join(', ') })));
  item.append(sketch, text);
  return item;
}

// The Field Journal as an open book over the Arcology
// hooks: crops(), likedBy(id), reducedMotion(), opened(on)
export function createJournalBook(hooks) {
  let pages = [];
  let spread = 0;
  let source = null;
  let busy = false;
  const backdrop = node('div', 'book-backdrop');
  backdrop.hidden = true;
  const book = node('section', 'journal-book');
  book.setAttribute('role', 'dialog');
  book.setAttribute('aria-modal', 'true');
  book.setAttribute('aria-label', COPY.journalTitle);
  const leftPage = node('div', 'book-page book-page-left');
  const rightPage = node('div', 'book-page book-page-right');
  const close = node('button', 'book-close');
  close.type = 'button';
  close.setAttribute('aria-label', COPY.journalCloseBook);
  close.title = COPY.journalCloseBook;
  const cross = svgNode('svg', { viewBox: '0 0 20 20', width: 20, height: 20, 'aria-hidden': 'true' });
  cross.append(svgNode('path', { d: 'M4 4.5L16 15.5M15.5 4L4.5 16', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round' }));
  close.append(cross);
  const prev = node('button', 'book-turn book-turn-prev');
  const next = node('button', 'book-turn book-turn-next');
  for (const [button, back] of [[prev, true], [next, false]]) {
    button.type = 'button';
    button.setAttribute('aria-label', back ? COPY.journalPrevPage : COPY.journalNextPage);
    button.title = back ? COPY.journalPrevPage : COPY.journalNextPage;
    button.append(arrowSvg(back));
  }
  book.append(leftPage, rightPage, node('div', 'book-gutter'), close, prev, next);
  backdrop.append(book);
  document.body.append(backdrop);

  const spreadCount = () => Math.ceil(pages.length / 2);
  const spreadOf = (index) => Math.floor(index / 2);

  function pageBody(page, index) {
    const body = node('div', 'book-page-body');
    if (page.kind === 'contents') {
      body.append(written(COPY.journalTitle, HEADING_PX * 1.3, 'book-heading book-title'), written(COPY.journalContents, HEADING_PX, 'book-heading'));
      const list = node('ol', 'book-contents');
      const discoveries = pages.findIndex((entry) => entry.kind === 'crops');
      const progress = pages.findIndex((entry) => entry.kind === 'progress');
      for (const [label, target] of [[COPY.journalDiscoveries, discoveries], [COPY.journalProgress, progress]]) {
        const item = node('li');
        const link = node('button', 'book-contents-link');
        link.type = 'button';
        link.append(node('span', 'book-contents-name', label), node('span', 'book-contents-dots'), node('span', 'book-contents-page', String(target + 1)));
        link.addEventListener('click', () => turnTo(spreadOf(target)));
        item.append(link);
        list.append(item);
      }
      body.append(list);
    } else if (page.kind === 'crops') {
      if (page.first) body.append(written(COPY.journalDiscoveries, HEADING_PX, 'book-heading'));
      if (page.entries.length === 0) body.append(node('p', 'book-note', COPY.journalNone));
      for (const entry of page.entries) {
        const half = node('div', 'book-half');
        if (entry.tierHead) half.append(written(fill(COPY.journalTierHeading, { tier: CROPS[entry.id].tier, name: COPY.tierNames[CROPS[entry.id].tier] }), SMALL_HEADING_PX, 'book-tier'));
        half.append(cropEntry(entry, hooks.likedBy));
        body.append(half);
      }
    } else if (page.kind === 'progress') {
      const count = journalCount(hooks.crops() || {});
      const next = nextMilestone(count.found);
      body.append(written(COPY.journalProgress, HEADING_PX, 'book-heading'));
      body.append(node('p', 'book-big-count', fill(COPY.journalFoundOf, count)));
      body.append(inkLine(count.found / Math.max(1, count.total)));
      body.append(node('p', 'book-next', !next ? COPY.journalAllReached : next.left === 1 ? COPY.journalNextOne : fill(COPY.journalNextMany, { count: next.left })));
    } else if (page.kind === 'milestones') {
      const found = journalCount(hooks.crops() || {}).found;
      body.append(written(COPY.journalMilestones, HEADING_PX, 'book-heading'));
      const list = node('ul', 'book-milestones');
      for (const mark of milestones()) {
        const reached = found >= mark.count;
        const item = node('li', reached ? 'is-reached' : '');
        const words = node('div', 'book-milestone-text');
        words.append(node('span', 'book-milestone-name', fill(COPY.journalMilestoneItem, { count: mark.count, name: COPY.arcologyBasicNames[mark.id] || mark.id })), node('span', 'book-milestone-state', reached ? COPY.journalMilestoneDone : fill(COPY.journalMilestoneLeft, { count: mark.count - found })));
        item.append(tickBox(reached), words);
        list.append(item);
      }
      body.append(list);
    } else body.classList.add('is-blank');
    const number = node('p', 'book-page-number', String(index + 1));
    return [body, number];
  }

  function render() {
    pages = bookPages(hooks.crops() || { found: [], tries: {} });
    spread = Math.min(spread, spreadCount() - 1);
    for (const [page, index] of [[leftPage, spread * 2], [rightPage, spread * 2 + 1]]) {
      page.replaceChildren(...(pages[index] ? pageBody(pages[index], index) : []));
    }
    prev.disabled = spread === 0;
    next.disabled = spread >= spreadCount() - 1;
  }

  // A quick turn: the turning page folds to the spine, the new one unfolds
  function turnTo(target) {
    if (target < 0 || target >= spreadCount() || target === spread || busy) return;
    const forward = target > spread;
    if (hooks.reducedMotion()) {
      spread = target;
      render();
      return;
    }
    busy = true;
    const out = forward ? rightPage : leftPage;
    const into = forward ? leftPage : rightPage;
    out.animate([{ transform: 'rotateY(0deg)' }, { transform: `rotateY(${forward ? -90 : 90}deg)` }], { duration: TURN_MS / 2, easing: 'ease-in' }).finished.then(() => {
      spread = target;
      render();
      return into.animate([{ transform: `rotateY(${forward ? 90 : -90}deg)` }, { transform: 'rotateY(0deg)' }], { duration: TURN_MS / 2, easing: 'ease-out' }).finished;
    }).finally(() => { busy = false; });
  }

  // The notebook flies between its corner and the centre
  function fly(toCentre) {
    const from = source && source.querySelector('svg');
    if (!from || hooks.reducedMotion()) return Promise.resolve();
    const rect = from.getBoundingClientRect();
    const ghost = node('div', 'book-fly');
    ghost.append(notebookSvg());
    Object.assign(ghost.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    document.body.append(ghost);
    source.classList.add('is-away');
    const dx = window.innerWidth / 2 - (rect.left + rect.width / 2);
    const dy = window.innerHeight / 2 - (rect.top + rect.height / 2);
    const corner = { transform: 'translate(0, 0) rotate(6deg) scale(1)', opacity: 1 };
    const centre = { transform: `translate(${dx}px, ${dy}px) rotate(0deg) scale(${FLY_SCALE_AT_CENTRE})`, opacity: 0.0 };
    const middle = { transform: `translate(${dx * 0.85}px, ${dy * 0.85}px) rotate(1deg) scale(${FLY_SCALE_AT_CENTRE * 0.85})`, opacity: 1, offset: 0.8 };
    const frames = toCentre ? [corner, middle, centre] : [centre, { ...middle, offset: 0.2 }, corner];
    return ghost.animate(frames, { duration: FLY_MS, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' }).finished.then(() => {
      ghost.remove();
      if (!toCentre) source.classList.remove('is-away');
    });
  }

  function open(from = null) {
    if (!backdrop.hidden || busy) return;
    source = from;
    spread = 0;
    render();
    busy = true;
    hooks.opened(true);
    fly(true).then(() => {
      backdrop.hidden = false;
      if (!hooks.reducedMotion()) book.animate([{ transform: 'scale(0.6)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: FLY_MS / 2, easing: 'ease-out' });
      next.focus({ preventScroll: true });
    }).finally(() => { busy = false; });
  }

  function shut() {
    if (backdrop.hidden || busy) return;
    busy = true;
    const fade = hooks.reducedMotion() ? Promise.resolve() : book.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(0.6)', opacity: 0 }], { duration: FLY_MS / 2, easing: 'ease-in' }).finished;
    fade.then(() => {
      backdrop.hidden = true;
      return fly(false);
    }).finally(() => {
      busy = false;
      if (source) source.classList.remove('is-away');
      hooks.opened(false);
    });
  }

  close.addEventListener('click', shut);
  prev.addEventListener('click', () => turnTo(spread - 1));
  next.addEventListener('click', () => turnTo(spread + 1));
  backdrop.addEventListener('pointerdown', (event) => {
    if (event.target === backdrop) shut();
  });
  // Its keys stay inside the book while it is open
  window.addEventListener('keydown', (event) => {
    if (backdrop.hidden) return;
    const keys = { Escape: shut, ArrowLeft: () => turnTo(spread - 1), ArrowRight: () => turnTo(spread + 1) };
    if (!keys[event.key]) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    keys[event.key]();
  }, true);
  return { open, close: shut, isOpen: () => !backdrop.hidden, render: () => { if (!backdrop.hidden) render(); }, spread: () => spread, turnTo };
}
