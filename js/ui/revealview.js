import { COPY } from './copy.js';
import { DELIVERY_RARITY_ODDS, RESIDENT_RARITIES } from '../config.js';
import { revealBeats, ladderOdds, SKETCH_DRAW_MS } from '../core/reveal.js';
import { later, motion } from './motionclock.js';

const PERCENT = 100; // chance to percent
const ODDS_STEPS = 10; // percent shown to one decimal

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const showing = new Set(); // close() of every reveal on screen

// Closes every reveal on screen
export function closeReveals() {
  for (const close of [...showing]) close();
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));

// A rung's chance as a short percent
export const oddsText = (chance) => fill(COPY.revealOdds, { percent: Math.round(chance * PERCENT * ODDS_STEPS) / ODDS_STEPS });

// Rarity ladder: one rung per tier with its chance from the module rarity odds
export function revealLadder(odds = DELIVERY_RARITY_ODDS) {
  const ladder = node('ol', 'reveal-ladder');
  ladder.append(...ladderOdds(odds).map(({ rarity, chance }) => {
    const rung = node('li', 'reveal-rung');
    rung.dataset.rarity = rarity;
    rung.append(node('span', 'reveal-rung-name', COPY.rarityNames[rarity] || rarity), node('span', 'reveal-rung-odds', oddsText(chance)));
    return rung;
  }));
  return ladder;
}

// Rungs lit up to index, the one at index current
export function lightRungs(ladder, index) {
  [...ladder.children].forEach((rung, at) => {
    rung.classList.toggle('is-lit', at <= index);
    rung.classList.toggle('is-current', at === index);
  });
}

// Permit Delivery reveal over the dimmed app: plinth, sketch, linework, ladder climb, stamp, then the turning module
// stage: the showroom stage, borrowed and put back; ready resolves once the module is on the plinth
export function openReveal({ stage, showroom, name, rarity, seed, ready, reducedMotion, onKeep, onClose }) {
  const top = Math.max(0, RESIDENT_RARITIES.indexOf(rarity));
  const page = node('div', 'reveal-page');
  page.setAttribute('role', 'dialog');
  page.setAttribute('aria-modal', 'true');
  page.setAttribute('aria-label', fill(COPY.revealLabel, { name }));
  page.dataset.phase = 'plinth';
  const ladder = revealLadder();
  const slot = node('div', 'reveal-slot');
  const stamp = node('span', 'reveal-stamp', COPY.rarityNames[rarity] || rarity);
  stamp.dataset.rarity = rarity;
  stamp.hidden = true;
  const title = node('p', 'reveal-name', name);
  const actions = node('div', 'reveal-actions');
  const keep = node('button', 'primary', COPY.revealKeep);
  const shut = node('button', 'plain', COPY.revealClose);
  keep.type = 'button';
  shut.type = 'button';
  actions.append(keep, shut);
  actions.hidden = true;
  const home = node('span');
  home.hidden = true;
  stage.before(home);
  slot.append(stage, stamp);
  page.append(ladder, slot, title, actions);
  document.body.append(page);
  document.body.classList.add('has-reveal');
  showroom.setTurning(false);
  showroom.drawTo(0);
  let timers = [];
  let frame = 0;
  let open = true;
  let done = false;

  function climb(index) {
    page.dataset.tier = RESIDENT_RARITIES[index];
    page.dataset.beat = String(index % 2);
    page.style.setProperty('--rung', String(index));
    lightRungs(ladder, index);
  }
  // Module lines draw bottom to top on the reward clock
  function draw() {
    let last = 0;
    let drawn = 0;
    const step = (now) => {
      drawn += last ? (now - last) * motion.rate : 0;
      last = now;
      showroom.drawTo(Math.min(1, drawn / SKETCH_DRAW_MS));
      if (drawn < SKETCH_DRAW_MS && open) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }
  function turn() {
    done = true;
    page.dataset.phase = 'turn';
    showroom.setTurning(true);
    actions.hidden = false;
    keep.focus();
  }
  function play(beat, index) {
    if (!open) return;
    if (beat.phase === 'tier') {
      page.dataset.phase = 'tier';
      climb(index);
    } else if (beat.phase === 'stamp') stamp.hidden = false;
    else if (beat.phase === 'turn') turn();
    else page.dataset.phase = beat.phase;
    if (beat.phase === 'sketch') draw();
  }
  // Straight to the end: the real rarity, stamp and turning module
  function finish() {
    if (done || !open) return;
    for (const timer of timers) clearTimeout(timer);
    timers = [];
    cancelAnimationFrame(frame);
    showroom.drawTo(1);
    climb(top);
    stamp.hidden = false;
    turn();
  }
  function close(kept) {
    if (!open) return;
    open = false;
    showing.delete(shutOne);
    for (const timer of timers) clearTimeout(timer);
    cancelAnimationFrame(frame);
    window.removeEventListener('keydown', keys, true);
    showroom.drawTo(1);
    showroom.setTurning(true);
    home.before(stage);
    home.remove();
    page.remove();
    document.body.classList.remove('has-reveal');
    if (kept && onKeep) onKeep();
    if (!kept && onClose) onClose();
  }
  // App keys stay off; Escape skips to the end, then closes
  function keys(event) {
    event.stopPropagation();
    if (event.key !== 'Escape') return;
    event.preventDefault();
    if (done) close(false);
    else finish();
  }
  keep.addEventListener('click', () => close(true));
  shut.addEventListener('click', () => close(false));
  page.addEventListener('pointerdown', (event) => {
    if (!done && !actions.contains(event.target)) finish();
  });
  window.addEventListener('keydown', keys, true);
  const shutOne = () => close(false);
  showing.add(shutOne);
  Promise.resolve(ready).then(() => {
    if (!open) return;
    if (reducedMotion) return finish();
    let tier = 0;
    for (const beat of revealBeats(rarity, seed)) {
      const index = beat.phase === 'tier' ? tier++ : tier - 1;
      timers.push(later(() => play(beat, index), beat.at));
    }
  });
  return { close: shutOne, finish, isOpen: () => open };
}
