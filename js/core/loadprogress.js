import { LOAD_WEIGHTS } from '../config.js';

// Fresh load: every stage at nothing
export const emptyLoad = () => Object.fromEntries(Object.keys(LOAD_WEIGHTS).map((stage) => [stage, 0]));

// A stage moves forward only, 0 to 1
export function advanceLoad(state, stage, share) {
  if (!(stage in LOAD_WEIGHTS)) return state;
  return { ...state, [stage]: Math.max(state[stage] || 0, Math.min(1, Math.max(0, share))) };
}

// Overall share done, weighted by stage
export function loadShare(state) {
  const total = Object.values(LOAD_WEIGHTS).reduce((sum, weight) => sum + weight, 0);
  return Object.entries(LOAD_WEIGHTS).reduce((sum, [stage, weight]) => sum + weight * (state[stage] || 0), 0) / total;
}

export const loadReady = (state) => Object.keys(LOAD_WEIGHTS).every((stage) => (state[stage] || 0) >= 1);

// Generation share after some tries: real work done, never full until the puzzle arrives
export const triesShare = (tries) => tries / (tries + 1);
