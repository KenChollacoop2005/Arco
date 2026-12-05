import { COPY } from './copy.js';
import { DELIVERY_RARITY_ODDS, RESIDENT_RARITIES } from '../config.js';
import { revealBeats, revealVariant, popAt, stampTilt, chanceOf, CONFETTI } from '../core/reveal.js';
import { makeRng, mixSeed } from '../core/rng.js';
import { pieceVariant, pieceRarity } from '../core/owned.js';
import { portCounts, needsOf, pieceExtras } from '../core/piecefacts.js';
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
  ].filter(Boolean);
  const ports = variant ? portCounts(variant).map(({ type, count }) => fill(COPY.revealPortCount, { count, port: COPY[PORT_COPY[type]] || type })) : [];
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
  page.append(glow, slot, stamps, drawer, shut, actions);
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

  function setLevel(index) {
    level = index;
    page.dataset.tier = RESIDENT_RARITIES[index];
    page.style.setProperty('--level', String(index));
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
  // A check: pause, charge on later climbs, pop
  function runCheck(beat) {
    const pop = popAt(beat);
    if (pop === null) return;
    if (beat.steps.charge) {
      page.style.setProperty('--charge', `${Math.round(beat.steps.charge[1] - beat.steps.charge[0])}ms`);
      timers.push(later(() => {
        if (open && !done) setGlow('charge');
      }, beat.steps.charge[0]));
    }
    timers.push(later(() => {
      if (!open || done) return;
      setLevel(beat.pass ? RESIDENT_RARITIES.indexOf(beat.check) : 0);
      page.dataset.lift = beat.steps.charge ? 'peak' : 'rest';
      setGlow('pop');
    }, pop));
  }
  function play(beat) {
    if (!open) return;
    page.dataset.phase = beat.phase;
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
