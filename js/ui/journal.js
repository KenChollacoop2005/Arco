import { ARCOLOGY_BASIC, PLOT_TYPES } from '../config.js';
import { CROPS, CROP_IDS, isStarter } from '../core/crops.js';
import { COPY } from './copy.js';
import { cropIcon, cropName, timeText } from './garden.js';

// Field Journal: every crop by tier, found or still a "?", and the pieces discoveries unlock
const TIERS = [0, 1, 2, 3, 4, 5]; // tiers shown, starters first
const DATE_STYLE = { month: 'short', day: 'numeric' };

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));
function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// Pieces waiting on discoveries, fewest first
export function milestones() {
  return ARCOLOGY_BASIC.map((entry) => ({ id: entry.id, count: entry.plot ? PLOT_TYPES[entry.plot].unlock || 0 : entry.unlock || 0 })).filter((entry) => entry.count > 0).sort((first, second) => first.count - second.count);
}

// Discoveries so far, out of every crop that can be found
export function journalCount(crops) {
  const found = new Set((crops.found || []).map((entry) => entry.crop));
  return { found: CROP_IDS.filter((id) => !isStarter(id) && found.has(id)).length, total: CROP_IDS.filter((id) => !isStarter(id)).length };
}

// The journal's body: count, milestones, then one card per crop by tier
export function journalBody(crops, likedBy = () => []) {
  const found = new Map((crops.found || []).map((entry) => [entry.crop, entry.at]));
  const count = journalCount(crops);
  const body = node('div', 'journal-body');
  body.append(node('p', 'journal-count', fill(COPY.journalCount, count)));
  const marks = node('ol', 'journal-milestones');
  for (const mark of milestones()) {
    const reached = count.found >= mark.count;
    const item = node('li', reached ? 'is-reached' : '', fill(reached ? COPY.journalUnlocked : COPY.journalUnlockAt, { count: mark.count, name: COPY.arcologyBasicNames[mark.id] || mark.id }));
    marks.append(item);
  }
  body.append(marks);
  for (const tier of TIERS) {
    const ids = CROP_IDS.filter((id) => CROPS[id].tier === tier);
    if (ids.length === 0) continue;
    body.append(node('p', 'journal-tier', tier === 0 ? COPY.journalStarters : fill(COPY.gardenTier, { tier })));
    const list = node('ul', 'journal-crops');
    for (const id of ids) {
      const known = isStarter(id) || found.has(id);
      const card = node('li', known ? 'journal-crop' : 'journal-crop is-unknown');
      if (known) {
        card.append(cropIcon(id, 28), node('span', 'journal-name', cropName(id)), node('span', 'journal-meta', found.has(id) ? fill(COPY.journalFound, { date: new Date(found.get(id)).toLocaleDateString('en-US', DATE_STYLE), time: timeText(CROPS[id].growMs) }) : timeText(CROPS[id].growMs)));
      } else {
        const tries = (crops.tries || {})[id];
        card.append(node('span', 'journal-unknown', '?'), node('span', 'journal-name', COPY.journalUnknown), node('span', 'journal-meta', tries && tries.tries > 0 ? fill(COPY.journalTried, { count: tries.tries }) : fill(COPY.journalNeighbours, { count: Object.values(CROPS[id].recipe.near).reduce((sum, value) => sum + value, 0) })));
      }
      const fans = likedBy(id);
      if (fans.length > 0) card.append(node('span', 'journal-meta journal-liked', fill(COPY.journalLikedBy, { names: fans.join(', ') })));
      list.append(card);
    }
    body.append(list);
  }
  return body;
}

// hooks: button, section (Collection), crops() or null, load() for the Collection when not loaded yet, onChange(cb)
export function setupJournal(app, hooks) {
  const panel = node('section', 'journal-panel');
  panel.id = 'journalPanel';
  panel.hidden = true;
  panel.setAttribute('aria-label', COPY.journalTitle);
  document.body.append(panel);

  function renderPanel() {
    if (panel.hidden) return;
    const head = node('div', 'journal-head');
    const close = node('button', 'plain', COPY.journalClose);
    close.type = 'button';
    close.addEventListener('click', () => toggle(false));
    head.append(node('h2', 'journal-title', COPY.journalTitle), close);
    panel.replaceChildren(head, journalBody(hooks.crops() || { found: [], tries: {} }, hooks.likedBy));
  }
  function renderSection() {
    const crops = hooks.crops();
    hooks.section.hidden = !crops;
    if (!crops) return;
    const list = hooks.section.querySelector('.journal-slot');
    list.replaceChildren(journalBody(crops, hooks.likedBy));
    const count = journalCount(crops);
    hooks.section.querySelector('.archive-count').textContent = `${count.found} / ${count.total}`;
  }
  function toggle(open = panel.hidden) {
    panel.hidden = !open;
    hooks.button.setAttribute('aria-pressed', String(open));
    renderPanel();
  }

  hooks.button.title = COPY.journalTitle;
  hooks.button.addEventListener('click', () => toggle());
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden && app.tool !== 'garden') toggle(false);
  });
  app.modeListeners.push((mode) => {
    if (mode !== 'arcology') toggle(false);
    if (mode === 'collection') {
      if (!hooks.crops()) hooks.load().then(renderSection, () => {});
      renderSection();
    }
  });
  hooks.onChange(() => {
    renderPanel();
    if (app.mode === 'collection') renderSection();
  });
  return { toggle, open: () => !panel.hidden, render: () => { renderPanel(); renderSection(); } };
}
