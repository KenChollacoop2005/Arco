import { RESIDENT_RARITIES, DEFAULT_RESIDENT_RARITY } from '../config.js';
import { makeRng, mixSeed } from './rng.js';

export const REVEAL_ACTS = { rare: 'delivery', landmark: 'crane', exotic: 'unveil' }; // the act each step up plays
export const BEAT_MS = {
  survey: 2100, // stakes, string lines and dimension lines
  sketch: 1700, // pencil frame draws in
  pulse: [750, 1350], // the edge glow pulses, shortest and longest
  fade: 450, // the glow settles: this is the end
  flare: 380, // the glow flares to the next rarity
  delivery: 3100, // truck in, tip the pallet, truck out
  crane: 3500, // crane swings in, beam lowers, workers hammer
  unveil: 4200, // scaffold, cloth, spotlights, cloth whips away
  fill: 1700, // the sketch fills in as concrete; props leave
  stamp: 420, // rarity stamp slams down
  chance: 520, // the chance stamp lands beside it
  drawer: 450, // the details drawer slides in
};
export const PACE_SPREAD = 0.12; // each beat runs up to this much shorter or longer
export const STAMP_TILT_DEG = [0.8, 2.6]; // stamp tilt range either way
export const CONFETTI = { common: 0, rare: 26, landmark: 52, exotic: 96 }; // confetti pieces; Commons get a dust puff
const PACE_SALT = 0x2e7a; // pacing stream apart from the look seed
const TILT_SALT = 0x5a3b; // tilt stream apart from pacing

// Beats of one reveal: survey, sketch, a pulse per step, acts up to the real rarity, fill, stamps, drawer
// Every pulse that fades is the real end; nothing climbs past the server's rarity
export function revealBeats(rarity, seed = 1) {
  const rng = makeRng(mixSeed((Number.isInteger(seed) ? seed : 1) >>> 0, PACE_SALT));
  const top = Math.max(0, RESIDENT_RARITIES.indexOf(rarity));
  const beats = [];
  let at = 0;
  const add = (phase, base, extra = {}) => {
    const ms = Math.round(base * (1 + (rng.next() * 2 - 1) * PACE_SPREAD));
    beats.push({ phase, at: Math.round(at), ms, ...extra });
    at += ms;
  };
  const pulse = (step) => add('pulse', BEAT_MS.pulse[0] + rng.next() * (BEAT_MS.pulse[1] - BEAT_MS.pulse[0]), { step });
  add('survey', BEAT_MS.survey);
  add('sketch', BEAT_MS.sketch);
  for (let index = 1; index <= top; index++) {
    const tier = RESIDENT_RARITIES[index];
    pulse(index);
    add('flare', BEAT_MS.flare, { tier });
    add(REVEAL_ACTS[tier], BEAT_MS[REVEAL_ACTS[tier]], { tier });
  }
  // A last pulse that fades, unless the top tier was reached
  if (top < RESIDENT_RARITIES.length - 1) {
    pulse(top + 1);
    add('fade', BEAT_MS.fade);
  }
  const tier = RESIDENT_RARITIES[top];
  for (const phase of ['fill', 'stamp', 'chance', 'drawer']) add(phase, BEAT_MS[phase], { tier });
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
