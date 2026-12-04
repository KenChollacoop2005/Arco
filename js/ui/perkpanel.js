import { COPY } from './copy.js';
import { FAMILIES } from '../core/catalog.js';
import { perkName, perkValue } from './perktext.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => (values[name] === undefined ? match : String(values[name])));

// One tidy line: what, from whom, and its value; a muted note after
function perkLine({ name, source, value = '', note = '' }) {
  const item = node('li', `perk-line${note ? ' is-draft' : ''}`);
  item.append(node('span', 'perk-line-text', fill(COPY.perkFromLine, { perk: name, name: source }) + (value ? `, ${value}` : '')));
  if (note) item.append(node('span', 'perk-line-note', note));
  return item;
}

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

// Every perk at work in the Arcology, one line each; details live in the resident inspector. filed: plan keys under the filed plans
export function renderActivePerks(panel, effects, { nameOfKey, moduleOf, filed }) {
  const lines = effects.perks.filter((perk) => perk.active).map((perk) => perkLine({
    name: perkName(perk.id),
    source: nameOfKey(perk.key),
    value: perkValue(perk.id, perk.values),
    note: !filed.has(perk.key) ? COPY.perkNextFilingShort : perk.notice ? COPY.perkUntilMidnightShort : '',
  }));
  lines.push(...pieceLines(effects, moduleOf));
  const parts = [node('h3', 'perk-panel-title', COPY.activePerksTitle)];
  if (lines.length > 0) {
    const list = node('ul', 'perk-lines');
    list.append(...lines);
    parts.push(list);
  } else parts.push(node('p', 'hint', COPY.perksNone));
  panel.replaceChildren(...parts);
}
