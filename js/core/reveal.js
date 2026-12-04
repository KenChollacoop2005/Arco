import { RESIDENT_RARITIES, DEFAULT_RESIDENT_RARITY } from '../config.js';
import { makeRng } from './rng.js';

export const SKETCH_MS = 600; // the clean plinth waits, then pencil lines draw
export const FIRM_MS = 2300; // the sketch firms into linework
export const SKETCH_DRAW_MS = 1500; // the module draws itself bottom to top
export const FIRST_TIER_MS = 3100; // the ladder lights its first rung
export const TIER_GAP_MS = [480, 820]; // seeded gap before each step up
export const RUNG_SLOW = 0.45; // each step waits this much longer than the last
export const LAST_HOLD_MS = 450; // extra wait before the top step
export const STAMP_AFTER_MS = 850; // the stamp lands after the last step
export const TURN_AFTER_MS = 700; // the module turns and the buttons show

// Shortest and longest gap before a step up to rung index
export const gapRange = (index, top) => TIER_GAP_MS.map((gap) => gap * (1 + RUNG_SLOW * (index - 1)) + (index === top ? LAST_HOLD_MS : 0));

// Beats of one reveal: plinth, sketch, linework, each rung up to the real rarity, stamp, turn
export function revealBeats(rarity, seed = 1) {
  const rng = makeRng(Number.isInteger(seed) ? seed : 1);
  const top = Math.max(0, RESIDENT_RARITIES.indexOf(rarity));
  const beats = [{ phase: 'plinth', at: 0 }, { phase: 'sketch', at: SKETCH_MS }, { phase: 'firm', at: FIRM_MS }];
  let at = FIRST_TIER_MS;
  for (let index = 0; index <= top; index++) {
    if (index > 0) {
      const [low, high] = gapRange(index, top);
      at += low + rng.next() * (high - low);
    }
    beats.push({ phase: 'tier', tier: RESIDENT_RARITIES[index], at: Math.round(at) });
  }
  const stamp = Math.round(at + STAMP_AFTER_MS);
  beats.push({ phase: 'stamp', tier: RESIDENT_RARITIES[top], at: stamp }, { phase: 'turn', tier: RESIDENT_RARITIES[top], at: stamp + TURN_AFTER_MS });
  return beats;
}

// Ladder rungs with their chance: the rarer tiers from the odds, Common takes the rest
export function ladderOdds(odds) {
  const rarer = RESIDENT_RARITIES.filter((rarity) => rarity !== DEFAULT_RESIDENT_RARITY).reduce((sum, rarity) => sum + (odds[rarity] || 0), 0);
  return RESIDENT_RARITIES.map((rarity) => ({ rarity, chance: rarity === DEFAULT_RESIDENT_RARITY ? Math.max(0, 1 - rarer) : odds[rarity] || 0 }));
}
