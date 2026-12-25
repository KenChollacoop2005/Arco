import { COPY } from './copy.js';
import { PERKS } from '../config.js';
import { perkPosition, perkRange, perkExtras } from '../core/perks.js';
import { pickCounts, withArticles } from './plural.js';

const PERCENT = 100; // shares shown in percent

const fill = (template, values) => withArticles(pickCounts(template, (name) => values[name]).replace(/\{(\w+)\}/g, (match, name) => (values[name] === undefined ? match : String(values[name]))));
const numberText = (value) => String(Math.round(value * 100) / 100);

export const perkName = (id) => COPY.perkNameOf[id] || id;

// Upside line with its values filled in
export const perkLine = (id, values, rarity) => fill(COPY.perkUp[id] || '', Object.fromEntries(Object.entries({ ...perkExtras(id, values || {}, rarity), ...(values || {}) }).map(([stat, value]) => [stat, numberText(value)])));

// Wording for the old floor rule while the signed-in account is on it
let oldFloorWords = false;
export const useOldFloorWords = (on) => { oldFloorWords = !!on; };
export const floorWords = (section) => (oldFloorWords ? { ...COPY[section], ...COPY.floorOld[section] } : COPY[section]);
export const perkDownside = (id) => floorWords('perkDown')[id] || '';

// Short value of a perk for one line, from its first upside with a label, or empty
export function perkValue(id, values) {
  const [stat, value] = Object.entries(values || {}).find(([name]) => COPY.perkValues[name]) || [];
  return stat ? fill(COPY.perkValues[stat], { value: numberText(value) }) : '';
}

const ROLL_BANDS = [1 / 3, 2 / 3]; // range share under which a roll is low, over which high

// Each upside's roll on its catalogue range: value, low, high, share and a label line
export function perkRolls(perk, rarity) {
  if (!PERKS[perk.id]) return [];
  return Object.entries(perk.values).map(([stat, value]) => {
    const [low, high] = perkRange(perk.id, stat, rarity);
    const share = perkPosition(perk.id, stat, rarity, value);
    if (high <= low) return { stat, value, low, high, share: 1, band: 'fixed', text: fill(COPY.perkRollFixed, { value: numberText(value) }) };
    const band = share < ROLL_BANDS[0] ? 'low' : share > ROLL_BANDS[1] ? 'high' : 'mid';
    return { stat, value, low, high, share, band, text: fill(COPY.perkRoll, { value: numberText(value), low: numberText(low), high: numberText(high), band: COPY.perkRollBands[band] }) };
  });
}

// Temperament word, and its rule once revealed
export function temperamentLines(temperament, revealed) {
  if (!temperament || !COPY.temperamentWords[temperament]) return null;
  return { word: COPY.temperamentWords[temperament], rule: revealed ? COPY.temperamentRules[temperament] : COPY.temperamentHidden };
}

