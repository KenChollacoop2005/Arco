import { COPY } from './copy.js';
import { PERKS } from '../config.js';
import { perkPosition } from '../core/perks.js';

const PERCENT = 100; // shares shown in percent

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => (values[name] === undefined ? match : String(values[name])));
const numberText = (value) => String(Math.round(value * 100) / 100);

export const perkName = (id) => COPY.perkNameOf[id] || id;

// Upside line with its values filled in
export const perkLine = (id, values) => fill(COPY.perkUp[id] || '', Object.fromEntries(Object.entries(values || {}).map(([stat, value]) => [stat, numberText(value)])));

export const perkDownside = (id) => COPY.perkDown[id] || '';

// Short value of a perk for one line, from its first upside with a label, or empty
export function perkValue(id, values) {
  const [stat, value] = Object.entries(values || {}).find(([name]) => COPY.perkValues[name]) || [];
  return stat ? fill(COPY.perkValues[stat], { value: numberText(value) }) : '';
}

// Value and where it sits in its range, per upside, for the File
export function perkRangeLines(perk, rarity) {
  if (!PERKS[perk.id]) return [];
  return Object.entries(perk.values).map(([stat, value]) => fill(COPY.perkRange, { value: numberText(value), share: `${Math.round(perkPosition(perk.id, stat, rarity, value) * PERCENT)}%` }));
}

// Temperament word, and its rule once revealed
export function temperamentLines(temperament, revealed) {
  if (!temperament || !COPY.temperamentWords[temperament]) return null;
  return { word: COPY.temperamentWords[temperament], rule: revealed ? COPY.temperamentRules[temperament] : COPY.temperamentHidden };
}

// Housing preference line, or empty
export const preferenceLine = (prefers) => (prefers ? fill(COPY.perkPreferenceLine, { type: COPY.perkPreference[prefers] || prefers }) : '');
