import { ARCOLOGY_BASIC, PLOT_TYPES, TIER_COLOURS } from '../config.js';
import { CROPS, CROP_IDS, isStarter } from '../core/crops.js';
import { COPY } from './copy.js';
import { cropIcon, cropName, timeText } from './garden.js';
import { createJournalBook, tierLine } from './journalbook.js';

// Field Journal: discovered crops by tier, the book in the Arcology and cards in the Collection
const TIERS = [1, 2, 3, 4, 5]; // tiers shown; starters are not finds
const CARD_PICTURE_PX = 112; // crop picture on a Collection card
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

// The Collection's journal: discovered crops only, by tier, as tall cards with a tier bar
export function journalBody(crops, likedBy = () => []) {
  const found = new Map((crops.found || []).map((entry) => [entry.crop, entry.at]));
  const count = journalCount(crops);
  const body = node('div', 'journal-body');
  body.append(node('p', 'journal-count', fill(COPY.journalCount, count)));
  if (count.found === 0) body.append(node('p', 'journal-none', COPY.journalNone));
  for (const tier of TIERS) {
    const ids = CROP_IDS.filter((id) => CROPS[id].tier === tier && !isStarter(id) && found.has(id));
    if (ids.length === 0) continue;
    body.append(node('p', 'journal-tier', tierLine(tier)));
    const list = node('ul', 'journal-crops');
    for (const id of ids) {
      const card = node('li', 'journal-crop');
      card.dataset.tier = String(tier);
      card.style.setProperty('--tier-colour', TIER_COLOURS[tier]);
      const picture = node('div', 'journal-picture');
      picture.append(cropIcon(id, CARD_PICTURE_PX));
      const words = node('div', 'journal-words');
      words.append(node('span', 'journal-name', cropName(id)), node('span', 'journal-tier-name', COPY.tierNames[tier] || ''), node('span', 'journal-meta', fill(COPY.journalFound, { date: new Date(found.get(id)).toLocaleDateString('en-US', DATE_STYLE), time: timeText(CROPS[id].growMs) })));
      const fans = likedBy(id);
      if (fans.length > 0) words.append(node('span', 'journal-meta journal-liked', fill(COPY.journalLikedBy, { names: fans.join(', ') })));
      card.append(picture, words);
      list.append(card);
    }
    body.append(list);
  }
  return body;
}

// hooks: button (the corner notebook), section (Collection), crops() or null, load(), onChange(cb), likedBy(id), reducedMotion()
export function setupJournal(app, hooks) {
  const book = createJournalBook({
    crops: hooks.crops,
    likedBy: hooks.likedBy,
    reducedMotion: hooks.reducedMotion || (() => false),
    opened: (on) => hooks.button.setAttribute('aria-pressed', String(on)),
  });

  function renderSection() {
    const crops = hooks.crops();
    hooks.section.hidden = !crops;
    if (!crops) return;
    const list = hooks.section.querySelector('.journal-slot');
    list.replaceChildren(journalBody(crops, hooks.likedBy));
    const count = journalCount(crops);
    hooks.section.querySelector('.archive-count').textContent = `${count.found} / ${count.total}`;
  }
  function toggle(open = !book.isOpen()) {
    if (open) book.open(hooks.button);
    else book.close();
  }

  hooks.button.addEventListener('click', () => toggle());
  app.modeListeners.push((mode) => {
    if (mode !== 'arcology') book.close();
    if (mode === 'collection') {
      if (!hooks.crops()) hooks.load().then(renderSection, () => {});
      renderSection();
    }
  });
  hooks.onChange(() => {
    book.render();
    if (app.mode === 'collection') renderSection();
  });
  return { toggle, open: book.isOpen, render: () => { book.render(); renderSection(); } };
}
