import { CROP_IDS, cropById } from '../core/crops.js';
import { ANY_SEED, HAS_CONDITION, NO_CONDITION, filterSeeds, seedTier } from '../core/gardenbook.js';
import { letteredPath } from '../core/signature.js';
import { COPY } from './copy.js';
import { cropIcon, cropName, timeText } from './garden.js';

// Seed tin: the Garden mode left drawer, paper packets in a dented tin
const SVG_NS = 'http://www.w3.org/2000/svg';
const TIERS = [1, 2, 3, 4, 5]; // tier choices past All, and the stamped dots
const PACKET_ICON_PX = 34; // plant icon on a packet
const DRAG_START_PX = 6; // pointer travel before a press becomes a drag
const DRAG_CHIP_PX = 30; // icon under the pointer while dragging
const PACKET_TILT_DEG = 1.6; // most a packet leans in the tin, either way

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));
function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
function svgNode(tag, attributes = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

// A crop name lettered by hand
export function letteredName(text, className = 'lettered') {
  const { d, box } = letteredPath(text);
  const svg = svgNode('svg', { class: className, viewBox: box.join(' '), 'aria-hidden': 'true' });
  svg.style.setProperty('--letters-aspect', String(box[2] / Math.max(1, box[3])));
  svg.append(svgNode('path', { d }));
  return svg;
}

// Tier as stamped dots, filled up to the tier
export function tierDots(tier) {
  const dots = node('span', 'tier-dots');
  dots.setAttribute('aria-label', fill(COPY.gardenTier, { tier }));
  for (const step of TIERS) dots.append(node('span', step <= tier ? 'tier-dot is-on' : 'tier-dot'));
  return dots;
}

// A labelled drop-down: {wrap, field}
function select(label, options, onChange) {
  const wrap = node('label', 'tin-filter');
  const field = document.createElement('select');
  field.setAttribute('aria-label', label);
  const fillOptions = (list) => {
    field.replaceChildren(...list.map(([value, text]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = text;
      return option;
    }));
  };
  fillOptions(options);
  field.addEventListener('change', () => onChange(field.value));
  wrap.append(field);
  return { wrap, field, fillOptions };
}

// Tin outline: a low open can with a dented, uneven rim
function tinArt() {
  const svg = svgNode('svg', { class: 'tin-art', viewBox: '0 0 280 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  svg.append(
    svgNode('path', { class: 'tin-wall', d: 'M6 14 Q140 22 274 13 L272 96 Q140 100 8 96 Z' }),
    svgNode('path', { class: 'tin-rim', d: 'M4 13 Q60 18 96 17 Q108 22 121 17 Q200 19 276 12' }),
    svgNode('path', { class: 'tin-ridge', d: 'M8 40 Q140 45 272 39 M8 70 Q140 74 272 69' }),
  );
  return svg;
}

// hooks: known() seed ids, conditions() discovered ids, held(), pick(id), drop(id, event), reducedMotion()
export function createSeedTin(hooks) {
  const choice = { tier: 0, condition: ANY_SEED, search: '' };
  const element = node('section', 'garden-drawer seed-tin');
  element.setAttribute('aria-label', COPY.gardenTinTitle);
  const body = node('div', 'tin-body');
  const tape = node('div', 'tin-tape');
  const tier = select(COPY.gardenTierFilter, [[0, COPY.gardenAllTiers], ...TIERS.map((value) => [value, fill(COPY.gardenTier, { tier: value })])], (value) => {
    choice.tier = Number(value);
    renderList();
  });
  const fixed = () => [[ANY_SEED, COPY.gardenAllConditions], [HAS_CONDITION, COPY.gardenHasCondition], [NO_CONDITION, COPY.gardenNoCondition]];
  const condition = select(COPY.gardenConditionFilter, fixed(), (value) => {
    choice.condition = value;
    renderList();
  });
  const search = node('input', 'tin-search');
  search.type = 'search';
  search.placeholder = COPY.gardenSearch;
  search.setAttribute('aria-label', COPY.gardenSearch);
  search.addEventListener('input', () => {
    choice.search = search.value;
    renderList();
  });
  tape.append(tier.wrap, condition.wrap, search);
  const list = node('div', 'tin-packets');
  list.setAttribute('role', 'list');
  const help = node('p', 'tin-help', COPY.gardenTinHelp);
  const note = node('p', 'tin-note');
  note.setAttribute('role', 'status');
  body.append(tinArt(), tape, list, note, help);
  element.append(body);
  const chip = node('div', 'seed-drag');
  chip.hidden = true;
  document.body.append(chip);
  let shownConditions = '';

  // Condition choices follow what the player has discovered; a kept choice stays
  function renderConditions() {
    const ids = hooks.conditions();
    const key = ids.join(',');
    if (key === shownConditions) return;
    shownConditions = key;
    const keep = ids.includes(choice.condition) || fixed().some(([value]) => value === choice.condition) ? choice.condition : ANY_SEED;
    condition.fillOptions([...fixed(), ...ids.map((id) => [id, COPY.gardenConditionNames[id] || id])]);
    condition.field.value = keep;
    choice.condition = keep;
  }

  // Press picks or puts down; a press that travels drags the seed to a slot
  function press(event, id) {
    if (event.button !== 0) return;
    event.preventDefault();
    const start = { x: event.clientX, y: event.clientY, moved: false };
    chip.replaceChildren(cropIcon(id, DRAG_CHIP_PX));
    const move = (moveEvent) => {
      if (Math.hypot(moveEvent.clientX - start.x, moveEvent.clientY - start.y) > DRAG_START_PX) start.moved = true;
      chip.hidden = !start.moved;
      chip.style.left = `${moveEvent.clientX - DRAG_CHIP_PX / 2}px`;
      chip.style.top = `${moveEvent.clientY - DRAG_CHIP_PX / 2}px`;
    };
    const up = (upEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      chip.hidden = true;
      if (start.moved) hooks.drop(id, upEvent);
      else hooks.pick(id);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  function packet(id) {
    const crop = cropById(id);
    const tierOf = seedTier(id);
    const item = node('button', 'seed-packet');
    item.type = 'button';
    item.dataset.crop = id;
    item.dataset.tier = String(tierOf);
    item.setAttribute('role', 'listitem');
    item.setAttribute('aria-pressed', String(hooks.held() === id));
    item.setAttribute('aria-label', `${cropName(id)}, ${fill(COPY.gardenTier, { tier: tierOf })}, ${timeText(crop.growMs)}`);
    item.title = cropName(id);
    // Each packet leans its own way, the same every time
    const lean = ((CROP_IDS.indexOf(id) * 37) % 7) / 3 - 1;
    item.style.setProperty('--lean', `${(lean * PACKET_TILT_DEG).toFixed(2)}deg`);
    const icon = node('span', 'packet-icon');
    icon.append(cropIcon(id, PACKET_ICON_PX));
    const words = node('span', 'packet-words');
    words.append(letteredName(cropName(id), 'packet-name'), tierDots(tierOf), node('span', 'packet-time', timeText(crop.growMs)));
    item.append(icon, words);
    item.addEventListener('pointerdown', (event) => press(event, id));
    item.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      hooks.pick(id);
    });
    return item;
  }

  function renderList() {
    const shown = filterSeeds(hooks.known(), choice, cropName);
    list.replaceChildren(...(shown.length ? shown.map(packet) : [node('p', 'tin-empty', COPY.gardenNoSeeds)]));
  }

  return {
    element,
    render() {
      renderConditions();
      renderList();
    },
    // The held packet stands up out of the tin
    setHeld(id) {
      for (const item of list.querySelectorAll('.seed-packet')) item.setAttribute('aria-pressed', String(item.dataset.crop === id));
    },
    // A seed the filters hide comes back into view
    reveal(id) {
      if (filterSeeds([id], choice, cropName).length === 0) {
        Object.assign(choice, { tier: 0, condition: ANY_SEED, search: '' });
        tier.field.value = '0';
        condition.field.value = ANY_SEED;
        search.value = '';
      }
      renderList();
      const shown = list.querySelector(`[data-crop="${id}"]`);
      if (shown && shown.scrollIntoView) shown.scrollIntoView({ block: 'nearest', behavior: hooks.reducedMotion() ? 'auto' : 'smooth' });
      return shown;
    },
    note(text) {
      note.textContent = text;
    },
    choice: () => ({ ...choice }),
  };
}
