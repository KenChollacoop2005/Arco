import { COPY } from './copy.js';
import { motion, later } from './motionclock.js';

const SVG = 'http://www.w3.org/2000/svg';
const BURST_POINTS = 18; // spikes on the comic burst
const BURST_OUTER = 100; // spike tip radius, viewBox units
const BURST_INNER = 74; // spike root radius
const BURST_JITTER = 0.14; // uneven spikes, share of the outer radius
const HOLD_MS = 1100; // the finished frame stays this long before closing
const STILL_HOLD_MS = 2600; // with reduced motion the one frame stays longer
const BURST_SHARE = 0.62; // burst width, share of the figure's height on screen

// Comic burst outline: alternating tips and roots, a little uneven
export function burstPoints(points = BURST_POINTS) {
  const out = [];
  for (let index = 0; index < points * 2; index++) {
    const angle = (Math.PI * index) / points;
    const wobble = 1 + BURST_JITTER * Math.sin(index * 2.7);
    const radius = index % 2 === 0 ? BURST_OUTER * wobble : BURST_INNER;
    out.push(`${(radius * Math.cos(angle)).toFixed(1)},${(radius * Math.sin(angle)).toFixed(1)}`);
  }
  return out.join(' ');
}

export const movedInText = (name) => COPY.moveInText.replace('{name}', name);

const playing = new Set(); // close() of every move-in on screen

// Closes every move-in on screen
export function closeMoveIns() {
  for (const close of [...playing]) close();
}

// The player and the new resident meet and dap up, then the burst round their hands
// view(canvas) returns {draw(t), hands(), dispose()}; reducedMotion shows the last frame; done resolves on close
export function playMoveIn({ name, view, duration, burstAt, reducedMotion }) {
  const page = document.createElement('div');
  page.className = 'movein-page';
  page.setAttribute('role', 'dialog');
  page.setAttribute('aria-label', movedInText(name));
  const burst = document.createElementNS(SVG, 'svg');
  burst.classList.add('movein-burst');
  burst.setAttribute('viewBox', '-110 -110 220 220');
  burst.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(SVG, 'polygon');
  shape.setAttribute('points', burstPoints());
  burst.append(shape);
  const text = document.createElement('p');
  text.className = 'movein-text';
  text.textContent = movedInText(name);
  const canvas = document.createElement('canvas');
  canvas.className = 'movein-canvas';
  page.append(canvas, burst, text);
  document.body.append(page);
  // The rest of the screen dims and blurs; the figures, burst and words stay sharp above it
  document.body.classList.add('has-movein');
  const scene = view(canvas);
  let elapsed = 0;
  let last = 0;
  let frame = 0;
  let timer = 0;
  let done = false;
  let closed = false;
  let resolveDone;
  const finished = new Promise((resolve) => { resolveDone = resolve; });

  // Burst just round the meeting hands, the words under it
  function placeBurst() {
    const { x, y, figurePx } = scene.hands();
    const size = figurePx * BURST_SHARE;
    page.style.setProperty('--burst-x', `${x}px`);
    page.style.setProperty('--burst-y', `${y}px`);
    page.style.setProperty('--burst-size', `${size}px`);
  }
  function close() {
    if (closed) return;
    closed = true;
    playing.delete(close);
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    window.removeEventListener('keydown', key, true);
    scene.dispose();
    page.remove();
    document.body.classList.remove('has-movein');
    resolveDone();
  }
  // Last frame, then a short hold
  function finish() {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    scene.draw(duration);
    placeBurst();
    page.classList.add('is-burst');
    timer = later(close, reducedMotion ? STILL_HOLD_MS : HOLD_MS);
  }
  // Time runs on the reward clock, so the debug page can slow it
  function tick(now) {
    elapsed += last ? (now - last) * motion.rate : 0;
    last = now;
    if (elapsed >= duration) return finish();
    scene.draw(elapsed);
    if (elapsed >= burstAt && !page.classList.contains('is-burst')) {
      placeBurst();
      page.classList.add('is-burst');
    }
    frame = requestAnimationFrame(tick);
  }
  function key(event) {
    event.stopPropagation();
    if (done) close();
    else finish();
  }
  page.addEventListener('pointerdown', () => (done ? close() : finish()));
  window.addEventListener('keydown', key, true);
  playing.add(close);
  if (reducedMotion) finish();
  else frame = requestAnimationFrame(tick);
  return { finish, close, done: finished };
}
