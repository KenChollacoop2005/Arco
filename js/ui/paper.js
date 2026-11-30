import { sketchRng, sketchWeight, inkRect, inkLine, inkTick } from '../core/sketch.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const BOX_VIEW = 100; // stretched view box of a ruled box
const BOX_OVERSHOOT = [0.4, 1.6]; // corner run past, in stretched units
const BOX_BOW = 0.004; // stretched boxes bow less, wide ones would curve
const INK_WEIGHT = 1.2; // ruled box stroke, px
const PENCIL_WEIGHT = 0.7; // second pass and dividers, px
const FRAME_OUTER = 0.027; // portrait frame inset, share of its size
const FRAME_INNER = 0.068; // inner frame line inset, share of its size
const FRAME_OVERSHOOT = [0.01, 0.034]; // portrait frame corner run past, share of its size

function svgNode(tag, attributes = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

const stroke = (d, width, className) => svgNode('path', { d, class: className, 'stroke-width': width, fill: 'none', 'vector-effect': 'non-scaling-stroke', 'stroke-linecap': 'round' });

// Hand ruled border over an element, seeded by key; dividers split it into equal columns
export function ruledBox(host, key, { columns = 1, echo = true } = {}) {
  const rng = sketchRng(`box:${key}`);
  const svg = svgNode('svg', { class: 'ruled-box', viewBox: `0 0 ${BOX_VIEW} ${BOX_VIEW}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  for (const d of inkRect(rng, 1, 1, BOX_VIEW - 2, BOX_VIEW - 2, { overshoot: BOX_OVERSHOOT, bow: BOX_BOW })) svg.append(stroke(d, sketchWeight(rng, INK_WEIGHT), 'ink'));
  if (echo) for (const d of inkRect(rng, 1.4, 1.6, BOX_VIEW - 2.8, BOX_VIEW - 3, { overshoot: BOX_OVERSHOOT, bow: BOX_BOW })) svg.append(stroke(d, sketchWeight(rng, PENCIL_WEIGHT), 'pencil'));
  for (let column = 1; column < columns; column++) {
    const x = (BOX_VIEW * column) / columns;
    svg.append(stroke(inkLine(rng, x, 2, x, BOX_VIEW - 2, { overshoot: BOX_OVERSHOOT, bow: BOX_BOW }), sketchWeight(rng, PENCIL_WEIGHT), 'ink'));
  }
  host.classList.add('has-ruled-box');
  host.append(svg);
  return svg;
}

// One ruled line under a heading
export function ruledRule(key) {
  const rng = sketchRng(`rule:${key}`);
  const svg = svgNode('svg', { class: 'ruled-rule', viewBox: `0 0 ${BOX_VIEW} 4`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  svg.append(stroke(inkLine(rng, 0.5, 2, BOX_VIEW - 0.5, 2, { overshoot: [0, 0.4], bow: 0.004 }), sketchWeight(rng, INK_WEIGHT), 'ink'));
  return svg;
}

// Ink check mark for a daily at or over par
export function tickSvg(key, size = 22) {
  const rng = sketchRng(`tick:${key}`);
  const svg = svgNode('svg', { class: 'ink-tick', viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true' });
  svg.append(svgNode('path', { d: inkTick(rng, 2, 2, 20), fill: 'none', 'stroke-width': sketchWeight(rng, 2.2), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  return svg;
}

// Double ruled frame drawn round a portrait, in true units
export function portraitFrame(key, size, colour) {
  const rng = sketchRng(`frame:${key}`);
  const svg = svgNode('svg', { class: 'portrait-frame', viewBox: `0 0 ${size} ${size}`, width: size, height: size, 'aria-hidden': 'true' });
  const outer = size * FRAME_OUTER;
  const inner = size * FRAME_INNER;
  for (const d of inkRect(rng, outer, outer, size - 2 * outer, size - 2 * outer, { overshoot: [size * FRAME_OVERSHOOT[0], size * FRAME_OVERSHOOT[1]] })) svg.append(svgNode('path', { d, fill: 'none', class: 'ink', 'stroke-width': sketchWeight(rng, 1.6), 'stroke-linecap': 'round' }));
  for (const d of inkRect(rng, inner, inner, size - 2 * inner, size - 2 * inner, { overshoot: [size * FRAME_OVERSHOOT[0] / 3, size * FRAME_OVERSHOOT[1] / 3] })) svg.append(svgNode('path', { d, fill: 'none', style: `stroke: ${colour}`, 'stroke-width': sketchWeight(rng, 1), 'stroke-linecap': 'round' }));
  return svg;
}
