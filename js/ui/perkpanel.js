import { COPY } from './copy.js';
import { FAMILIES } from '../core/catalog.js';
import { PERKS } from '../config.js';
import { perkName, perkValue } from './perktext.js';
import { readSetting, writeSetting } from './legend.js';
import { PREFERENCE_PERK } from '../core/perkeffects.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => (values[name] === undefined ? match : String(values[name])));

const COLLAPSED_KEY = 'arco.perks.collapsed'; // remembers the Active perks panel closed
const PERK_LINES_SHOWN = 5; // the list scrolls inside itself past this many
const PERK_LINES_MIN = 3; // short windows: lines kept before the list scrolls

// One tidy line: the perk name in bold, from whom, and its value; a muted note after; tier: its rule colour
function perkLine({ name, source, value = '', note = '', tier = 'piece', onPick = null }) {
  const item = node('li', `perk-line${note ? ' is-draft' : ''}${onPick ? ' is-pickable' : ''}`);
  item.dataset.tier = tier;
  // A resident's line acts as a press on their drawer card
  if (onPick) {
    item.tabIndex = 0;
    item.setAttribute('role', 'button');
    item.addEventListener('click', onPick);
    item.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      onPick();
    });
  }
  const text = node('span', 'perk-line-text');
  const rest = fill(COPY.perkFromLine, { perk: '', name: source }) + (value ? `, ${value}` : '');
  text.append(node('strong', 'perk-line-name', name), node('span', 'perk-line-from', rest));
  item.append(text);
  if (note) item.append(node('span', 'perk-line-note', note));
  return item;
}

const storedCollapsed = () => readSetting(COLLAPSED_KEY, '0') === '1';
const storeCollapsed = (value) => writeSetting(COLLAPSED_KEY, value ? '1' : '0');

// Amenity function and special module lines, from the pieces placed
function pieceLines(effects, moduleOf) {
  const lines = [];
  for (const [id, fn] of Object.entries(effects.amenities)) {
    const instance = moduleOf(Number(id));
    const name = `${COPY.amenityFunctionNames[fn.kind]}${fn.rarity === 'weak' ? ` (${COPY.amenityWeak})` : ''}`;
    lines.push(perkLine({ name, source: instance ? FAMILIES[instance.family].label : '' }));
  }
  for (const [id, special] of Object.entries(effects.specials)) {
    const instance = moduleOf(Number(id));
    lines.push(perkLine({ name: COPY.specialNames[special], source: instance ? FAMILIES[instance.family].label : '' }));
  }
  return lines;
}

// At most PERK_LINES_SHOWN lines show, then the list scrolls inside itself
export function capLines(list) {
  const lines = list.children;
  list.style.maxHeight = '';
  const height = lines.length > PERK_LINES_SHOWN ? lines[PERK_LINES_SHOWN].offsetTop - lines[0].offsetTop : 0;
  list.classList.toggle('is-capped', height > 0);
  if (height > 0) list.style.maxHeight = `${height}px`;
  if (height > 0) list.dataset.capPx = String(height);
  else delete list.dataset.capPx;
  // The least room it gives up on short windows: three lines
  const least = lines.length > PERK_LINES_MIN ? lines[PERK_LINES_MIN].offsetTop - lines[0].offsetTop : 0;
  if (least > 0) list.dataset.minPx = String(least);
  else delete list.dataset.minPx;
}

// Every perk at work in the Arcology, one line each; details live in the resident inspector. filed: plan keys under the filed plans
// pickResident(key): a click on a resident's line, as on their drawer card
export function renderActivePerks(panel, effects, { nameOfKey, moduleOf, filed, pickResident = null, onHelp = null }) {
  // Housing preference stays in the happiness breakdown only (Run M7)
  const linesOf = (pick) => [...effects.perks.filter((perk) => perk.active && perk.id !== PREFERENCE_PERK).map((perk) => perkLine({
    name: perkName(perk.id),
    source: nameOfKey(perk.key),
    tier: (PERKS[perk.id] && PERKS[perk.id].tier) || 'general',
    value: perkValue(perk.id, perk.values),
    note: !filed.has(perk.key) ? COPY.perkNextFilingShort : perk.notice ? COPY.perkUntilMidnightShort : '',
    onPick: pick ? () => pick(perk.key) : null,
  })), ...pieceLines(effects, moduleOf)];
  const lines = linesOf(pickResident);
  // Open by default; minus closes it, plus opens it, and the choice is kept
  const collapsed = storedCollapsed();
  const head = node('div', 'perk-panel-head');
  const button = (className, mark, label) => {
    const item = node('button', `plain perk-panel-button ${className}`, mark);
    item.type = 'button';
    item.title = label;
    item.setAttribute('aria-label', label);
    return item;
  };
  const redraw = (value) => {
    storeCollapsed(value);
    renderActivePerks(panel, effects, { nameOfKey, moduleOf, filed, pickResident, onHelp });
  };
  // The whole list in a larger panel, How the Arcology works inside it
  const all = button('perk-panel-all', '?', COPY.perksAll);
  all.setAttribute('aria-haspopup', 'dialog');
  all.addEventListener('click', () => openPerkSheet(linesOf, { pickResident, onHelp, opener: all }));
  const open = button('perk-panel-open', '+', COPY.perksShow);
  const close = button('perk-panel-close', '\u2212', COPY.perksHide);
  open.setAttribute('aria-expanded', String(!collapsed));
  close.setAttribute('aria-expanded', String(!collapsed));
  open.disabled = !collapsed;
  close.disabled = collapsed;
  open.addEventListener('click', () => redraw(false));
  close.addEventListener('click', () => redraw(true));
  head.append(node('h3', 'perk-panel-title', COPY.activePerksTitle), all, open, close);
  const parts = [head];
  panel.classList.toggle('is-collapsed', collapsed);
  if (collapsed) {
    panel.replaceChildren(...parts);
    return;
  }
  if (lines.length > 0) {
    const list = node('ul', 'perk-lines');
    list.append(...lines);
    parts.push(list);
    panel.replaceChildren(...parts);
    capLines(list);
    return;
  }
  parts.push(node('p', 'hint', COPY.perksNone));
  panel.replaceChildren(...parts);
}

// Larger panel: every active perk in one scrolling list; the close button or Esc closes it
export function openPerkSheet(linesOf, { pickResident = null, onHelp = null, opener = null } = {}) {
  document.querySelector('.perk-sheet')?.remove();
  const sheet = node('div', 'perk-sheet');
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-label', COPY.activePerksTitle);
  const box = node('div', 'perk-sheet-box');
  const done = () => {
    sheet.remove();
    document.removeEventListener('keydown', onKey, true);
    if (opener && opener.focus) opener.focus();
  };
  const onKey = (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    done();
  };
  const closer = node('button', 'plain perk-sheet-close', COPY.perksSheetClose);
  closer.type = 'button';
  closer.addEventListener('click', done);
  const head = node('div', 'perk-sheet-head');
  head.append(node('h2', 'perk-sheet-title', COPY.activePerksTitle), closer);
  // A resident line picks them, as in the drawer, and closes the panel
  const lines = linesOf(pickResident ? (key) => {
    done();
    pickResident(key);
  } : null);
  const body = lines.length > 0 ? node('ul', 'perk-lines perk-sheet-lines') : node('p', 'hint', COPY.perksNone);
  if (lines.length > 0) body.append(...lines);
  box.append(head, body);
  if (onHelp) {
    const how = node('button', 'plain perk-sheet-how', COPY.arcologyHow);
    how.type = 'button';
    how.id = 'arcologyHow';
    how.addEventListener('click', () => {
      done();
      onHelp();
    });
    box.append(how);
  }
  sheet.append(box);
  // A click on the shade outside the box closes it too
  sheet.addEventListener('click', (event) => {
    if (event.target === sheet) done();
  });
  document.addEventListener('keydown', onKey, true);
  document.body.append(sheet);
  closer.focus();
  return sheet;
}
