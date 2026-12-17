import { MODULE_FUNCTIONS, MODULE_PREMIUM_BRICKS, SERVICE_STAFF } from '../config.js';
import { functionValue, utilityBoost } from '../core/modfunctions.js';
import { COPY } from './copy.js';

const PERCENT = 100; // shares shown as percents
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));
// Main stat a utility's rarity boost raises, by family
const BOOST_STATS = { lamppost: 'light', floodlight: 'light', powerroom: 'reach', smallpump: 'head', pumproom: 'head', pumptank: 'head', turbine: 'power', solar: 'power', generator: 'power', well: 'water', raincatcher: 'water' };

// A function's plain line with its numbers, or ''
export function functionLine(fn, rarity) {
  if (!fn || !MODULE_FUNCTIONS[fn]) return '';
  const values = {
    capacity: functionValue(fn, 'capacity', rarity), bricks: MODULE_PREMIUM_BRICKS, percent: Math.round(functionValue(fn, 'boost', rarity) * PERCENT), reach: functionValue(fn, 'reach', rarity),
    water: functionValue(fn, 'water', rarity), rent: functionValue(fn, 'rent', rarity) || functionValue(fn, 'perResident', rarity), cut: functionValue(fn, 'cut', rarity),
  };
  return `${COPY.moduleFunctionNames[fn]}: ${fill(COPY.moduleFunctionLines[fn], values)}`;
}

// A utility's boosted stat, or ''
export function boostLine(family, rarity) {
  const boost = utilityBoost(family, rarity);
  if (!(boost > 0) || !BOOST_STATS[family]) return '';
  return fill(COPY.utilityBoostLine, { percent: Math.round(boost * PERCENT), stat: COPY.utilityStats[BOOST_STATS[family]] });
}

// One short tray line: the function's name or the boost
export const shortLine = (fn, family, rarity, special = null) => (fn && COPY.moduleFunctionNames[fn] ? fill(COPY.moduleFunctionShort, { name: COPY.moduleFunctionNames[fn] }) : special ? '' : boostLine(family, rarity));

// Lines an owned piece shows: its function or its boost; Plain and special pieces show nothing here
export const ownedLines = (fn, family, rarity, special = null) => [functionLine(fn, rarity) || (special ? '' : boostLine(family, rarity))].filter(Boolean).map((text) => ({ text }));

// An amenity's service line, or the requirement it misses
export function serviceText(entry) {
  if (!entry) return null;
  if (entry.reason) return { text: fill(COPY.serviceUnmet[entry.reason], { count: SERVICE_STAFF }), unmet: true };
  return { text: fill(COPY.serviceLine, { served: entry.served.length, capacity: entry.capacity, rent: entry.rent }) };
}
