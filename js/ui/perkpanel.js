import { COPY } from './copy.js';
import { FAMILIES } from '../core/catalog.js';
import { PERKS } from '../config.js';
import { perkName, perkValue } from './perktext.js';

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

const storedCollapsed = () => {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
};
const storeCollapsed = (value) => {
  try {
    localStorage.setItem(COLLAPSED_KEY, value ? '1' : '0');
  } catch {}
};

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
  const lines = effects.perks.filter((perk) => perk.active).map((perk) => perkLine({
    name: perkName(perk.id),
    source: nameOfKey(perk.key),
    tier: (PERKS[perk.id] && PERKS[perk.id].tier) || 'general',
    value: perkValue(perk.id, perk.values),
    note: !filed.has(perk.key) ? COPY.perkNextFilingShort : perk.notice ? COPY.perkUntilMidnightShort : '',
    onPick: pickResident ? () => pickResident(perk.key) : null,
  }));
  lines.push(...pieceLines(effects, moduleOf));
  // Open by default; the minus button closes it and the choice is kept
  const collapsed = storedCollapsed();
  const head = node('div', 'perk-panel-head');
  const toggle = node('button', 'plain perk-panel-toggle');
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', String(!collapsed));
  toggle.setAttribute('aria-label', collapsed ? COPY.perksShow : COPY.perksHide);
  toggle.title = collapsed ? COPY.perksShow : COPY.perksHide;
  toggle.addEventListener('click', () => {
    storeCollapsed(!collapsed);
    renderActivePerks(panel, effects, { nameOfKey, moduleOf, filed, pickResident, onHelp });
  });
  // How the Arcology works: a small ? in the header row
  const help = node('button', 'plain perk-panel-help', '?');
  help.type = 'button';
  help.id = 'arcologyHow';
  help.title = COPY.arcologyHow;
  help.setAttribute('aria-label', COPY.arcologyHow);
  if (onHelp) help.addEventListener('click', onHelp);
  head.append(node('h3', 'perk-panel-title', COPY.activePerksTitle), help, toggle);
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
