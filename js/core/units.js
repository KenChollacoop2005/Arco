import { DAILY_WHOLE_UNITS_AFTER, PUZZLE_UNIT_SCALE } from '../config.js';

export const NO_SCALE = Object.freeze({ water: 1, power: 1 }); // solver units as they are

// Shown units per solver unit: whole units for Infinite, the tutorial and newer Dailies
export function unitScaleFor(puzzle) {
  if (!puzzle) return NO_SCALE;
  if (puzzle.effects && puzzle.effects.arcology) return NO_SCALE;
  if (typeof puzzle.date === 'string' && puzzle.date <= DAILY_WHOLE_UNITS_AFTER) return NO_SCALE;
  return PUZZLE_UNIT_SCALE;
}

// A water or power amount in shown units
export const shownUnits = (value, need, scale = NO_SCALE) => value * ((scale && scale[need]) || 1);

const UNIT_PLACES = 1000; // shown amounts keep three decimals, float noise cut

// A shown amount as an exact number: 1.5 stays 1.5, never rounded to whole
export const exactUnits = (value) => Math.round(value * UNIT_PLACES) / UNIT_PLACES;
