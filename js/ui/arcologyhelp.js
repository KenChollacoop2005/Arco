import { COPY } from './copy.js';
import { openPaperPop } from './paperpop.js';
import {
  ARCOLOGY_RENT, ARCOLOGY_BASE_BRICKS, ARCOLOGY_OWNED_PRICE, RESIDENT_RARITIES, ARCOLOGY_CORE_SUPPLY, ARCOLOGY_SLOT_DEMAND, ARCOLOGY_SOURCE_BRICKS,
  ARCOLOGY_WATER_SUPPLY, ARCOLOGY_SOURCE_LINES, ARCOLOGY_MAIN_LIFT } from '../config.js';
import { rarityTag } from './residentcard.js';
import { pickCounts, withArticles } from './plural.js';

export const ARCOLOGY_HELP_CARDS = ['residents', 'bricks', 'pieces', 'supply', 'filing', 'perks', 'skins']; // card order
const SVG = 'http://www.w3.org/2000/svg';
const ISO_CELL = 15; // drawn module cell, px
const ISO_COS = 0.866; // isometric x spread
const SCENE_SPEND = 3; // Bricks the drawn module uses (3 cells at 1 a cell)
const SCENE_FREE = 9; // Bricks free before it is placed
const SCENE_CAP = 20; // the drawn allowance
const SCENE_PERK_VALUE = 2; // the example perk's size

// Next card index for a key, or null when the key does nothing
export function stepFor(key, index, count) {
  if (key === 'ArrowRight') return Math.min(count - 1, index + 1);
  if (key === 'ArrowLeft') return Math.max(0, index - 1);
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const fill = (template, values) => withArticles(pickCounts(template, (name) => values[name]).replace(/\{(\w+)\}/g, (match, name) => String(values[name])));

// 1 Brick, 4 Bricks
export const bricksText = (count) => fill(count === 1 ? COPY.arcologyBrick : COPY.arcologyBricks, { count });

// Owned piece price by rarity, for the Bricks breakdown: 2 a cell, or 8 plus 4 a cell
export const ownedPriceText = (rarity) => {
  const price = ARCOLOGY_OWNED_PRICE[rarity];
  return fill(price.base > 0 ? COPY.arcologyOwnedPriceBase : COPY.arcologyOwnedPrice, price);
};

// Numbers the cards name, read from config
export const helpNumbers = () => ({
  base: ARCOLOGY_BASE_BRICKS,
  common: ARCOLOGY_RENT.common,
  exotic: ARCOLOGY_RENT.exotic,
  coreSlots: Math.min(ARCOLOGY_CORE_SUPPLY.water / ARCOLOGY_SLOT_DEMAND.water, ARCOLOGY_CORE_SUPPLY.power / ARCOLOGY_SLOT_DEMAND.power),
  sourceBricks: ARCOLOGY_SOURCE_BRICKS.water,
  sourceSlots: ARCOLOGY_WATER_SUPPLY.tank / ARCOLOGY_SLOT_DEMAND.water,
  mainLift: ARCOLOGY_MAIN_LIFT,
});

// Rent by rarity under the residents card
function rentTable() {
  const table = node('dl', 'arcology-help-table');
  for (const rarity of RESIDENT_RARITIES) table.append(node('dt', '', COPY.rarityNames[rarity] || rarity), node('dd', '', bricksText(ARCOLOGY_RENT[rarity])));
  return table;
}

function svgNode(tag, attributes = {}) {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name === 'class') for (const part of String(value).split(' ')) element.classList.add(part);
    else element.setAttribute(name, String(value));
  }
  return element;
}

// A drafted module, cells long, in isometric; a skin adds windows and a band
export function isoModule(cells, { skin = false, className = '' } = {}) {
  const at = (x, y, z) => [(x - y) * ISO_COS * ISO_CELL, (x + y) * 0.5 * ISO_CELL - z * ISO_CELL];
  const face = (corners, fill) => svgNode('polygon', { points: corners.map((corner) => at(...corner).map((value) => value.toFixed(1)).join(',')).join(' '), class: fill });
  const width = (cells + 1) * ISO_COS * ISO_CELL;
  const drawing = svgNode('svg', { class: `help-module ${className}`.trim(), viewBox: `${-ISO_COS * ISO_CELL - 2} ${-ISO_CELL - 2} ${width + 4} ${(cells + 1) * 0.5 * ISO_CELL + ISO_CELL + 4}`, 'aria-hidden': 'true' });
  drawing.append(face([[0, 0, 1], [cells, 0, 1], [cells, 1, 1], [0, 1, 1]], 'iso-top'), face([[0, 1, 0], [cells, 1, 0], [cells, 1, 1], [0, 1, 1]], 'iso-front'), face([[cells, 0, 0], [cells, 1, 0], [cells, 1, 1], [cells, 0, 1]], 'iso-side'));
  if (skin) {
    drawing.append(face([[0, 1, 0.42], [cells, 1, 0.42], [cells, 1, 0.58], [0, 1, 0.58]], 'iso-band'));
    for (let cell = 0; cell < cells; cell++) drawing.append(face([[cell + 0.3, 1, 0.66], [cell + 0.7, 1, 0.66], [cell + 0.7, 1, 0.9], [cell + 0.3, 1, 0.9]], 'iso-window'));
  }
  return drawing;
}

const cursor = () => {
  const drawing = svgNode('svg', { class: 'help-cursor', viewBox: '0 0 14 20', 'aria-hidden': 'true' });
  drawing.append(svgNode('path', { d: 'M1 1 L1 16 L5 12 L8 19 L10.5 18 L7.5 11 L13 11 Z' }));
  return drawing;
};

// Bricks card: a cursor drags a basic module in and places it; the bar drops by its price
function bricksScene() {
  const scene = node('div', 'help-scene help-bricks');
  const plot = node('div', 'help-plot');
  const carried = node('div', 'help-carried');
  carried.append(isoModule(SCENE_SPEND), cursor());
  const spendAtModule = node('span', 'help-spend help-spend-module', fill(COPY.arcologyHelpSpend, { count: SCENE_SPEND }));
  plot.append(node('span', 'help-ground'), carried, spendAtModule);
  const meter = node('div', 'help-meter');
  const bar = node('span', 'help-bar');
  bar.style.setProperty('--free', String(SCENE_FREE / SCENE_CAP));
  bar.style.setProperty('--after', String((SCENE_FREE - SCENE_SPEND) / SCENE_CAP));
  bar.append(node('span', 'help-bar-fill'));
  const value = node('strong', 'help-meter-value');
  value.append(node('span', 'help-before', `${SCENE_FREE}`), node('span', 'help-after', `${SCENE_FREE - SCENE_SPEND}`));
  meter.append(node('span', 'help-meter-label', COPY.arcologyBricksLabel), value, bar, node('span', 'help-spend help-spend-bar', fill(COPY.arcologyHelpSpend, { count: SCENE_SPEND })));
  scene.append(plot, meter);
  return scene;
}

// Perks card: a resident card with its perk, and the Active perks list
function perksScene() {
  const example = COPY.arcologyHelpExample;
  const perkText = fill(COPY.perkUp[example.perk], { offer: example.value });
  const scene = node('div', 'help-scene help-perks');
  const card = node('div', 'help-card');
  const head = node('div', 'help-card-head');
  head.append(rarityTag('rare'), node('strong', 'help-card-name', example.name));
  const perk = node('div', 'help-card-perk');
  perk.append(node('strong', '', COPY.perkNameOf[example.perk]), node('span', '', perkText));
  card.append(head, node('span', 'help-card-label', COPY.perkTitle), perk);
  const list = node('div', 'help-active');
  const row = node('div', 'help-active-row');
  row.append(node('strong', '', COPY.perkNameOf[example.perk]), node('span', '', perkText), node('span', 'help-active-from', example.from));
  list.append(node('span', 'help-card-label', COPY.activePerksTitle), row);
  scene.append(card, list);
  return scene;
}

// Skins card: a placed module, the skin drawer, one skin picked, and it applies
function skinsScene() {
  const scene = node('div', 'help-scene help-skins');
  const plot = node('div', 'help-plot');
  plot.append(node('span', 'help-ground'), isoModule(2, { className: 'help-plain' }), isoModule(2, { skin: true, className: 'help-skinned' }));
  const drawer = node('div', 'help-drawer');
  const swatches = node('div', 'help-swatches');
  for (let index = 0; index < 3; index++) {
    const swatch = node('span', `help-swatch${index === 1 ? ' is-picked' : ''}`);
    swatch.append(isoModule(2, { skin: index !== 0 }));
    swatches.append(swatch);
  }
  drawer.append(node('span', 'help-card-label', COPY.arcologyHelpSkinDrawer), swatches, cursor());
  scene.append(plot, drawer);
  return scene;
}

const TIER_PIECES = [['scrapwater', 'scrappy', 'water'], ['cistern', 'mid', 'water'], ['water', 'high', 'water'], ['scrapsolar', 'scrappy', 'power'], ['solararray', 'mid', 'power'], ['power', 'high', 'power']]; // supply card rows: piece, tier, line kind

// Line reach of each supply tier under the supply card
function tierTable() {
  const table = node('dl', 'arcology-help-table');
  for (const [id, tier, kind] of TIER_PIECES) {
    const lines = ARCOLOGY_SOURCE_LINES[tier];
    const reach = kind === 'water' ? fill(COPY.outputPipeReach, { head: lines.head, bends: lines.pipeBends }) : fill(COPY.outputWireReach, { cells: lines.wire, bends: lines.wireBends });
    table.append(node('dt', '', COPY.arcologyBasicNames[id]), node('dd', '', reach));
  }
  return table;
}

const EXTRAS = { residents: rentTable, supply: tierTable, bricks: bricksScene, perks: perksScene, skins: skinsScene }; // drawing under each card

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
    extra.replaceChildren(...(EXTRAS[id] ? [EXTRAS[id]()] : []));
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
