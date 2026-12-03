import { COPY } from './copy.js';
import { PERK_KINDS, AMENITY_FUNCTIONS } from '../config.js';
import { FAMILIES } from '../core/catalog.js';
import { perkName, perkLine, perkDownside } from './perktext.js';

const PIECES = 'pieces'; // panel group for amenity functions and special modules
const PERCENT = 100; // shares shown in percent

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => (values[name] === undefined ? match : String(values[name])));

// One row: name, source, value line, downside, and why it is off
function perkRow({ name, source, line, down = '', off = '', note = '' }) {
  const item = node('li', `perk-row${off ? ' is-off' : ''}`);
  const head = node('div', 'perk-row-head');
  head.append(node('strong', 'perk-row-name', name), node('span', 'perk-row-source', source));
  item.append(head, node('p', 'perk-row-line', line));
  if (down) item.append(node('p', 'perk-row-down', down));
  if (off) item.append(node('p', 'perk-row-reason', off));
  if (note) item.append(node('p', 'perk-row-note', note));
  return item;
}

// Amenity function and special module rows, from the pieces placed
function pieceRows(effects, moduleOf) {
  const rows = [];
  for (const [id, fn] of Object.entries(effects.amenities)) {
    const instance = moduleOf(Number(id));
    const table = AMENITY_FUNCTIONS[fn.kind];
    const values = { reach: fn.reach, boost: Math.round(table.boost * fn.strength * PERCENT), covers: Math.max(1, Math.round((table.covers || 0) * fn.strength)), offer: (table.offer || 0) * fn.strength, happy: (table.happy || 0) * fn.strength };
    const name = `${COPY.amenityFunctionNames[fn.kind]}${fn.rarity === 'weak' ? ` (${COPY.amenityWeak})` : ''}`;
    rows.push(perkRow({ name, source: instance ? FAMILIES[instance.family].label : '', line: fill(COPY.amenityFunctionLines[fn.kind], values) }));
  }
  for (const [id, special] of Object.entries(effects.specials)) {
    const instance = moduleOf(Number(id));
    rows.push(perkRow({ name: COPY.specialNames[special], source: instance ? FAMILIES[instance.family].label : '', line: COPY.specialLines[special] }));
  }
  return rows;
}

// Every perk at work in the Arcology, grouped by kind; filed: plan keys under the filed plans
export function renderActivePerks(panel, effects, { nameOfKey, moduleOf, filed }) {
  const groups = new Map([...PERK_KINDS, PIECES].map((kind) => [kind, []]));
  for (const perk of effects.perks) {
    const note = !filed.has(perk.key) ? COPY.perkNextFiling : perk.notice ? COPY.perkUntilMidnight : '';
    const row = perkRow({
      name: perkName(perk.id),
      source: fill(COPY.perkFrom, { name: nameOfKey(perk.key) }),
      line: perkLine(perk.id, perk.values),
      down: perkDownside(perk.id),
      off: perk.active ? '' : COPY.perkReasons[perk.reason] || perk.reason,
      note,
    });
    groups.get(groups.has(perk.kind) ? perk.kind : 'unique').push(row);
  }
  groups.get(PIECES).push(...pieceRows(effects, moduleOf));
  const parts = [node('h3', 'perk-panel-title', COPY.activePerksTitle)];
  for (const [kind, rows] of groups) {
    if (rows.length === 0) continue;
    const list = node('ul', 'perk-list');
    list.append(...rows);
    parts.push(node('h4', 'perk-kind', COPY.perkKinds[kind] || kind), list);
  }
  if (parts.length === 1) parts.push(node('p', 'hint', COPY.perksNone));
  panel.replaceChildren(...parts);
}
