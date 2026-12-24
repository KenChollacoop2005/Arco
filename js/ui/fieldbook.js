import { TIER_COLOURS, GARDEN_BOOK } from '../config.js';
import { CROPS, CROP_IDS, cropById, isStarter } from '../core/crops.js';
import { CONDITIONS, seedTier } from '../core/gardenbook.js';
import { COPY } from './copy.js';
import { cropIcon, cropName, timeText } from './garden.js';
import { recipeText, tierLine, nextMilestone } from './journalbook.js';
import { milestones, journalCount } from './journal.js';
import { letteredName } from './seedtin.js';

// Garden mode right drawer: a resident placeholder, then the Field Journal held open with ribbons and a bookmark
const SVG_NS = 'http://www.w3.org/2000/svg';
const SECTIONS = ['plot', 'plants', 'conditions', 'finds']; // ribbon order down the side
export const PLOT_BOX = [256, 210]; // plot drawing size on the page, px
const SKETCH_PX = 92; // plant sketch on a Plants page
const SLOT_ICON_SHARE = 0.72; // plant icon size, share of the slot pitch
const SLOT_TEXT_PX = [7, 10]; // slot time text size range, px
const DATE_STYLE = { month: 'short', day: 'numeric' };

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));
function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
function svgNode(tag, attributes = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name === 'class') element.classList.add(...String(value).split(' ').filter(Boolean));
    else element.setAttribute(name, String(value));
  }
  return element;
}
const listText = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${COPY.journalAnd} ${words.at(-1)}`);

// Known seeds in book order: by tier, then crop order
export const plantOrder = (ids) => [...ids].sort((first, second) => seedTier(first) - seedTier(second) || CROP_IDS.indexOf(first) - CROP_IDS.indexOf(second));

// Crosses the player knows that use a plant: found crops with it among their parents
export function crossesFor(id, found) {
  return found.filter((child) => cropById(child) && cropById(child).recipe && cropById(child).recipe.near[id]).map((child) => {
    const parents = Object.entries(cropById(child).recipe.near).map(([crop, count]) => `${count > 1 ? `${count} ` : ''}${cropName(crop).toLowerCase()}`);
    return fill(COPY.gardenCrossLine, { child: cropName(child), parents: listText(parents) });
  });
}

// One line about a plant: how it is grown, or that it is a starter
export const plantNote = (id) => (isStarter(id) ? COPY.gardenStarterNote : recipeText(id));

// hooks: crops(), known() plantable here, found() every known seed, conditions(), plot() view or null, likedBy(id), held(), pickSlot(module, index), clearSlot(module, index), reducedMotion()
export function createFieldBook(hooks) {
  let section = 'plot';
  let plantPage = 0;
  let turning = null;
  let bookmark = null;
  let revealing = null;
  const element = node('section', 'garden-drawer garden-book-drawer');
  element.setAttribute('aria-label', COPY.journalTitle);
  const residents = node('div', 'garden-residents');
  residents.append(node('p', 'garden-residents-text', COPY.gardenResidentsSoon));
  const book = node('div', 'field-book');
  const marks = node('div', 'fb-marks');
  const back = node('div', 'fb-back');
  const page = node('div', 'fb-page');
  page.setAttribute('aria-live', 'polite');
  const ribbons = node('nav', 'fb-ribbons');
  ribbons.setAttribute('aria-label', COPY.gardenRibbons);
  for (const id of SECTIONS) {
    const ribbon = node('button', 'fb-ribbon');
    ribbon.type = 'button';
    ribbon.dataset.section = id;
    ribbon.append(node('span', 'fb-ribbon-text', COPY.gardenSections[id]));
    ribbon.addEventListener('click', () => turnTo(id));
    ribbons.append(ribbon);
  }
  book.append(marks, back, page, ribbons);
  element.append(residents, book);

  const plantIds = () => plantOrder(hooks.known());
  const plantCount = () => plantIds().length + 1;
  const foundNewest = () => [...((hooks.crops() || {}).found || [])].filter((entry) => cropById(entry.crop) && !isStarter(entry.crop)).sort((first, second) => second.at - first.at);

  // This plot: its real shape with every slot, conditions as stamps, a pause
  function plotPage(body) {
    const view = hooks.plot();
    if (!view) {
      body.append(node('p', 'fb-note', COPY.gardenNoPlot));
      return;
    }
    body.append(node('h3', 'fb-heading', view.title), node('p', 'fb-line', view.line));
    const shape = view.shape;
    const svg = svgNode('svg', { class: 'fb-plot', viewBox: `0 0 ${PLOT_BOX[0]} ${PLOT_BOX[1]}`, width: PLOT_BOX[0], height: PLOT_BOX[1] });
    for (const cell of shape.cells) svg.append(svgNode('rect', { class: cell.module === view.focus ? 'fb-cell is-focus' : 'fb-cell', x: cell.x + 1, y: cell.y + 1, width: shape.cell - 2, height: shape.cell - 2, rx: 3 }));
    const textPx = Math.max(SLOT_TEXT_PX[0], Math.min(SLOT_TEXT_PX[1], shape.pitch * 0.26));
    for (const slot of shape.slots) {
      const state = view.slots.get(`${slot.module}.${slot.index}`) || {};
      const group = svgNode('g', { class: `fb-slot${state.crop ? ' is-planted' : ''}${state.ready ? ' is-ready' : ''}`, 'data-module': slot.module, 'data-index': slot.index });
      const radius = shape.pitch * 0.46;
      group.append(svgNode('circle', { class: 'fb-slot-ring', cx: slot.x, cy: slot.y, r: radius }));
      if (state.crop) {
        const size = shape.pitch * SLOT_ICON_SHARE;
        const icon = state.seedling ? svgNode('text', { class: 'fb-slot-unknown', x: slot.x, y: slot.y + size * 0.18, 'font-size': size * 0.6 }) : cropIcon(state.crop, size);
        if (state.seedling) icon.textContent = '?';
        else for (const [name, value] of Object.entries({ x: slot.x - size / 2, y: slot.y - size / 2 - textPx * 0.4 })) icon.setAttribute(name, value);
        group.append(icon);
        const time = svgNode('text', { class: 'fb-slot-time', x: slot.x, y: slot.y + radius - 1, 'font-size': textPx.toFixed(1) });
        time.textContent = state.text;
        group.append(time);
      }
      const title = svgNode('title');
      title.textContent = state.title || COPY.gardenEmptySlot;
      group.append(title);
      group.addEventListener('click', () => hooks.pickSlot(slot.module, slot.index));
      group.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        hooks.clearSlot(slot.module, slot.index);
      });
      svg.append(group);
    }
    body.append(svg);
    const stamps = node('div', 'fb-stamps');
    for (const id of view.conditions) stamps.append(node('span', `fb-stamp is-${CONDITIONS.find((entry) => entry.id === id).kind}`, COPY.gardenConditionNames[id]));
    body.append(stamps);
    if (view.paused) body.append(node('p', 'fb-pause', COPY.gardenPausedShort));
  }

  // Plants: progress first, then one known plant a page
  function plantsPage(body) {
    const ids = plantIds();
    plantPage = Math.min(plantPage, ids.length);
    if (plantPage === 0) {
      const count = journalCount(hooks.crops() || {});
      const next = nextMilestone(count.found);
      body.append(node('h3', 'fb-heading', COPY.journalProgress), node('p', 'fb-big', fill(COPY.journalFoundOf, count)));
      body.append(node('p', 'fb-line', !next ? COPY.journalAllReached : next.left === 1 ? COPY.journalNextOne : fill(COPY.journalNextMany, { count: next.left })));
      const list = node('ul', 'fb-milestones');
      for (const mark of milestones()) list.append(node('li', count.found >= mark.count ? 'is-reached' : '', fill(COPY.journalMilestoneItem, { count: mark.count, name: COPY.arcologyBasicNames[mark.id] || mark.id })));
      body.append(list);
    } else {
      const id = ids[plantPage - 1];
      const crop = CROPS[id];
      const sketch = node('div', 'fb-sketch');
      sketch.append(cropIcon(id, SKETCH_PX));
      body.append(sketch, letteredName(cropName(id), 'fb-plant-name'), node('p', 'fb-tier', tierLine(seedTier(id))));
      const foundAt = ((hooks.crops() || {}).found || []).find((entry) => entry.crop === id);
      body.append(node('p', 'fb-line', fill(COPY.journalGrows, { time: timeText(crop.growMs) }) + (foundAt ? `. ${fill(COPY.journalFoundOn, { date: new Date(foundAt.at).toLocaleDateString('en-US', DATE_STYLE) })}` : '')));
      body.append(node('p', 'fb-line', plantNote(id)));
      const fans = hooks.likedBy(id);
      if (fans.length > 0) body.append(node('p', 'fb-line', fill(COPY.journalLikedBy, { names: fans.join(', ') })));
      const crosses = crossesFor(id, (hooks.found || hooks.known)());
      if (crosses.length > 0) {
        const list = node('ul', 'fb-crosses');
        for (const line of crosses) list.append(node('li', '', line));
        body.append(node('p', 'fb-label', COPY.gardenCrossesLabel), list);
      }
    }
    const nav = node('div', 'fb-turns');
    for (const [label, by] of [[COPY.journalPrevPage, -1], [COPY.journalNextPage, 1]]) {
      const button = node('button', 'fb-turn', by < 0 ? '<' : '>');
      button.type = 'button';
      button.setAttribute('aria-label', label);
      button.disabled = plantPage + by < 0 || plantPage + by >= plantCount();
      button.addEventListener('click', () => turnTo('plants', plantPage + by));
      nav.append(button);
    }
    body.append(nav, node('p', 'fb-number', `${plantPage + 1} / ${plantCount()}`));
  }

  // Conditions: "?" until one has been active on a plot
  function conditionsPage(body) {
    const seen = hooks.conditions();
    body.append(node('h3', 'fb-heading', COPY.gardenSections.conditions));
    const list = node('ul', 'fb-conditions');
    for (const entry of CONDITIONS) {
      const item = node('li', seen.includes(entry.id) ? 'is-seen' : 'is-unknown');
      item.dataset.condition = entry.id;
      if (seen.includes(entry.id)) item.append(node('strong', '', COPY.gardenConditionNames[entry.id]), node('span', '', COPY.gardenConditionNotes[entry.id]));
      else item.append(node('strong', '', '?'));
      list.append(item);
    }
    body.append(list);
  }

  // Discoveries: crosses found, newest first
  function findsPage(body) {
    body.append(node('h3', 'fb-heading', COPY.journalDiscoveries));
    const found = foundNewest();
    if (found.length === 0) {
      body.append(node('p', 'fb-note', COPY.journalNone));
      return;
    }
    const list = node('ol', 'fb-finds');
    for (const entry of found) {
      const item = node('li');
      item.append(cropIcon(entry.crop, 20), node('strong', '', cropName(entry.crop)), node('span', 'fb-find-date', new Date(entry.at).toLocaleDateString('en-US', DATE_STYLE)));
      list.append(item);
    }
    body.append(list);
  }

  function render() {
    const body = node('div', `fb-page-body is-${section}`);
    ({ plot: plotPage, plants: plantsPage, conditions: conditionsPage, finds: findsPage })[section](body);
    page.replaceChildren(body);
    for (const ribbon of ribbons.querySelectorAll('.fb-ribbon')) ribbon.setAttribute('aria-current', String(ribbon.dataset.section === section));
  }

  // A page turn: the page folds away and the next unfolds
  // force: turn even to the same page, as when the plot changes
  function turnTo(next, nextPlant = plantPage, force = false) {
    const same = !force && next === section && nextPlant === plantPage;
    section = next;
    plantPage = nextPlant;
    if (same || hooks.reducedMotion() || !page.animate) {
      render();
      return Promise.resolve();
    }
    const half = GARDEN_BOOK.turnMs / 2;
    if (turning) turning.cancel();
    turning = page.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-90deg)' }], { duration: half, easing: 'ease-in' });
    return turning.finished.then(() => {
      render();
      turning = page.animate([{ transform: 'rotateY(90deg)' }, { transform: 'rotateY(0deg)' }], { duration: half, easing: 'ease-out' });
      return turning.finished;
    }, () => {}).then(() => { turning = null; }, () => {});
  }

  // The plant's page in Plants
  const openPlant = (id) => turnTo('plants', Math.max(0, plantIds().indexOf(id)) + 1);

  // A paper bookmark for the seed in hand, popped up from the top edge
  function makeBookmark(id) {
    const mark = node('button', 'fb-bookmark');
    mark.type = 'button';
    mark.dataset.crop = id;
    mark.style.setProperty('--mark-colour', TIER_COLOURS[seedTier(id)]);
    const room = Math.max(0, (book.clientWidth || GARDEN_BOOK.widthPx) - GARDEN_BOOK.bookmarkPx);
    mark.style.left = `${Math.round(Math.random() * room)}px`;
    mark.setAttribute('aria-label', fill(COPY.gardenBookmark, { name: cropName(id) }));
    const head = node('span', 'fb-mark-head');
    head.append(cropIcon(id, 22), node('span', 'fb-mark-name', cropName(id)));
    const more = node('span', 'fb-mark-more');
    more.append(node('span', 'fb-mark-note', plantNote(id)));
    for (const line of crossesFor(id, (hooks.found || hooks.known)())) more.append(node('span', 'fb-mark-cross', line));
    mark.append(head, more);
    mark.addEventListener('click', () => openPlant(id));
    return mark;
  }

  // Swap the bookmark: the old slides down into the book, the new pops up
  function setBookmark(id) {
    if ((bookmark ? bookmark.dataset.crop : null) === (id || null)) return;
    const old = bookmark;
    const fresh = id ? makeBookmark(id) : null;
    bookmark = fresh;
    const moving = !hooks.reducedMotion() && typeof marks.animate === 'function';
    const down = [{ transform: 'translateY(0)' }, { transform: 'translateY(100%)' }];
    const timing = { duration: GARDEN_BOOK.bookmarkSwapMs };
    if (old) {
      old.classList.add('is-leaving');
      if (moving) old.animate(down, { ...timing, easing: 'ease-in', fill: 'forwards' }).finished.then(() => old.remove(), () => old.remove());
      else old.remove();
    }
    if (!fresh) return;
    if (!moving) {
      marks.append(fresh);
      return;
    }
    // The new one pops up once the old has gone down
    setTimeout(() => {
      if (bookmark !== fresh) return;
      marks.append(fresh);
      fresh.animate([...down].reverse(), { ...timing, easing: 'ease-out' });
    }, old ? GARDEN_BOOK.bookmarkSwapMs : 0);
  }

  // A new cross: its page, the sketch drawn in, then back to This plot
  function reveal(id) {
    clearTimeout(revealing);
    return openPlant(id).then(() => {
      const sketch = page.querySelector('.fb-sketch');
      if (sketch && !hooks.reducedMotion() && sketch.animate) sketch.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: GARDEN_BOOK.sketchMs, easing: 'linear' });
      const done = () => {
        clearTimeout(revealing);
        revealing = null;
        page.removeEventListener('click', done);
        if (section === 'plants') turnTo('plot');
      };
      page.addEventListener('click', done);
      revealing = setTimeout(done, GARDEN_BOOK.sketchMs + GARDEN_BOOK.revealHoldMs);
    });
  }

  render();
  return {
    element,
    render,
    turnTo,
    openPlant,
    setBookmark,
    reveal,
    section: () => section,
    bookmarks: () => [...marks.querySelectorAll('.fb-bookmark')].filter((mark) => !mark.classList.contains('is-leaving')),
  };
}
