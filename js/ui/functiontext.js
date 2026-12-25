import { MODULE_FUNCTIONS, MODULE_PREMIUM_BRICKS, SERVICE_STAFF, SERVICE_RENT, EXTRA_NEED_CELLS, EXTRA_NEED_HIGH_FLOOR, RANGE_MODIFIERS } from '../config.js';
import { functionValue, utilityBoost, serviceCategory, serviceRange, serviceCapacity, capacityParts, amenityNeeds, isSignature } from '../core/modfunctions.js';
import { FOOTPRINTS } from '../core/grid.js';
import { COPY } from './copy.js';
import { pickCounts, withArticles } from './plural.js';

const PERCENT = 100; // shares shown as percents
const fill = (template, values) => withArticles(pickCounts(template, (name) => values[name]).replace(/\{(\w+)\}/g, (match, name) => String(values[name])));
// Main stat a utility's rarity boost raises, by family
const BOOST_STATS = { lamppost: 'light', floodlight: 'light', powerroom: 'reach', smallpump: 'head', pumproom: 'head', pumptank: 'head', turbine: 'power', solar: 'power', generator: 'power', well: 'water', raincatcher: 'water' };

// A function's effect with its numbers, or ''
export function functionEffect(fn, rarity) {
  if (!fn || !MODULE_FUNCTIONS[fn]) return '';
  const values = {
    capacity: functionValue(fn, 'capacity', rarity), bricks: MODULE_PREMIUM_BRICKS, percent: Math.round(functionValue(fn, 'boost', rarity) * PERCENT), reach: functionValue(fn, 'reach', rarity),
    water: functionValue(fn, 'water', rarity), rent: functionValue(fn, 'rent', rarity) || functionValue(fn, 'perResident', rarity), cut: functionValue(fn, 'cut', rarity),
    lit: functionValue(fn, 'lit', rarity), cells: functionValue(fn, 'cells', rarity), upTo: functionValue(fn, 'upTo', rarity), spring: functionValue(fn, 'spring', rarity), range: functionValue(fn, 'range', rarity),
    clean: Math.round(functionValue(fn, 'clean', rarity) * PERCENT), floors: functionValue(fn, 'floors', rarity), light: functionValue(fn, 'light', rarity), glare: functionValue(fn, 'glare', rarity),
    head: functionValue(fn, 'head', rarity), lines: functionValue(fn, 'lines', rarity), power: functionValue(fn, 'power', rarity),
    happy: Number(functionValue(fn, 'happy', rarity).toFixed(2)), radius: functionValue(fn, 'radius', rarity),
    slots: functionValue(fn, 'slots', rarity), less: functionValue(fn, 'less', rarity), noise: functionValue(fn, 'noise', rarity),
  };
  return fill(COPY.moduleFunctionLines[fn], values);
}

// A function's plain line with its numbers, or ''
export const functionLine = (fn, rarity) => (fn && MODULE_FUNCTIONS[fn] ? `${COPY.moduleFunctionNames[fn]}: ${functionEffect(fn, rarity)}` : '');

// A utility's boosted stat, or ''
export function boostLine(family, rarity) {
  const boost = utilityBoost(family, rarity);
  if (!(boost > 0) || !BOOST_STATS[family]) return '';
  return fill(COPY.utilityBoostLine, { percent: Math.round(boost * PERCENT), stat: COPY.utilityStats[BOOST_STATS[family]] });
}

// A utility keeps its rarity boost beside a signature trait (Run M2)
const boostToo = (fn, special) => (!fn || isSignature(fn)) && !special;

// One short tray line: the function's name or the boost
export const shortLine = (fn, family, rarity, special = null) => (fn && COPY.moduleFunctionNames[fn] ? fill(COPY.moduleFunctionShort, { name: COPY.moduleFunctionNames[fn] }) : special ? '' : boostLine(family, rarity));

// What an amenity is and does: category, range, rent per resident and capacity; short for cards
export function amenityLine(family, rarity, fn = null, fp = '1x1', short = false, { mod = null } = {}) {
  const category = serviceCategory(family);
  if (!category) return '';
  const perResident = functionValue(fn, 'perResident', rarity) || SERVICE_RENT;
  const values = {
    category: COPY.serviceCategoryNames[category], range: serviceRange(category, mod, fn, rarity), capacity: serviceCapacity({ rarity, cells: (FOOTPRINTS[fp] || [[0, 0]]).length, fn, mod }),
    rent: perResident === 1 ? COPY.amenityRentOne : fill(COPY.amenityRentMany, { count: perResident }),
  };
  return fill(short ? COPY.amenityShort : COPY.amenityLine, values);
}

// What an amenity needs to work, in words
export function needsLine(family, extra = []) {
  if (!serviceCategory(family)) return '';
  const needs = amenityNeeds(family, extra);
  if (needs.length === 0) return COPY.needsNothing;
  return fill(COPY.needsLine, { list: needs.map((need) => needWords(COPY.needsWords, need)).join(COPY.needsAnd) });
}

// One requirement in words from a table; nextto:category names the category
export function needWords(table, need) {
  const [key, category] = need.split(':');
  return fill(table[key] || '', { count: SERVICE_STAFF, cells: EXTRA_NEED_CELLS[key] || 0, floor: EXTRA_NEED_HIGH_FLOOR, category: category ? COPY.serviceCategoryNames[category] : '' });
}

// A range modifier's name and effect, or null
export const modifierInfo = (mod) => (mod && RANGE_MODIFIERS[mod] ? { id: mod, name: COPY.rangeModifierNames[mod], effect: COPY.rangeModifierEffects[mod] } : null);

// Info lines of an owned piece: amenity summary, function or boost, modifier, what it needs
export const infoLines = (fn, family, rarity, special = null, fp = '1x1', { extra = [], mod = null } = {}) => [amenityLine(family, rarity, fn, fp, false, { mod }), functionLine(fn, rarity), boostToo(fn, special) ? boostLine(family, rarity) : '', modifierInfo(mod) ? `${modifierInfo(mod).name}: ${modifierInfo(mod).effect}` : '', needsLine(family, extra)].filter(Boolean);

// An amenity's serving bar with nobody served yet, or null
export function emptyBar(family, rarity, fn = null, fp = '1x1', mod = null) {
  const category = serviceCategory(family);
  if (!category) return null;
  return { category, parts: capacityParts({ rarity, cells: (FOOTPRINTS[fp] || [[0, 0]]).length, fn, category, mod }), served: null, rent: 0 };
}

// A function's symbol id, name and effect, or null
export const functionInfo = (fn, rarity) => (fn && MODULE_FUNCTIONS[fn] && COPY.moduleFunctionNames[fn] ? { id: fn, name: COPY.moduleFunctionNames[fn], effect: functionEffect(fn, rarity) } : null);

// Panel lines of an owned piece that is not an amenity: its function with its symbol, a utility's boost, then the rest as text (Run M2)
export function pieceLines(fn, family, rarity, special = null, fp = '1x1') {
  const info = functionInfo(fn, rarity);
  const boost = boostToo(fn, special) ? boostLine(family, rarity) : '';
  return [...(info ? [{ fn: info }] : []), ...(boost ? [{ text: boost }] : [])];
}

// Lines an owned piece shows: an amenity's summary, then its function or a utility's boost; Plain pieces show only the summary
export const ownedLines = (fn, family, rarity, special = null, fp = '1x1') => [amenityLine(family, rarity, fn, fp), functionLine(fn, rarity), boostToo(fn, special) ? boostLine(family, rarity) : ''].filter(Boolean).map((text) => ({ text }));

// Card facts: category tag, capacity, a short function chip; the full sentences go in the tooltip
export function cardFacts(fn, family, rarity, special = null, fp = '1x1', { extra = [], mod = null } = {}) {
  const category = serviceCategory(family);
  const modInfo = modifierInfo(mod);
  return {
    category, categoryName: category ? COPY.serviceCategoryNames[category] : '',
    capacity: category ? serviceCapacity({ rarity, cells: (FOOTPRINTS[fp] || [[0, 0]]).length, fn, mod }) : null,
    mod: modInfo ? mod : null,
    modTip: modInfo ? `${modInfo.name}: ${modInfo.effect}` : '',
    chip: shortLine(fn, family, rarity, special),
    fn: fn && COPY.moduleFunctionNames[fn] ? fn : null,
    boost: boostToo(fn, special) && !category && utilityBoost(family, rarity) > 0 && BOOST_STATS[family] ? fill(COPY.utilityBoostShort, { percent: Math.round(utilityBoost(family, rarity) * PERCENT) }) : '',
    fnTip: fn && COPY.moduleFunctionNames[fn] ? `${COPY.moduleFunctionNames[fn]}: ${functionEffect(fn, rarity)}` : '',
    tip: infoLines(fn, family, rarity, special, fp, { extra, mod }).join('\n'),
  };
}

// +1 Brick, +n Bricks
const rentWords = (rent) => (rent === 1 ? COPY.amenityRentOne : fill(COPY.amenityRentMany, { count: rent }));

// An amenity's inspector sections: service (category, range, bar), function, output; null for other pieces
// live: {served, rent, reason, parts} for a placed amenity, else the empty bar and the full-capacity output
export function amenityInfo(fn, family, rarity, fp = '1x1', live = null, { extra = [], mod = null } = {}) {
  const category = serviceCategory(family);
  if (!category) return null;
  const bar = live ? { category, parts: live.parts, served: live.served, rent: live.rent, reason: live.reason } : emptyBar(family, rarity, fn, fp, mod);
  const perResident = functionValue(fn, 'perResident', rarity) || SERVICE_RENT;
  const capacity = serviceCapacity({ rarity, cells: (FOOTPRINTS[fp] || [[0, 0]]).length, fn, mod });
  const range = serviceRange(category, mod, fn, rarity);
  return {
    category, categoryName: COPY.serviceCategoryNames[category], range: fill(COPY.amenityRange, { range }), rangeCells: range, bar,
    fn: fn && MODULE_FUNCTIONS[fn] ? { id: fn, name: COPY.moduleFunctionNames[fn], effect: functionEffect(fn, rarity) } : null,
    mod: modifierInfo(mod),
    output: live ? (live.reason ? '' : rentWords(live.rent || 0)) : fill(COPY.amenityUpTo, { rent: rentWords(perResident * capacity) }),
    reason: live && live.reason ? live.reason : null,
    missing: live && live.missing ? live.missing : live && live.reason ? [live.reason] : [],
    needs: live ? '' : needsLine(family, extra),
    missingText: (live && live.missing ? live.missing : live && live.reason ? [live.reason] : []).map((need) => needWords(COPY.serviceUnmet, need)),
  };
}
