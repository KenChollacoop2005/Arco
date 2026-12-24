import {
  OFFER_BASE, OFFER_HAPPY_BONUS, OVER_PAR_MULTIPLIER, OFFER_PAR_FROM, DELIVERY_CHANCE, PERK_TYPES, PERK_MAGNITUDE, TEMPERAMENTS, COMMON_TEMPERAMENT,
  DELIVERY_RARITY_ODDS, DELIVERY_FAMILIES, HAPPY_SEGMENTS, DEFAULT_RESIDENT_RARITY, REWARD_SEED_MAX,
} from '../config.js';
import { makeRng } from './rng.js';
import { rollRarity, rarityOf } from './rarity.js';
import { rollQuirk } from './owned.js';
import { FAMILIES } from './catalog.js';
import { specialOf } from './specials.js';

const PERCENT = 100; // perk luck values are in percent

export const DELIVERY_CHOICE = 'delivery'; // choice id of a won Delivery

// Multiplier for a percent of par: the highest step reached
export function overParMultiplier(percent) {
  let multiplier = OVER_PAR_MULTIPLIER[0][1];
  for (const [from, value] of OVER_PAR_MULTIPLIER) if (percent >= from) multiplier = value;
  return multiplier;
}

// Offer multiplier: par itself from OFFER_PAR_FROM, the steps below it
export const offerMultiplier = (percent) => (percent >= OFFER_PAR_FROM ? percent / PERCENT : overParMultiplier(percent));

const segmentsOf = (value) => (Number.isInteger(value) ? Math.max(0, Math.min(HAPPY_SEGMENTS, value)) : 0);

// Luck shares by source, only those that add
const partsOf = (parts) => (parts || []).filter((part) => part.share > 0);

// Offer maths for one resident: base by rarity, happiness bonus, Arcology luck, multiplier, final chance
// parts: luck by perk {id, share}, one line each
export function offerChance(rarity, segments, percent, luck = 0, parts = []) {
  const base = OFFER_BASE[rarity] ?? OFFER_BASE[DEFAULT_RESIDENT_RARITY];
  const bonus = OFFER_HAPPY_BONUS[segmentsOf(segments)] || 0;
  const multiplier = offerMultiplier(percent);
  return { base, bonus, ...(luck > 0 ? { luck } : {}), ...(luck > 0 && partsOf(parts).length > 0 ? { perks: partsOf(parts) } : {}), multiplier, chance: Math.min(1, (base + bonus + luck) * multiplier) };
}

// Delivery maths: base, perk luck, the same par multiplier as offers, final chance
export function deliveryChance(percent, luck = 0, parts = []) {
  const multiplier = offerMultiplier(percent);
  return { base: DELIVERY_CHANCE, ...(luck > 0 ? { luck } : {}), ...(luck > 0 && partsOf(parts).length > 0 ? { perks: partsOf(parts) } : {}), multiplier, chance: Math.min(1, (DELIVERY_CHANCE + luck) * multiplier) };
}

// Delivery rarity odds made better by a share (Appraiser, Collector)
export const betterOdds = (share) => (share > 0 ? Object.fromEntries(Object.entries(DELIVERY_RARITY_ODDS).map(([rarity, odds]) => [rarity, odds * (1 + share)])) : DELIVERY_RARITY_ODDS);

// Arcology luck from perk effects, as chance shares: offers, Deliveries, rarity odds
export const luckShares = (luck) => ({
  offer: ((luck.offer || 0) + (luck.school || 0)) / PERCENT, delivery: (luck.delivery || 0) / PERCENT, odds: (luck.odds || 0) / PERCENT,
  ...(luck.parts ? { parts: Object.fromEntries(Object.entries(luck.parts).map(([kind, list]) => [kind, list.map((part) => ({ id: part.id, share: part.value / PERCENT }))])) } : {}),
});

// Placeholder perk: a type and a size from the rarity's range
export function rollPerk(rng, rarity) {
  const [low, high] = PERK_MAGNITUDE[rarity] || PERK_MAGNITUDE[DEFAULT_RESIDENT_RARITY];
  return { type: rng.pick(PERK_TYPES), size: rng.int(low, high) };
}

// Hidden departure rule: Commons use the threshold, the rest one of the four
export const rollTemperament = (rng, rarity) => (rarity === DEFAULT_RESIDENT_RARITY ? COMMON_TEMPERAMENT : rng.pick(TEMPERAMENTS));

// A Delivery's module: family, footprint, rarity, look seed and quirk
export function rollDeliveryContents(rng, odds = 0) {
  const family = rng.pick(DELIVERY_FAMILIES);
  const fp = rng.pick(FAMILIES[family].footprints);
  const rarity = rollRarity(rng, betterOdds(odds));
  const seed = rng.int(1, 0x7fffffff);
  const special = specialOf({ family, rarity, seed });
  return { family, fp, rarity, seed, quirk: rollQuirk(rng), ...(special ? { special } : {}) };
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
// luck: chance shares from the player's Arcology perks (luckShares); none for players without one
export function rollRewards({ residents, happiness, percent, seed, luck = null }) {
  const rng = makeRng(seed);
  const shares = luck || { offer: 0, delivery: 0, odds: 0 };
  const rows = residents.map((resident) => {
    const rarity = rarityOf(resident);
    const segments = segmentsOf(happiness[resident.id]);
    const maths = offerChance(rarity, segments, percent, shares.offer, shares.parts && shares.parts.offer);
    const roll = rng.next();
    return { id: resident.id, name: resident.name, looks: resident.looks, rarity, segments, ...maths, roll, offered: roll < maths.chance };
  });
  const odds = deliveryChance(percent, shares.delivery, shares.parts && shares.parts.delivery);
  const deliveryRoll = rng.next();
  // Placeholder perk roll kept so stored seeds replay the same temperaments
  for (const row of rows) Object.assign(row, { perk: rollPerk(rng, row.rarity), temperament: rollTemperament(rng, row.rarity) });
  const delivery = { ...odds, roll: deliveryRoll, won: deliveryRoll < odds.chance, contents: rollDeliveryContents(rng, shares.odds) };
  const choices = [...rows.filter((row) => row.offered).map((row) => row.id), ...(delivery.won ? [DELIVERY_CHOICE] : [])];
  return { seed, percent, residents: rows, delivery, choices, ...(luck ? { luck } : {}) };
}

// What the browser may see: no temperaments, no Delivery contents
// The Permit Delivery is a bonus granted on its own; choices are residents only
// granted: the Delivery row {id, opened} once it is in the Collection
export function rewardView(rolls, { date, expires, picked = null, now = Date.now(), granted = null }) {
  return {
    date, expires, picked, expired: !picked && now >= expires, percent: rolls.percent,
    residents: rolls.residents.map(({ temperament, ...row }) => row),
    delivery: { ...(({ contents, ...rest }) => rest)(rolls.delivery), ...(granted ? { id: granted.id, opened: !!granted.opened } : {}) },
    choices: rolls.choices.filter((choice) => choice !== DELIVERY_CHOICE),
  };
}
