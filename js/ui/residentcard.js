import { COPY } from './copy.js';
import { traitText, traitIcon } from './residentview.js';
import { residentOrigin } from '../core/roster.js';
import { residentSpec, collectedText } from '../core/residentcard.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));
const nameIn = (table, id) => table[id] || id;
const numberText = (value, digits = 2) => String(Math.round(value * 10 ** digits) / 10 ** digits);

// Rarity tag in its colour
export function rarityTag(rarity) {
  const tag = node('span', 'rarity-tag', COPY.rarityNames[rarity] || rarity);
  tag.dataset.rarity = rarity;
  return tag;
}

function metaRow(list, label, value) {
  list.append(node('dt', '', label), node('dd', '', value));
}

// Personality: wants, hates and dream with the puzzle card icons
function personality(record, nameOf) {
  const column = node('section', 'id-card-col id-card-personality');
  column.append(node('h4', 'id-card-heading', COPY.cardPersonality));
  const group = (kind, heading, traits) => {
    const block = node('div', 'id-card-traits');
    block.append(node('p', 'id-card-sub', heading));
    const list = node('ul', 'id-card-trait-list');
    if (traits.length === 0) list.append(node('li', 'id-card-trait is-none', COPY.residentNoHates));
    for (const trait of traits) {
      const label = traitText(kind, trait, nameOf);
      const item = node('li', 'id-card-trait');
      item.dataset.kind = kind;
      item.append(traitIcon(kind, true, label), node('span', '', label));
      list.append(item);
    }
    block.append(list);
    column.append(block);
  };
  group('want', COPY.residentWants, record.wants);
  group('hate', COPY.residentHates, record.hates);
  if (record.dream) group('dream', COPY.residentDream, [record.dream]);
  return column;
}

// One range bar: track, marker at the value, the value beside it
function rangeBar(entry) {
  const row = node('div', 'id-card-bar');
  row.dataset.key = entry.key;
  const label = node('span', 'id-card-bar-label', COPY.cardBars[entry.key]);
  const track = node('span', 'id-card-track');
  track.setAttribute('role', 'meter');
  track.setAttribute('aria-label', COPY.cardBars[entry.key]);
  track.setAttribute('aria-valuemin', String(entry.min));
  track.setAttribute('aria-valuemax', String(entry.max));
  track.setAttribute('aria-valuenow', String(entry.value));
  const marker = node('span', 'id-card-marker');
  marker.style.setProperty('--at', String(entry.share));
  track.append(marker);
  const value = entry.key === 'height' ? fill(COPY.cardMetres, { value: numberText(entry.value) }) : entry.key === 'build' ? nameIn(COPY.cardBuilds, entry.name) : nameIn(COPY.cardHeads, String(entry.value));
  row.append(label, track, node('span', 'id-card-bar-value', value));
  return row;
}

function buildColumn(spec) {
  const column = node('section', 'id-card-col id-card-build');
  column.append(node('h4', 'id-card-heading', COPY.cardBuild));
  for (const entry of spec.bars) column.append(rangeBar(entry));
  const facts = node('dl', 'id-card-facts');
  const swatch = node('dd', 'id-card-swatch');
  const chip = node('span', 'id-card-chip');
  chip.style.setProperty('--swatch', spec.clothing);
  swatch.append(chip, node('span', 'id-card-hex', spec.clothing));
  facts.append(node('dt', '', COPY.cardClothing), swatch);
  metaRow(facts, COPY.cardAccessory, nameIn(COPY.cardFeatures, spec.accessory));
  metaRow(facts, COPY.cardHeld, nameIn(COPY.cardCarried, spec.held));
  column.append(facts);
  return column;
}

// Every number behind the bars, closed by default
function detailsDrawer(spec) {
  const drawer = node('details', 'id-card-details');
  drawer.append(node('summary', '', COPY.cardDetails));
  const list = node('dl', 'id-card-numbers');
  for (const entry of spec.bars) metaRow(list, COPY.cardBars[entry.key], fill(COPY.cardRange, { value: numberText(entry.value), min: numberText(entry.min), max: numberText(entry.max) }));
  metaRow(list, COPY.cardShape, nameIn(COPY.cardShapes, spec.profile));
  metaRow(list, COPY.cardClothing, spec.clothing);
  metaRow(list, COPY.cardBottom, spec.bottom);
  metaRow(list, COPY.cardItemColour, spec.item);
  metaRow(list, COPY.cardPattern, spec.pattern ? `${nameIn(COPY.cardPatterns, spec.pattern.kind)}, ${spec.pattern.on}, ${spec.pattern.colour}` : COPY.cardNone);
  metaRow(list, COPY.cardLooks, String(spec.looks));
  drawer.append(list);
  return drawer;
}

// Paper ID card of a saved resident; hooks: nameOf(id), equipped(record), equip(record) resolves {ok, error}
export function renderResidentCard(body, record, { nameOf, equipped, equip }) {
  const origin = residentOrigin(record);
  const spec = residentSpec(record.looks);
  const card = node('article', 'id-card');
  card.dataset.rarity = origin.rarity;
  const head = node('header', 'id-card-head');
  const title = node('div', 'id-card-title');
  title.append(node('h3', 'id-card-name', record.name), rarityTag(origin.rarity));
  const meta = node('dl', 'id-card-meta');
  metaRow(meta, COPY.cardSource, nameIn(COPY.residentSources, origin.source));
  metaRow(meta, COPY.cardCollected, collectedText(origin.collected));
  head.append(title, meta);
  const columns = node('div', 'id-card-cols');
  columns.append(personality(record, nameOf), buildColumn(spec));
  const actions = node('div', 'id-card-actions');
  const button = node('button', 'primary id-card-equip');
  button.type = 'button';
  const status = node('span', 'id-card-status');
  status.setAttribute('role', 'status');
  const setEquipped = (on) => {
    button.textContent = on ? COPY.cardEquipped : COPY.cardEquip;
    button.disabled = on;
  };
  setEquipped(equipped(record));
  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = COPY.accountWorking;
    const result = await equip(record);
    status.textContent = result.ok ? COPY.cardEquipDone : COPY.accountErrors[result.error] || COPY.accountErrors.server;
    setEquipped(result.ok || equipped(record));
  });
  actions.append(button, status);
  card.append(head, columns, detailsDrawer(spec), actions);
  body.replaceChildren(card);
  return card;
}
