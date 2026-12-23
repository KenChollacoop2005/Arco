import { FAMILIES } from '../core/catalog.js';
import { footprintSize } from '../core/grid.js';
import { COPY } from './copy.js';
import { withTip } from './tagtips.js';
import { floorOf, topFloorOf } from '../core/residents.js';
import { confirmAt } from './confirm.js';
import { basicSourceId } from '../core/fx.js';
import { ARCOLOGY_BASIC } from '../config.js';
import { FUNCTION_SYMBOLS, MODIFIER_SYMBOLS, BRICK_SYMBOL, symbolIcon } from './fnsymbols.js';

// Category to copy key, base for families outside every category
export const CATEGORY_COPY = { base: 'catBase', social: 'catSocial', nature: 'catNature', industrial: 'catIndustrial', walled: 'catWalled', utilities: 'catUtilities' };

export const categoryLabel = (family) => COPY[CATEGORY_COPY[family.category]] || family.category;

// Footprint as width by depth by stories, for example 2×1×1
// Floor 3, or Floors 3 to 4 for a taller module
export function floorText(instance) {
  const first = floorOf(instance);
  const last = topFloorOf(instance);
  return first === last ? COPY.floorOne.replace('{floor}', first) : COPY.floorRange.replace('{first}', first).replace('{last}', last);
}

export function footprintText(variant) {
  const [width, depth] = footprintSize(variant.fp, 0);
  return `${width}×${depth}×${variant.h}`;
}

// Count as shown on a card: infinite in the sandbox
export const countText = (count) => (count === Infinity ? '∞' : String(count));
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));

// Owned piece facts on a card: category tag, capacity with a person icon, function chip
export function factsRow(facts) {
  const row = document.createElement('span');
  row.className = 'card-facts';
  const part = (className, text) => {
    const item = document.createElement('span');
    item.className = className;
    item.textContent = text;
    row.append(item);
    return item;
  };
  if (facts.category) part('card-cat', facts.categoryName).dataset.category = facts.category;
  if (facts.capacity !== null) part('card-cap', String(facts.capacity)).setAttribute('aria-label', fill(COPY.cardCapacity, { count: facts.capacity }));
  // A function is a symbol with its name and effect on hover; a utility keeps its short stat
  if (facts.fn && FUNCTION_SYMBOLS[facts.fn]) row.append(symbolIcon(FUNCTION_SYMBOLS[facts.fn], facts.fnTip || facts.chip, 'fn-symbol card-symbol'));
  else if (facts.boost) part('card-chip', facts.boost).title = facts.chip;
  else if (facts.chip) part('card-chip', facts.chip);
  if (facts.mod && MODIFIER_SYMBOLS[facts.mod]) row.append(symbolIcon(MODIFIER_SYMBOLS[facts.mod], facts.modTip || '', 'fn-symbol card-symbol card-mod'));
  return row.children.length > 0 ? row : null;
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// Shown name: an Arcology source's own, else its family's
// A basic piece by its fixed family, size and seed, so plots and Decor pieces show their own names
const basicIdOf = (variant) => (ARCOLOGY_BASIC.find((entry) => ['family', 'fp', 'h', 'seed'].every((field) => entry[field] === variant[field])) || {}).id;
export const pieceName = (variant) => COPY.arcologyBasicNames[basicSourceId(variant) || basicIdOf(variant)] || FAMILIES[variant.family].label;

// Fixed module card: rarity tag, picture, name, one info row, cost and output line; empty parts keep their room
const CARD_NAME_LONG = 13; // characters before a module card name steps down a size
const CARD_NAME_LONGER = 16; // characters before it steps down again

// Bricks on a card foot: the brick symbol and the number, the words on hover; withWord: the word after the number
function brickAmount(className, count, signed = false, withWord = false) {
  const item = node('span', className);
  if (count === null || count === undefined || count === '' || (signed && !(count > 0))) return item;
  const words = fill(count === 1 ? COPY.arcologyBrick : COPY.arcologyBricks, { count });
  item.title = signed ? fill(COPY.cardOutputTip, { bricks: words }) : words;
  item.append(symbolIcon(BRICK_SYMBOL, item.title, 'fn-symbol card-brick'), node('span', 'card-amount', signed ? `+${count}` : String(count)));
  if (withWord) item.append(node('span', 'card-unit', count === 1 ? COPY.brickWord : COPY.bricksWord));
  return item;
}

// cost and output: whole Bricks, output only for placed amenities
export function moduleCardBody(card, { rarity = null, thumb = '', name, facts = null, cost = null, output = 0, costWords = false }) {
  card.classList.add('module-card');
  if (rarity) {
    const tag = node('span', 'rarity-tag', COPY.rarityNames[rarity] || rarity);
    tag.dataset.rarity = rarity;
    card.append(tag);
  }
  const image = node('img');
  image.alt = '';
  if (thumb) image.src = thumb;
  // Long names step down a size so they never cut off
  const title = node('strong', 'card-name', name);
  title.title = name;
  if (name.length > CARD_NAME_LONG) title.dataset.long = name.length > CARD_NAME_LONGER ? '2' : '1';
  card.append(image, title);
  card.append((facts && factsRow(facts)) || node('span', 'card-facts'));
  const foot = node('span', 'card-foot');
  foot.append(brickAmount('card-cost', cost, false, costWords), brickAmount('card-output', output, true));
  card.append(foot);
}

function cardShell(entry) {
  if (entry.module) {
    const card = node('li', 'card');
    card.dataset.rarity = entry.rarity || 'common';
    moduleCardBody(card, { rarity: entry.rarity || null, thumb: entry.thumb, name: pieceName(entry.variant), facts: entry.facts, cost: entry.cost, output: entry.output, costWords: true });
    return { card, family: FAMILIES[entry.variant.family] };
  }
  const family = FAMILIES[entry.variant.family];
  const card = node('li', 'card');
  card.dataset.rarity = entry.rarity || 'common';
  const image = node('img');
  image.alt = '';
  if (entry.thumb) image.src = entry.thumb;
  card.append(image, node('strong', 'card-name', pieceName(entry.variant)), node('small', 'card-size', footprintText(entry.variant)));
  return { card, family };
}

function pressable(card, onPress) {
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  card.addEventListener('click', (event) => onPress(event));
  card.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onPress(event);
  });
}

// Build drawer cards: entries carry count (Infinity in the sandbox)
// Arcology entries may carry countLabel (Bricks in place of a count), note, and refused (why it cannot go now)
export function renderBuildCards(list, entries, { onPick, onDrag, onRefuse = null, pressedKey = '' }) {
  list.replaceChildren();
  for (const entry of entries) {
    const { card, family } = cardShell(entry);
    const count = entry.count === undefined ? Infinity : entry.count;
    if (entry.key) card.dataset.key = entry.key;
    card.title = `${categoryLabel(family)}, ${family.group}`;
    // Owned module cards are the Collection card; copies left go in the tooltip and label (Run M2)
    if (!entry.module) card.append(node('span', 'card-count', entry.countLabel || countText(count)));
    const copies = entry.module && entry.rarity ? fill(COPY.cardCopiesLeft, { count: entry.countLabel || countText(count) }) : '';
    if (entry.note && !entry.module) card.append(node('span', 'card-note', entry.note));
    const facts = entry.facts && !entry.module ? factsRow(entry.facts) : null;
    if (facts) card.append(facts);
    if (entry.facts && entry.facts.tip) card.title += `\n${entry.facts.tip}`;
    if (copies) {
      card.title += `\n${copies}`;
      card.setAttribute('aria-label', `${pieceName(entry.variant)}, ${copies}`);
    }
    // A piece the Field Journal has not opened yet: a padlock in the corner, when it opens in the tooltip
    if (entry.locked) {
      card.classList.add('is-locked');
      const lock = node('span', 'card-lock');
      lock.setAttribute('role', 'img');
      lock.setAttribute('aria-label', entry.locked);
      card.append(lock);
      card.title = entry.locked;
    }
    // A returned site piece still off the plinth shows its demolition cost
    if (entry.site > 0) card.append(withTip(node('span', 'card-site', COPY.siteCard), COPY.tagTips.siteCard));
    // A locked card stays readable and says nothing on press: its tooltip tells when it opens
    if (entry.locked) card.setAttribute('aria-disabled', 'true');
    else if (entry.refused && count > 0) {
      card.classList.add('is-out');
      card.title = entry.refused;
      pressable(card, () => onRefuse && onRefuse(entry));
    } else if (count <= 0) {
      card.classList.add('is-out');
      card.setAttribute('aria-disabled', 'true');
    } else {
      pressable(card, () => onPick(entry));
      card.setAttribute('aria-pressed', String(pressedKey === entry.key));
      if (onDrag) {
        card.draggable = true;
        card.addEventListener('dragstart', (event) => {
          event.dataTransfer.setData('text/plain', entry.key);
          event.dataTransfer.effectAllowed = 'copy';
          onDrag(entry);
        });
      }
    }
    list.append(card);
  }
}

// Collection cards: onSelect(entry, event); the X asks before onRemove(entry)
export function renderCollectionCards(list, entries, { onSelect, onRemove, selectedKeys = new Set(), shownKey = '' }) {
  list.replaceChildren();
  for (const entry of entries) {
    const { card, family } = cardShell(entry);
    pressable(card, (event) => onSelect(entry, event));
    card.setAttribute('aria-pressed', String(selectedKeys.has(entry.key)));
    if (shownKey === entry.key) card.classList.add('is-shown');
    const remove = node('button', 'card-remove', '×');
    remove.type = 'button';
    remove.title = COPY.collectionRemove;
    remove.setAttribute('aria-label', `${COPY.collectionRemove} ${family.label}`);
    remove.addEventListener('click', async (event) => {
      event.stopPropagation();
      if (await confirmAt(remove, COPY.confirmDeleteModule)) onRemove(entry);
    });
    remove.addEventListener('keydown', (event) => event.stopPropagation());
    card.append(remove);
    list.append(card);
  }
}
