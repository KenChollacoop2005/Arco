import { MODULE_FUNCTIONS, MODULE_PREMIUM_BRICKS, SERVICE_STAFF, SERVICE_RENT, SERVICE_NEEDS } from '../config.js';
import { functionValue, utilityBoost, serviceCategory, serviceRange, serviceCapacity, capacityParts } from '../core/modfunctions.js';
import { FOOTPRINTS } from '../core/grid.js';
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

// What an amenity is and does: category, range, rent per resident and capacity; short for cards
export function amenityLine(family, rarity, fn = null, fp = '1x1', short = false) {
  const category = serviceCategory(family);
  if (!category) return '';
  const perResident = functionValue(fn, 'perResident', rarity) || SERVICE_RENT;
  const values = {
    category: COPY.serviceCategoryNames[category], range: serviceRange(rarity), capacity: serviceCapacity({ rarity, cells: (FOOTPRINTS[fp] || [[0, 0]]).length, fn }),
    rent: perResident === 1 ? COPY.amenityRentOne : fill(COPY.amenityRentMany, { count: perResident }),
  };
  return fill(short ? COPY.amenityShort : COPY.amenityLine, values);
}

// What an amenity needs to work, in words
export function needsLine(family) {
  const needs = SERVICE_NEEDS[family];
  if (!needs) return '';
  if (needs.length === 0) return COPY.needsNothing;
  return fill(COPY.needsLine, { list: needs.map((need) => fill(COPY.needsWords[need], { count: SERVICE_STAFF })).join(COPY.needsAnd) });
}

// Info lines of an owned piece: amenity summary, function or boost, what it needs
export const infoLines = (fn, family, rarity, special = null, fp = '1x1') => [amenityLine(family, rarity, fn, fp), functionLine(fn, rarity) || (special ? '' : boostLine(family, rarity)), needsLine(family)].filter(Boolean);

// An amenity's serving bar with nobody served yet, or null
export function emptyBar(family, rarity, fn = null, fp = '1x1') {
  const category = serviceCategory(family);
  if (!category) return null;
  return { category, parts: capacityParts({ rarity, cells: (FOOTPRINTS[fp] || [[0, 0]]).length, fn, category }), served: null, rent: 0 };
}

// Lines an owned piece shows: an amenity's summary, then its function or a utility's boost; Plain pieces show only the summary
export const ownedLines = (fn, family, rarity, special = null, fp = '1x1') => [amenityLine(family, rarity, fn, fp), functionLine(fn, rarity) || (special ? '' : boostLine(family, rarity))].filter(Boolean).map((text) => ({ text }));

// Card lines: the short amenity summary, then the function name or its whole line
export const cardLines = (fn, family, rarity, special = null, fp = '1x1', whole = false) => [amenityLine(family, rarity, fn, fp, true), whole ? functionLine(fn, rarity) || (special ? '' : boostLine(family, rarity)) : shortLine(fn, family, rarity, special)].filter(Boolean);

// An amenity's service line, or the requirement it misses
export function serviceText(entry) {
  if (!entry) return null;
  if (entry.reason) return { text: fill(COPY.serviceUnmet[entry.reason], { count: SERVICE_STAFF }), unmet: true };
  return { text: fill(COPY.serviceLine, { served: entry.served.length, capacity: entry.capacity, rent: entry.rent }) };
}
