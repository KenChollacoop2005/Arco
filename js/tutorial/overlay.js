const SVG_NS = 'http://www.w3.org/2000/svg';
const BUBBLE_GAP_PX = 84; // distance from anchor to bubble edge
const EDGE_PX = 12; // bubble keeps this far from the safe area edge
const RECT_PAD_PX = 6; // highlight outline sits this far outside a rect
const POINT_RING_PX = 14; // highlight ring radius on a point
const HINT_MS = 2600; // a refusal hint stays this long
const SHAKE_MS = 420; // highlight shake length
const DIM_ALPHA = 0.16; // spotlight dims the rest this much
export const ACCENTS = { ink: 'var(--tut-white)', water: 'var(--tut-white)', power: 'var(--tut-white)', fail: 'var(--tut-red)', pass: 'var(--tut-green)' }; // bubble and highlight colours

const svgNode = (name, attributes = {}) => {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
};

// Bubbles with leader lines, highlights and the spotlight over the game screen
// hooks: resolve(target) gives {x, y} or {left, top, width, height} or null; safe() gives the free screen rect
export function createTutorialOverlay(hooks) {
  const root = document.createElement('div');
  root.className = 'tut-overlay';
  root.hidden = true;
  const svg = svgNode('svg', { class: 'tut-overlay-svg' });
  const mask = svgNode('mask', { id: 'tutSpot' });
  const defs = svgNode('defs');
  defs.append(mask);
  const dim = svgNode('rect', { class: 'tut-dim', x: 0, y: 0, width: '100%', height: '100%', mask: 'url(#tutSpot)', fill: `rgba(29, 30, 32, ${DIM_ALPHA})` });
  const marks = svgNode('g', { class: 'tut-marks' });
  const leader = svgNode('path', { class: 'tut-leader' });
  const foot = svgNode('circle', { class: 'tut-leader-foot', r: 3.5 });
  svg.append(defs, dim, marks, leader, foot);
  const bubble = document.createElement('div');
  bubble.className = 'tut-bubble';
  const label = document.createElement('span');
  label.className = 'tut-bubble-label';
  const text = document.createElement('p');
  text.className = 'tut-bubble-text';
  const hint = document.createElement('p');
  hint.className = 'tut-bubble-hint';
  hint.hidden = true;
  const actions = document.createElement('div');
  actions.className = 'tut-bubble-actions';
  actions.hidden = true;
  bubble.append(label, text, hint, actions);
  root.append(svg, bubble);
  document.body.append(root);

  let shown = null;
  let hintTimer = null;
  let frame = 0;

  const rectOf = (place) => (place && place.width !== undefined ? place : null);
  const pointOf = (place) => (!place ? null : place.width !== undefined ? { x: place.left + place.width / 2, y: place.top + place.height / 2 } : place);

  // Bubble beside its anchor, on the side with room, inside the safe area
  function placeBubble(anchor) {
    const safe = hooks.safe();
    const width = bubble.offsetWidth;
    const height = bubble.offsetHeight;
    const clampX = (x) => Math.min(Math.max(x, safe.left + EDGE_PX), safe.right - width - EDGE_PX);
    const clampY = (y) => Math.min(Math.max(y, safe.top + EDGE_PX), safe.bottom - height - EDGE_PX);
    if (!anchor) return { x: clampX((safe.left + safe.right - width) / 2), y: clampY(safe.top + (safe.bottom - safe.top) * 0.22) };
    const rect = rectOf(anchor) || { left: anchor.x, top: anchor.y, width: 0, height: 0 };
    const middle = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const options = [
      { x: rect.left + rect.width + BUBBLE_GAP_PX, y: middle.y - height - BUBBLE_GAP_PX / 3 },
      { x: rect.left - BUBBLE_GAP_PX - width, y: middle.y - height - BUBBLE_GAP_PX / 3 },
      { x: middle.x - width / 2, y: rect.top - BUBBLE_GAP_PX - height },
      { x: middle.x - width / 2, y: rect.top + rect.height + BUBBLE_GAP_PX },
      { x: rect.left + rect.width + BUBBLE_GAP_PX, y: middle.y + BUBBLE_GAP_PX / 3 },
      { x: rect.left - BUBBLE_GAP_PX - width, y: middle.y + BUBBLE_GAP_PX / 3 },
    ];
    const fits = (spot) => spot.x >= safe.left + EDGE_PX && spot.y >= safe.top + EDGE_PX && spot.x + width <= safe.right - EDGE_PX && spot.y + height <= safe.bottom - EDGE_PX;
    const spot = options.find(fits) || options[0];
    return { x: clampX(spot.x), y: clampY(spot.y) };
  }

  // Leader from the bubble's nearest edge to the anchor
  function drawLeader(box, anchor) {
    const target = pointOf(anchor);
    if (!target) {
      leader.setAttribute('d', '');
      foot.setAttribute('visibility', 'hidden');
      return;
    }
    const start = { x: Math.min(Math.max(target.x, box.x), box.x + box.width), y: Math.min(Math.max(target.y, box.y), box.y + box.height) };
    let end = target;
    const rect = rectOf(anchor);
    if (rect) {
      const pad = RECT_PAD_PX;
      end = { x: Math.min(Math.max(start.x, rect.left - pad), rect.left + rect.width + pad), y: Math.min(Math.max(start.y, rect.top - pad), rect.top + rect.height + pad) };
    }
    // Drafting leader: one elbow, horizontal first
    const elbow = Math.abs(end.x - start.x) > Math.abs(end.y - start.y) ? { x: end.x - Math.sign(end.x - start.x) * Math.min(Math.abs(end.y - start.y), Math.abs(end.x - start.x)), y: start.y } : { x: start.x, y: start.y };
    leader.setAttribute('d', `M${start.x},${start.y} L${elbow.x},${elbow.y} L${end.x},${end.y}`);
    foot.setAttribute('cx', end.x);
    foot.setAttribute('cy', end.y);
    foot.setAttribute('visibility', 'visible');
  }

  // Outlines and spotlight holes for the highlight targets
  function drawMarks(places) {
    marks.replaceChildren();
    mask.replaceChildren(svgNode('rect', { x: 0, y: 0, width: '100%', height: '100%', fill: 'white' }));
    for (const place of places) {
      if (!place) continue;
      const rect = rectOf(place);
      if (rect) {
        const attributes = { x: rect.left - RECT_PAD_PX, y: rect.top - RECT_PAD_PX, width: rect.width + RECT_PAD_PX * 2, height: rect.height + RECT_PAD_PX * 2, rx: 6 };
        marks.append(svgNode('rect', { ...attributes, class: 'tut-glow' }), svgNode('rect', { ...attributes, class: 'tut-mark' }));
        mask.append(svgNode('rect', { ...attributes, fill: 'black' }));
      } else {
        marks.append(svgNode('circle', { cx: place.x, cy: place.y, r: POINT_RING_PX, class: 'tut-glow' }), svgNode('circle', { cx: place.x, cy: place.y, r: POINT_RING_PX, class: 'tut-mark' }));
        mask.append(svgNode('circle', { cx: place.x, cy: place.y, r: POINT_RING_PX * 2, fill: 'black' }));
      }
    }
  }

  function draw() {
    frame = 0;
    if (!shown) return;
    const anchor = shown.bubble && shown.bubble.at ? hooks.resolve(shown.bubble.at) : null;
    const places = (shown.highlight || []).map(hooks.resolve);
    drawMarks(places);
    dim.setAttribute('visibility', shown.spotlight ? 'visible' : 'hidden');
    if (!shown.bubble) {
      bubble.hidden = true;
      drawLeader(null, null);
      return;
    }
    bubble.hidden = false;
    const spot = placeBubble(anchor);
    bubble.style.transform = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px)`;
    drawLeader({ x: spot.x, y: spot.y, width: bubble.offsetWidth, height: bubble.offsetHeight }, anchor);
  }
  const loop = () => {
    if (!shown) return;
    draw();
    frame = requestAnimationFrame(loop);
  };

  return {
    element: root,
    bubble,
    // One step's bubble and highlights; view: {bubble: {text, label, at}, highlight, spotlight, accent, done}
    show(view) {
      shown = view;
      root.hidden = !view;
      if (!view) {
        cancelAnimationFrame(frame);
        return;
      }
      root.style.setProperty('--tut-accent', ACCENTS[view.accent] || ACCENTS.ink);
      if (view.bubble) {
        text.textContent = view.bubble.text;
        label.textContent = view.bubble.label || '';
        label.hidden = !view.bubble.label;
        actions.replaceChildren();
        for (const entry of view.bubble.actions || []) {
          const press = document.createElement('button');
          press.type = 'button';
          press.className = `tut-btn${entry.primary ? ' is-primary' : ''}`;
          press.textContent = entry.label;
          press.addEventListener('click', () => hooks.action && hooks.action(entry.id));
          actions.append(press);
        }
        actions.hidden = !(view.bubble.actions && view.bubble.actions.length);
        bubble.classList.toggle('has-actions', !actions.hidden);
      }
      bubble.classList.toggle('is-done', !!view.done);
      hint.hidden = true;
      cancelAnimationFrame(frame);
      loop();
    },
    // Short hint under the bubble text, and a shake of the highlights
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
    hide() {
      shown = null;
      root.hidden = true;
      cancelAnimationFrame(frame);
    },
    remove() {
      this.hide();
      root.remove();
    },
  };
}
