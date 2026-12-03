import { SPECIAL_MODULES, SPECIAL_CHANCE, PLANTED_QUIRK_CHANCE, AMENITY_FUNCTIONS, AMENITY_FUNCTION_CHANCE, AMENITY_STRENGTH, DEFAULT_RESIDENT_RARITY } from '../config.js';
import { makeRng, mixSeed } from './rng.js';

const SPECIAL_SALT = 0x51ec; // keeps special rolls apart from the look seed
const AMENITY_SALT = 0xa3e1; // keeps the Common amenity function roll apart
const PLANTED = 'plantedsupport'; // the quirk special

// Special a piece is, from its family, rarity and seed; null for most
export function specialOf({ family, rarity = DEFAULT_RESIDENT_RARITY, seed = 0 }) {
  const rng = makeRng(mixSeed(seed >>> 0, SPECIAL_SALT));
  if (SPECIAL_MODULES[PLANTED].families.includes(family)) return rng.next() < PLANTED_QUIRK_CHANCE ? PLANTED : null;
  const ids = Object.keys(SPECIAL_MODULES).filter((id) => id !== PLANTED && SPECIAL_MODULES[id].families.includes(family));
  if (ids.length === 0 || rng.next() >= (SPECIAL_CHANCE[rarity] || 0)) return null;
  return rng.pick(ids);
}

// A special's value by rarity, or its flat value
export function specialValue(special, stat, rarity) {
  const value = SPECIAL_MODULES[special] && SPECIAL_MODULES[special][stat];
  if (value === undefined) return 0;
  return typeof value === 'number' ? value : value[rarity] || 0;
}

// Amenity function: kind and strength; Commons only by a seeded chance, weakly
export function amenityFunction({ family, rarity = DEFAULT_RESIDENT_RARITY, seed = 0 }) {
  if (!AMENITY_FUNCTIONS[family]) return null;
  if (!rarity || rarity === DEFAULT_RESIDENT_RARITY) {
    return makeRng(mixSeed(seed >>> 0, AMENITY_SALT)).next() < AMENITY_FUNCTION_CHANCE ? { kind: family, strength: AMENITY_STRENGTH.weak, rarity: 'weak' } : null;
  }
  return { kind: family, strength: AMENITY_STRENGTH[rarity] || AMENITY_STRENGTH.rare, rarity };
}
