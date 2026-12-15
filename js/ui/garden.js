import { CROP_STAGES, RESIDENT_LIKE_CELLS } from '../config.js';
import { COPY } from './copy.js';
import { letterOf } from './keys.js';
import { isPlot, slotLayout as plainSlots, plotTypeOf, isWetType } from '../core/plots.js';
import { bridgeFitted } from '../core/archbridge.js';
import { cropById, growthOf, timeLeft, stageOf } from '../core/crops.js';
import { confettiPuff, cssColor } from './confetti.js';

// Garden mode: plots are the only clickable things, the camera glides between them, a seed stays held like a brush
const STRIP_GAP_PX = 36; // seed strip sits this far under the plot on screen
const STRIP_EDGE_PX = 12; // seed strip keeps this far from the stage edges
const TIP_OFFSET_PX = 14; // hover tip offset from the pointer
const SLOT_HIT_SHARE = 0.6; // slot picked within this share of its pitch
const TIERS = [1, 2, 3, 4, 5]; // tier filter buttons past All
const REVEAL_LIFT_SHARE = 0.6; // puff sits this share of the crop's height over the slot
const REVEAL_POP_MS = 420; // new seed icon pop, then its puff
const TYPING_TAGS = ['INPUT', 'TEXTAREA', 'SELECT']; // keys go to these instead
const PRESS_TYPES = ['radio', 'checkbox', 'button']; // inputs that never take typed keys
const typing = (target) => TYPING_TAGS.includes(target.tagName) && !(target.tagName === 'INPUT' && PRESS_TYPES.includes(target.type));
const MINUTE_MS = 60000;
const HOUR_MIN = 60;

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));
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

// hooks: canvas, rig, moduleView, picker, plants, farm(), changed(), select(id), dim(on), stage
export function setupGarden(app, hooks) {
  let focus = null;
  let seed = null;
  let picked = -1;
  let tier = 0;
  let search = '';
  let dragging = null;
  let fresh = null;
  const strip = node('div', 'seed-strip');
  strip.id = 'seedStrip';
  strip.hidden = true;
  strip.setAttribute('role', 'dialog');
  strip.setAttribute('aria-label', COPY.gardenTitle);
  const tip = node('div', 'plant-tip');
  tip.hidden = true;
  const noteLine = node('p', 'seed-note');
  noteLine.setAttribute('role', 'status');
  const note = (text) => {
    noteLine.textContent = text;
  };
  const chip = node('div', 'seed-drag');
  chip.hidden = true;
  document.body.append(strip, tip, chip);

  const active = () => app.tool === 'garden';
  const modules = () => (app.structure ? app.structure.modules : []);
  const plots = () => modules().filter((instance) => isPlot(instance) && instance.pid !== undefined).sort((first, second) => first.z - second.z || first.y - second.y || first.x - second.x);
  const focused = () => modules().find((instance) => instance.id === focus) || null;
  const farm = () => hooks.farm();
  // Slots where they are drawn: a bridge planter's sit in its two beds
  const slotLayout = (plot) => plainSlots(bridgeFitted(modules(), plot));

  // Slot under the pointer on the focused plot, or -1
  function slotAt(event) {
    const plot = focused();
    if (!plot) return -1;
    const slots = slotLayout(plot);
    if (slots.length === 0) return -1;
    const ray = hooks.picker.rayAt(event);
    const [ox, oy, oz] = ray.origin;
    const [dx, dy, dz] = ray.direction;
    if (Math.abs(dz) < 1e-6) return -1;
    const reach = (slots[0].z - oz) / dz;
    const [x, y] = [ox + dx * reach, oy + dy * reach];
    let best = -1;
    let gap = slots[0].pitch * SLOT_HIT_SHARE;
    for (const slot of slots) {
      const distance = Math.hypot(slot.x - x, slot.y - y);
      if (distance < gap) {
        gap = distance;
        best = slot.index;
      }
    }
    return best;
  }

  function showSlots() {
    const plot = focused();
    hooks.plants.setSlots(plot ? slotLayout(plot) : null, picked);
  }

  // Strip under the plot on screen; above or beside it when below would cover it; kept on the stage
  function placeStrip() {
    const plot = focused();
    if (!plot || strip.hidden) return;
    const box = hooks.moduleView.boxOf(plot.id);
    if (!box) return;
    const stage = hooks.canvas.getBoundingClientRect();
    // Screen box of the plot from its eight corners
    const shot = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (let corner = 0; corner < 8; corner++) {
      const point = box.min.clone().set(corner & 1 ? box.max.x : box.min.x, corner & 2 ? box.max.y : box.min.y, corner & 4 ? box.max.z : box.min.z).project(hooks.rig.camera);
      const x = stage.left + ((point.x + 1) / 2) * stage.width;
      const y = stage.top + ((1 - point.y) / 2) * stage.height;
      Object.assign(shot, { left: Math.min(shot.left, x), right: Math.max(shot.right, x), top: Math.min(shot.top, y), bottom: Math.max(shot.bottom, y) });
    }
    const width = strip.offsetWidth;
    const height = strip.offsetHeight;
    const across = (x) => Math.min(stage.right - width - STRIP_EDGE_PX, Math.max(stage.left + STRIP_EDGE_PX, x));
    const down = (y) => Math.min(stage.bottom - height - STRIP_EDGE_PX, Math.max(stage.top + STRIP_EDGE_PX, y));
    const middle = (shot.left + shot.right) / 2;
    let spot = null;
    if (shot.bottom + STRIP_GAP_PX + height <= stage.bottom - STRIP_EDGE_PX) spot = [across(middle - width / 2), shot.bottom + STRIP_GAP_PX];
    else if (shot.top - STRIP_GAP_PX - height >= stage.top + STRIP_EDGE_PX) spot = [across(middle - width / 2), shot.top - STRIP_GAP_PX - height];
    else {
      const roomRight = stage.right - STRIP_EDGE_PX - shot.right - STRIP_GAP_PX;
      const roomLeft = shot.left - STRIP_GAP_PX - stage.left - STRIP_EDGE_PX;
      const y = down((shot.top + shot.bottom) / 2 - height / 2);
      spot = roomRight >= roomLeft ? [Math.min(shot.right + STRIP_GAP_PX, stage.right - width - STRIP_EDGE_PX), y] : [Math.max(shot.left - STRIP_GAP_PX - width, stage.left + STRIP_EDGE_PX), y];
    }
    strip.style.left = `${Math.round(spot[0])}px`;
    strip.style.top = `${Math.round(spot[1])}px`;
  }

  function setFocus(id) {
    focus = id;
    picked = -1;
    note('');
    hooks.select(id);
    for (const instance of modules()) hooks.moduleView.setState(instance.id, instance.id === id ? hooks.states.focus : isPlot(instance) ? hooks.states.plot : hooks.states.rest);
    const box = hooks.moduleView.boxOf(id);
    if (box) hooks.rig.frame(box);
    hooks.dim(true, box);
    renderStrip();
    showSlots();
  }

  function enter(id = null) {
    const list = plots();
    if (app.mode !== 'arcology' || list.length === 0 || hooks.busy()) return false;
    app.tool = 'garden';
    document.body.classList.add('is-garden');
    strip.hidden = false;
    setFocus(list.some((instance) => instance.id === id) ? id : list[0].id);
    hooks.button.setAttribute('aria-pressed', 'true');
    return true;
  }

  function leave() {
    if (!active()) return;
    app.tool = null;
    document.body.classList.remove('is-garden');
    strip.hidden = true;
    tip.hidden = true;
    hooks.plants.setSlots(null);
    // The spotlight fades out first, then every piece is drawn as usual
    const was = focus;
    hooks.dim(false, null, () => {
      for (const instance of modules()) hooks.moduleView.setState(instance.id, instance.id === was && app.selection.includes(was) ? hooks.states.selected : hooks.states.normal);
    });
    hooks.rig.home(false);
    hooks.button.setAttribute('aria-pressed', 'false');
    focus = null;
  }

  // Next or previous plot in a steady order
  function step(by) {
    const list = plots();
    if (list.length === 0) return;
    const at = Math.max(0, list.findIndex((instance) => instance.id === focus));
    setFocus(list[(at + by + list.length) % list.length].id);
  }

  // Held seed into a slot; the strip says why when it cannot
  function plantInto(index) {
    const plot = focused();
    if (!plot || !seed) return;
    const reason = farm().plant(plot, index, seed);
    if (reason) {
      note(COPY.gardenRefused[reason] || '');
      return;
    }
    hooks.changed();
    renderStrip();
  }

  // A click while tending: other plots take focus, slots plant or pick, a grown "?" is recorded
  function click(id, event) {
    if (!active()) return false;
    const instance = modules().find((entry) => entry.id === id);
    if (!instance || !isPlot(instance)) return true;
    if (id !== focus) {
      setFocus(id);
      return true;
    }
    const index = slotAt(event);
    if (index < 0) return true;
    const slot = farm().slotAt(instance.pid, index);
    const garden = farm().gardenOf(instance);
    if (slot && slot.q === 1 && growthOf(slot, farm().now(), garden.pa) >= 1) {
      const known = farm().known().includes(slot.c);
      Promise.resolve(hooks.claim(instance, index)).then((data) => {
        if (data && data.found && !known) revealed(instance, index, data.crop);
      }, () => {});
      return true;
    }
    picked = index;
    if (!slot && seed) plantInto(index);
    showSlots();
    renderStrip();
    return true;
  }

  // Screen point of a world point on the stage
  function screenOf(point) {
    const stage = hooks.canvas.getBoundingClientRect();
    const ndc = point.project(hooks.rig.camera);
    return [stage.left + ((ndc.x + 1) / 2) * stage.width, stage.top + ((1 - ndc.y) / 2) * stage.height];
  }

  // A new crop: a puff on the plant, then its seed pops into the strip with its own puff
  function revealed(instance, index, cropId) {
    const crop = cropById(cropId);
    const box = hooks.moduleView.boxOf(instance.id);
    const slot = slotLayout(instance)[index];
    if (!crop || !box || !slot) return;
    const colors = [cssColor(crop.leaf), cssColor(crop.accent)];
    const point = box.min.clone().set(slot.x, slot.y, slot.z + crop.height * REVEAL_LIFT_SHARE);
    confettiPuff(...screenOf(point), colors);
    if (!active() || strip.hidden) return;
    if (tier !== 0 && tier !== Math.max(1, crop.tier)) tier = 0;
    if (search && !cropName(cropId).toLowerCase().includes(search.trim().toLowerCase())) search = '';
    fresh = cropId;
    renderStrip();
    const button = strip.querySelector(`.seed-list [data-crop="${cropId}"]`);
    if (!button) return;
    const list = button.parentElement;
    const [left, right] = [button.offsetLeft - list.offsetLeft, button.offsetLeft - list.offsetLeft + button.offsetWidth];
    if (left < list.scrollLeft || right > list.scrollLeft + list.clientWidth) list.scrollLeft = left - (list.clientWidth - button.offsetWidth) / 2;
    setTimeout(() => {
      fresh = null;
      const shown = strip.querySelector(`.seed-list [data-crop="${cropId}"]`);
      if (!shown) return;
      const rect = shown.getBoundingClientRect();
      confettiPuff(rect.left + rect.width / 2, rect.top + rect.height / 3, colors);
    }, REVEAL_POP_MS);
  }

  // Right click takes out the plant under the pointer
  function rightClick(event) {
    if (!active()) return false;
    const plot = focused();
    const index = slotAt(event);
    if (plot && index >= 0 && farm().clear(plot, index)) {
      hooks.changed();
      renderStrip();
    }
    return true;
  }

  // Hover: a plant's name and time left, or Grown
  function hover(event) {
    if (!active() || dragging) return;
    const plot = focused();
    const index = slotAt(event);
    const slot = plot && index >= 0 ? farm().slotAt(plot.pid, index) : null;
    if (!slot) {
      tip.hidden = true;
      return;
    }
    const garden = farm().gardenOf(plot);
    const share = growthOf(slot, farm().now(), garden.pa);
    const name = slot.q === 1 ? COPY.gardenUnknown : cropName(slot.c);
    const state = share >= 1 ? (slot.q === 1 ? COPY.gardenSeedlingReady : COPY.plotGrown) : garden.pa !== null ? COPY.gardenPausedShort : fill(COPY.gardenLeft, { time: timeText(timeLeft(slot, farm().now(), garden.pa)) });
    tip.replaceChildren(node('strong', '', name), node('span', '', state));
    tip.style.left = `${event.clientX + TIP_OFFSET_PX}px`;
    tip.style.top = `${event.clientY + TIP_OFFSET_PX}px`;
    tip.hidden = false;
  }

  const pick = (id) => {
    seed = seed === id ? null : id;
    if (seed && picked >= 0 && focused() && !farm().slotAt(focused().pid, picked)) plantInto(picked);
    renderStrip();
  };

  // Drag a seed onto a plot to fill its empty slots
  function startDrag(event, id) {
    dragging = { id, x: event.clientX, y: event.clientY, moved: false };
    chip.replaceChildren(cropIcon(id, 28));
    const move = (moveEvent) => {
      if (Math.hypot(moveEvent.clientX - dragging.x, moveEvent.clientY - dragging.y) > 6) dragging.moved = true;
      chip.hidden = !dragging.moved;
      chip.style.left = `${moveEvent.clientX - 14}px`;
      chip.style.top = `${moveEvent.clientY - 14}px`;
    };
    const up = (upEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      chip.hidden = true;
      const drag = dragging;
      dragging = null;
      if (!drag.moved) {
        pick(drag.id);
        return;
      }
      if (upEvent.target !== hooks.canvas) return;
      const instance = modules().find((entry) => entry.id === hooks.picker.idAt(upEvent));
      if (!instance || !isPlot(instance)) return;
      const planted = farm().fill(instance, drag.id);
      if (planted === 0 && cropById(drag.id).wet && !isWetType(plotTypeOf(instance))) note(COPY.gardenRefused.wet);
      if (planted > 0) hooks.changed();
      seed = drag.id;
      if (instance.id !== focus) setFocus(instance.id);
      else renderStrip();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  function seedButton(id) {
    const crop = cropById(id);
    const button = node('button', id === fresh ? 'seed-item seed-new' : 'seed-item');
    button.type = 'button';
    button.dataset.crop = id;
    button.setAttribute('aria-pressed', String(seed === id));
    button.title = `${cropName(id)}, ${timeText(crop.growMs)}`;
    button.append(cropIcon(id), node('span', 'seed-name', cropName(id)), node('span', 'seed-time', timeText(crop.growMs)));
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      startDrag(event, id);
    });
    button.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        pick(id);
      }
    });
    return button;
  }

  // The strip: plot line, Back, tier filter and search, recent seeds, every known seed in a scrolling row
  function renderStrip() {
    if (strip.hidden) return;
    const plot = focused();
    const summary = plot ? farm().summary(plot) : null;
    const head = node('div', 'seed-head');
    const title = node('p', 'seed-title', plot ? COPY.plotTypeNames[summary.type] || COPY.gardenTitle : COPY.gardenTitle);
    const state = node('p', 'seed-state', summary ? plotLine(summary) : '');
    const back = node('button', 'plain seed-back', COPY.gardenBack);
    back.type = 'button';
    back.addEventListener('click', leave);
    const heading = node('div', 'seed-heading');
    heading.append(title, state);
    head.append(heading, back);
    const filters = node('div', 'seed-filters');
    const tiers = node('div', 'seed-tiers');
    for (const value of [0, ...TIERS]) {
      const button = node('button', 'seed-tier', value === 0 ? COPY.gardenAll : fill(COPY.gardenTier, { tier: value }));
      button.type = 'button';
      button.setAttribute('aria-pressed', String(tier === value));
      button.addEventListener('click', () => {
        tier = value;
        renderStrip();
      });
      tiers.append(button);
    }
    const find = node('input', 'search seed-search');
    find.type = 'search';
    find.placeholder = COPY.gardenSearch;
    find.value = search;
    find.setAttribute('aria-label', COPY.gardenSearch);
    find.addEventListener('input', () => {
      search = find.value;
      renderList();
    });
    filters.append(tiers, find);
    const recentRow = node('div', 'seed-recent');
    const recent = farm().recent();
    if (recent.length > 0) {
      recentRow.append(node('span', 'seed-label', COPY.gardenRecent));
      for (const id of recent) recentRow.append(seedButton(id));
    }
    const list = node('div', 'seed-list');
    list.setAttribute('role', 'list');
    const foot = node('div', 'seed-foot');
    const clear = node('button', 'plain', COPY.gardenClear);
    clear.type = 'button';
    clear.disabled = !(plot && picked >= 0 && farm().slotAt(plot.pid, picked));
    clear.addEventListener('click', () => {
      if (plot && picked >= 0 && farm().clear(plot, picked)) hooks.changed();
      renderStrip();
    });
    foot.append(node('p', 'hint', seed ? fill(COPY.gardenHolding, { name: cropName(seed) }) : COPY.gardenHint), clear);
    strip.replaceChildren(head, filters, recentRow, list, noteLine, foot);
    renderList();
    placeStrip();

    function renderList() {
      const text = search.trim().toLowerCase();
      const shown = farm().known().filter((id) => (tier === 0 || Math.max(1, cropById(id).tier) === tier) && (!text || cropName(id).toLowerCase().includes(text)));
      list.replaceChildren(...(shown.length ? shown.map(seedButton) : [node('p', 'hint', COPY.gardenNoSeeds)]));
    }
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
    if (!active()) {
      if (key.toLowerCase() === 'g' && app.mode === 'arcology' && !app.tool && enter(app.selection.length === 1 ? app.selection[0] : null)) event.preventDefault();
      return;
    }
    if (key === 'Escape' || key.toLowerCase() === 'g') leave();
    else if (key === 'ArrowRight' || key === 'ArrowDown' || (key === 'Tab' && !event.shiftKey)) step(1);
    else if (key === 'ArrowLeft' || key === 'ArrowUp' || (key === 'Tab' && event.shiftKey)) step(-1);
    else if ((key === 'Enter' || key === ' ') && seed && focused()) {
      const garden = farm().gardenOf(focused());
      const index = picked >= 0 && !garden.plot[picked] ? picked : garden.plot.findIndex((slot) => !slot);
      if (index >= 0) plantInto(index);
    } else if ((key === 'Delete' || key === 'Backspace') && picked >= 0 && focused()) {
      if (farm().clear(focused(), picked)) hooks.changed();
      renderStrip();
    } else if (key === '[' || key === ']') {
      const known = farm().known();
      const at = known.indexOf(seed);
      seed = known[(at + (key === ']' ? 1 : -1) + known.length) % known.length];
      renderStrip();
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }, true);

  hooks.canvas.addEventListener('pointermove', hover);
  hooks.canvas.addEventListener('pointerleave', () => {
    tip.hidden = true;
  });
  hooks.rig.onChange(placeStrip);
  window.addEventListener('resize', placeStrip);

  return {
    active,
    enter,
    leave,
    click,
    rightClick,
    focus: () => focus,
    seed: () => seed,
    // Plants grew or the plan changed: the strip and rings follow
    refresh() {
      if (!active()) return;
      if (!focused()) {
        leave();
        return;
      }
      renderStrip();
      showSlots();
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
