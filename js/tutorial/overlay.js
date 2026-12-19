import { placeBox, leaderStart, coversKept } from './focus.js';
import { mouseIcon } from './demo.js';
import { skinIconPaths } from '../render/portmarks.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
export const DIM_MS = 60; // focus order 1: the scene fades or the screen dims
export const OUTLINE_MS = 50; // focus order 2: the target's outline comes in
export const LEADER_MS = 70; // focus order 3: the leader draws out to the target
export const BOX_MS = 70; // focus order 4: the box fades in; the four make STEP_GAP_MS
const CUT_PAD_PX = 8; // a UI cut-out reaches this far past its target
const CUT_RADIUS_PX = 10; // cut-out corner radius
const BOX_GAP_PX = 72; // box sits this far from its target
const MOVE_AGAIN_PX = 48; // the box is placed again once its target moved this far
export const STILL_MS = 150; // the box is placed again only once the view has been still this long
const HINT_MS = 2600; // a refusal hint stays this long
export const SWAP_PX = 160; // a next box this near the current one swaps in place with no fade
const SHAKE_MS = 420; // box shake on a refusal
export const PORT_ROW_MS = 400; // port type rows fade in this far apart
const PORT_ICON_BOX = '-2.2 -2.2 4.4 4.4'; // port icon view box, the skin's own mm
export const ACCENTS = { info: 'var(--tut-white)', show: 'var(--tut-white)', turn: 'var(--tut-yellow)', nice: 'var(--tut-green)', warn: 'var(--tut-red)', ident: 'var(--tut-blue)' }; // box, line and outline colour by variant

const svgNode = (name, attributes = {}) => {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
};
const NOTE_ICONS = { settings: ['M8 5.2a2.8 2.8 0 1 0 0 5.6a2.8 2.8 0 1 0 0-5.6z', 'M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6L13 13M3 13l1.4-1.4M11.6 4.4L13 3'] }; // small line icons a box note may lead with
// A note's icon, drawn in the note's colour
function noteIcon(name) {
  const svg = svgNode('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' });
  for (const d of NOTE_ICONS[name] || []) svg.append(svgNode('path', { d }));
  return svg;
}
// A port skin as a small SVG icon, from the shapes the 3D glyphs use
function portIcon(skin) {
  const svg = svgNode('svg', { class: 'tut-port-icon', viewBox: PORT_ICON_BOX, 'aria-hidden': 'true' });
  for (const part of skinIconPaths(skin)) svg.append(svgNode('path', { d: part.d, fill: part.color, 'fill-rule': 'evenodd' }));
  return svg;
}
const node = (tag, className) => {
  const element = document.createElement(tag);
  element.className = className;
  return element;
};
const roundedRect = (rect, radius) => {
  const { left, top, right, bottom } = rect;
  const r = Math.min(radius, (right - left) / 2, (bottom - top) / 2);
  return `M${left + r},${top} H${right - r} A${r},${r} 0 0 1 ${right},${top + r} V${bottom - r} A${r},${r} 0 0 1 ${right - r},${bottom} H${left + r} A${r},${r} 0 0 1 ${left},${bottom - r} V${top + r} A${r},${r} 0 0 1 ${left + r},${top} Z`;
};
const circlePath = ({ x, y, r }) => `M${x - r},${y} A${r},${r} 0 1 0 ${x + r},${y} A${r},${r} 0 1 0 ${x - r},${y} Z`;
const polyPath = (points) => `M${points.map((point) => `${point.x},${point.y}`).join(' L')} Z`;
const padded = (rect, pad) => ({ left: rect.left - pad, top: rect.top - pad, right: rect.right + pad, bottom: rect.bottom + pad });
const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
const nearestOnRect = (rect, point) => {
  const x = clamp(point.x, rect.left, rect.right);
  const y = clamp(point.y, rect.top, rect.bottom);
  if (x > rect.left && x < rect.right && y > rect.top && y < rect.bottom) {
    const sides = [[x - rect.left, { x: rect.left, y }], [rect.right - x, { x: rect.right, y }], [y - rect.top, { x, y: rect.top }], [rect.bottom - y, { x, y: rect.bottom }]];
    return sides.sort((first, second) => first[0] - second[0])[0][1];
  }
  return { x, y };
};
const nearestOf = (points, from) => points.reduce((best, point) => (Math.hypot(point.x - from.x, point.y - from.y) < Math.hypot(best.x - from.x, best.y - from.y) ? point : best));

// One text box with its leader, the target outline, the UI cut-out and the scene fade
// hooks: locate(target), safe(), avoid(), sceneFocus(boxes, amount), keepBoxes, action(id), keepClear() what a box may never cover
export function createTutorialOverlay(hooks) {
  const root = node('div', 'tut-overlay');
  root.hidden = true;
  const svg = svgNode('svg', { class: 'tut-overlay-svg' });
  const mask = svgNode('mask', { id: 'tutCut', maskUnits: 'userSpaceOnUse' });
  const maskBase = svgNode('rect', { x: 0, y: 0, width: '100%', height: '100%', fill: 'white' });
  const cuts = svgNode('g');
  mask.append(maskBase, cuts);
  const defs = svgNode('defs');
  defs.append(mask);
  const dim = svgNode('rect', { class: 'tut-dim', x: 0, y: 0, width: '100%', height: '100%', mask: 'url(#tutCut)' });
  const outlines = svgNode('g', { class: 'tut-outlines' });
  const leader = svgNode('line', { class: 'tut-leader' });
  const dot = svgNode('circle', { class: 'tut-dot', r: 4 });
  svg.append(defs, dim, outlines, leader, dot);

  const box = node('div', 'tut-box');
  const head = node('div', 'tut-box-head');
  const body = node('div', 'tut-box-body');
  const main = node('div', 'tut-box-main');
  const side = node('div', 'tut-box-side');
  const count = node('span', 'tut-box-count');
  const text = node('p', 'tut-box-text');
  const act = node('p', 'tut-box-act');
  const mouse = node('div', 'tut-box-mouse');
  const keys = node('div', 'tut-box-keys');
  const hint = node('p', 'tut-box-hint');
  const note = node('p', 'tut-box-note');
  const actions = node('div', 'tut-box-actions');
  const go = node('p', 'tut-box-go');
  const chips = node('div', 'tut-box-chips');
  const ports = node('div', 'tut-box-ports');
  main.append(text, note, chips, ports, act, hint, actions, go);
  side.append(count, mouse, keys);
  body.append(main, side);
  box.append(head, body);
  root.append(svg, box);
  document.body.append(root);

  let view = null;
  let started = 0;
  let timers = [];
  let frame = 0;
  let placed = null;
  let leaderFrom = 0;
  let fadeShown = -1;
  let fadeBoxes = '';
  let hintTimer = null;
  // Identify holds the box and the focus back until it ends
  let held = false;
  // Last target positions, when they last moved and when the box was last checked against them
  let lastSig = '';
  let movedAt = 0;
  let checkedAt = 0;
  // True while the last step's box stays up for the next one
  let kept = false;
  let keepTimer = null;

  const later = (ms, callback) => timers.push(setTimeout(callback, ms));
  const stopTimers = () => {
    for (const timer of timers) clearTimeout(timer);
    timers = [];
  };

  // Box text, variant and buttons for a view
  function fill(next) {
    box.dataset.variant = next.variant;
    root.style.setProperty('--tut-accent', ACCENTS[next.variant] || ACCENTS.info);
    head.textContent = next.label;
    head.hidden = !next.label;
    count.textContent = next.counter || '';
    text.textContent = next.text;
    note.replaceChildren(...(next.note && next.note.icon ? [noteIcon(next.note.icon)] : []), document.createTextNode(next.note ? next.note.text : ''));
    note.hidden = !next.note;
    if (mouse.dataset.gesture !== (next.mouse || '')) {
      mouse.dataset.gesture = next.mouse || '';
      mouse.replaceChildren(...(next.mouse ? [mouseIcon(next.mouse)] : []));
    }
    mouse.hidden = !next.mouse;
    const capsWanted = (next.keys || []).join(' ');
    if (keys.dataset.keys !== capsWanted) {
      keys.dataset.keys = capsWanted;
      keys.replaceChildren(...(next.keys || []).map((key) => {
        const cap = document.createElement('kbd');
        cap.className = 'tut-cap';
        cap.textContent = key;
        return cap;
      }));
    }
    keys.hidden = !(next.keys && next.keys.length);
    chips.replaceChildren(...(next.chips || []).map((entry) => {
      const row = node('p', 'tut-box-chip');
      const chip = node('span', `anchor-chip${entry.kind === 'site' ? ' site-chip' : ''}`);
      chip.textContent = entry.label;
      row.append(chip, document.createTextNode(` ${entry.line}`));
      return row;
    }));
    chips.hidden = !(next.chips && next.chips.length);
    const portKey = JSON.stringify(next.ports || null);
    if (ports.dataset.key !== portKey) {
      ports.dataset.key = portKey;
      ports.replaceChildren(...(next.ports || []).map((entry, index) => {
        const row = node('div', 'tut-port-row');
        row.style.animationDelay = `${index * PORT_ROW_MS}ms`;
        const icons = node('span', 'tut-port-icons');
        for (const skin of entry.skins) icons.append(portIcon(skin));
        const words = node('span', 'tut-port-words');
        const name = node('strong', 'tut-port-name');
        name.textContent = entry.name;
        words.append(name, document.createTextNode(` ${entry.line}`));
        row.append(icons, words);
        return row;
      }));
    }
    ports.hidden = !(next.ports && next.ports.length);
    act.textContent = next.act;
    act.hidden = !next.act;
    actions.replaceChildren();
    for (const entry of next.actions || []) {
      const press = node('button', `tut-btn${entry.primary ? ' is-primary' : ''}`);
      press.type = 'button';
      press.textContent = entry.label;
      press.addEventListener('click', () => hooks.action && hooks.action(entry.id));
      actions.append(press);
    }
    actions.hidden = !(next.actions && next.actions.length);
    box.classList.toggle('has-actions', !actions.hidden);
    go.textContent = next.go || '';
    go.hidden = !next.go;
  }

  // Outline paths for each found target: a glow under a sharp line
  function drawOutlines(found) {
    while (outlines.children.length < found.length * 2) outlines.append(svgNode('path', { class: 'tut-glow' }), svgNode('path', { class: 'tut-line' }));
    [...outlines.children].forEach((path, index) => {
      const place = found[Math.floor(index / 2)];
      if (!place) {
        path.setAttribute('d', '');
        return;
      }
      const d = place.shape === 'circle' ? circlePath(place.circle) : place.shape === 'poly' ? polyPath(place.points) : roundedRect(padded(place.rect, CUT_PAD_PX), CUT_RADIUS_PX);
      path.setAttribute('d', d);
    });
  }

  // UI focus: a rounded hole in the dim round each target
  function drawCuts(found) {
    const shapes = view.kind === 'ui' ? found.filter((place) => place && place.kind === 'ui') : [];
    while (cuts.children.length < shapes.length) cuts.append(svgNode('path', { fill: 'black' }));
    [...cuts.children].forEach((path, index) => path.setAttribute('d', shapes[index] ? roundedRect(padded(shapes[index].rect, CUT_PAD_PX), CUT_RADIUS_PX) : ''));
  }

  // 3D focus: the scene keeps the targets' boxes and fades the rest
  function drawFade(found, now) {
    const amount = view.kind === '3d' && !held ? clamp((now - started) / DIM_MS, 0, 1) : 0;
    const kept = [...found, ...(view.keep || []).map(hooks.locate)];
    const boxes = view.kind === '3d' ? kept.filter((place) => place && place.keep).slice(0, hooks.keepBoxes).map((place) => [place.keep.min.toArray(), place.keep.max.toArray()]) : [];
    const key = JSON.stringify(boxes);
    if (amount === fadeShown && key === fadeBoxes) return;
    fadeShown = amount;
    fadeBoxes = key;
    if (hooks.sceneFocus) hooks.sceneFocus(boxes, amount);
  }

  // Where the box goes for the view now: its size, the leader level and the spot beside the anchor
  function layout(found) {
    const anchorPlace = view.anchor ? (view.anchor === view.targets[0] ? found[0] : hooks.locate(view.anchor)) : null;
    const size = { width: box.offsetWidth, height: box.offsetHeight };
    const lead = body.offsetTop + main.offsetTop + text.offsetTop + Math.min(text.offsetHeight, 28) / 2;
    const middle = anchorPlace ? anchorPlace.anchor || { x: (anchorPlace.rect.left + anchorPlace.rect.right) / 2, y: (anchorPlace.rect.top + anchorPlace.rect.bottom) / 2 } : null;
    return { anchorPlace, size, lead, middle };
  }
  function spotFor(found, { anchorPlace, size, lead, middle }) {
    const others = found.filter(Boolean).map((place) => padded(place.rect, CUT_PAD_PX));
    // A box kept to one side goes beside every target, not only the anchor
    const kept = keptNow();
    const path = kept ? [...kept.rects, ...kept.segments.flat().map((point) => ({ left: point.x, top: point.y, right: point.x, bottom: point.y }))] : [];
    const sided = view.side && others.length + path.length > 0 ? [...others, ...path].reduce((all, rect) => ({ left: Math.min(all.left, rect.left), top: Math.min(all.top, rect.top), right: Math.max(all.right, rect.right), bottom: Math.max(all.bottom, rect.bottom) })) : null;
    const target = sided || (anchorPlace ? padded(anchorPlace.rect, CUT_PAD_PX) : null);
    const spot = placeBox({ size, anchor: middle, target, avoid: [...hooks.avoid(), ...others, ...(view.work || [])], safe: hooks.safe(), gap: BOX_GAP_PX, lead, keep: keptNow(), side: view.side });
    return { ...spot, width: size.width, height: size.height, middle };
  }
  const keptNow = () => (hooks.keepClear && view && view.variant !== 'info' && view.variant !== 'warn' ? hooks.keepClear() : null);
  function moveBox(spot) {
    const far = !!placed && root.classList.contains('is-box') && Math.hypot(spot.x - placed.x, spot.y - placed.y) > SWAP_PX;
    placed = spot;
    if (far) {
      box.classList.add('is-hop');
      void box.offsetWidth;
    }
    box.style.transform = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px)`;
    if (far) requestAnimationFrame(() => box.classList.remove('is-hop'));
  }

  // Box beside its anchor target, leader from the box to the dot on the target
  function drawBoxAndLeader(found, now) {
    const shape = layout(found);
    const { anchorPlace, size, lead, middle } = shape;
    // A finished step's box stays where it is while it turns green
    if (view.pinned && placed) Object.assign(placed, { width: size.width, height: size.height, middle });
    // While the view moves the box holds still; once still for STILL_MS it is placed again if it must be
    const sig = found.map((place) => (place ? `${Math.round(place.rect.left)},${Math.round(place.rect.top)}` : '-')).join(';');
    if (sig !== lastSig) {
      lastSig = sig;
      movedAt = now;
    }
    const still = now - movedAt >= STILL_MS;
    const resized = !placed || placed.width !== size.width || placed.height !== size.height;
    const drifted = !!placed && ((middle && (!placed.middle || Math.hypot(middle.x - placed.middle.x, middle.y - placed.middle.y) > MOVE_AGAIN_PX)) || (!middle && placed.middle));
    const covering = !!placed && movedAt > checkedAt && (() => {
      const keep = keptNow();
      return !!keep && coversKept({ left: placed.x, top: placed.y, right: placed.x + size.width, bottom: placed.y + size.height }, keep);
    })();
    if (still) checkedAt = now;
    if (resized || (still && (drifted || covering))) moveBox(spotFor(found, shape));
    const leaderEnd = anchorPlace ? anchorPlace.anchor || { x: (anchorPlace.rect.left + anchorPlace.rect.right) / 2, y: (anchorPlace.rect.top + anchorPlace.rect.bottom) / 2 } : null;
    if (!anchorPlace || !leaderFrom || held || (hooks.noLeader && hooks.noLeader(leaderEnd))) {
      leader.setAttribute('visibility', 'hidden');
      dot.setAttribute('visibility', 'hidden');
      return;
    }
    const rect = { left: placed.x, top: placed.y, right: placed.x + size.width, bottom: placed.y + size.height };
    const start = leaderStart(rect, middle, lead);
    const end = anchorPlace.anchor || (anchorPlace.shape === 'poly' ? nearestOf(anchorPlace.points, start) : nearestOnRect(padded(anchorPlace.rect, CUT_PAD_PX), start));
    const share = clamp((now - leaderFrom) / LEADER_MS, 0, 1);
    leader.setAttribute('x1', start.x);
    leader.setAttribute('y1', start.y);
    leader.setAttribute('x2', end.x + (start.x - end.x) * (1 - share));
    leader.setAttribute('y2', end.y + (start.y - end.y) * (1 - share));
    leader.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', end.x);
    dot.setAttribute('cy', end.y);
    dot.setAttribute('visibility', share >= 1 ? 'visible' : 'hidden');
  }

  function draw() {
    frame = 0;
    if (!view) return;
    const now = performance.now();
    const found = view.targets.map(hooks.locate);
    drawFade(found, now);
    drawCuts(found);
    drawOutlines(found);
    drawBoxAndLeader(found, now);
    frame = requestAnimationFrame(draw);
  }

  // keep: a box on screen stays for up to keepMs until the next one decides to swap or fade
  // keepFocus: the dim or scene fade stays as it is, so a panel or piece never flashes between steps
  function clear({ keep = false, keepMs = 0, keepFocus = false } = {}) {
    stopTimers();
    clearTimeout(keepTimer);
    if (keep && view && root.classList.contains('is-box')) {
      kept = true;
      root.classList.add('is-kept');
      keepTimer = setTimeout(() => kept && clear({ keepFocus: true }), keepMs);
      return;
    }
    kept = false;
    root.classList.remove('is-kept');
    cancelAnimationFrame(frame);
    frame = 0;
    view = null;
    placed = null;
    leaderFrom = 0;
    root.classList.remove('is-outline', 'is-box', 'is-shaking');
    hint.hidden = true;
    leader.setAttribute('visibility', 'hidden');
    dot.setAttribute('visibility', 'hidden');
    if (keepFocus) return;
    root.classList.remove('is-dim');
    fadeShown = -1;
    fadeBoxes = '';
    if (hooks.sceneFocus) hooks.sceneFocus([], 0);
  }

  return {
    element: root,
    box,
    // A new step: dim, then outline, then the leader, then the box; share: part of the order's time left
    // A box already up whose next spot is near swaps in place at once; returns swap or fade
    show(next, share = 1) {
      const before = kept && placed ? { x: placed.x, y: placed.y } : null;
      clearTimeout(keepTimer);
      root.classList.remove('is-kept');
      if (before) {
        stopTimers();
        view = { ...next, work: next.work || [] };
        root.dataset.kind = next.kind;
        fill(next);
        const found = view.targets.map(hooks.locate);
        const spot = spotFor(found, layout(found));
        if (Math.hypot(spot.x - before.x, spot.y - before.y) <= SWAP_PX) {
          kept = false;
          root.classList.add('is-swap', 'is-dim', 'is-outline', 'is-box');
          root.classList.remove('is-shaking');
          hint.hidden = true;
          moveBox(spot);
          const now = performance.now();
          started = now - DIM_MS;
          leaderFrom = now - LEADER_MS;
          fadeShown = -1;
          cancelAnimationFrame(frame);
          draw();
          requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('is-swap')));
          return 'swap';
        }
      }
      // A box moving somewhere clearly different goes at once, then the new one fades in
      // The same kind of focus as before stays on, with no fade out and in again
      const focusHeld = next.kind !== 'none' && root.classList.contains('is-dim') && root.dataset.kind === next.kind;
      root.classList.add('is-swap');
      if (focusHeld) root.classList.add('is-focus-held');
      clear({ keepFocus: focusHeld });
      void box.offsetWidth;
      root.classList.remove('is-swap');
      view = next;
      root.hidden = false;
      root.dataset.kind = next.kind;
      root.style.setProperty('--tut-order', String(share));
      fill(next);
      started = focusHeld ? performance.now() - DIM_MS : performance.now() - DIM_MS * (1 - share);
      if (focusHeld) requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('is-focus-held')));
      if (next.kind === 'none') root.classList.add('is-box');
      else {
        root.classList.add('is-dim');
        later(DIM_MS * share, () => root.classList.add('is-outline'));
        later((DIM_MS + OUTLINE_MS) * share, () => {
          leaderFrom = performance.now() - LEADER_MS * (1 - share);
        });
        later((DIM_MS + OUTLINE_MS + LEADER_MS) * share, () => root.classList.add('is-box'));
      }
      draw();
      return 'fade';
    },
    // Same step, new words: the box changes in place
    update(next) {
      if (!view) return;
      const targetsChanged = JSON.stringify(next.targets) !== JSON.stringify(view.targets);
      view = { ...next, work: next.work || view.work };
      fill(next);
      if (targetsChanged) placed = null;
    },
    // Hides everything at once, ahead of a new step
    clear,
    // Short hint in the box and a shake
    refuse(message) {
      if (message) {
        hint.textContent = message;
        hint.hidden = false;
        clearTimeout(hintTimer);
        hintTimer = setTimeout(() => {
          hint.hidden = true;
        }, HINT_MS);
      }
      root.classList.remove('is-shaking');
      void root.offsetWidth;
      root.classList.add('is-shaking');
      setTimeout(() => root.classList.remove('is-shaking'), SHAKE_MS);
    },
    // Identify on: the box, line, outline and fade step aside
    hold(on) {
      held = !!on;
      root.classList.toggle('is-held', held);
      fadeShown = -1;
    },
    // Work areas the box must also leave free, such as a ghost spot or a demo path
    setWork(rects) {
      if (!view) return;
      view.work = rects;
      placed = null;
    },
    hide() {
      clear();
      root.hidden = true;
    },
    remove() {
      clear();
      clearTimeout(hintTimer);
      root.remove();
    },
  };
}
