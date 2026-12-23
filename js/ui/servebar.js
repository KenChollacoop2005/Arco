import { COPY } from './copy.js';
import { barSegments } from '../core/modfunctions.js';
import { FUNCTION_SYMBOLS, MODIFIER_SYMBOLS, symbolIcon } from './fnsymbols.js';

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// Serving bar: one segment per place, filled per served resident, the count beside it
// bar: {category, parts, served: [{name, home}] | null, rent, reason}; hover(homeId | null)
export function serveBar(bar, hover = () => {}) {
  const wrap = node('div', 'serve-bar');
  wrap.dataset.category = bar.category;
  const served = bar.served || [];
  const off = !!bar.reason;
  if (off) wrap.classList.add('is-off');
  const row = node('div', 'serve-row');
  const segments = node('span', 'serve-segs');
  const cells = barSegments(bar.parts, off ? 0 : served.length);
  for (const cell of cells) {
    const segment = node('span', `serve-seg is-${cell.kind}${cell.filled ? ' is-filled' : ''}`);
    segment.title = COPY.serveSegTips[cell.kind];
    segments.append(segment);
  }
  const live = cells.filter((cell) => cell.kind !== 'removed').length;
  segments.setAttribute('role', 'img');
  segments.setAttribute('aria-label', fill(COPY.serveBarLabel, { served: off ? 0 : served.length, capacity: live }));
  row.append(segments, node('span', 'serve-count', fill(COPY.amenityServed, { served: off ? 0 : served.length, capacity: live })));
  wrap.append(row);
  // Who's served: closed by default, a name lights its home while hovered
  if (!off && served.length > 0) {
    const who = node('details', 'serve-who');
    who.append(node('summary', '', fill(COPY.whoServed, { count: served.length })));
    const list = node('ul', 'serve-names');
    for (const person of served) {
      const item = node('li', '', person.name);
      item.addEventListener('mouseenter', () => hover(person.home));
      item.addEventListener('mouseleave', () => hover(null));
      list.append(item);
    }
    who.append(list);
    wrap.append(who);
  }
  return wrap;
}

// A titled inspector section, like the inspector's own
function section(title) {
  const box = node('section', 'inspector-section amenity-section');
  box.append(node('p', 'inspector-section-title', title));
  return box;
}

// An amenity's Output, Service, Function (and Needs before placing) sections from amenityInfo
// One function or trait row: symbol, name, then its effect (pieces that are not amenities, Run M2)
export function functionRow(item) {
  const row = node('div', 'amenity-fn-row');
  const name = node('p', 'amenity-fn-name');
  if (FUNCTION_SYMBOLS[item.id]) name.append(symbolIcon(FUNCTION_SYMBOLS[item.id], item.name, 'fn-symbol amenity-fn-symbol'));
  name.append(node('span', '', item.name));
  row.append(name, node('p', 'amenity-effect', item.effect));
  return row;
}

// rangeHover(cells or null): shows the range shape in the world while Range is hovered
export function amenityBlock(info, hover = () => {}, rangeHover = null) {
  const block = node('div', 'amenity-block');
  // Output first and prominent; every missing requirement in red, one line each
  const output = section(COPY.amenitySections.output);
  output.classList.add('amenity-output-section');
  if (info.reason) for (const text of info.missingText || []) output.append(node('p', 'amenity-output is-unmet', text));
  else output.append(node('p', 'amenity-output', info.output));
  block.append(output);
  const service = section(COPY.amenitySections.service);
  const head = node('div', 'amenity-service');
  const chip = node('span', 'card-cat', info.categoryName);
  chip.dataset.category = info.category;
  const range = node('span', 'amenity-range', info.range);
  if (rangeHover && info.rangeCells) {
    range.classList.add('has-range');
    range.tabIndex = 0;
    const on = () => rangeHover(info.rangeCells);
    const off = () => rangeHover(null);
    range.addEventListener('mouseenter', on);
    range.addEventListener('focus', on);
    range.addEventListener('mouseleave', off);
    range.addEventListener('blur', off);
  }
  head.append(chip, range);
  service.append(head, serveBar(info.bar, hover));
  block.append(service);
  if (info.fn || info.mod) {
    const fn = section(COPY.amenitySections.fn);
    // The function, then a range modifier with its small symbol
    for (const [item, symbols, className] of [[info.fn, FUNCTION_SYMBOLS, 'fn-symbol amenity-fn-symbol'], [info.mod, MODIFIER_SYMBOLS, 'fn-symbol mod-symbol amenity-fn-symbol']]) {
      if (!item) continue;
      const name = node('p', 'amenity-fn-name');
      if (symbols[item.id]) name.append(symbolIcon(symbols[item.id], item.name, className));
      name.append(node('span', '', item.name));
      fn.append(name, node('p', 'amenity-effect', item.effect));
    }
    block.append(fn);
  }
  if (info.needs) {
    const needs = section(COPY.amenitySections.needs);
    needs.append(node('p', 'amenity-effect', info.needs));
    block.append(needs);
  }
  return block;
}
