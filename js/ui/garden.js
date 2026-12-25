import { CROP_STAGES, RESIDENT_LIKE_CELLS } from '../config.js';
import { COPY } from './copy.js';
import { letterOf } from './keys.js';
import { isPlot, slotLayout as plainSlots, plotTypeOf, plotJoins } from '../core/plots.js';
import { bridgeFitted } from '../core/archbridge.js';
import { cropById, growthOf, timeLeft, stageOf } from '../core/crops.js';
import { confettiPuff, cssColor } from './confetti.js';
import { plotFacts } from '../core/breeding.js';
import { bedWith, bedShape, plotConditions, seedsFor } from '../core/gardenbook.js';
import { createSeedTin } from './seedtin.js';
import { createFieldBook, PLOT_BOX } from './fieldbook.js';
import { pickCounts, withArticles } from './plural.js';

// Garden mode: the seed tin on the left, the Field Journal on the right, the farm between; a seed stays held like a brush
const SLOT_HIT_SHARE = 0.6; // slot picked within this share of its pitch
const REVEAL_LIFT_SHARE = 0.6; // puff sits this share of the crop's height over the slot
const REVEAL_POP_MS = 420; // new seed icon pop, then its puff
const TYPING_TAGS = ['INPUT', 'TEXTAREA', 'SELECT']; // keys go to these instead
const PRESS_TYPES = ['radio', 'checkbox', 'button']; // inputs that never take typed keys
const typing = (target) => TYPING_TAGS.includes(target.tagName) && !(target.tagName === 'INPUT' && PRESS_TYPES.includes(target.type));
const MINUTE_MS = 60000;
const HOUR_MIN = 60;

const fill = (template, values) => withArticles(pickCounts(template, (name) => values[name]).replace(/\{(\w+)\}/g, (match, name) => String(values[name])));
function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// Plain time text: under a minute, minutes, or hours and minutes
export function timeText(ms) {
  const minutes = Math.ceil(ms / MINUTE_MS);
  if (minutes <= 0) return COPY.gardenNow;
  if (minutes < HOUR_MIN) return fill(COPY.gardenMinutes, { count: minutes });
  const rest = minutes % HOUR_MIN;
  return rest ? fill(COPY.gardenHoursMinutes, { hours: Math.floor(minutes / HOUR_MIN), minutes: rest }) : fill(COPY.gardenHours, { hours: minutes / HOUR_MIN });
}
export const cropName = (id) => ((COPY.crops || {})[id] || {}).name || id;

// A crop's small icon: leaf disc with its accent, shaped by its form
export function cropIcon(id, size = 22) {
  const crop = cropById(id);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('aria-hidden', 'true');
  const hex = (value) => `#${value.toString(16).padStart(6, '0')}`;
  const shape = (tag, attrs) => {
    const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value);
    svg.append(element);
  };
  shape('circle', { cx: 12, cy: 12, r: 11, fill: '#f3f1ea', stroke: '#c9c5bb', 'stroke-width': 1 });
  if (!crop) return svg;
  const leaf = hex(crop.leaf);
  const accent = hex(crop.accent);
  const forms = {
    grass: () => { for (const x of [8, 12, 16]) shape('path', { d: `M${x} 19 L${x + 1} 6`, stroke: leaf, 'stroke-width': 2, 'stroke-linecap': 'round' }); shape('ellipse', { cx: 13, cy: 7, rx: 1.6, ry: 3, fill: accent }); },
    stalk: () => { shape('path', { d: 'M12 20 L12 5', stroke: leaf, 'stroke-width': 2.4 }); shape('ellipse', { cx: 15, cy: 12, rx: 2, ry: 4, fill: accent }); },
    bush: () => { shape('circle', { cx: 12, cy: 13, r: 6, fill: leaf }); for (const [x, y] of [[9, 11], [15, 12], [12, 16]]) shape('circle', { cx: x, cy: y, r: 1.6, fill: accent }); },
    vine: () => { shape('path', { d: 'M12 20 C 6 15, 18 11, 12 5', stroke: leaf, 'stroke-width': 2, fill: 'none' }); shape('circle', { cx: 9, cy: 16, r: 2.6, fill: accent }); },
    leafy: () => { for (const angle of [0, 72, 144, 216, 288]) shape('ellipse', { cx: 12, cy: 8, rx: 2.4, ry: 4.4, fill: angle % 144 ? leaf : accent, transform: `rotate(${angle} 12 12)` }); },
    root: () => { shape('path', { d: 'M9 6 L11 12 M15 6 L13 12', stroke: leaf, 'stroke-width': 2 }); shape('path', { d: 'M8 12 L16 12 L12 21 Z', fill: accent }); },
    reed: () => { for (const x of [9, 12, 15]) { shape('path', { d: `M${x} 20 L${x} 8`, stroke: leaf, 'stroke-width': 1.6 }); shape('circle', { cx: x, cy: 7, r: 1.5, fill: accent }); } },
    flower: () => { shape('path', { d: 'M12 20 L12 10', stroke: leaf, 'stroke-width': 1.8 }); shape('circle', { cx: 12, cy: 9, r: 4.4, fill: accent }); shape('circle', { cx: 12, cy: 9, r: 1.5, fill: leaf }); },
    caps: () => { shape('path', { d: 'M10 20 L10 13 M15 20 L15 14', stroke: leaf, 'stroke-width': 2 }); shape('path', { d: 'M5 13 Q10 5 15 13 Z', fill: accent }); shape('path', { d: 'M12 14 Q15.5 8 19 14 Z', fill: accent }); },
    tree: () => { shape('path', { d: 'M12 20 L12 13', stroke: '#6a4a32', 'stroke-width': 2.2 }); shape('circle', { cx: 12, cy: 10, r: 6, fill: leaf }); for (const [x, y] of [[9, 9], [15, 11], [12, 7]]) shape('circle', { cx: x, cy: y, r: 1.3, fill: accent }); },
    pad: () => { shape('ellipse', { cx: 12, cy: 15, rx: 8, ry: 3.5, fill: leaf }); shape('circle', { cx: 12, cy: 11, r: 3, fill: accent }); },
  };
  (forms[crop.form] || forms.bush)();
  return svg;
}

// hooks: canvas, rig, moduleView, picker, plants, button, states, farm(), changed(), claim(), likedBy(), select(id), busy(), dim(on, box, restore, reach), drawers [elements], reducedMotion()
export function setupGarden(app, hooks) {
  let focus = null;
  let seed = null;
  let hovered = null;
  let shownSeeds = '';

  const active = () => app.tool === 'garden';
  const modules = () => (app.structure ? app.structure.modules : []);
  const plotList = () => modules().filter((instance) => isPlot(instance) && instance.pid !== undefined).sort((first, second) => first.z - second.z || first.y - second.y || first.x - second.x);
  const focused = () => modules().find((instance) => instance.id === focus) || null;
  const farm = () => hooks.farm();
  const reducedMotion = hooks.reducedMotion || (() => false);
  // Slots where they are drawn: a bridge planter's sit in its two beds
  // bm: a joined full hydroponic draws as a tank, not PVC tables
  const slotLayout = (plot) => plainSlots({ ...bridgeFitted(modules(), plot), bm: plotJoins(modules()).get(plot.id) || 0 });
  // The focused plot and every plot joined to it
  const bed = () => (focused() ? bedWith(modules(), focused()) : []);
  const inBed = (id) => bed().some((instance) => instance.id === id);
  // Seeds to list: only those that grow in the focused plot (Run M8)
  const plantable = () => seedsFor(farm().known(), focused() ? plotTypeOf(focused()) : null);

  const tin = createSeedTin({
    known: plantable,
    conditions: () => farm().conditions(),
    held: () => seed,
    pick: (id) => hold(seed === id ? null : id),
    drop: dropSeed,
    reducedMotion,
  });
  const book = createFieldBook({
    crops: () => farm().crops(),
    known: plantable,
    found: () => farm().known(),
    conditions: () => farm().conditions(),
    plot: plotView,
    likedBy: (id) => (hooks.likedBy ? hooks.likedBy(id) : []),
    pickSlot: (id, index) => slotPressed(modules().find((instance) => instance.id === id), index),
    clearSlot: (id, index) => clearAt(modules().find((instance) => instance.id === id), index),
    reducedMotion,
  });
  document.body.append(tin.element, book.element);

  // Slot under the pointer on the focused bed: {plot, index, slot} or null
  function slotAt(event) {
    const ray = hooks.picker.rayAt(event);
    if (!ray) return null;
    const [ox, oy, oz] = ray.origin;
    const [dx, dy, dz] = ray.direction;
    if (Math.abs(dz) < 1e-6) return null;
    let best = null;
    for (const plot of bed()) {
      const slots = slotLayout(plot);
      if (slots.length === 0) continue;
      const reach = (slots[0].z - oz) / dz;
      const [x, y] = [ox + dx * reach, oy + dy * reach];
      for (const slot of slots) {
        const distance = Math.hypot(slot.x - x, slot.y - y);
        if (distance < slot.pitch * SLOT_HIT_SHARE && (!best || distance < best.distance)) best = { plot, index: slot.index, slot, distance };
      }
    }
    return best;
  }

  // The one thing drawn in the world: a soft ring on the slot under the pointer
  function showRing() {
    hooks.plants.setSlots(active() && hovered ? [hovered.slot] : null);
  }

  // The bed's box on screen and how far its light pool reaches
  function bedBox() {
    let box = null;
    for (const plot of bed()) {
      const one = hooks.moduleView.boxOf(plot.id);
      if (one) box = box ? box.union(one.clone()) : one.clone();
    }
    return box;
  }

  function paintStates() {
    for (const instance of modules()) hooks.moduleView.setState(instance.id, inBed(instance.id) ? hooks.states.focus : isPlot(instance) ? hooks.states.plot : hooks.states.rest);
  }

  function setFocus(id, turn = false) {
    focus = id;
    hovered = null;
    tin.note('');
    hooks.select(id);
    paintStates();
    const box = bedBox();
    if (box) hooks.rig.frame(box);
    hooks.dim(true, box, null, box ? Math.hypot(box.max.x - box.min.x, box.max.y - box.min.y) / 2 : 0);
    showRing();
    renderTin();
    if (turn && book.section() === 'plot') book.turnTo('plot', undefined, true);
    else book.turnTo('plot');
  }

  function showDrawers(on) {
    for (const drawer of hooks.drawers || []) drawer.classList.toggle('is-garden-away', on);
    for (const drawer of [tin.element, book.element]) drawer.classList.toggle('is-shown', on);
  }

  function enter(id = null) {
    const list = plotList();
    if (app.mode !== 'arcology' || list.length === 0 || hooks.busy()) return false;
    app.tool = 'garden';
    document.body.classList.add('is-garden');
    showDrawers(true);
    renderTin(true);
    setFocus(list.some((instance) => instance.id === id) ? id : list[0].id);
    hooks.button.setAttribute('aria-pressed', 'true');
    return true;
  }

  function leave() {
    if (!active()) return;
    app.tool = null;
    document.body.classList.remove('is-garden');
    showDrawers(false);
    hovered = null;
    hooks.plants.setSlots(null);
    hold(null);
    // The spotlight fades out first, then every piece is drawn as usual
    const was = focus;
    hooks.dim(false, null, () => {
      for (const instance of modules()) hooks.moduleView.setState(instance.id, instance.id === was && app.selection.includes(was) ? hooks.states.selected : hooks.states.normal);
    });
    hooks.rig.home(false);
    hooks.button.setAttribute('aria-pressed', 'false');
    focus = null;
  }

  // Next or previous plot in a steady order; the journal turns its page
  function step(by) {
    const list = plotList();
    if (list.length === 0) return;
    const at = Math.max(0, list.findIndex((instance) => instance.id === focus));
    setFocus(list[(at + by + list.length) % list.length].id, true);
  }

  // The seed in hand: its packet stands up and its bookmark pops up
  function hold(id) {
    seed = id || null;
    tin.setHeld(seed);
    book.setBookmark(seed);
  }

  // Held seed into a slot; the tin says why when it cannot
  function plantInto(plot, index, id = seed) {
    if (!plot || !id) return false;
    const reason = farm().plant(plot, index, id);
    if (reason) {
      tin.note(COPY.gardenRefused[reason] || '');
      return false;
    }
    tin.note('');
    hooks.changed();
    return true;
  }

  function clearAt(plot, index) {
    if (plot && index >= 0 && farm().clear(plot, index)) hooks.changed();
  }

  // A grown "?" is recorded; the new crop gets its moment
  function claimAt(plot, index) {
    const slot = farm().slotAt(plot.pid, index);
    const known = farm().known().includes(slot.c);
    Promise.resolve(hooks.claim(plot, index)).then((data) => {
      if (data && data.found && !known) revealed(plot, index, data.crop);
    }, () => {});
  }
  const grownSeedling = (plot, slot) => slot && slot.q === 1 && growthOf(slot, farm().now(), farm().gardenOf(plot).pa) >= 1;

  // A slot pressed in the book: record a grown "?", pick up what grows there, or plant the held seed
  function slotPressed(plot, index) {
    if (!active() || !plot) return;
    const slot = farm().slotAt(plot.pid, index);
    if (grownSeedling(plot, slot)) claimAt(plot, index);
    else if (slot && slot.q !== 1) hold(slot.c);
    else if (!slot) plantInto(plot, index);
  }

  // A click while tending: another bed takes focus; on this bed a slot plants or records
  function click(id, event) {
    if (!active()) return false;
    const instance = modules().find((entry) => entry.id === id);
    if (!instance || !isPlot(instance)) return true;
    if (!inBed(id)) {
      setFocus(id, true);
      return true;
    }
    if (id !== focus) {
      focus = id;
      hooks.select(id);
    }
    const hit = slotAt(event);
    if (!hit) return true;
    const slot = farm().slotAt(hit.plot.pid, hit.index);
    if (grownSeedling(hit.plot, slot)) claimAt(hit.plot, hit.index);
    else if (!slot) plantInto(hit.plot, hit.index);
    return true;
  }

  // A packet dropped on a slot, in the world or in the book, plants there
  function dropSeed(id, event) {
    const target = document.elementFromPoint ? document.elementFromPoint(event.clientX, event.clientY) : event.target;
    const bookSlot = target && target.closest ? target.closest('.fb-slot') : null;
    if (bookSlot) {
      const plot = modules().find((instance) => instance.id === Number(bookSlot.dataset.module ?? bookSlot.getAttribute('data-module')));
      plantInto(plot, Number(bookSlot.getAttribute('data-index')), id);
      return;
    }
    if (target !== hooks.canvas) return;
    const instance = modules().find((entry) => entry.id === hooks.picker.idAt(event));
    if (!instance || !isPlot(instance)) return;
    if (!inBed(instance.id)) setFocus(instance.id, true);
    const hit = slotAt(event);
    if (hit && !farm().slotAt(hit.plot.pid, hit.index)) plantInto(hit.plot, hit.index, id);
  }

  // Screen point of a world point on the stage
  function screenOf(point) {
    const stage = hooks.canvas.getBoundingClientRect();
    const ndc = point.project(hooks.rig.camera);
    return [stage.left + ((ndc.x + 1) / 2) * stage.width, stage.top + ((1 - ndc.y) / 2) * stage.height];
  }

  // A new crop: a puff on the plant, its packet pops into the tin, its page draws itself
  function revealed(instance, index, cropId) {
    const crop = cropById(cropId);
    const box = hooks.moduleView.boxOf(instance.id);
    const slot = slotLayout(instance)[index];
    if (!crop) return;
    const colors = [cssColor(crop.leaf), cssColor(crop.accent)];
    if (box && slot) confettiPuff(...screenOf(box.min.clone().set(slot.x, slot.y, slot.z + crop.height * REVEAL_LIFT_SHARE)), colors);
    if (!active()) return;
    renderTin(true);
    const shown = tin.reveal(cropId);
    if (shown) {
      shown.classList.add('seed-new');
      setTimeout(() => {
        const rect = shown.getBoundingClientRect();
        confettiPuff(rect.left + rect.width / 2, rect.top + rect.height / 3, colors);
      }, REVEAL_POP_MS);
    }
    book.reveal(cropId);
  }

  // Right click takes out the plant under the pointer
  function rightClick(event) {
    if (!active()) return false;
    const hit = slotAt(event);
    if (hit) clearAt(hit.plot, hit.index);
    return true;
  }

  // Hover: the ring follows the slot under the pointer
  function hover(event) {
    if (!active()) return;
    const hit = slotAt(event);
    const key = hit ? `${hit.plot.id}.${hit.index}` : '';
    if (key === (hovered ? `${hovered.plot.id}.${hovered.index}` : '')) return;
    hovered = hit;
    showRing();
  }

  // The tin redraws only when the seeds or conditions it lists change
  function renderTin(force = false) {
    const key = `${plantable().join(',')}|${farm().conditions().join(',')}`;
    if (!force && key === shownSeeds) return;
    shownSeeds = key;
    tin.render();
    tin.setHeld(seed);
  }

  // What the book's This plot page shows for the focused bed
  function plotView() {
    const plot = focused();
    if (!plot) return null;
    const members = bed();
    const time = farm().now();
    const slots = new Map();
    const totals = { crops: new Map(), empty: 0, seedlings: 0, paused: false };
    for (const member of members) {
      const garden = farm().gardenOf(member);
      if (garden.pa !== null) totals.paused = true;
      garden.plot.forEach((slot, index) => {
        if (!slot) {
          totals.empty += 1;
          slots.set(`${member.id}.${index}`, {});
          return;
        }
        const share = growthOf(slot, time, garden.pa);
        const name = slot.q === 1 ? COPY.gardenUnknown : cropName(slot.c);
        const text = share >= 1 ? COPY.gardenSlotReady : timeText(timeLeft(slot, time, garden.pa));
        if (slot.q === 1) totals.seedlings += 1;
        else totals.crops.set(slot.c, (totals.crops.get(slot.c) || 0) + 1);
        slots.set(`${member.id}.${index}`, { crop: slot.c, seedling: slot.q === 1, ready: share >= 1, text, title: `${name}, ${share >= 1 ? (slot.q === 1 ? COPY.gardenSeedlingReady : COPY.plotGrown) : fill(COPY.gardenLeft, { time: text })}` });
      });
    }
    const fact = plotFacts(modules()).find((entry) => entry.pid === plot.pid);
    const type = COPY.plotTypeNames[plotTypeOf(plot)] || COPY.gardenTitle;
    return {
      title: members.length > 1 ? fill(COPY.gardenJoinedTitle, { type, count: members.length }) : type,
      line: plotLine({ crops: [...totals.crops].map(([crop, count]) => ({ crop, count })), empty: totals.empty, seedlings: totals.seedlings, paused: totals.paused }),
      shape: bedShape(members, ...PLOT_BOX, slotLayout),
      focus: members.length > 1 ? plot.id : null,
      slots,
      conditions: fact ? plotConditions(fact) : [],
      paused: totals.paused,
    };
  }

  // One line for a plot: what grows, empty slots, seedlings, a pause
  function plotLine(summary) {
    const parts = summary.crops.map((entry) => `${cropName(entry.crop)} x${entry.count}`);
    if (summary.seedlings > 0) parts.push(fill(COPY.plotSeedlings, { count: summary.seedlings }));
    if (summary.empty > 0) parts.push(fill(COPY.plotEmpty, { count: summary.empty }));
    return `${parts.join(', ')}${summary.paused ? `. ${COPY.plotPaused}` : ''}`;
  }

  window.addEventListener('keydown', (event) => {
    if (typing(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key && event.key.length === 1 ? letterOf(event) : event.key || '';
    // Enter and Space on a packet, ribbon or slot press that control, not the plot
    const inDrawer = event.target && event.target.closest && event.target.closest('.garden-drawer');
    if (inDrawer && (key === 'Enter' || key === ' ')) return;
    if (!active()) {
      if (key.toLowerCase() === 'g' && app.mode === 'arcology' && !app.tool && enter(app.selection.length === 1 ? app.selection[0] : null)) event.preventDefault();
      return;
    }
    // Esc puts the seed down first, then leaves
    if (key === 'Escape' && seed) hold(null);
    else if (key === 'Escape' || key.toLowerCase() === 'g') leave();
    else if (key === 'ArrowRight' || key === 'ArrowDown' || (key === 'Tab' && !event.shiftKey)) step(1);
    else if (key === 'ArrowLeft' || key === 'ArrowUp' || (key === 'Tab' && event.shiftKey)) step(-1);
    else if ((key === 'Enter' || key === ' ') && seed && focused()) {
      for (const plot of [focused(), ...bed().filter((instance) => instance.id !== focus)]) {
        const index = farm().gardenOf(plot).plot.findIndex((slot) => !slot);
        if (index >= 0) {
          plantInto(plot, index);
          break;
        }
      }
    } else if (key === '[' || key === ']') {
      const known = farm().known();
      const at = known.indexOf(seed);
      hold(known[(at + (key === ']' ? 1 : -1) + known.length) % known.length]);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }, true);

  hooks.canvas.addEventListener('pointermove', hover);
  hooks.canvas.addEventListener('pointerleave', () => {
    hovered = null;
    showRing();
  });

  return {
    active,
    enter,
    leave,
    click,
    rightClick,
    focus: () => focus,
    seed: () => seed,
    hold,
    tin,
    book,
    // Plants grew or the plan changed: the tin and book follow
    refresh() {
      if (!active()) return;
      if (!focused()) {
        leave();
        return;
      }
      paintStates();
      renderTin();
      book.render();
    },
    plotLine,
    // Inspector section for a selected plot: what grows, how long, and Tend
    block(instance) {
      if (app.mode !== 'arcology' || !isPlot(instance) || instance.pid === undefined) return null;
      const summary = farm().summary(instance);
      const section = node('div', 'plot-block');
      section.append(node('p', 'drawer-label', COPY.plotTitle));
      const list = node('ul', 'plot-crops');
      for (const entry of summary.crops) {
        const line = node('li', '');
        const state = entry.stage === 'grown' ? COPY.plotGrown : `${COPY.plotStages[entry.stage]}, ${fill(COPY.gardenLeft, { time: timeText(entry.left) })}`;
        line.append(cropIcon(entry.crop, 18), node('span', '', `${cropName(entry.crop)} x${entry.count}`), node('span', 'plot-crop-state', state));
        list.append(line);
      }
      const fans = [...new Set(summary.crops.flatMap((entry) => (hooks.likedBy ? hooks.likedBy(entry.crop) : [])))];
      if (summary.seedlings > 0) list.append(node('li', '', fill(summary.seedlingsGrown > 0 ? COPY.plotSeedlingsReady : COPY.plotSeedlings, { count: summary.seedlings })));
      if (summary.empty > 0) list.append(node('li', 'plot-empty', fill(COPY.plotEmpty, { count: summary.empty })));
      section.append(list);
      if (fans.length > 0) section.append(node('p', 'hint', fill(COPY.plotLikedBy, { names: fans.join(', '), cells: RESIDENT_LIKE_CELLS })));
      if (summary.paused) section.append(node('p', 'hint', COPY.plotPausedNote));
      const tend = node('button', 'plain', COPY.plotTend);
      tend.type = 'button';
      tend.title = COPY.gardenKeyTitle;
      tend.addEventListener('click', () => enter(instance.id));
      section.append(tend);
      return section;
    },
    stageText: (share) => COPY.plotStages[stageOf(share)],
    stages: CROP_STAGES,
  };
}
