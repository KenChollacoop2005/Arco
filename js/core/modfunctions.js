import {
  MODULE_FUNCTION_VERSION, MODULE_PLAIN_SHARE, MODULE_PREMIUM_BRICKS, MODULE_FUNCTION_FAMILIES, MODULE_UTILITY_FAMILIES, MODULE_UTILITY_BOOST,
  MODULE_FUNCTIONS, SERVICE_RENT, SERVICE_RANGE, SERVICE_CAPACITY, SERVICE_CAPACITY_PER_CELL, SERVICE_FARM_BONUS, SERVICE_FARM_CELLS, SERVICE_FARM_FAMILIES,
  SERVICE_STAFF, SERVICE_CATEGORIES, SERVICE_NEEDS, DEFAULT_RESIDENT_RARITY, DOG_TERRACE_FAMILIES, SERVICE_DEMAND,
} from '../config.js';
import { AMENITY_IDS } from './catalog.js';
import { instanceCells } from './grid.js';
import { makeRng, mixSeed } from './rng.js';
import { cellDistance } from './residents.js';

const FUNCTION_SALT = 0x6d0f; // keeps function rolls apart from other rolls
const SUPPLY_NEEDS = ['water', 'power']; // requirements met through ports

// Service category of an amenity family, or null
export const serviceCategory = (family) => Object.keys(SERVICE_CATEGORIES).find((category) => SERVICE_CATEGORIES[category].includes(family)) || null;

// What a family rolls: amenity, structural, decor, utility or nothing
export function functionKind(family) {
  if (AMENITY_IDS.includes(family)) return 'amenity';
  if (MODULE_UTILITY_FAMILIES.includes(family)) return 'utility';
  return Object.keys(MODULE_FUNCTION_FAMILIES).find((kind) => MODULE_FUNCTION_FAMILIES[kind].includes(family)) || null;
}

// Built functions a family may roll, catalogue order; id leaves out functions newer than that piece
export function functionChoices(family, id = Infinity) {
  const kind = functionKind(family);
  return Object.keys(MODULE_FUNCTIONS).filter((fn) => {
    const entry = MODULE_FUNCTIONS[fn];
    if (entry.skip || entry.kind !== kind) return false;
    if (entry.fromId && id < entry.fromId) return false;
    if (entry.families && !entry.families.includes(family)) return false;
    return !entry.categories || entry.categories.includes(serviceCategory(family));
  });
}

// One owned piece's function from its id: Commons Plain about half the time, rarer never
export function rollFunction({ family, rarity = DEFAULT_RESIDENT_RARITY, id }) {
  if (!Number.isInteger(id)) return null;
  const choices = functionChoices(family, id);
  if (choices.length === 0) return null;
  const rng = makeRng(mixSeed(mixSeed(id >>> 0, FUNCTION_SALT), MODULE_FUNCTION_VERSION));
  if ((rarity || DEFAULT_RESIDENT_RARITY) === DEFAULT_RESIDENT_RARITY && rng.next() < MODULE_PLAIN_SHARE) return null;
  return rng.pick(choices);
}

// A group's function: the roll of its oldest copy; a special piece keeps its special instead
export function groupFunction(group) {
  if (!group || group.special || !group.ids || group.ids.length === 0) return null;
  return rollFunction({ family: group.plain.family, rarity: group.rarity, id: Math.min(...group.ids) });
}

// Bricks after a function's cost class: Free 0, Bargain half rounded down, Premium a few more
export function functionBricks(fn, price) {
  const cost = fn && MODULE_FUNCTIONS[fn] ? MODULE_FUNCTIONS[fn].cost : 'standard';
  if (cost === 'free') return 0;
  if (cost === 'bargain') return Math.floor(price / 2);
  return cost === 'premium' ? price + MODULE_PREMIUM_BRICKS : price;
}

// A function's value by rarity, or its flat value
export function functionValue(fn, stat, rarity = DEFAULT_RESIDENT_RARITY) {
  const value = MODULE_FUNCTIONS[fn] && MODULE_FUNCTIONS[fn][stat];
  if (value === undefined) return 0;
  return typeof value === 'number' ? value : value[rarity] ?? value[DEFAULT_RESIDENT_RARITY] ?? 0;
}

// Share a utility's main stat grows by its rarity; 0 for other families
export const utilityBoost = (family, rarity) => (MODULE_UTILITY_FAMILIES.includes(family) ? MODULE_UTILITY_BOOST[rarity] || 0 : 0);

// Cells from an amenity to a served home
export const serviceRange = (rarity) => SERVICE_RANGE[rarity] ?? SERVICE_RANGE[DEFAULT_RESIDENT_RARITY];

// Residents an amenity serves: by rarity, per extra footprint cell, its function, a farm near a Food amenity
export function serviceCapacity({ rarity, cells = 1, fn = null, farmNear = false, category = null }) {
  const base = (SERVICE_CAPACITY[rarity] ?? SERVICE_CAPACITY[DEFAULT_RESIDENT_RARITY]) + Math.max(0, cells - 1) * SERVICE_CAPACITY_PER_CELL;
  const farm = category === 'food' && farmNear ? SERVICE_FARM_BONUS : 0;
  return Math.max(0, base + functionValue(fn, 'capacity') + farm);
}

// Capacity split for the serving bar: base, bonus (function, farm) and base removed by a function
export function capacityParts(options) {
  const base = serviceCapacity({ ...options, fn: null, farmNear: false });
  const change = functionValue(options.fn, 'capacity');
  const farm = options.category === 'food' && options.farmNear ? SERVICE_FARM_BONUS : 0;
  return { base, bonus: Math.max(0, change) + farm, removed: Math.min(base, Math.max(0, -change)) };
}

// Serving bar segments: live base, then bonus, then crossed-out; served ones filled from the start
export function barSegments(parts, served = 0) {
  const live = [...Array(parts.base - parts.removed).fill('base'), ...Array(parts.bonus).fill('bonus')];
  return [...live.map((kind, index) => ({ kind, filled: index < served })), ...Array(parts.removed).fill(null).map(() => ({ kind: 'removed', filled: false }))];
}

// Units an amenity draws of one utility: per footprint cell, the function's own demand or the default
export function serviceDemand(family, fn, need, cells = 1) {
  if (!supplyNeeds(family).includes(need)) return 0;
  const own = fn && MODULE_FUNCTIONS[fn] && MODULE_FUNCTIONS[fn].demand ? MODULE_FUNCTIONS[fn].demand[need] : undefined;
  return (own ?? SERVICE_DEMAND[need]) * cells;
}

// Supply needs an amenity draws through its ports
export const supplyNeeds = (family) => (SERVICE_NEEDS[family] || []).filter((need) => SUPPLY_NEEDS.includes(need));

// Why an amenity is not working, or null; supplied(id, need) says a need came in through its ports
// ctx: {modules, homes: [{key, at}], supplied}
export function workingReason(instance, rarity, ctx) {
  return missingNeeds(instance, rarity, ctx)[0] || null;
}

// Every requirement an amenity misses, in its family's order
export function missingNeeds(instance, rarity, ctx) {
  return (SERVICE_NEEDS[instance.family] || []).filter((need) => {
    if (SUPPLY_NEEDS.includes(need)) return !ctx.supplied(instance.id, need);
    if (need === 'staff') return ctx.homes.filter((home) => cellDistance(instance, home.at) <= serviceRange(rarity)).length < SERVICE_STAFF;
    if (need === 'ground') return instance.z !== 0 && !ctx.modules.some((other) => DOG_TERRACE_FAMILIES.includes(other.family) && touches(instance, other));
    if (need === 'open') return somethingAbove(instance, ctx.modules);
    return false;
  });
}

// Two modules share a face
function touches(first, second) {
  const cellsA = instanceCells(first);
  const cellsB = instanceCells(second);
  for (let levelA = first.z; levelA < first.z + first.h; levelA++) {
    for (let levelB = second.z; levelB < second.z + second.h; levelB++) {
      for (const [ax, ay] of cellsA) for (const [bx, by] of cellsB) if (Math.abs(ax - bx) + Math.abs(ay - by) + Math.abs(levelA - levelB) === 1) return true;
    }
  }
  return false;
}

// Any module over one of its cells, higher up
function somethingAbove(instance, modules) {
  const cells = new Set(instanceCells(instance).map(([x, y]) => `${x},${y}`));
  const top = instance.z + instance.h;
  return modules.some((other) => other.id !== instance.id && other.z >= top && instanceCells(other).some(([x, y]) => cells.has(`${x},${y}`)));
}

// Who each working amenity serves: by category, oldest amenity first, nearest residents first
// amenities: [{instance, rarity, fn}] in placement order; homes: [{key, at}]; supplied(id, need)
// Returns {amenities: {id: {category, served, capacity, rent, reason}}, residents: {key: {category: id}}, rent}
export function assignServices({ amenities, homes, modules, supplied = () => false }) {
  const out = { amenities: {}, residents: {}, rent: 0 };
  const taken = new Map(Object.keys(SERVICE_CATEGORIES).map((category) => [category, new Set()]));
  const ctx = { modules, homes, supplied };
  for (const { instance, rarity, fn } of amenities) {
    const category = serviceCategory(instance.family);
    if (!category) continue;
    const range = serviceRange(rarity);
    const farmNear = modules.some((other) => SERVICE_FARM_FAMILIES.includes(other.family) && cellDistance(instance, other) <= SERVICE_FARM_CELLS);
    const capacity = serviceCapacity({ rarity, cells: instanceCells(instance).length, fn, farmNear, category });
    const missing = missingNeeds(instance, rarity, ctx);
    const reason = missing[0] || null;
    const parts = capacityParts({ rarity, cells: instanceCells(instance).length, fn, farmNear, category });
    const entry = { category, family: instance.family, served: [], capacity, parts, rent: 0, reason, missing };
    out.amenities[instance.id] = entry;
    if (reason) continue;
    const used = taken.get(category);
    const nearest = homes
      .filter((home) => !used.has(home.key) && cellDistance(instance, home.at) <= range)
      .sort((first, second) => cellDistance(instance, first.at) - cellDistance(instance, second.at) || (first.key < second.key ? -1 : 1))
      .slice(0, capacity);
    const perResident = fn && MODULE_FUNCTIONS[fn].perResident ? MODULE_FUNCTIONS[fn].perResident : SERVICE_RENT;
    for (const home of nearest) {
      used.add(home.key);
      entry.served.push(home.key);
      out.residents[home.key] = { ...(out.residents[home.key] || {}), [category]: instance.id };
    }
    entry.rent = nearest.length * perResident;
    out.rent += entry.rent;
  }
  return out;
}
