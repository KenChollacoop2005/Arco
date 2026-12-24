import {
  PERKS, PERK_DRAW, PERK_SCALE, PERKS_PER_RESIDENT, PERK_CHANCE, PERK_LUCK_REPEAT, PERK_ROUND, PERK_CAPPED_STATS, MENTOR_LIMIT, PREFERENCE_CHANCE,
  PREFERENCE_TYPES, DEFAULT_RESIDENT_RARITY, RESIDENT_RARITIES, EXOTICS, STEADY_RENT_LEAST, BENEFACTOR_LIMIT, MASON_PIECES, MASON_STEPS,
} from '../config.js';
import { makeRng, mixSeed } from './rng.js';

const PERK_SALT = 0x9e7c; // keeps perk rolls apart from other rolls
const PREFERENCE_SALT = 0x4f1a; // keeps the housing preference roll apart
const CHANCE_SALT = 0x7c3d; // keeps the perk chance roll apart, so drawn perks stay put
const PERKS_VERSION = 1; // stored perks format
const ROUND_DIGITS = 1e6; // float tidy after rounding to a step

export const PERK_IDS = Object.keys(PERKS);
export const UNIQUE_PERKS = PERK_IDS.filter((id) => PERKS[id].tier === 'exotic');
export const LUCK_PERKS = PERK_IDS.filter((id) => PERKS[id].kind === 'luck');
const tierIds = (tier) => PERK_IDS.filter((id) => PERKS[id].tier === tier);
const tidy = (value) => Math.round(value * ROUND_DIGITS) / ROUND_DIGITS;
const toStep = (value, step) => tidy(Math.round(value / step) * step);
const rarityIn = (rarity) => (RESIDENT_RARITIES.includes(rarity) ? rarity : DEFAULT_RESIDENT_RARITY);

// Upside range for a resident rarity: general perks scale, the rest keep their own; ends snapped inward to the step, one rounded value when no step fits
export function perkRange(id, stat, rarity) {
  const [low, high, step] = PERKS[id].up[stat];
  const scale = PERKS[id].tier === 'general' ? PERK_SCALE[rarityIn(rarity)] || 1 : 1;
  const [scaledLow, scaledHigh] = [tidy(low * scale), tidy(high * scale)];
  const first = tidy(Math.ceil(tidy(scaledLow / step)) * step);
  const last = tidy(Math.floor(tidy(scaledHigh / step)) * step);
  if (last < first) return [toStep(scaledLow, step), toStep(scaledLow, step), step];
  return [first, last, step];
}

// Where a value sits in its range, 0 to 1; a fixed value sits at the top
export function perkPosition(id, stat, rarity, value) {
  const [low, high] = perkRange(id, stat, rarity);
  if (high <= low) return 1;
  return Math.max(0, Math.min(1, (value - low) / (high - low)));
}

// Every value a stat can roll: each step from its range's low end to its high end
export function stepValues(id, stat, rarity) {
  const [low, high, step] = perkRange(id, stat, rarity);
  const count = Math.max(1, Math.round((high - low) / step) + 1);
  return Array.from({ length: count }, (unused, index) => tidy(low + index * step));
}

// One value, each step value equally likely; one draw, so later rolls stay put
export const rollValue = (rng, id, stat, rarity) => {
  const values = stepValues(id, stat, rarity);
  return values[Math.min(values.length - 1, Math.floor(rng.next() * values.length))];
};

// fresh: a value source of its own; the seeded draw still happens so later picks stay put
function rollOne(rng, id, rarity, fresh = null) {
  const values = {};
  for (const stat of Object.keys(PERKS[id].up)) {
    values[stat] = rollValue(rng, id, stat, rarity);
    if (fresh) values[stat] = rollValue(fresh, id, stat, rarity);
  }
  return { id, values };
}

// Perks for a newly acquired resident, from their seed and rarity; replays the same every time
// exotic: a named Exotic carries its own unique perk; the draw still happens so other rolls stay put
// chance: false for residents acquired before the perk chance, who always draw one
// values: a fresh source for the values (the server's), so they never replay from the seed
export function rollPerks(seed, rarity, exotic = null, { chance = true, values = null } = {}) {
  const tier = rarityIn(rarity);
  const rng = makeRng(mixSeed(seed >>> 0, PERK_SALT));
  const perks = [];
  if (tier === 'exotic') {
    const drawn = rng.pick(UNIQUE_PERKS);
    perks.push(rollOne(rng, EXOTICS[exotic] ? EXOTICS[exotic].perk : drawn, tier, values));
  }
  const gets = !chance || makeRng(mixSeed(seed >>> 0, CHANCE_SALT)).next() < (PERK_CHANCE[tier] ?? 1);
  for (let count = 0; count < PERKS_PER_RESIDENT; count++) {
    const drawn = rng.weighted(PERK_DRAW[tier] || PERK_DRAW[DEFAULT_RESIDENT_RARITY]);
    const open = tierIds(drawn).filter((id) => !perks.some((perk) => perk.id === id));
    if (open.length > 0 && gets) perks.push(rollOne(rng, rng.pick(open), tier, values));
  }
  const prefer = makeRng(mixSeed(seed >>> 0, PREFERENCE_SALT));
  // A housing preference only comes with a perk (Ken)
  const prefers = perks.length > 0 && prefer.next() < PREFERENCE_CHANCE ? prefer.pick(PREFERENCE_TYPES) : null;
  return { v: PERKS_VERSION, perks, prefers };
}

// Checked stored perks, or null
export function cleanPerks(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.perks)) return null;
  const perks = [];
  for (const perk of raw.perks) {
    if (!perk || !PERKS[perk.id] || !perk.values || typeof perk.values !== 'object') return null;
    const values = {};
    for (const stat of Object.keys(PERKS[perk.id].up)) {
      if (!Number.isFinite(perk.values[stat])) return null;
      values[stat] = perk.values[stat];
    }
    perks.push({ id: perk.id, values });
  }
  return { v: PERKS_VERSION, perks, prefers: perks.length > 0 && PREFERENCE_TYPES.includes(raw.prefers) ? raw.prefers : null };
}

// Stored perks of a row; none until rolled (at acquisition, or by tools/roll-perks.js for older rows)
export function perksOfRow(row) {
  try {
    return row.perks ? cleanPerks(JSON.parse(row.perks)) : null;
  } catch {
    return null;
  }
}

// Luck and the Mentor are never boosted; boosts touch upsides only
export const boostable = (id, stat) => PERKS[id].kind !== 'luck' && id !== 'mentor' && !PERK_CAPPED_STATS.includes(stat);

// Upside values after a boost share (Mentor and Library held within their limit, then a preference)
export function boostedValues(perk, { shared = 0, own = 0 } = {}) {
  const share = Math.min(MENTOR_LIMIT, shared) + own;
  const values = {};
  for (const [stat, value] of Object.entries(perk.values)) values[stat] = boostable(perk.id, stat) && share > 0 ? Math.round(value * (1 + share) * PERK_ROUND) / PERK_ROUND : value;
  return values;
}

// Sum of luck values with repeats of one perk counted at a share each: 1, 0.5, 0.5
export function luckTotal(entries) {
  const seen = new Map();
  let total = 0;
  for (const { id, value } of entries) {
    const count = seen.get(id) || 0;
    total += count === 0 ? value : value * PERK_LUCK_REPEAT;
    seen.set(id, count + 1);
  }
  return tidy(total);
}

// Luck by perk id, repeats counted as in luckTotal, for the chance lines
export function luckParts(entries) {
  const seen = new Map();
  const parts = new Map();
  for (const { id, value } of entries) {
    const count = seen.get(id) || 0;
    parts.set(id, (parts.get(id) || 0) + (count === 0 ? value : value * PERK_LUCK_REPEAT));
    seen.set(id, count + 1);
  }
  return [...parts].map(([id, value]) => ({ id, value: tidy(value) }));
}

// Whole number of a counted value (bends, lines, wards), never more than given
export const wholeOf = (value) => Math.floor(value + 1e-9);

// Derived perk numbers by holder rarity: Steady's least rent, Benefactor's total, Mason's step and most
export function perkExtras(id, values = {}, rarity = DEFAULT_RESIDENT_RARITY) {
  const scale = PERK_SCALE[rarity] ?? 1;
  if (id === 'steady') return { least: wholeOf(STEADY_RENT_LEAST * scale) };
  if (id === 'benefactor') return { limit: wholeOf(BENEFACTOR_LIMIT * scale) };
  if (id === 'mason') return { pieces: MASON_PIECES, most: wholeOf(MASON_STEPS * (values.bricks || 0)) };
  return {};
}
