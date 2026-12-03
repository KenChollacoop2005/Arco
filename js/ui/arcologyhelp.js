import { COPY } from './copy.js';
import { openPaperPop } from './paperpop.js';
import { stepFor } from '../core/tutorial.js';
import { ARCOLOGY_RENT, ARCOLOGY_BASE_BRICKS, ARCOLOGY_OWNED_PRICE, RESIDENT_RARITIES } from '../config.js';
import { basicPieces } from '../core/arcology.js';

export const ARCOLOGY_HELP_CARDS = ['residents', 'bricks', 'pieces', 'filing', 'skins']; // card order

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));

// 1 Brick, 4 Bricks
export const bricksText = (count) => fill(count === 1 ? COPY.arcologyBrick : COPY.arcologyBricks, { count });

// Owned piece price by rarity: 2 a cell, or 8 plus 4 a cell
export const ownedPriceText = (rarity) => {
  const price = ARCOLOGY_OWNED_PRICE[rarity];
  return fill(price.base > 0 ? COPY.arcologyOwnedPriceBase : COPY.arcologyOwnedPrice, price);
};

// Numbers the cards name, read from config
export const helpNumbers = () => ({ base: ARCOLOGY_BASE_BRICKS, common: ARCOLOGY_RENT.common, exotic: ARCOLOGY_RENT.exotic });

// A small drafted table under some cards: rent by rarity, Bricks per basic piece, owned prices by rarity
function tableFor(id) {
  const rows = id === 'residents'
    ? RESIDENT_RARITIES.map((rarity) => [COPY.rarityNames[rarity] || rarity, bricksText(ARCOLOGY_RENT[rarity])])
    : id === 'pieces'
      ? [...basicPieces().map((entry) => [COPY.arcologyBasicNames[entry.id] || entry.id, bricksText(entry.bricks)]), ...RESIDENT_RARITIES.map((rarity) => [COPY.rarityNames[rarity] || rarity, ownedPriceText(rarity)])]
      : [];
  if (rows.length === 0) return null;
  const table = node('dl', 'arcology-help-table');
  for (const [label, value] of rows) table.append(node('dt', '', label), node('dd', '', value));
  return table;
}

// How the Arcology works: a short card sheet; onClose runs once it shuts
export function openArcologyHelp({ onClose = null } = {}) {
  let index = 0;
  const pop = openPaperPop({
    className: 'tutorial-sheet arcology-help',
    kicker: COPY.arcologyHelpKicker,
    onKey(event) {
      const next = stepFor(event.key, index, ARCOLOGY_HELP_CARDS.length);
      if (next === null) return;
      event.preventDefault();
      go(next);
    },
    onClose,
  });
  const title = node('h2', 'paper-pop-title tutorial-title');
  const text = node('p', 'paper-pop-text tutorial-text');
  text.setAttribute('aria-live', 'polite');
  const extra = node('div', 'arcology-help-extra');
  const dots = node('div', 'tutorial-dots');
  const dotList = ARCOLOGY_HELP_CARDS.map((id, at) => {
    const dot = node('button', 'tutorial-dot');
    dot.type = 'button';
    dot.setAttribute('aria-label', fill(COPY.tutorialStep, { index: at + 1, count: ARCOLOGY_HELP_CARDS.length }));
    dot.addEventListener('click', () => go(at));
    dots.append(dot);
    return dot;
  });
  const back = node('button', 'plain tutorial-back', COPY.tutorialBack);
  back.type = 'button';
  back.addEventListener('click', () => go(index - 1));
  const next = node('button', 'primary tutorial-next');
  next.type = 'button';
  next.addEventListener('click', () => (index < ARCOLOGY_HELP_CARDS.length - 1 ? go(index + 1) : pop.close()));
  const nav = node('div', 'tutorial-nav');
  const buttons = node('div', 'tutorial-buttons');
  buttons.append(back, next);
  nav.append(node('span'), dots, buttons);
  pop.body.append(title, text, extra, nav);

  function go(at) {
    index = Math.max(0, Math.min(ARCOLOGY_HELP_CARDS.length - 1, at));
    const id = ARCOLOGY_HELP_CARDS[index];
    const copy = COPY.arcologyHelpCards[id];
    title.textContent = copy.title;
    text.textContent = fill(copy.text, helpNumbers());
    const table = tableFor(id);
    extra.replaceChildren(...(table ? [table] : []));
    back.disabled = index === 0;
    next.textContent = index === ARCOLOGY_HELP_CARDS.length - 1 ? COPY.tutorialClose : COPY.tutorialNext;
    dotList.forEach((dot, spot) => {
      dot.classList.toggle('is-on', spot === index);
      dot.setAttribute('aria-current', spot === index ? 'step' : 'false');
    });
  }
  go(0);
  next.focus();
  return pop;
}
