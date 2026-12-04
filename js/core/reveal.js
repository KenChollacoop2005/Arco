import { RESIDENT_RARITIES } from '../config.js';
import { makeRng } from './rng.js';

export const ENVELOPE_OPEN_MS = 650; // the flap lifts
export const SKETCH_MS = 1250; // the envelope is gone, pencil lines draw
export const FIRM_MS = 2250; // the sketch firms into linework
export const FIRST_TIER_MS = 3000; // grey, the first rarity beat
export const TIER_GAP_MS = [520, 1150]; // seeded gap before each upgrade
export const LAST_HOLD_MS = 450; // extra wait before the top upgrade
export const STAMP_AFTER_MS = 850; // the stamp lands after the last beat

// Beats of one reveal: envelope, sketch, linework, each rarity up to the real one, stamp
export function revealBeats(rarity, seed = 1) {
  const rng = makeRng(Number.isInteger(seed) ? seed : 1);
  const top = Math.max(0, RESIDENT_RARITIES.indexOf(rarity));
  const beats = [{ phase: 'open', at: ENVELOPE_OPEN_MS }, { phase: 'sketch', at: SKETCH_MS }, { phase: 'firm', at: FIRM_MS }];
  let at = FIRST_TIER_MS;
  for (let index = 0; index <= top; index++) {
    if (index > 0) at += TIER_GAP_MS[0] + rng.next() * (TIER_GAP_MS[1] - TIER_GAP_MS[0]) + (index === top ? LAST_HOLD_MS : 0);
    beats.push({ phase: 'tier', tier: RESIDENT_RARITIES[index], at: Math.round(at) });
  }
  beats.push({ phase: 'stamp', tier: RESIDENT_RARITIES[top], at: Math.round(at + STAMP_AFTER_MS) });
  return beats;
}
