import { COPY } from './copy.js';
import { badgeSvg } from './badgeart.js';
import { scrapShape, scrapPath, scrapKey, scrapTilt, SCRAP_VIEW } from '../core/scrap.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const VIEWER_TILT_DEG = 14; // most the scrap leans toward the pointer, never past edge on
const VIEWER_BADGE_SIZE = 200; // badge on the scrap, px
const PAPER = '#ecdfbd'; // map paper
const PAPER_EDGE = '#5a4530'; // scrap outline ink
const STAIN = '#7a5a32'; // tea and coffee stains
const GRANTED_DATE = { month: 'short', day: 'numeric', year: 'numeric' }; // date under the name

let viewerCount = 0; // ids for gradients and clips

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function svgNode(tag, attributes = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));

// The worn paper scrap as SVG; the light gradient follows the tilt
function scrapSvg(shape) {
  const id = `scrap-${++viewerCount}`;
  const [w, h] = SCRAP_VIEW;
  const svg = svgNode('svg', { class: 'badge-scrap-paper', viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' });
  const defs = svgNode('defs');
  const outline = scrapPath(shape.outline);
  const clip = svgNode('clipPath', { id: `${id}-clip` });
  clip.append(svgNode('path', { d: outline }));
  const paper = svgNode('radialGradient', { id: `${id}-paper`, cx: '50%', cy: '42%', r: '70%' });
  paper.append(svgNode('stop', { offset: '0%', 'stop-color': '#f6ecd2' }), svgNode('stop', { offset: '100%', 'stop-color': PAPER }));
  const light = svgNode('linearGradient', { id: `${id}-light`, class: 'badge-scrap-light', x1: '0.5', y1: '0', x2: '0.5', y2: '1' });
  light.append(svgNode('stop', { offset: '0%', 'stop-color': '#fff', 'stop-opacity': 0.28 }), svgNode('stop', { offset: '100%', 'stop-color': '#000', 'stop-opacity': 0.22 }));
  const blot = svgNode('filter', { id: `${id}-blot`, x: '-30%', y: '-30%', width: '160%', height: '160%' });
  blot.append(svgNode('feTurbulence', { type: 'fractalNoise', baseFrequency: 0.06, numOctaves: 2, seed: 7 }), svgNode('feDisplacementMap', { in: 'SourceGraphic', scale: 14 }));
  defs.append(clip, paper, light, blot);
  svg.append(defs, svgNode('path', { d: outline, fill: `url(#${id}-paper)` }));
  const inside = svgNode('g', { 'clip-path': `url(#${id}-clip)` });
  for (const stain of shape.stains) {
    inside.append(svgNode('circle', { cx: stain.x, cy: stain.y, r: stain.r, fill: STAIN, opacity: stain.opacity, filter: `url(#${id}-blot)` }));
    inside.append(svgNode('circle', { cx: stain.x, cy: stain.y, r: stain.r * 0.92, fill: 'none', stroke: STAIN, 'stroke-width': 1, opacity: stain.opacity * 1.6, filter: `url(#${id}-blot)` }));
  }
  for (const spot of shape.spots) inside.append(svgNode('circle', { cx: spot.x, cy: spot.y, r: spot.r, fill: PAPER_EDGE, opacity: 0.55 }));
  inside.append(svgNode('path', { d: outline, fill: 'none', stroke: STAIN, 'stroke-width': 14, opacity: 0.16 }));
  inside.append(svgNode('rect', { x: 0, y: 0, width: w, height: h, fill: `url(#${id}-light)` }));
  svg.append(inside);
  for (const hole of shape.pinholes) {
    svg.append(svgNode('circle', { cx: hole.x, cy: hole.y, r: hole.r + 1.4, fill: 'none', stroke: STAIN, 'stroke-width': 1, opacity: 0.45 }));
    svg.append(svgNode('circle', { cx: hole.x, cy: hole.y, r: hole.r, fill: '#17130e' }));
  }
  svg.append(svgNode('path', { d: outline, fill: 'none', stroke: PAPER_EDGE, 'stroke-width': 2.2, 'stroke-linejoin': 'round' }));
  return svg;
}

// Badge viewer: the badge on a seeded scrap of paper under one soft light; returns {open(badge, playerId, from), close, isOpen}
export function setupBadgeViewer({ host = document.body, reducedMotion = () => false } = {}) {
  const viewer = node('div', 'badge-viewer');
  viewer.hidden = true;
  viewer.setAttribute('role', 'dialog');
  viewer.setAttribute('aria-modal', 'true');
  host.append(viewer);
  let returnTo = null;
  let scrap = null;
  let gradient = null;
  let rest = 0;

  function lean(rotateX, rotateY) {
    if (!scrap) return;
    scrap.style.transform = `rotateX(${rotateX}deg) rotateY(${rotateY}deg) rotate(${rest}deg)`;
    if (gradient) {
      gradient.setAttribute('x1', String(0.5 - rotateY / 60));
      gradient.setAttribute('y1', String(-rotateX / 60));
      gradient.setAttribute('x2', String(0.5 + rotateY / 60));
      gradient.setAttribute('y2', String(1 + rotateX / 60));
    }
  }

  function open(badge, playerId, from = null) {
    returnTo = from;
    const shape = scrapShape(scrapKey(playerId, badge));
    rest = shape.tilt;
    const stage = node('div', 'badge-viewer-stage');
    scrap = node('div', 'badge-scrap');
    const paper = scrapSvg(shape);
    gradient = paper.querySelector('.badge-scrap-light');
    const art = node('div', 'badge-scrap-art');
    art.append(badgeSvg(badge, { size: VIEWER_BADGE_SIZE, key: `viewer:${playerId}` }));
    scrap.append(paper, art);
    stage.append(scrap);
    const words = node('div', 'badge-viewer-words');
    const title = node('h2', 'badge-viewer-name', badge.name);
    title.id = `badge-viewer-title-${viewerCount}`;
    viewer.setAttribute('aria-labelledby', title.id);
    words.append(title, node('p', 'badge-viewer-date', fill(COPY.profileGranted, { date: new Date(badge.granted).toLocaleDateString('en-US', GRANTED_DATE) })), node('p', 'badge-viewer-text', badge.description || ''));
    const shut = node('button', 'badge-viewer-close', COPY.pageClose);
    shut.type = 'button';
    shut.addEventListener('click', close);
    viewer.replaceChildren(node('div', 'badge-viewer-light'), shut, stage, words);
    viewer.hidden = false;
    lean(0, 0);
    shut.focus();
  }

  function close() {
    if (viewer.hidden) return;
    viewer.hidden = true;
    viewer.replaceChildren();
    scrap = null;
    gradient = null;
    if (returnTo && returnTo.focus) returnTo.focus();
    returnTo = null;
  }

  viewer.addEventListener('pointermove', (event) => {
    if (!scrap || reducedMotion()) return;
    const box = scrap.parentNode.getBoundingClientRect();
    const tilt = scrapTilt((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height, VIEWER_TILT_DEG);
    lean(tilt.rotateX, tilt.rotateY);
  });
  viewer.addEventListener('pointerleave', () => lean(0, 0));
  viewer.addEventListener('click', (event) => {
    if (event.target === viewer || event.target.classList.contains('badge-viewer-stage')) close();
  });
  // Esc closes the viewer before the sheet under it
  window.addEventListener('keydown', (event) => {
    if (viewer.hidden || event.key !== 'Escape') return;
    event.stopImmediatePropagation();
    event.preventDefault();
    close();
  }, true);
  return { open, close, isOpen: () => !viewer.hidden };
}
