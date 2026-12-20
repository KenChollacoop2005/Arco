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

// Rent text for the bar: +1 Brick, +n Bricks
const rentText = (rent) => (rent === 1 ? COPY.amenityRentOne : fill(COPY.amenityRentMany, { count: rent }));

// Serving bar: one segment per place, filled per served resident, rent beside it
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
  row.append(segments, node('span', 'serve-rent', rentText(off ? 0 : bar.rent || 0)));
  wrap.append(row);
  // A missing requirement in red, as before
  if (off) wrap.append(node('p', 'serve-unmet', fill(COPY.serviceUnmet[bar.reason], { count: SERVICE_STAFF })));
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
