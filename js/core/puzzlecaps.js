import { PUZZLE_CAPS, PUZZLE_UTILITY_EXTRA, PUZZLE_WEEK } from '../config.js';
import { FAMILIES } from './catalog.js';

const UTILITY_CATEGORIES = ['utilities', 'industrial']; // categories that count toward the overall cap
export const UTILITY_KIND = 'utility'; // name of the overall cap in problem lists

// Cap kinds one module or variant counts toward
export function capKinds(instance) {
  const family = FAMILIES[instance.family];
  return Object.entries(PUZZLE_CAPS)
    .filter(([, rule]) => (rule.families && rule.families.includes(instance.family)) || (rule.flag && !!instance[rule.flag]) || (rule.category && family.categories.includes(rule.category)) || (rule.amenity && !!family.amenity))
    .map(([kind]) => kind);
}

// True for utility and industry pieces
export const isUtility = (instance) => FAMILIES[instance.family].categories.some((name) => UTILITY_CATEGORIES.includes(name));

// Most of one kind for a resident count
export function capLimit(kind, residents) {
  if (kind === UTILITY_KIND) return residents + PUZZLE_UTILITY_EXTRA;
  const rule = PUZZLE_CAPS[kind];
  return rule.perResident === undefined ? rule.max : Math.min(rule.max, residents + rule.perResident);
}

// Count per kind over a list, the overall utility count included
export function capCounts(list) {
  const counts = Object.fromEntries([...Object.keys(PUZZLE_CAPS), UTILITY_KIND].map((kind) => [kind, 0]));
  for (const instance of list) {
    for (const kind of capKinds(instance)) counts[kind] += 1;
    if (isUtility(instance)) counts[UTILITY_KIND] += 1;
  }
  return counts;
}

// Kinds over their cap
export function overCaps(list, residents) {
  const counts = capCounts(list);
  return Object.keys(counts).filter((kind) => counts[kind] > capLimit(kind, residents));
}

// Site modules and every tray piece as one list
export const puzzleParts = (puzzle) => [...puzzle.site, ...puzzle.tray.flatMap((entry) => Array.from({ length: entry.count }, () => entry.variant))];

// Weekly ramp row of a YYYY-MM-DD date, Monday first
export function weekIndex(date) {
  return (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
}
export const weekRow = (index) => PUZZLE_WEEK[index];
