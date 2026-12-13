import { COPY } from './copy.js';
import { EXOTICS } from '../config.js';
import { motion } from './motionclock.js';
import { makeEnvelope, swoopEnvelope } from './envelope.js';
import { openApplication } from './application.js';
import { closePaperPops } from './paperpop.js';
import { closeMoveIns } from './movein.js';
import { closeReveals } from './revealview.js';
import { renderResidentCards } from './residentview.js';
import { renderResidentCard } from './residentcard.js';
import { rollResident } from '../core/residents.js';
import { residentRecord } from '../core/roster.js';
import { rollPerks } from '../core/perks.js';

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.5, 2]; // replay speed choices
const GALLERY_SEEDS = [3, 11, 29]; // looks seeds per tier in the gallery
const PERMIT_SEEDS = { common: 7, rare: 5, landmark: 19, exotic: 44 }; // permit cards per tier in the gallery
const TIERS = ['common', 'rare', 'landmark', 'exotic']; // every resident tier
const FAKE_PLAYER = { name: 'drafter', playerId: 4242 }; // the applicant on every fake form
const FAKE_DATE = '2026-12-01'; // fake Daily date on the form
const FAKE_NAMES = ['Ada Vance', 'Bo Lind', 'Cy Dorn', 'Di Marsh', 'Eli Root']; // fake applicants
const FAKE_PIECE_SEED = 7; // first fake Delivery piece seed
const EVENT_FIXTURE = 'fixture'; // an event id with no colour of its own: the plain event mark
export const REVEAL_PIECES = {
  small: { family: 'housing', fp: '1x1' }, // a 1x1
  long: { family: 'studio', fp: '1x2' }, // a 1x2
  busy: { family: 'gym', fp: '2x2', seeds: [8, 9, 10, 11, 12, 14] }, // an amenity with many features; these seeds wear its forms
  open: { family: 'playground', fp: '1x2' }, // a wall-less piece
  tall: { family: 'lookout', fp: '1x1' }, // an oddly shaped piece
  noodle: { family: 'foodstall', fp: '1x1' }, // a noodle stall
  noodleTall: { family: 'foodstall', fp: '1x1', h: 2 }, // a 1x1x2 noodle stall
}; // reveal test modules, each replayable at every rarity

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function button(text, onClick) {
  const press = node('button', 'plain debug-button', text);
  press.type = 'button';
  press.addEventListener('click', onClick);
  return press;
}

// A fake reward: one row per verdict, plus the slip
export function fakeReward(verdicts, { slip = true } = {}) {
  const residents = verdicts.map((approved, index) => ({
    id: `d${index + 1}`, name: FAKE_NAMES[index % FAKE_NAMES.length], looks: GALLERY_SEEDS[index % GALLERY_SEEDS.length] + index, rarity: TIERS[index % 3],
    base: 0.1, bonus: 0.05 * index, ...(index === 1 ? { luck: 0.05 } : {}), multiplier: 1.25, chance: 0.2, roll: approved ? 0.01 : 0.99, offered: approved,
  }));
  return {
    date: FAKE_DATE, expires: Date.now() + 864e5, picked: null, expired: false, percent: 108, residents,
    delivery: { base: 0.2, multiplier: 1.25, chance: 0.25, roll: slip ? 0.01 : 0.99, won: slip, id: slip ? 1 : null, opened: false },
    choices: residents.filter((row) => row.offered).map((row) => row.id),
  };
}

// A fake resident record of a tier; Exotics take their own look
export function fakeRecord(seed, rarity, extra = {}) {
  return { ...residentRecord(rollResident(seed, `debug-${rarity}-${seed}`), null), rarity, ...extra };
}

// Every tier at a few seeds, the 7 named Exotics, and the event mark fixture
export function galleryRecords() {
  const tiers = TIERS.filter((rarity) => rarity !== 'exotic').flatMap((rarity) => GALLERY_SEEDS.map((seed) => fakeRecord(seed, rarity)));
  const exotics = Object.keys(EXOTICS).map((exotic, index) => fakeRecord(40 + index, 'exotic', { exotic, name: EXOTICS[exotic].name }));
  return [...tiers, ...exotics, fakeRecord(17, 'common', { event: EVENT_FIXTURE })];
}

// The last moment cleared away: pop-ups, move-ins, reveals, the stand and any envelope in flight
export function clearMoments() {
  closePaperPops();
  closeMoveIns();
  closeReveals();
  for (const left of document.querySelectorAll('.debug-stand, body > .reward-envelope')) left.remove();
}

// Replays of every reward moment on fake data; never reaches the reward or ownership endpoints
// hooks: cardPortrait(record), playMoveIn(row) -> {done}, revealPiece(piece), reducedMotion()
export function openDebugPage(hooks) {
  const panel = node('aside', 'debug-page');
  panel.setAttribute('aria-label', COPY.debugTitle);
  const status = node('p', 'debug-status');
  status.setAttribute('role', 'status');
  let last = null;
  const replayable = (name, play) => () => {
    last = play;
    status.textContent = name;
    clearMoments();
    play();
  };

  // Every running animation follows the speed control
  function follow() {
    for (const animation of document.getAnimations()) if (animation.playbackRate !== motion.rate) animation.playbackRate = motion.rate;
    requestAnimationFrame(follow);
  }
  requestAnimationFrame(follow);

  // APPROVED and VOID mix: one toggle per row
  const verdicts = [true, false, true];
  const mix = node('div', 'debug-mix');
  function renderMix() {
    mix.replaceChildren(...verdicts.map((approved, index) => button(approved ? COPY.debugApproved : COPY.debugVoid, () => {
      verdicts[index] = !verdicts[index];
      renderMix();
    })), button('+', () => {
      if (verdicts.length < FAKE_NAMES.length) verdicts.push(true);
      renderMix();
    }), button('-', () => {
      if (verdicts.length > 1) verdicts.pop();
      renderMix();
    }));
  }
  renderMix();

  const formHooks = () => ({
    player: () => FAKE_PLAYER,
    portrait: (row) => hooks.cardPortrait(fakeRecord(row.looks, row.rarity)),
    accept: async () => ({ ok: true }),
    moveIn: (row) => hooks.playMoveIn(row).done,
    openDelivery: () => hooks.revealPiece(fakePiece('rare')),
    reducedMotion: hooks.reducedMotion,
  });
  // A new seed each play, so pacing and stamp tilt vary like real openings
  let plays = 0;
  let pick = 'busy';
  const fakePiece = (rarity, which = pick) => {
    const { seeds, ...piece } = REVEAL_PIECES[which];
    const seed = seeds ? seeds[plays % seeds.length] : FAKE_PIECE_SEED + plays;
    plays++;
    return { id: -1, ...piece, seed, rarity };
  };

  // The envelope sits on a stand-in results card; a press plays the swoop and the form
  function envelope(reward) {
    const stand = node('div', 'debug-stand');
    const sealed = makeEnvelope({ waiting: true });
    stand.append(sealed);
    document.body.append(stand);
    sealed.addEventListener('click', async () => {
      const flight = swoopEnvelope(sealed);
      stand.remove();
      openApplication(reward, { points: 420, hooks: formHooks(), envelope: await flight });
    }, { once: true });
  }
  const form = () => openApplication(fakeReward(verdicts), { points: 420, hooks: formHooks() });
  // Slip only: one VOID row, then the slip slides in
  const slip = () => openApplication(fakeReward([false]), { points: 420, hooks: formHooks() });
  // Sign here: the form lands at once, the lines wait for a press
  const sign = () => openApplication(fakeReward(verdicts), { points: 420, hooks: formHooks() }).finish();
  const dap = () => hooks.playMoveIn({ id: 'd1', name: FAKE_NAMES[0], looks: 3, rarity: 'rare' });

  const speed = node('label', 'debug-speed');
  const choice = node('select');
  for (const rate of SPEEDS) {
    const option = node('option', '', `${rate}x`);
    option.value = String(rate);
    option.selected = rate === 1;
    choice.append(option);
  }
  choice.addEventListener('change', () => { motion.rate = Number(choice.value); });
  speed.append(node('span', '', COPY.debugSpeed), choice);

  const picker = node('label', 'debug-speed');
  const pieces = node('select', 'debug-piece');
  for (const key of Object.keys(REVEAL_PIECES)) {
    const option = node('option', '', COPY.debugPieces[key] || key);
    option.value = key;
    option.selected = key === pick;
    pieces.append(option);
  }
  pieces.addEventListener('change', () => { pick = pieces.value; });
  picker.append(node('span', '', COPY.debugPiece), pieces);
  const reveals = node('div', 'debug-row');
  reveals.append(...TIERS.map((rarity) => button(COPY.rarityNames[rarity] || rarity, () => {
    const which = pick;
    replayable(`${COPY.debugReveal} ${COPY.debugPieces[which]} ${rarity}`, () => hooks.revealPiece(fakePiece(rarity, which)))();
  })));
  panel.append(
    node('h2', 'debug-title', COPY.debugTitle),
    speed,
    button(COPY.debugReplay, () => {
      if (!last) return;
      clearMoments();
      last();
    }),
    node('h3', 'debug-heading', COPY.debugForm), mix,
    button(COPY.debugEnvelope, replayable(COPY.debugEnvelope, () => envelope(fakeReward(verdicts)))),
    button(COPY.debugApplication, replayable(COPY.debugApplication, form)),
    button(COPY.debugSlip, replayable(COPY.debugSlip, slip)),
    button(COPY.debugSign, replayable(COPY.debugSign, sign)),
    button(COPY.debugDap, replayable(COPY.debugDap, dap)),
    node('h3', 'debug-heading', COPY.debugReveal), picker, reveals,
    node('h3', 'debug-heading', COPY.debugResidents),
    button(COPY.debugGallery, () => openGallery(hooks)),
    status,
  );
  document.body.append(panel);
  return panel;
}

// Resident gallery, a card under a NOTICE TO VACATE, and a Former residents list
function openGallery(hooks) {
  const page = node('div', 'debug-gallery');
  const close = button(COPY.debugClose, () => page.remove());
  const cards = node('ul', 'cards resident-cards debug-cards');
  const options = { evaluationOf: () => null, portrait: hooks.cardPortrait, nameOf: (id) => id, onPress() {}, onDrag: null };
  renderResidentCards(cards, galleryRecords(), options);
  const notice = node('div', 'debug-notice');
  renderResidentCard(notice, fakeRecord(21, 'landmark'), { nameOf: (id) => id, equipped: () => false, equip: async () => ({ ok: false }), notice: true });
  const former = node('ul', 'cards resident-cards debug-cards');
  renderResidentCards(former, [fakeRecord(5, 'common'), fakeRecord(8, 'rare')].map((record, index) => ({ ...record, id: `former-${index}` })), options);
  // Works permits: one perk for each tier, the most perks on the Exotic
  const permits = node('div', 'debug-permits');
  for (const [rarity, seed] of Object.entries(PERMIT_SEEDS)) {
    const exotic = rarity === 'exotic' ? Object.keys(EXOTICS)[0] : null;
    const record = fakeRecord(seed, rarity, exotic ? { exotic, name: EXOTICS[exotic].name } : {});
    const holder = node('div', 'debug-permit');
    holder.dataset.rarity = rarity;
    renderResidentCard(holder, record, { nameOf: (id) => id, equipped: () => false, equip: async () => ({ ok: false }), perks: rollPerks(seed, rarity, exotic, { chance: false }) });
    permits.append(holder);
  }
  page.append(close, node('h3', 'debug-heading', COPY.debugGallery), cards, node('h3', 'debug-heading', COPY.debugPermits), permits, node('h3', 'debug-heading', COPY.debugNotice), notice, node('h3', 'debug-heading', COPY.sectionFormer), former);
  document.body.append(page);
}
