import { POINTS, POWER_SUPPLY, POWER_RELAYS, NOISY_FAMILIES } from '../config.js';
import { FAMILIES, PUMP_FAMILIES, HOUSING_FAMILIES } from '../core/catalog.js';
import { portSkin } from '../core/portview.js';
import { COPY } from '../ui/copy.js';

const TIP_OFFSET_PX = 18; // card sits this far from the pointer
const MAX_EXTRAS = 1; // one extra fact at most, so a card stays at two sentences
const OUTLINE_PAD_PX = 6; // a UI outline reaches this far past its element
const SVG_NS = 'http://www.w3.org/2000/svg';
const TUTORIAL_PARTS = '.tut-chrome button, .tut-title, .tut-timeline, .tut-comfy'; // tutorial controls Identify names
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (match, key) => (values[key] !== undefined ? values[key] : match));
const NUMBERS = {
  siteMove: Math.abs(POINTS.siteMove),
  demolition: `${Math.abs(POINTS.demolition)} points`,
  unused: POINTS.unusedPiece,
  needMet: `+${POINTS.needMet}`,
  needMissed: POINTS.needMissed,
  wantMet: `+${POINTS.wantMet}`,
  wantMissed: POINTS.wantMissed,
  hate: POINTS.hateTriggered,
  dreamMet: `+${POINTS.dreamMet}`,
}; // point values the lines quote

// One line about a piece, from what it does in the rules
export function pieceLine(instance, ident, { site = false, anchor = false } = {}) {
  const family = FAMILIES[instance.family];
  const id = instance.family;
  let line;
  if (HOUSING_FAMILIES.includes(id)) line = ident.home;
  else if (POWER_RELAYS[id]) line = ident.relay;
  else if (id === 'turbine') line = ident.turbine;
  else if (POWER_SUPPLY[id]) line = ident.powerSource;
  else if (id === 'well') line = ident.well;
  else if (PUMP_FAMILIES.includes(id)) line = ident.pump;
  else if (id === 'raincatcher') line = ident.rain;
  else if (family.amenity) line = ident.amenity;
  else if (id === 'garden') line = ident.garden;
  else if (id === 'podium') line = ident.podium;
  else line = fill(ident.plain, { group: family.group.toLowerCase() });
  const water = id === 'well' || id === 'raincatcher' || PUMP_FAMILIES.includes(id); // pieces whose line is about head
  const extra = [water ? ident.head : '', NOISY_FAMILIES.includes(id) ? ident.noisy : '', anchor ? ident.anchor : site ? fill(ident.site, NUMBERS) : ''].filter(Boolean);
  return [line, ...extra.slice(0, MAX_EXTRAS)].join(' ');
}

// What is under the pointer: {name, line, outline} or null; outline names what to ring
// hooks: idAt, instanceOf(id), isSite(id), isAnchor(id), portAt, lineAt, onPlinth(event), copy
export function identifyAt(event, hooks) {
  const ident = hooks.copy.ident;
  const target = event.target instanceof Element ? event.target : null;
  if (target && target.closest('canvas')) {
    const port = hooks.portAt(event);
    if (port) {
      const skin = portSkin(port, hooks.instanceOf(port.module));
      const entry = COPY.tutorialPorts[skin];
      if (entry) return { name: entry.name, line: entry.line, outline: { port } };
    }
    const line = hooks.lineAt(event);
    if (line) return { name: ident.names[line.type] || ident.names.line, line: ident[line.type] || ident.line, outline: null };
    const id = hooks.idAt(event);
    const instance = id === null || id === undefined ? null : hooks.instanceOf(id);
    if (instance) return { name: FAMILIES[instance.family].label, line: pieceLine(instance, ident, { site: hooks.isSite(id), anchor: hooks.isAnchor(id) }), outline: { module: id } };
    if (hooks.onPlinth && hooks.onPlinth(event)) return { name: ident.names.plinth, line: ident.plinth, outline: { plinth: true } };
    return null;
  }
  if (!target) return null;
  const found = identifyUi(target, ident);
  if (!found) return null;
  return { ...found, outline: { element: found.element } };
}

// A UI part under the pointer and the element to ring
function identifyUi(target, ident) {
  const part = target.closest(TUTORIAL_PARTS);
  if (part) for (const [selector, [name, line]] of Object.entries(ident.tutorial)) if (part.matches(selector)) return { name, line, element: part };
  const trait = target.closest('[data-need], [data-kind]');
  if (trait) {
    const kind = trait.dataset.need ? 'need' : trait.dataset.kind;
    if (ident[kind]) return { name: trait.textContent.trim() || kind, line: fill(ident[kind], NUMBERS), element: trait };
  }
  const card = target.closest('#residentCards > [data-id]');
  if (card) return { name: (card.querySelector('strong, .card-name') || card).textContent.trim(), line: ident.resident, element: card };
  const trayCard = target.closest('#buildPalette > .card');
  if (trayCard) return { name: (trayCard.querySelector('.card-name') || trayCard).textContent.trim(), line: fill(ident.trayCard, NUMBERS), element: trayCard };
  for (const [selector, [name, line]] of Object.entries(ident.panels)) {
    const panel = target.closest(selector);
    if (panel) return { name, line, element: panel };
  }
  // Tags and small marks carry their own tooltip
  const tipped = target.closest('[title]');
  if (tipped && tipped.title) return { name: tipped.textContent.trim().slice(0, 40) || tipped.title, line: tipped.title, element: tipped };
  return null;
}

// Identify mode: a banner, a light blue ring round what is under the pointer and a card naming it
// hooks: identifyAt hooks, shapeOf(outline) gives {shape, rect, points or circle} on screen, changed(on)
export function createIdentify(hooks) {
  const banner = document.createElement('div');
  banner.className = 'tut-banner';
  banner.textContent = hooks.copy.identBanner;
  banner.hidden = true;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.classList.add('tut-ident-ring');
  const ring = document.createElementNS(SVG_NS, 'path');
  svg.append(ring);
  const card = document.createElement('div');
  card.className = 'tut-ident';
  card.hidden = true;
  const name = document.createElement('strong');
  const line = document.createElement('span');
  card.append(name, line);
  document.body.append(banner, svg, card);
  let on = false;

  function outline(found) {
    const place = found && found.outline ? (found.outline.element ? elementShape(found.outline.element) : hooks.shapeOf && hooks.shapeOf(found.outline)) : null;
    ring.setAttribute('d', place ? shapePath(place) : '');
  }

  function move(event) {
    const found = identifyAt(event, hooks);
    card.hidden = !found;
    outline(found);
    if (!found) return;
    if (hooks.found) hooks.found(found);
    name.textContent = found.name;
    line.textContent = found.line;
    const width = card.offsetWidth;
    const height = card.offsetHeight;
    const x = event.clientX + TIP_OFFSET_PX + width > window.innerWidth ? event.clientX - TIP_OFFSET_PX - width : event.clientX + TIP_OFFSET_PX;
    const y = event.clientY + TIP_OFFSET_PX + height > window.innerHeight ? event.clientY - TIP_OFFSET_PX - height : event.clientY + TIP_OFFSET_PX;
    card.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }
  const leave = () => {
    card.hidden = true;
    ring.setAttribute('d', '');
  };

  return {
    active: () => on,
    set(next) {
      if (next === on) return;
      on = next;
      document.body.classList.toggle('tut-identify', on);
      banner.hidden = !on;
      if (on) {
        document.addEventListener('pointermove', move, true);
        document.addEventListener('pointerleave', leave);
      } else {
        document.removeEventListener('pointermove', move, true);
        document.removeEventListener('pointerleave', leave);
        leave();
      }
      if (hooks.changed) hooks.changed(on);
    },
    toggle() {
      this.set(!on);
    },
    remove() {
      this.set(false);
      banner.remove();
      svg.remove();
      card.remove();
    },
  };
}

// Screen shape of an element, padded
function elementShape(element) {
  const rect = element.getBoundingClientRect();
  if (!rect.width && !rect.height) return null;
  return { shape: 'rect', rect: { left: rect.left - OUTLINE_PAD_PX, top: rect.top - OUTLINE_PAD_PX, right: rect.right + OUTLINE_PAD_PX, bottom: rect.bottom + OUTLINE_PAD_PX } };
}

// SVG path of a screen shape: a ring, a hull or a rounded box
function shapePath(place) {
  if (place.shape === 'circle') {
    const { x, y, r } = place.circle;
    return `M${x - r},${y} A${r},${r} 0 1 0 ${x + r},${y} A${r},${r} 0 1 0 ${x - r},${y} Z`;
  }
  if (place.shape === 'poly') return `M${place.points.map((point) => `${point.x},${point.y}`).join(' L')} Z`;
  const { left, top, right, bottom } = place.rect;
  const r = Math.min(8, (right - left) / 2, (bottom - top) / 2);
  return `M${left + r},${top} H${right - r} A${r},${r} 0 0 1 ${right},${top + r} V${bottom - r} A${r},${r} 0 0 1 ${right - r},${bottom} H${left + r} A${r},${r} 0 0 1 ${left},${bottom - r} V${top + r} A${r},${r} 0 0 1 ${left + r},${top} Z`;
}
