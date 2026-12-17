// A resident's puzzle home: the kind of home they lived in in the Daily they came from (shared with the Worker)
import { PIECE_ID_BASE, PUZZLE_HOME_FALLBACK } from '../config.js';
import { RESIDENT_CAPACITY } from './catalog.js';
import { mixSeed } from './rng.js';

const HOME_FLIP_SALT = 0x686f6d65; // seeds the coin flip for an unknown puzzle home

export const isHomeFamily = (family) => typeof family === 'string' && Object.hasOwn(RESIDENT_CAPACITY, family);
const familyOfKey = (key) => (typeof key === 'string' ? key.split(':')[0] : null);

// Family of a layout home id: a site piece unless returned, else a placed tray piece
function layoutFamily(puzzle, layout, id) {
  if (!Number.isInteger(id)) return null;
  if (id >= PIECE_ID_BASE) return familyOfKey((layout.pieces || [])[id - PIECE_ID_BASE]?.key);
  if (layout.site && layout.site[id] === null) return null;
  return (puzzle.site || []).find((instance) => instance.id === id)?.family || null;
}

// Family of a resident's home in a filed layout, else of the home they started in, else null
export function layoutHomeFamily(puzzle, layout, residentId) {
  const resident = (puzzle.residents || []).find((entry) => entry.id === residentId);
  if (!resident) return null;
  const lived = layout && layout.residents ? layoutFamily(puzzle, layout, layout.residents[residentId]) : null;
  if (isHomeFamily(lived)) return lived;
  const started = layoutFamily(puzzle, { pieces: [] }, resident.start);
  return isHomeFamily(started) ? started : null;
}

// Seeded coin flip between the two basic homes, for a puzzle home nobody can know
export const fallbackHome = (seed) => PUZZLE_HOME_FALLBACK[mixSeed(Number(seed) >>> 0, HOME_FLIP_SALT) & 1];

// The stored family when it is a home, else the coin flip
export const puzzleHomeOf = (family, seed) => (isHomeFamily(family) ? family : fallbackHome(seed));
