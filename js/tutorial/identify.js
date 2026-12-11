import { POINTS, POWER_SUPPLY, POWER_RELAYS, NOISY_FAMILIES } from '../config.js';
import { FAMILIES, PUMP_FAMILIES, HOUSING_FAMILIES } from '../core/catalog.js';
import { portSkin } from '../core/portview.js';
import { COPY } from '../ui/copy.js';

const TIP_OFFSET_PX = 16; // card sits this far from the pointer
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
  const extra = [NOISY_FAMILIES.includes(id) ? ident.noisy : '', anchor ? ident.anchor : site ? fill(ident.site, NUMBERS) : ''].filter(Boolean);
  return [line, ...extra].join(' ');
}

// What is under the pointer: {name, line} or null
// hooks: idAt, instanceOf(id), isSite(id), isAnchor(id), portAt, lineAt, copy
export function identifyAt(event, hooks) {
  const ident = hooks.copy.ident;
  const target = event.target instanceof Element ? event.target : null;
  if (target && target.closest('canvas')) {
    const port = hooks.portAt(event);
    if (port) {
      const skin = portSkin(port, hooks.instanceOf(port.module));
      const entry = COPY.tutorialPorts[skin];
      if (entry) return { name: entry.name, line: entry.line };
    }
    const line = hooks.lineAt(event);
    if (line) return { name: ident.names[line.type] || ident.names.line, line: ident[line.type] || ident.line };
    const id = hooks.idAt(event);
    const instance = id === null || id === undefined ? null : hooks.instanceOf(id);
    if (instance) return { name: FAMILIES[instance.family].label, line: pieceLine(instance, ident, { site: hooks.isSite(id), anchor: hooks.isAnchor(id) }) };
    return null;
  }
  if (!target) return null;
  const trait = target.closest('[data-need], [data-kind]');
  if (trait) {
    const kind = trait.dataset.need ? 'need' : trait.dataset.kind;
    if (ident[kind]) return { name: trait.textContent.trim() || kind, line: fill(ident[kind], NUMBERS) };
  }
  const card = target.closest('#residentCards > [data-id]');
  if (card) return { name: (card.querySelector('strong, .card-name') || card).textContent.trim(), line: ident.resident };
  const trayCard = target.closest('#buildPalette > .card');
  if (trayCard) return { name: (trayCard.querySelector('.card-name') || trayCard).textContent.trim(), line: fill(ident.trayCard, NUMBERS) };
  for (const [selector, [name, line]] of Object.entries(ident.panels)) if (target.closest(selector)) return { name, line };
  // Tags and small marks carry their own tooltip
  const tipped = target.closest('[title]');
  if (tipped && tipped.title) return { name: tipped.textContent.trim().slice(0, 40) || tipped.title, line: tipped.title };
  return null;
}

// Identify mode: a card follows the pointer naming what is under it
export function createIdentify(hooks) {
  const card = document.createElement('div');
  card.className = 'tut-ident';
  card.hidden = true;
  const name = document.createElement('strong');
  const line = document.createElement('span');
  card.append(name, line);
  document.body.append(card);
  let on = false;

  function move(event) {
    const found = identifyAt(event, hooks);
    card.hidden = !found;
    if (!found) return;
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
  };

  return {
    active: () => on,
    set(next) {
      if (next === on) return;
      on = next;
      document.body.classList.toggle('tut-identify', on);
      if (on) {
        document.addEventListener('pointermove', move, true);
        document.addEventListener('pointerleave', leave);
      } else {
        document.removeEventListener('pointermove', move, true);
        document.removeEventListener('pointerleave', leave);
        card.hidden = true;
      }
      if (hooks.changed) hooks.changed(on);
    },
    toggle() {
      this.set(!on);
    },
    remove() {
      this.set(false);
      card.remove();
    },
  };
}
