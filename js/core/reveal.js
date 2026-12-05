import { RESIDENT_RARITIES, DEFAULT_RESIDENT_RARITY } from '../config.js';
import { makeRng, mixSeed } from './rng.js';
import { FAMILIES, normalizeVariant } from './catalog.js';
import { pieceVariant } from './owned.js';

export const REVEAL_ACTS = { rare: 'delivery', landmark: 'crane', exotic: 'unveil' }; // the upgrade each passed check plays
export const BUILD_STAGES = ['stakes', 'frame', 'detail', 'walls', 'top', 'features']; // build stages in order
export const CHECKS = { walls: 'rare', top: 'landmark' }; // the rarity each stage checks for
export const CHECK_MS = { pause: 450, charge: 950 }; // held pause at a check; charge-up before a later pop
export const STEP_MS = {
  stakes: { pop: 520 }, // posts pop up, a beat, strings snap
  frame: { sketch: 1000 }, // pillars sketch up, then the top outline
  detail: { sketch: 700 }, // the module's own edges sketch on
  walls: { rise: 1100 }, // plain walls rise band by band
  delivery: { enter: 700, stop: 300, tip: 420, dump: 500, lower: 380, leave: 460, rest: 400, rise: 1700 }, // the Rare truck, then the walls
  top: { settle: 450 }, // the plain top settles
  crane: { rise: 520, swing: 1250, lower: 1350, hammer: 1500, off: 450 }, // the Landmark crane lowers the top, workers hammer
  features: { pop: 800 }, // details pop on one by one
  finish: { fade: 650 }, // bricks and rim fade into the real look, cloth walls go
  unveil: { leave: 650, drop: 750, hits: 2200, off: 500, rest: 500, pull: 950 }, // the Exotic cloth
  stamp: { land: 420 }, // rarity stamp slams down
  chance: { land: 520 }, // the chance stamp lands beside it
  drawer: { slide: 450 }, // the details drawer slides in
};
export const PACE_SPREAD = 0.06; // each beat runs up to this much shorter or longer
export const STAMP_TILT_DEG = [0.8, 2.6]; // stamp tilt range either way
export const CONFETTI = { common: 0, rare: 26, landmark: 52, exotic: 96 }; // confetti pieces; Commons get a dust puff
export const REVEAL_LOOKOUT_MASK = 13; // the lookout's wall pier on the far side, rails on three
const PACE_SALT = 0x2e7a; // pacing stream apart from the look seed
const TILT_SALT = 0x5a3b; // tilt stream apart from pacing

// The piece as the reveal builds it: full facades, a lookout as a balcony, debug heights kept
export function revealVariant(piece) {
  const plain = pieceVariant(piece);
  if (!plain) return null;
  const family = FAMILIES[piece.family];
  const tall = Number.isInteger(piece.h) && piece.h >= family.minStories && piece.h <= family.maxStories ? piece.h : plain.h;
  const mask = piece.family === 'lookout' ? REVEAL_LOOKOUT_MASK : 15;
  return normalizeVariant({ ...plain, h: tall, mask });
}

// Reveal beats: build stages with checks inside, then stamps
// Each beat has steps {name: [from, to]} in ms from its start; a check pauses, may charge, then pops
export function revealBeats(rarity, seed = 1) {
  const rng = makeRng(mixSeed((Number.isInteger(seed) ? seed : 1) >>> 0, PACE_SALT));
  const top = Math.max(0, RESIDENT_RARITIES.indexOf(rarity));
  const beats = [];
  let at = 0;
  let climbing = true;
  let first = true;
  const add = (phase, list, extra = {}) => {
    const pace = 1 + (rng.next() * 2 - 1) * PACE_SPREAD;
    const steps = {};
    let ms = 0;
    for (const [name, base] of list) {
      const length = Math.round(base * pace);
      steps[name] = [ms, ms + length];
      ms += length;
    }
    beats.push({ phase, at, ms, steps, ...extra });
    at += ms;
  };
  const plain = (table) => Object.entries(table);
  // One check: passes while the real rarity is at or above the tier; only later passes charge up
  const check = (tier) => {
    const pass = RESIDENT_RARITIES.indexOf(tier) <= top;
    const charge = pass && !first;
    first = false;
    climbing = pass;
    const lead = [['pause', CHECK_MS.pause], ...(charge ? [['charge', CHECK_MS.charge]] : [])];
    return { lead, extra: { check: tier, pass, ...(pass ? { act: REVEAL_ACTS[tier] } : {}) } };
  };
  add('stakes', plain(STEP_MS.stakes));
  add('frame', plain(STEP_MS.frame));
  add('detail', plain(STEP_MS.detail));
  const walls = check(CHECKS.walls);
  add('walls', [...walls.lead, ...plain(walls.extra.pass ? STEP_MS.delivery : STEP_MS.walls)], walls.extra);
  if (climbing) {
    const roof = check(CHECKS.top);
    add('top', [...roof.lead, ...plain(roof.extra.pass ? STEP_MS.crane : STEP_MS.top)], roof.extra);
  } else add('top', plain(STEP_MS.top));
  add('features', plain(STEP_MS.features));
  if (climbing) {
    const last = check('exotic');
    add('check', last.lead, last.extra);
  }
  if (climbing) add('unveil', plain(STEP_MS.unveil));
  else add('finish', plain(STEP_MS.finish));
  const tier = RESIDENT_RARITIES[top];
  for (const phase of ['stamp', 'chance', 'drawer']) add(phase, plain(STEP_MS[phase]), { tier });
  beats.push({ phase: 'done', at, ms: 0, steps: {}, tier });
  return beats;
}

// When a check's glow pops, in ms from its beat start; null when it only holds
export function popAt(beat) {
  if (!beat.check || !beat.steps.pause) return null;
  const firstCheck = beat.check === CHECKS.walls;
  if (!firstCheck && !beat.steps.charge) return null;
  return (beat.steps.charge || beat.steps.pause)[1];
}

// Stamp tilt in degrees, a degree or two either way, different per seed
export function stampTilt(seed = 1) {
  const rng = makeRng(mixSeed((Number.isInteger(seed) ? seed : 1) >>> 0, TILT_SALT));
  const size = STAMP_TILT_DEG[0] + rng.next() * (STAMP_TILT_DEG[1] - STAMP_TILT_DEG[0]);
  return Math.round((rng.next() < 0.5 ? -size : size) * 10) / 10;
}

// Tier chances: the rarer tiers from the odds, Common takes the rest
export function ladderOdds(odds) {
  const rarer = RESIDENT_RARITIES.filter((rarity) => rarity !== DEFAULT_RESIDENT_RARITY).reduce((sum, rarity) => sum + (odds[rarity] || 0), 0);
  return RESIDENT_RARITIES.map((rarity) => ({ rarity, chance: rarity === DEFAULT_RESIDENT_RARITY ? Math.max(0, 1 - rarer) : odds[rarity] || 0 }));
}

// One rarity's chance from the odds
export const chanceOf = (odds, rarity) => (ladderOdds(odds).find((rung) => rung.rarity === rarity) || { chance: 0 }).chance;
