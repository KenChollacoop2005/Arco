import { COPY } from './copy.js';
import { DELIVERY_RARITY_ODDS, RESIDENT_RARITIES, REVEAL_GLOW } from '../config.js';
import { revealBeats, revealVariant, popAt, stampTilt, chanceOf, CONFETTI } from '../core/reveal.js';
import { makeRng, mixSeed } from '../core/rng.js';
import { pieceVariant, pieceRarity } from '../core/owned.js';
import { ownedLines } from './functiontext.js';
import { portCounts, needsOf, pieceExtras, pieceFunction } from '../core/piecefacts.js';
import { portSkin } from '../core/portview.js';
import { later } from './motionclock.js';

const PERCENT = 100; // chance to percent
const ODDS_STEPS = 10; // percent shown to one decimal
export const REVEAL_ZOOM = 1.4; // stage zoom, about three times the Collection plinth
export const REVEAL_SPIN = 0.75; // turn speed share of the Collection's
export const REVEAL_HEADROOM_MM = 34; // room above the piece for the crane
const DUST_PUFFS = 12; // dust puffs for a Common
const CONFETTI_SALT = 0xc0f7; // confetti stream apart from pacing
const CONFETTI_SPREAD_VW = 46; // confetti drift either side of centre
const CONFETTI_FALL_MS = [1600, 2800]; // confetti fall time range
const CONFETTI_DELAY_MS = 500; // longest confetti start delay
export const REVEAL_DARK_MS = 280; // fade to black before the reveal
const PORT_COPY = { power: 'portPower', 'water-in': 'portWaterIn', 'water-out': 'portWaterOut', line: 'portLine' }; // port type to copy key

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const showing = new Set(); // close() of every reveal on screen
const SVG = 'http://www.w3.org/2000/svg'; // namespace for the bubble filter
const BUBBLE_ID = 'reveal-bubble'; // charge edge filter id

// Noise filter that bubbles the glow edge during a charge
function bubbleFilter() {
  const make = (tag, attributes) => {
    const element = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
    return element;
  };
  const svg = make('svg', { class: 'reveal-defs', width: 0, height: 0, 'aria-hidden': 'true' });
  const filter = make('filter', { id: BUBBLE_ID, x: '-5%', y: '-5%', width: '110%', height: '110%' });
  const noise = make('feTurbulence', { type: 'fractalNoise', baseFrequency: REVEAL_GLOW.bubbleScale, numOctaves: 2, seed: 7 });
  const low = REVEAL_GLOW.bubbleScale * 0.8;
  const high = REVEAL_GLOW.bubbleScale * 1.25;
  noise.append(make('animate', { attributeName: 'baseFrequency', values: `${low};${high};${low}`, dur: `${(1 / REVEAL_GLOW.bubbleHz).toFixed(2)}s`, repeatCount: 'indefinite' }));
  const shift = make('feDisplacementMap', { in: 'SourceGraphic', scale: 0, xChannelSelector: 'R', yChannelSelector: 'G' });
  const grow = make('animate', { attributeName: 'scale', from: 0, to: 0, dur: `${REVEAL_GLOW.chargeMs}ms`, begin: 'indefinite', fill: 'freeze' });
  shift.append(grow);
  filter.append(noise, shift);
  svg.append(filter);
  // Grows the bubbling from none over the charge
  const start = (ms) => {
    const short = Math.min(window.innerWidth || 0, window.innerHeight || 0);
    grow.setAttribute('to', String(2 * REVEAL_GLOW.wobble * short));
    grow.setAttribute('dur', `${Math.round(ms)}ms`);
    if (grow.beginElement) grow.beginElement();
  };
  return { svg, start };
}
const vmin = (share) => `${(share * PERCENT).toFixed(2)}vmin`;

// Fades the screen to black; returns a remover
export function darkenScreen() {
  let cover = document.querySelector('.reveal-cover');
  if (!cover) {
    cover = node('div', 'reveal-cover');
    cover.style.setProperty('--dark', `${REVEAL_DARK_MS}ms`);
    document.body.append(cover);
  }
  return () => cover.remove();
}

// Closes every reveal on screen
export function closeReveals() {
  for (const close of [...showing]) close();
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));

// A chance as a short percent
export const oddsText = (chance) => fill(COPY.revealOdds, { percent: Math.round(chance * PERCENT * ODDS_STEPS) / ODDS_STEPS });

// Drawer rows of an owned piece: rarity, specials or quirks, ports, needs
export function revealDetails(piece) {
  const variant = pieceVariant(piece);
  const extras = pieceExtras(piece);
  const special = [
    extras.special && COPY.specialNames[extras.special],
    extras.amenity && fill(COPY.revealAmenity, { name: COPY.amenityFunctionNames[extras.amenity] }),
    extras.quirk && COPY.quirkNames[extras.quirk],
    ...ownedLines(pieceFunction(piece), piece.family, pieceRarity(piece), extras.special, piece.fp).map((line) => line.text),
  ].filter(Boolean);
  const ports = variant ? portCounts(variant).map(({ type, count }) => fill(COPY.revealPortCount, { count, port: type === 'power' ? COPY.portCardKinds[portSkin({ type }, variant)] : COPY[PORT_COPY[type]] || type })) : [];
  const needs = variant ? needsOf(variant).map((need) => COPY[need]) : [];
  return [
    [COPY.revealRarity, COPY.rarityNames[pieceRarity(piece)]],
    [COPY.revealSpecial, special.join(', ') || COPY.revealNone],
    [COPY.revealPorts, ports.join(', ') || COPY.revealNone],
    [COPY.revealNeeds, needs.join(', ') || COPY.revealNothing],
  ];
}

// Confetti in the rarity colour, more for rarer; a Common gets a dust puff
function burst(rarity, seed) {
  const layer = node('div', 'reveal-confetti');
  const rng = makeRng(mixSeed(seed >>> 0, CONFETTI_SALT));
  const count = CONFETTI[rarity] || 0;
  if (count === 0) {
    for (let index = 0; index < DUST_PUFFS; index++) {
      const puff = node('span', 'reveal-dust');
      puff.style.setProperty('--angle', `${(index / DUST_PUFFS) * 360 + rng.range(-12, 12)}deg`);
      puff.style.setProperty('--size', `${Math.round(rng.range(18, 34))}px`);
      layer.append(puff);
    }
    return layer;
  }
  for (let index = 0; index < count; index++) {
    const bit = node('span', 'reveal-bit');
    bit.style.setProperty('--x', `${rng.range(-CONFETTI_SPREAD_VW, CONFETTI_SPREAD_VW).toFixed(1)}vw`);
    bit.style.setProperty('--drift', `${rng.range(-8, 8).toFixed(1)}vw`);
    bit.style.setProperty('--spin', `${Math.round(rng.range(-720, 720))}deg`);
    bit.style.setProperty('--fall', `${Math.round(rng.range(...CONFETTI_FALL_MS))}ms`);
    bit.style.setProperty('--delay', `${Math.round(rng.next() * CONFETTI_DELAY_MS)}ms`);
    bit.style.setProperty('--shade', `${Math.round(rng.range(0, 45))}%`);
    layer.append(bit);
  }
  return layer;
}

// Permit Delivery reveal: the build, its checks, stamps, drawer
// stage: the showroom stage, borrowed and put back; props: the stage props; ready resolves once the piece is on the plinth
export function openReveal({ stage, showroom, props, piece, name, seed, ready, reducedMotion, odds = DELIVERY_RARITY_ODDS, onClose, onCollection, onArcology }) {
  const rarity = pieceRarity(piece);
  const top = Math.max(0, RESIDENT_RARITIES.indexOf(rarity));
  const page = node('div', 'reveal-page');
  page.setAttribute('role', 'dialog');
  page.setAttribute('aria-modal', 'true');
  page.setAttribute('aria-label', fill(COPY.revealLabel, { name }));
  page.dataset.phase = 'survey';
  page.dataset.tier = RESIDENT_RARITIES[0];
  page.dataset.glow = 'none';
  page.style.setProperty('--level', '0');
  const glow = node('div', 'reveal-glow');
  const bubble = bubbleFilter();
  const glowTimes = { '--rise-ms': REVEAL_GLOW.riseMs, '--snap-ms': REVEAL_GLOW.snapMs, '--settle-ms': REVEAL_GLOW.settleMs, '--shake-ms': REVEAL_GLOW.shakeMs };
  for (const [name, ms] of Object.entries(glowTimes)) page.style.setProperty(name, `${ms}ms`);
  for (const [name, value] of Object.entries({ '--creep': REVEAL_GLOW.creep, '--brighten': REVEAL_GLOW.brighten, '--snap-over': REVEAL_GLOW.snapOver, '--settle-under': REVEAL_GLOW.settleUnder, '--spread': REVEAL_GLOW.shadowSpread })) page.style.setProperty(name, String(value));
  page.style.setProperty('--shake-px', `${REVEAL_GLOW.shakePx}px`);
  const slot = node('div', 'reveal-slot');
  const stamps = node('div', 'reveal-stamps');
  const stamp = node('span', 'reveal-stamp', COPY.rarityNames[rarity] || rarity);
  stamp.dataset.rarity = rarity;
  stamp.style.setProperty('--tilt', `${stampTilt(seed)}deg`);
  const chance = node('span', 'reveal-chance', oddsText(chanceOf(odds, rarity)));
  chance.dataset.rarity = rarity;
  chance.style.setProperty('--tilt', `${-stampTilt(seed + 1)}deg`);
  stamp.hidden = true;
  chance.hidden = true;
  stamps.append(stamp, chance);
  const drawer = node('aside', 'reveal-drawer');
  drawer.dataset.rarity = rarity;
  const facts = node('dl', 'reveal-facts');
  for (const [label, value] of revealDetails(piece)) facts.append(node('dt', '', label), node('dd', '', value));
  drawer.append(node('h2', 'reveal-name', name), facts);
  drawer.hidden = true;
  const shut = node('button', 'plain reveal-close', COPY.revealClose);
  const actions = node('div', 'reveal-actions');
  const collection = node('button', 'primary', COPY.revealCollection);
  const arcology = node('button', 'primary', COPY.revealArcology);
  for (const button of [shut, collection, arcology]) button.type = 'button';
  actions.append(collection, arcology);
  actions.hidden = true;
  const home = node('span');
  home.hidden = true;
  stage.before(home);
  slot.append(stage);
  page.append(bubble.svg, glow, slot, stamps, drawer, shut, actions);
  document.body.append(page);
  document.body.classList.add('has-reveal');
  for (const cover of document.querySelectorAll('.reveal-cover')) cover.remove();
  showroom.stage({ zoom: REVEAL_ZOOM, spin: REVEAL_SPIN, headroom: REVEAL_HEADROOM_MM });
  showroom.setTurning(false);
  showroom.setPour(0);
  let timers = [];
  let open = true;
  let done = false;
  let level = 0;
  setStage('stage', 0);

  function setLevel(index) {
    level = index;
    page.dataset.tier = RESIDENT_RARITIES[index];
    page.style.setProperty('--level', String(index));
  }
  // Glow width and strength of a stage, and the one it came from or heads to
  function setStage(prefix, index) {
    page.style.setProperty(`--${prefix}-w`, vmin(REVEAL_GLOW.width[index]));
    page.style.setProperty(`--${prefix}-a`, String(REVEAL_GLOW.opacity[index]));
  }
  // Glow states retrigger their animation by swapping between two names
  function setGlow(state) {
    page.dataset.glow = page.dataset.glow === state ? `${state}-again` : state;
  }
  function land() {
    stamp.hidden = false;
    if (!reducedMotion) page.append(burst(rarity, seed));
  }
  function showDrawer() {
    drawer.hidden = false;
    drawer.classList.add('is-open');
  }
  function end() {
    done = true;
    page.dataset.phase = 'done';
    showroom.setTurning(true);
    actions.hidden = false;
    collection.focus();
  }
  // A check that climbs: pause, charge, pop to the next stage
  function runCheck(beat) {
    const pop = popAt(beat);
    if (pop === null) return;
    const next = RESIDENT_RARITIES.indexOf(beat.check);
    const chargeMs = beat.steps.charge[1] - beat.steps.charge[0];
    page.style.setProperty('--charge', `${Math.round(chargeMs)}ms`);
    page.style.setProperty('--shake-at', `${Math.round(Math.max(0, chargeMs - REVEAL_GLOW.shakeMs))}ms`);
    timers.push(later(() => {
      if (!open || done) return;
      setStage('next', next);
      setGlow('charge');
      bubble.start(chargeMs);
    }, beat.steps.charge[0]));
    // Snap out, new colour at the peak, spring back
    timers.push(later(() => {
      if (!open || done) return;
      setStage('prev', level);
      setStage('stage', next);
      setGlow('pop');
    }, pop));
    timers.push(later(() => {
      if (open && !done) setLevel(next);
    }, pop + REVEAL_GLOW.snapMs));
  }
  function play(beat) {
    if (!open) return;
    page.dataset.phase = beat.phase;
    if (beat.phase === 'frame') setGlow('rise');
    if (beat.check) runCheck(beat);
    if (beat.phase === 'stamp') land();
    else if (beat.phase === 'chance') chance.hidden = false;
    else if (beat.phase === 'drawer') showDrawer();
    else if (beat.phase === 'done') return end();
    props.play(beat.phase, beat.ms, { ...beat, seed });
  }
  // Straight to the end: the real rarity, finished piece, stamps, drawer
  function finish() {
    if (done || !open) return;
    for (const timer of timers) clearTimeout(timer);
    timers = [];
    props.clear();
    showroom.setPour(null);
    setLevel(top);
    setStage('stage', top);
    page.dataset.glow = 'steady';
    if (stamp.hidden) land();
    chance.hidden = false;
    showDrawer();
    end();
  }
  function close(after) {
    if (!open) return;
    open = false;
    showing.delete(shutOne);
    for (const timer of timers) clearTimeout(timer);
    window.removeEventListener('keydown', keys, true);
    props.dispose();
    showroom.setPour(null);
    showroom.stage(null);
    showroom.setTurning(true);
    home.before(stage);
    home.remove();
    page.remove();
    document.body.classList.remove('has-reveal');
    if (after) after();
  }
  // App keys stay off; Escape skips to the end, then closes
  function keys(event) {
    event.stopPropagation();
    if (event.key !== 'Escape') return;
    event.preventDefault();
    if (done) close(onClose);
    else finish();
  }
  shut.addEventListener('click', () => close(onClose));
  collection.addEventListener('click', () => close(onCollection));
  arcology.addEventListener('click', () => close(onArcology));
  page.addEventListener('pointerdown', (event) => {
    if (!done && !shut.contains(event.target)) finish();
  });
  window.addEventListener('keydown', keys, true);
  const shutOne = () => close(null);
  showing.add(shutOne);
  Promise.resolve(ready).then(() => {
    if (!open) return;
    const shape = props.begin(revealVariant(piece));
    if (shape) page.dataset.walls = shape.walled ? 'solid' : 'cloth';
    if (reducedMotion) return finish();
    for (const beat of revealBeats(rarity, seed)) timers.push(later(() => play(beat), beat.at));
  });
  return { close: shutOne, finish, isOpen: () => open };
}
