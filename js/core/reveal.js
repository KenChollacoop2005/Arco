import { RESIDENT_RARITIES, DEFAULT_RESIDENT_RARITY } from '../config.js';
import { makeRng, mixSeed } from './rng.js';

export const REVEAL_ACTS = { rare: 'delivery', landmark: 'crane', exotic: 'unveil' }; // the upgrade each passed check plays
export const BUILD_STAGES = ['stakes', 'frame', 'detail', 'walls', 'top', 'features']; // build stages in order
export const CHECKS = { walls: 'rare', top: 'landmark' }; // the rarity each stage checks for
export const BEAT_MS = {
  stakes: 520, // posts pop up, a beat, strings snap
  frame: 1000, // pillars sketch up, then the top outline
  detail: 700, // the module's own edges sketch on
  walls: [900, 2300], // walls rise band by band; plain, with the truck
  top: [450, 600, 1600], // top settles; settles after a failed check; lowered by the crane
  features: 450, // details pop on one by one
  check: 500, // the Exotic check that fades
  unveil: 2400, // props leave, cloth, spotlights, cloth whips away
  stamp: 420, // rarity stamp slams down
  chance: 520, // the chance stamp lands beside it
  drawer: 450, // the details drawer slides in
};
export const PULSE_MS = [340, 420]; // a check's glow pulse before it flares or fades
export const PACE_SPREAD = 0.06; // each beat runs up to this much shorter or longer
export const STAMP_TILT_DEG = [0.8, 2.6]; // stamp tilt range either way
export const CONFETTI = { common: 0, rare: 26, landmark: 52, exotic: 96 }; // confetti pieces; Commons get a dust puff
const PACE_SALT = 0x2e7a; // pacing stream apart from the look seed
const TILT_SALT = 0x5a3b; // tilt stream apart from pacing

// Beats of one reveal: the build stages, each check an upgrade inside its stage, then stamps and drawer
// A check that fades is the real end of the climb; nothing passes the server's rarity
export function revealBeats(rarity, seed = 1) {
  const rng = makeRng(mixSeed((Number.isInteger(seed) ? seed : 1) >>> 0, PACE_SALT));
  const top = Math.max(0, RESIDENT_RARITIES.indexOf(rarity));
  const beats = [];
  let at = 0;
  let climbing = true;
  const add = (phase, base, extra = {}) => {
    const ms = Math.round(base * (1 + (rng.next() * 2 - 1) * PACE_SPREAD));
    beats.push({ phase, at: Math.round(at), ms, ...extra });
    at += ms;
  };
  const pulse = () => Math.round(PULSE_MS[0] + rng.next() * (PULSE_MS[1] - PULSE_MS[0]));
  // One check: passes while the real rarity is at or above the tier
  const check = (tier) => {
    const pass = RESIDENT_RARITIES.indexOf(tier) <= top;
    climbing = pass;
    return { check: tier, pass, pulse: pulse(), ...(pass ? { act: REVEAL_ACTS[tier] } : {}) };
  };
  add('stakes', BEAT_MS.stakes);
  add('frame', BEAT_MS.frame);
  add('detail', BEAT_MS.detail);
  const walls = check(CHECKS.walls);
  add('walls', BEAT_MS.walls[walls.pass ? 1 : 0], walls);
  if (climbing) {
    const roof = check(CHECKS.top);
    add('top', BEAT_MS.top[roof.pass ? 2 : 1], roof);
  } else add('top', BEAT_MS.top[0]);
  add('features', BEAT_MS.features);
  if (climbing) {
    const last = check('exotic');
    add(last.pass ? 'unveil' : 'check', last.pass ? BEAT_MS.unveil : BEAT_MS.check, last);
  }
  const tier = RESIDENT_RARITIES[top];
  for (const phase of ['stamp', 'chance', 'drawer']) add(phase, BEAT_MS[phase], { tier });
  beats.push({ phase: 'done', at: Math.round(at), ms: 0, tier });
  return beats;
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
