import { COPY } from './copy.js';

const SVG = 'http://www.w3.org/2000/svg';
const BURST_POINTS = 18; // spikes on the comic burst
const BURST_OUTER = 100; // spike tip radius, viewBox units
const BURST_INNER = 74; // spike root radius
const BURST_JITTER = 0.14; // uneven spikes, share of the outer radius
const HOLD_MS = 1100; // the finished frame stays this long before closing
const STILL_HOLD_MS = 2600; // with reduced motion the one frame stays longer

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

// The player and the new resident meet and dap up, then the burst
// view(canvas) returns {draw(t), dispose()}; reducedMotion shows the last frame
export function playMoveIn({ name, view, duration, burstAt, reducedMotion }) {
  const page = document.createElement('div');
  page.className = 'movein-page';
  page.setAttribute('role', 'dialog');
  page.setAttribute('aria-label', movedInText(name));
  const stage = document.createElement('div');
  stage.className = 'movein-stage';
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
  stage.append(burst, canvas, text);
  page.append(stage);
  document.body.append(page);
  const scene = view(canvas);
  let start = 0;
  let frame = 0;
  let timer = 0;
  let done = false;

  function close() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    window.removeEventListener('keydown', key, true);
    scene.dispose();
    page.remove();
  }
  // Last frame, then a short hold
  function finish() {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    page.classList.add('is-burst');
    scene.draw(duration);
    timer = setTimeout(close, reducedMotion ? STILL_HOLD_MS : HOLD_MS);
  }
  function tick(now) {
    if (!start) start = now;
    const t = now - start;
    if (t >= burstAt) page.classList.add('is-burst');
    if (t >= duration) return finish();
    scene.draw(t);
    frame = requestAnimationFrame(tick);
  }
  function key(event) {
    event.stopPropagation();
    if (done) close();
    else finish();
  }
  page.addEventListener('pointerdown', () => (done ? close() : finish()));
  window.addEventListener('keydown', key, true);
  if (reducedMotion) finish();
  else frame = requestAnimationFrame(tick);
  return { finish, close };
}
