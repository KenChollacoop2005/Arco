import { COPY } from './copy.js';
import { barSegments } from '../core/modfunctions.js';
import { SERVICE_STAFF } from '../config.js';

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

// An amenity's Service, Function, Output (and Needs before placing) sections from amenityInfo
export function amenityBlock(info, hover = () => {}) {
  const block = node('div', 'amenity-block');
  const service = section(COPY.amenitySections.service);
  const head = node('div', 'amenity-service');
  const chip = node('span', 'card-cat', info.categoryName);
  chip.dataset.category = info.category;
  head.append(chip, node('span', 'amenity-range', info.range));
  service.append(head, serveBar(info.bar, hover));
  block.append(service);
  if (info.fn) {
    const fn = section(COPY.amenitySections.fn);
    fn.append(node('span', 'card-chip amenity-fn-chip', info.fn.name), node('p', 'amenity-effect', info.fn.effect));
    block.append(fn);
  }
  const output = section(COPY.amenitySections.output);
  // Every missing requirement in red, one line each
  if (info.reason) for (const need of info.missing.length > 0 ? info.missing : [info.reason]) output.append(node('p', 'amenity-output is-unmet', fill(COPY.serviceUnmet[need], { count: SERVICE_STAFF })));
  else output.append(node('p', 'amenity-output', info.output));
  block.append(output);
  if (info.needs) {
    const needs = section(COPY.amenitySections.needs);
    needs.append(node('p', 'amenity-effect', info.needs));
    block.append(needs);
  }
  return block;
}
