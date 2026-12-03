import {
  OFFER_BASE, OFFER_HAPPY_BONUS, OVER_PAR_MULTIPLIER, DELIVERY_CHANCE, PERK_TYPES, PERK_MAGNITUDE, TEMPERAMENTS, COMMON_TEMPERAMENT,
  DELIVERY_RARITY_ODDS, DELIVERY_FAMILIES, HAPPY_SEGMENTS, DEFAULT_RESIDENT_RARITY, REWARD_SEED_MAX,
} from '../config.js';
import { makeRng } from './rng.js';
import { rollRarity, rarityOf } from './rarity.js';
import { rollQuirk } from './owned.js';
import { FAMILIES } from './catalog.js';

export const DELIVERY_CHOICE = 'delivery'; // choice id of a won Delivery

// Multiplier for a percent of par: the highest step reached
export function overParMultiplier(percent) {
  let multiplier = OVER_PAR_MULTIPLIER[0][1];
  for (const [from, value] of OVER_PAR_MULTIPLIER) if (percent >= from) multiplier = value;
  return multiplier;
}

const segmentsOf = (value) => (Number.isInteger(value) ? Math.max(0, Math.min(HAPPY_SEGMENTS, value)) : 0);

// Offer maths for one resident: base by rarity, happiness bonus, multiplier, final chance
export function offerChance(rarity, segments, percent) {
  const base = OFFER_BASE[rarity] ?? OFFER_BASE[DEFAULT_RESIDENT_RARITY];
  const bonus = OFFER_HAPPY_BONUS[segmentsOf(segments)] || 0;
  const multiplier = overParMultiplier(percent);
  return { base, bonus, multiplier, chance: Math.min(1, (base + bonus) * multiplier) };
}

export const deliveryChance = (percent) => ({ base: DELIVERY_CHANCE, multiplier: overParMultiplier(percent), chance: Math.min(1, DELIVERY_CHANCE * overParMultiplier(percent)) });

// Placeholder perk: a type and a size from the rarity's range
export function rollPerk(rng, rarity) {
  const [low, high] = PERK_MAGNITUDE[rarity] || PERK_MAGNITUDE[DEFAULT_RESIDENT_RARITY];
  return { type: rng.pick(PERK_TYPES), size: rng.int(low, high) };
}

// Hidden departure rule: Commons use the threshold, the rest one of the four
export const rollTemperament = (rng, rarity) => (rarity === DEFAULT_RESIDENT_RARITY ? COMMON_TEMPERAMENT : rng.pick(TEMPERAMENTS));

// A Delivery's module: family, footprint, rarity, look seed and quirk
export function rollDeliveryContents(rng) {
  const family = rng.pick(DELIVERY_FAMILIES);
  const fp = rng.pick(FAMILIES[family].footprints);
  const rarity = rollRarity(rng, DELIVERY_RARITY_ODDS);
  const seed = rng.int(1, 0x7fffffff);
  return { family, fp, rarity, seed, quirk: rollQuirk(rng) };
}

// Happiness per resident from a submit body; unplaced residents count 0
export function cleanHappiness(raw, puzzle, layout) {
  const placed = (layout && layout.residents) || {};
  return Object.fromEntries(puzzle.residents.map((resident) => {
    const value = raw && typeof raw === 'object' ? raw[resident.id] : 0;
    return [resident.id, placed[resident.id] === null || placed[resident.id] === undefined ? 0 : segmentsOf(value)];
  }));
}

export const newRewardSeed = (random = Math.random) => Math.floor(random() * REWARD_SEED_MAX);

// Every roll for one Daily, in a fixed order so the stored seed replays it
export function rollRewards({ residents, happiness, percent, seed }) {
  const rng = makeRng(seed);
  const rows = residents.map((resident) => {
    const rarity = rarityOf(resident);
    const segments = segmentsOf(happiness[resident.id]);
    const maths = offerChance(rarity, segments, percent);
    const roll = rng.next();
    return { id: resident.id, name: resident.name, looks: resident.looks, rarity, segments, ...maths, roll, offered: roll < maths.chance };
  });
  const odds = deliveryChance(percent);
  const deliveryRoll = rng.next();
  for (const row of rows) Object.assign(row, { perk: rollPerk(rng, row.rarity), temperament: rollTemperament(rng, row.rarity) });
  const delivery = { ...odds, roll: deliveryRoll, won: deliveryRoll < odds.chance, contents: rollDeliveryContents(rng) };
  const choices = [...rows.filter((row) => row.offered).map((row) => row.id), ...(delivery.won ? [DELIVERY_CHOICE] : [])];
  return { seed, percent, residents: rows, delivery, choices };
}

// What the browser may see: no temperaments, no Delivery contents
export function rewardView(rolls, { date, expires, picked = null, now = Date.now() }) {
  return {
    date, expires, picked, expired: !picked && now >= expires, percent: rolls.percent,
    residents: rolls.residents.map(({ temperament, ...row }) => row),
    delivery: (({ contents, ...rest }) => rest)(rolls.delivery),
    choices: rolls.choices,
  };
}
