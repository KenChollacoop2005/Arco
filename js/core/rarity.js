import { DAILY_RARITY_ODDS, DAILY_RARITY_HARD_FACTOR, PUZZLE_WEEK, RESIDENT_RARITIES, DEFAULT_RESIDENT_RARITY } from '../config.js';
import { makeRng, mixSeed, hashString } from './rng.js';

const RARITY_SALT = 0x7a2e; // keeps rarity rolls apart from trait rolls

// Daily odds for a weekly row, Monday easiest; rises smoothly to the hard factor
export function dailyRarityOdds(week) {
  const last = PUZZLE_WEEK.length - 1;
  const step = Math.max(0, Math.min(last, week)) / last;
  const factor = 1 + (DAILY_RARITY_HARD_FACTOR - 1) * step;
  return Object.fromEntries(Object.entries(DAILY_RARITY_ODDS).map(([rarity, odds]) => [rarity, odds * factor]));
}

// One rarity from odds {rare, landmark, exotic}; the rest is the default
export function rollRarity(rng, odds) {
  let roll = rng.next();
  for (const rarity of [...RESIDENT_RARITIES].reverse()) {
    if (!odds[rarity]) continue;
    if (roll < odds[rarity]) return rarity;
    roll -= odds[rarity];
  }
  return DEFAULT_RESIDENT_RARITY;
}

// A Daily resident's rarity: fixed by the puzzle seed and resident id
export const residentRarity = (seedText, id, week) => rollRarity(makeRng(mixSeed(hashString(String(seedText)), RARITY_SALT + hashString(String(id)))), dailyRarityOdds(week));

// Stored rarity or the default, for files from before rarity
export const rarityOf = (resident) => (resident && RESIDENT_RARITIES.includes(resident.rarity) ? resident.rarity : DEFAULT_RESIDENT_RARITY);
