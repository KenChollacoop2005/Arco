// Show, then do: a ghost cursor acts out a step before the player tries it
import { demoSpeed } from './pace.js';

const SVG = 'http://www.w3.org/2000/svg';
export const DEMO_TIMES = { move: 710, click: 285, pause: 195, key: 525, mouse: 1200, fade: 225 }; // full speed move times, ms; a long demo plays faster
const ARC_SHARE = 0.18; // dashed path bows up by this share of its length
const CARRY_SCALE = 0.62; // carried card size
const CARRY_OFFSET = [-18, 34]; // carried card hangs below the tip
const PATH_STEPS = 48; // points along a drawn path

const CURSOR = [['path', { d: 'M4 2 L4 20 L9 15.5 L12.5 22.5 L15.6 21 L12.2 14.2 L18.6 14.2 Z', fill: '#fff', stroke: '#16131f', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }]]; // pointer arrow, 24 unit grid
const MOUSE = [
  ['rect', { class: 'm-body', x: 2, y: 2, width: 36, height: 52, rx: 18 }],
  ['path', { class: 'm-left', d: 'M20 2 A18 18 0 0 0 2 20 L2 22 L20 22 Z' }],
  ['path', { class: 'm-right', d: 'M20 2 A18 18 0 0 1 38 20 L38 22 L20 22 Z' }],
  ['rect', { class: 'm-wheel', x: 17, y: 9, width: 6, height: 11, rx: 3 }],
  ['line', { class: 'm-split', x1: 20, y1: 2, x2: 20, y2: 22 }],
  ['line', { class: 'm-split', x1: 2, y1: 22, x2: 38, y2: 22 }],
]; // mouse drawing, 40 by 56

// SVG drawing from shape data
function drawing(shapes, viewBox, size) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('aria-hidden', 'true');
  if (size) {
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
  }
  for (const [tag, attributes] of shapes) {
    const shape = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) shape.setAttribute(name, String(value));
    svg.append(shape);
  }
  return svg;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

const GESTURE_ARROWS = { rotate: ['\u2190', '\u2192'], pan: ['\u2191', '\u2193'], zoom: ['\u2191', '\u2193'] }; // the two arrows of each gesture

// Small mouse drawing for a camera gesture: which button, which way; arrows are real parts so they take room
export function mouseIcon(gesture) {
  const icon = document.createElement('span');
  icon.className = 'tut-mouse';
  icon.dataset.gesture = gesture;
  const arrows = document.createElement('span');
  arrows.className = 'tut-mouse-arrows';
  arrows.setAttribute('aria-hidden', 'true');
  for (const [index, glyph] of (GESTURE_ARROWS[gesture] || []).entries()) {
    const arrow = document.createElement('span');
    arrow.className = `tut-mouse-arrow is-${index === 0 ? 'first' : 'second'}`;
    arrow.textContent = glyph;
    arrows.append(arrow);
  }
  icon.append(drawing(MOUSE, '0 0 40 56'), arrows);
  return icon;
}

// Player on a layer: point(target) gives a screen point, element(target) a node to carry
export function createDemo(layer, { point, element }) {
  const root = document.createElement('div');
  root.className = 'tut-demo';
  root.hidden = true;
  const svg = document.createElementNS(SVG, 'svg');
  svg.classList.add('tut-demo-svg');
  const trail = document.createElementNS(SVG, 'path');
  trail.classList.add('tut-demo-path');
  svg.append(trail);
  const cursor = document.createElement('div');
  cursor.className = 'tut-demo-cursor';
  cursor.append(drawing(CURSOR, '0 0 24 24', 30));
  const button = mouseIcon('click');
  button.classList.add('tut-demo-button');
  cursor.append(button);
  root.append(svg, cursor);
  layer.append(root);

  let at = { x: 0, y: 0 };
  let carry = null;
  let playing = 0;
  let drawn = [];
  // Share of full time each move takes in this demo
  let speed = 1;
  const time = (key) => DEMO_TIMES[key] * speed;
  // Planned and real time so far; a demo behind its plan shortens what is left
  let began = 0;
  let planned = 0;
  function pace(ms) {
    const behind = performance.now() - began - planned;
    planned += ms;
    return Math.max(0, ms - Math.max(0, behind));
  }
  const hold = (ms) => wait(pace(ms));

  function place(spot) {
    at = spot;
    cursor.style.transform = `translate(${spot.x}px, ${spot.y}px)`;
    if (carry) carry.style.transform = `translate(${spot.x + CARRY_OFFSET[0]}px, ${spot.y + CARRY_OFFSET[1]}px) scale(${CARRY_SCALE})`;
  }

  function drawTrail() {
    trail.setAttribute('d', drawn.length ? `M${drawn.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L')}` : '');
  }

  // Cursor travel along a bowed path, dashed when it carries or draws
  async function travel(to, dashed, run) {
    const from = { ...at };
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const bend = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - length * ARC_SHARE };
    const along = (t) => ({ x: (1 - t) ** 2 * from.x + 2 * (1 - t) * t * bend.x + t * t * to.x, y: (1 - t) ** 2 * from.y + 2 * (1 - t) * t * bend.y + t * t * to.y });
    if (dashed) drawn = [from];
    const start = performance.now();
    const span = pace(time('move'));
    while (run === playing) {
      const t = span > 0 ? Math.min(1, (performance.now() - start) / span) : 1;
      const spot = along(ease(t));
      place(spot);
      if (dashed && drawn.length < PATH_STEPS * t + 1) {
        drawn.push(spot);
        drawTrail();
      }
      if (t >= 1) break;
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  }

  function press(which, held) {
    button.dataset.press = held ? which : '';
  }

  async function click(which, times, run) {
    for (let count = 0; count < times && run === playing; count++) {
      press(which, true);
      const ring = document.createElement('span');
      ring.className = 'tut-demo-ring';
      ring.style.transform = `translate(${at.x}px, ${at.y}px)`;
      root.append(ring);
      await hold(time('click') / (times > 1 ? 2 : 1));
      press(which, false);
      setTimeout(() => ring.remove(), time('click') * 2);
      if (times > 1) await hold(time('click') / 3);
    }
  }

  function lift(target) {
    const source = element(target);
    if (!source) return;
    carry = source.cloneNode(true);
    carry.removeAttribute('id');
    carry.classList.add('tut-demo-carry');
    carry.style.width = `${source.getBoundingClientRect().width}px`;
    root.insertBefore(carry, cursor);
    place(at);
  }

  function drop() {
    if (carry) carry.remove();
    carry = null;
  }

  async function keyCap(key) {
    const cap = document.createElement('kbd');
    cap.className = 'tut-demo-key';
    cap.textContent = key;
    cap.style.transform = `translate(${at.x + 30}px, ${at.y - 34}px)`;
    root.append(cap);
    await hold(time('key'));
    cap.remove();
  }

  async function gesture(kind) {
    const icon = mouseIcon(kind);
    icon.classList.add('tut-demo-mouse', 'is-playing');
    icon.style.transform = `translate(${at.x - 28}px, ${at.y - 40}px)`;
    root.append(icon);
    await hold(time('mouse'));
    icon.remove();
  }

  // One move of a demo script; a missing target ends the demo early
  async function perform(move, run) {
    if (move.from) {
      const start = point(move.from);
      if (!start) return false;
      place(start);
    }
    if (move.drag) {
      const [from, to] = move.drag.map(point);
      if (!from || !to) return false;
      place(from);
      await hold(time('pause'));
      press(move.button || 'left', true);
      if (move.carry) lift(move.drag[0]);
      await travel(to, true, run);
      press(move.button || 'left', false);
      drop();
    } else if (move.line) {
      const [from, to] = move.line.map(point);
      if (!from || !to) return false;
      if (Math.hypot(at.x - from.x, at.y - from.y) > 2) await travel(from, false, run);
      await click('left', 1, run);
      await travel(to, true, run);
      await click('left', 1, run);
    } else if (move.click) {
      const to = point(move.click);
      if (!to) return false;
      if (Math.hypot(at.x - to.x, at.y - to.y) > 2) await travel(to, !!move.dashed, run);
      await click(move.button || 'left', move.double ? 2 : 1, run);
    } else if (move.to) {
      const to = point(move.to);
      if (!to) return false;
      await travel(to, !!move.dashed, run);
    } else if (move.key) await keyCap(move.key);
    else if (move.mouse) await gesture(move.mouse);
    await hold(time('pause'));
    return true;
  }

  return {
    // Plays a script once; resolves when it ends or is stopped
    async play(script) {
      const run = ++playing;
      speed = demoSpeed(script, DEMO_TIMES);
      began = performance.now();
      planned = 0;
      drawn = [];
      drawTrail();
      root.hidden = false;
      root.classList.remove('is-fading');
      const first = script.find((move) => move.from || move.drag || move.line || move.click || move.to);
      const start = first ? point(first.from || (first.drag && first.drag[0]) || (first.line && first.line[0]) || first.click || first.to) : null;
      const view = layer.getBoundingClientRect();
      place(start ? { x: start.x - 90, y: start.y + 70 } : { x: view.width / 2, y: view.height / 2 });
      for (const move of script) {
        if (run !== playing) return false;
        if (!(await perform(move, run))) break;
      }
      if (run !== playing) return false;
      root.classList.add('is-fading');
      await hold(time('fade'));
      if (run !== playing) return false;
      this.stop();
      return true;
    },
    stop() {
      playing++;
      drop();
      drawn = [];
      drawTrail();
      root.hidden = true;
      root.classList.remove('is-fading');
      for (const loose of root.querySelectorAll('.tut-demo-ring, .tut-demo-key, .tut-demo-mouse')) loose.remove();
    },
    playing: () => !root.hidden,
    remove() {
      this.stop();
      root.remove();
    },
  };
}
