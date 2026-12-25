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

const RARITY_ORDER = ['common', 'rare', 'landmark', 'exotic']; // lowest to highest, for a group's colour
const opened = new Set(); // perk ids whose group shows one line per resident

// Clickable as a press on a resident's drawer card
function pickable(item, onPick) {
  item.tabIndex = 0;
  item.setAttribute('role', 'button');
  item.addEventListener('click', onPick);
  item.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onPick();
  });
}

// One tidy line: the perk name in bold, from whom, and its value; a muted note after; tier: its rule colour
function perkLine({ name, source, value = '', note = '', tier = 'piece', onPick = null }) {
  const item = node('li', `perk-line${note ? ' is-draft' : ''}${onPick ? ' is-pickable' : ''}`);
  item.dataset.tier = tier;
  if (onPick) pickable(item, onPick);
  const text = node('span', 'perk-line-text');
  const rest = fill(COPY.perkFromLine, { perk: '', name: source }) + (value ? `, ${value}` : '');
  text.append(node('strong', 'perk-line-name', name), node('span', 'perk-line-from', rest));
  item.append(text);
  if (note) item.append(node('span', 'perk-line-note', note));
  return item;
}

// Numbers added across residents; anything else as the first resident has it
export function combinedValues(list) {
  const out = {};
  for (const values of list) {
    for (const [stat, value] of Object.entries(values || {})) {
      if (typeof value === 'number') out[stat] = (typeof out[stat] === 'number' ? out[stat] : 0) + value;
      else if (!(stat in out)) out[stat] = value;
    }
  }
  return out;
}

const highest = (rarities) => rarities.reduce((best, rarity) => (RARITY_ORDER.indexOf(rarity) > RARITY_ORDER.indexOf(best) ? rarity : best), 'common');
const ruleOf = (tier) => (RARITY_ORDER.includes(tier) ? tier : 'common');

// Active perks grouped by perk, in first-seen order; Housing preference left out (Run M7)
export function perkGroups(perks, { nameOfKey, rarityOfKey = null, noteOf = () => '' }) {
  const groups = new Map();
  for (const perk of perks) {
    if (!perk.active || perk.id === PREFERENCE_PERK) continue;
    const rarity = rarityOfKey ? rarityOfKey(perk.key) || 'common' : ruleOf((PERKS[perk.id] && PERKS[perk.id].tier) || 'general');
    if (!groups.has(perk.id)) groups.set(perk.id, { id: perk.id, members: [] });
    groups.get(perk.id).members.push({ key: perk.key, name: nameOfKey(perk.key), rarity, values: perk.values, note: noteOf(perk) });
  }
  return [...groups.values()].map((group) => ({ ...group, rarity: highest(group.members.map((member) => member.rarity)), values: combinedValues(group.members.map((member) => member.values)) }));
}

// A group's row, then one indented line per resident while it is opened (Run M8)
function groupRows(group, { pick = null, open = false, onToggle = null }) {
  const single = group.members.length === 1;
  const notes = [...new Set(group.members.map((member) => member.note))];
  const item = node('li', `perk-line perk-group${notes[0] && notes.length === 1 ? ' is-draft' : ''}${single && pick ? ' is-pickable' : ''}`);
  item.dataset.tier = group.rarity;
  // Hover shows the perk's range for every resident in the row (Run M13)
  item.dataset.perk = group.id;
  item.dataset.perkOf = group.members.map((member) => member.key).join(',');
  if (single && pick) pickable(item, () => pick(group.members[0].key));
  const text = node('span', 'perk-line-text');
  const value = perkValue(group.id, group.values);
  const rest = fill(COPY.perkGroupLine, { perk: '', names: group.members.map((member) => member.name).join(', ') }) + (value ? `, ${value}` : '');
  text.append(node('strong', 'perk-line-name', perkName(group.id)), node('span', 'perk-line-from', rest));
  item.append(text);
  if (notes.length === 1 && notes[0]) item.append(node('span', 'perk-line-note', notes[0]));
  if (single) return [item];
  const toggle = node('button', 'plain perk-group-toggle', open ? '\u2212' : '+');
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? COPY.perksGroupHide : COPY.perksGroupShow);
  toggle.addEventListener('click', (event) => {
    event.stopPropagation();
    if (onToggle) onToggle(group.id);
  });
  item.append(toggle);
  if (!open) return [item];
  const lines = group.members.map((member) => {
    const line = node('li', `perk-line perk-member${pick ? ' is-pickable' : ''}`);
    line.dataset.tier = member.rarity;
    line.dataset.perk = group.id;
    line.dataset.perkOf = member.key;
    if (pick) pickable(line, () => pick(member.key));
    const own = perkValue(group.id, member.values);
    line.append(node('span', 'perk-line-text', member.name + (own ? `, ${own}` : '')));
    if (member.note) line.append(node('span', 'perk-line-note', member.note));
    return line;
  });
  return [item, ...lines];
}

// True when a search matches a group's perk or one of its residents
export const groupMatches = (group, text) => !text || perkName(group.id).toLowerCase().includes(text) || group.members.some((member) => String(member.name).toLowerCase().includes(text));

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

// Every perk at work in the Arcology, one row per perk; details live in the resident inspector. filed: plan keys under the filed plans
// pickResident(key): a click on a resident's line, as on their drawer card; rarityOfKey(key): a resident's rarity for the colour
export function renderActivePerks(panel, effects, { nameOfKey, rarityOfKey = null, moduleOf, filed, pickResident = null, onHelp = null }) {
  const noteOf = (perk) => (!filed.has(perk.key) ? COPY.perkNextFilingShort : perk.notice ? COPY.perkUntilMidnightShort : '');
  const groups = perkGroups(effects.perks, { nameOfKey, rarityOfKey, noteOf });
  const options = { nameOfKey, rarityOfKey, moduleOf, filed, pickResident, onHelp };
  // Rows for a search text; a group found by a resident's name shows its residents
  const rowsOf = (pick, text = '', onToggle = null) => [
    ...groups.filter((group) => groupMatches(group, text)).flatMap((group) => groupRows(group, { pick, open: opened.has(group.id) || (!!text && !perkName(group.id).toLowerCase().includes(text)), onToggle })),
    ...pieceLines(effects, moduleOf).filter((line) => !text || line.textContent.toLowerCase().includes(text)),
  ];
  const lines = rowsOf(pickResident, '', (id) => {
    if (opened.has(id)) opened.delete(id);
    else opened.add(id);
    renderActivePerks(panel, effects, options);
  });
  // Open by default; the toggle shows minus while open and plus while closed, and the choice is kept
  const collapsed = storedCollapsed();
  const head = node('div', 'perk-panel-head');
  const button = (className, mark, label) => {
    const item = node('button', `plain perk-panel-button ${className}`, mark);
    item.type = 'button';
    item.title = label;
    item.setAttribute('aria-label', label);
    return item;
  };
  // The whole list in a larger panel, How the Arcology works inside it
  const all = button('perk-panel-all', '?', COPY.perksAll);
  all.setAttribute('aria-haspopup', 'dialog');
  all.addEventListener('click', () => openPerkSheet(rowsOf, { pickResident, onHelp, opener: all }));
  const toggle = button('perk-panel-toggle', collapsed ? '+' : '\u2212', collapsed ? COPY.perksShow : COPY.perksHide);
  toggle.setAttribute('aria-expanded', String(!collapsed));
  toggle.addEventListener('click', () => {
    storeCollapsed(!collapsed);
    renderActivePerks(panel, effects, options);
  });
  head.append(node('h3', 'perk-panel-title', COPY.activePerksTitle), all, toggle);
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

// Larger panel: every active perk in one scrolling list with a search; the close button or Esc closes it
export function openPerkSheet(rowsOf, { pickResident = null, onHelp = null, opener = null } = {}) {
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
  const pick = pickResident ? (key) => {
    done();
    pickResident(key);
  } : null;
  // Search by resident or perk name (Run M8)
  const search = node('input', 'perk-sheet-search');
  search.type = 'search';
  search.placeholder = COPY.perksSearch;
  search.setAttribute('aria-label', COPY.perksSearch);
  const body = node('ul', 'perk-lines perk-sheet-lines');
  const empty = node('p', 'hint', COPY.perksNone);
  const draw = () => {
    const lines = rowsOf(pick, search.value.trim().toLowerCase(), (id) => {
      if (opened.has(id)) opened.delete(id);
      else opened.add(id);
      draw();
    });
    body.replaceChildren(...lines);
    body.hidden = lines.length === 0;
    empty.hidden = lines.length > 0;
    empty.textContent = search.value.trim() ? COPY.perksNoMatch : COPY.perksNone;
  };
  search.addEventListener('input', draw);
  draw();
  box.append(head, search, body, empty);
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
