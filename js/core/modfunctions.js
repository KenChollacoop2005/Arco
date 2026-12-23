import {
  MODULE_FUNCTION_VERSION, MODULE_PLAIN_SHARE, MODULE_PREMIUM_BRICKS, MODULE_FUNCTION_FAMILIES, MODULE_UTILITY_FAMILIES, MODULE_UTILITY_BOOST,
  MODULE_FUNCTIONS, SERVICE_RENT, SERVICE_RANGE, SERVICE_CAPACITY, SERVICE_CAPACITY_PER_CELL, SERVICE_FARM_BONUS, SERVICE_FARM_CELLS, SERVICE_FARM_FAMILIES,
  SERVICE_STAFF, SERVICE_CATEGORIES, SERVICE_NEEDS, DEFAULT_RESIDENT_RARITY, DOG_TERRACE_FAMILIES, SERVICE_DEMAND,
  ENTRANCE_PORT_WEIGHT, EXTRA_NEED_TIERS, EXTRA_NEED_RULES, EXTRA_NEED_CELLS, EXTRA_NEED_HIGH_FLOOR, RANGE_MODIFIER_CHANCE, RANGE_MODIFIERS, LIGHT_RADIUS_CELLS, BRIDGE_FAMILIES,
  SIGNATURE_CHANCE, SIGNATURE_SCALE, SIGNATURE_STEPS, SIGNATURE_POOLS, SIGNATURE_SHADE_FAMILIES, SIGNATURE_CALM,
} from '../config.js';
import { AMENITY_IDS } from './catalog.js';
import { instanceCells } from './grid.js';
import { makeRng, mixSeed } from './rng.js';
import { cellDistance, INDUSTRY_FAMILIES } from './residents.js';

const FUNCTION_SALT = 0x6d0f; // keeps function rolls apart from other rolls
const ENTRANCE_SALT = 0x3e17; // keeps entrance rolls apart
const EXTRA_SALT = 0x5a1d; // keeps extra requirement rolls apart
const MODIFIER_SALT = 0x2b9c; // keeps range modifier rolls apart
const SIGNATURE_SALT = 0x71c3; // keeps signature rolls apart, so M1 rolls stay
const SUPPLY_NEEDS = ['water', 'power']; // requirements met through ports
const CLAIMED_NEEDS = SUPPLY_NEEDS; // requirements the browser reports and the server takes through working
const WALK_FAMILIES = ['steps', 'ramp', ...BRIDGE_FAMILIES, ...DOG_TERRACE_FAMILIES]; // pieces that carry people off the plinth
const NEXT_TO = 'nextto'; // a working amenity of another category nearby, stored as nextto:category
const LIGHT_FAMILIES = Object.keys(LIGHT_RADIUS_CELLS); // modules that light their surroundings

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

// Signature traits a family may roll; no id gives only traits every piece may roll
export const signaturePool = (family, id = 0) => (SIGNATURE_POOLS[family] || []).filter((fn) => MODULE_FUNCTIONS[fn] && !MODULE_FUNCTIONS[fn].skip && !(MODULE_FUNCTIONS[fn].fromId && id < MODULE_FUNCTIONS[fn].fromId));

// True for a trait rolled from a signature pool
export const isSignature = (fn) => !!fn && Object.values(SIGNATURE_POOLS).some((pool) => pool.includes(fn));

// One owned piece's function from its id: a signature trait by rarity chance, else Commons Plain about half the time
export function rollFunction({ family, rarity = DEFAULT_RESIDENT_RARITY, id }) {
  if (!Number.isInteger(id)) return null;
  const pool = signaturePool(family, id);
  if (pool.length > 0) {
    const own = makeRng(mixSeed(mixSeed(id >>> 0, SIGNATURE_SALT), MODULE_FUNCTION_VERSION));
    if (own.next() < (SIGNATURE_CHANCE[rarity || DEFAULT_RESIDENT_RARITY] ?? SIGNATURE_CHANCE[DEFAULT_RESIDENT_RARITY])) return own.pick(pool);
  }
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
  // Signature values grow with rarity, rounded to their step
  if (typeof value === 'number' && (MODULE_FUNCTIONS[fn].scale || []).includes(stat)) {
    const step = SIGNATURE_STEPS[stat] || 1;
    return Number((Math.round((value * (SIGNATURE_SCALE[rarity] ?? 1)) / step + 1e-9) * step).toFixed(6));
  }
  return typeof value === 'number' ? value : value[rarity] ?? value[DEFAULT_RESIDENT_RARITY] ?? 0;
}

// Share a utility's main stat grows by its rarity; 0 for other families
export const utilityBoost = (family, rarity) => (MODULE_UTILITY_FAMILIES.includes(family) ? MODULE_UTILITY_BOOST[rarity] || 0 : 0);

// Cells from an amenity to a served home: by its category, moved by a range modifier, at least 1
export const serviceRange = (category, mod = null, fn = null, rarity = DEFAULT_RESIDENT_RARITY) => Math.max(1, (SERVICE_RANGE[category] ?? 0) + ((RANGE_MODIFIERS[mod] || {}).range || 0) + functionValue(fn, 'range', rarity));

// Capacity a range modifier adds (Close-knit)
const modCapacity = (mod) => (RANGE_MODIFIERS[mod] || {}).capacity || 0;

// Residents an amenity serves: by rarity, per extra footprint cell, its function and modifier, a farm near a Food amenity
export function serviceCapacity({ rarity, cells = 1, fn = null, farmNear = false, category = null, mod = null, bonus = 0 }) {
  const base = (SERVICE_CAPACITY[rarity] ?? SERVICE_CAPACITY[DEFAULT_RESIDENT_RARITY]) + Math.max(0, cells - 1) * SERVICE_CAPACITY_PER_CELL;
  const farm = category === 'food' && farmNear ? SERVICE_FARM_BONUS : 0;
  return Math.max(0, base + fnCapacity(fn, rarity) + modCapacity(mod) + farm + bonus);
}

const PLACED_CAPACITY = ['dispensary', 'rooftopcourt', 'shaded']; // signature capacity that depends on where the piece stands
// Capacity a function always adds; a signature's grows with rarity, M1's stays flat
const fnCapacity = (fn, rarity) => (PLACED_CAPACITY.includes(fn) ? 0 : functionValue(fn, 'capacity', isSignature(fn) ? rarity : DEFAULT_RESIDENT_RARITY));

// Capacity split for the serving bar: base, bonus (function, modifier, farm) and base removed by a function
export function capacityParts(options) {
  const base = serviceCapacity({ ...options, fn: null, farmNear: false, mod: null });
  const change = fnCapacity(options.fn, options.rarity);
  const farm = options.category === 'food' && options.farmNear ? SERVICE_FARM_BONUS : 0;
  return { base, bonus: Math.max(0, change) + modCapacity(options.mod) + farm + (options.bonus || 0), removed: Math.min(base, Math.max(0, -change)) };
}

// A seeded stream for one roll of an owned piece's id
const rollOf = (id, salt) => makeRng(mixSeed(mixSeed(id >>> 0, salt), MODULE_FUNCTION_VERSION));

// One item by weight
function weighted(rng, items, weights) {
  let left = rng.next() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let index = 0; index < items.length; index++) {
    left -= weights[index];
    if (left < 0) return items[index];
  }
  return items[items.length - 1];
}

// The local side an owned amenity's entrance faces, from its id; a side with a port weighs a little more
export function rollEntrance(id, portSides = []) {
  if (!Number.isInteger(id)) return null;
  const sides = [0, 1, 2, 3];
  return weighted(rollOf(id, ENTRANCE_SALT), sides, sides.map((side) => 1 + (portSides.includes(side) ? ENTRANCE_PORT_WEIGHT : 0)));
}

// Range modifier of an owned amenity from its id, or null
export function rollModifier({ family, rarity = DEFAULT_RESIDENT_RARITY, id }) {
  if (!Number.isInteger(id) || !serviceCategory(family)) return null;
  const rng = rollOf(id, MODIFIER_SALT);
  if (rng.next() >= (RANGE_MODIFIER_CHANCE[rarity] ?? RANGE_MODIFIER_CHANCE[DEFAULT_RESIDENT_RARITY])) return null;
  return rng.pick(Object.keys(RANGE_MODIFIERS));
}

// Extra requirements of an owned amenity from its id, on top of its family's; Long reach adds power
export function rollExtraNeeds({ family, rarity = DEFAULT_RESIDENT_RARITY, id, mod = null }) {
  const category = serviceCategory(family);
  if (!Number.isInteger(id) || !category) return [];
  const rule = EXTRA_NEED_RULES[rarity] || EXTRA_NEED_RULES[DEFAULT_RESIDENT_RARITY];
  const rng = rollOf(id, EXTRA_SALT);
  const count = weighted(rng, rule.counts, rule.weights);
  const base = SERVICE_NEEDS[family] || [];
  const free = (list, picked) => list.filter((need) => !base.includes(need) && !picked.includes(need));
  const picked = [];
  for (let hard = 0; hard < Math.min(rule.hard, count); hard++) {
    const left = free(EXTRA_NEED_TIERS.hard, picked);
    if (left.length > 0) picked.push(rng.pick(left));
  }
  while (picked.length < count) {
    const left = free(rule.tiers.flatMap((tier) => EXTRA_NEED_TIERS[tier]), picked);
    if (left.length === 0) break;
    picked.push(rng.pick(left));
  }
  const others = Object.keys(SERVICE_CATEGORIES).filter((other) => other !== category);
  const needs = picked.map((need) => (need === NEXT_TO ? `${NEXT_TO}:${rng.pick(others)}` : need));
  if (mod && RANGE_MODIFIERS[mod].power && !base.includes('power') && !needs.includes('power')) needs.push('power');
  return needs;
}

// Every requirement of an amenity: its family's, then its rolled extras
export const amenityNeeds = (family, extra = []) => [...(SERVICE_NEEDS[family] || []), ...extra.filter((need) => !(SERVICE_NEEDS[family] || []).includes(need))];

// Serving bar segments: live base, then bonus, then crossed-out; served ones filled from the start
export function barSegments(parts, served = 0) {
  const live = [...Array(parts.base - parts.removed).fill('base'), ...Array(parts.bonus).fill('bonus')];
  return [...live.map((kind, index) => ({ kind, filled: index < served })), ...Array(parts.removed).fill(null).map(() => ({ kind: 'removed', filled: false }))];
}

// Units an amenity draws of one utility: per footprint cell, the function's own demand or the default
export function serviceDemand(family, fn, need, cells = 1, extra = []) {
  if (!supplyNeeds(family, extra).includes(need)) return 0;
  const own = fn && MODULE_FUNCTIONS[fn] && MODULE_FUNCTIONS[fn].demand ? MODULE_FUNCTIONS[fn].demand[need] : undefined;
  return (own ?? SERVICE_DEMAND[need]) * cells;
}

// Supply needs an amenity draws through its ports
export const supplyNeeds = (family, extra = []) => amenityNeeds(family, extra).filter((need) => SUPPLY_NEEDS.includes(need));

// Why an amenity is not working, or null; supplied(id, need) says a claimed need is met
// ctx: {modules, homes: [{key, at}], supplied, working (ids of working amenities by category, for nextto)}
export function workingReason(instance, rarity, ctx, extra = [], mod = null, fn = null) {
  return missingNeeds(instance, rarity, ctx, extra, mod, fn)[0] || null;
}

// Any module of these families within cells
const near = (instance, modules, families, cells) => modules.some((other) => other.id !== instance.id && families.includes(other.family) && cellDistance(instance, other) <= cells);

// A light family, or a piece whose function or trait counts as a light (ctx.lights), within cells
const lightNear = (instance, ctx, cells) => ctx.modules.some((other) => other.id !== instance.id && (LIGHT_FAMILIES.includes(other.family) || (!!ctx.lights && ctx.lights.has(other.id))) && cellDistance(instance, other) <= cells);

// Every requirement an amenity misses, its family's first, then its extras
export function missingNeeds(instance, rarity, ctx, extra = [], mod = null, fn = null) {
  return amenityNeeds(instance.family, extra).filter((need) => {
    if (CLAIMED_NEEDS.includes(need)) return !ctx.supplied(instance.id, need);
    if (need === 'staff') return ctx.homes.filter((home) => cellDistance(instance, home.at) <= serviceRange(serviceCategory(instance.family), mod, fn, rarity)).length < SERVICE_STAFF;
    if (need === 'ground') return instance.z !== 0 && !ctx.modules.some((other) => DOG_TERRACE_FAMILIES.includes(other.family) && touches(instance, other));
    if (need === 'open') return somethingAbove(instance, ctx.modules);
    if (need === 'quiet') return near(instance, ctx.modules.filter((other) => !(ctx.calm && ctx.calm.has(other.id))), INDUSTRY_FAMILIES, EXTRA_NEED_CELLS.quiet);
    if (need === 'farm') return !near(instance, ctx.modules, SERVICE_FARM_FAMILIES, EXTRA_NEED_CELLS.farm);
    if (need === 'lit') return !lightNear(instance, ctx, EXTRA_NEED_CELLS.lit);
    if (need === 'high') return instance.z + 1 < EXTRA_NEED_HIGH_FLOOR;
    if (need === 'walk') return instance.z !== 0 && !ctx.modules.some((other) => WALK_FAMILIES.includes(other.family) && touches(instance, other));
    if (need.startsWith(`${NEXT_TO}:`)) {
      const wanted = need.slice(NEXT_TO.length + 1);
      return !ctx.modules.some((other) => other.id !== instance.id && serviceCategory(other.family) === wanted && (!ctx.working || ctx.working.has(other.id)) && cellDistance(instance, other) <= EXTRA_NEED_CELLS.nextto);
    }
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

// Ids of amenities working on every requirement but nextto, the ones a nextto requirement counts
export function workingIds({ amenities, homes, modules, supplied = () => false, calm = new Set(), lights = new Set() }) {
  const ctx = { modules, homes, supplied, working: null, calm, lights };
  return new Set(amenities.filter(({ instance, rarity, extra = [], mod = null, fn = null }) => missingNeeds(instance, rarity, ctx, extra.filter((need) => !need.startsWith(`${NEXT_TO}:`)), mod, fn).length === 0).map(({ instance }) => instance.id));
}

// Who each working amenity serves: by category, oldest amenity first, nearest residents first
// amenities: [{instance, rarity, fn, extra, mod}] in placement order; homes: [{key, at}]; supplied(id, need)
// Returns {amenities: {id: {category, served, capacity, rent, reason}}, residents: {key: {category: id}}, rent}
export function assignServices({ amenities, homes, modules, supplied = () => false, calm = new Set(), lights = new Set() }) {
  const out = { amenities: {}, residents: {}, rent: 0 };
  const taken = new Map(Object.keys(SERVICE_CATEGORIES).map((category) => [category, new Set()]));
  const ctx = { modules, homes, supplied, calm, lights, working: workingIds({ amenities, homes, modules, supplied, calm, lights }) };
  for (const { instance, rarity, fn, extra = [], mod = null } of amenities) {
    const category = serviceCategory(instance.family);
    if (!category) continue;
    const range = serviceRange(category, mod, fn, rarity);
    const farmNear = modules.some((other) => SERVICE_FARM_FAMILIES.includes(other.family) && cellDistance(instance, other) <= SERVICE_FARM_CELLS);
    const bonus = signatureCapacity(instance, fn, rarity, modules, amenities);
    const capacity = serviceCapacity({ rarity, cells: instanceCells(instance).length, fn, farmNear, category, mod, bonus });
    const missing = missingNeeds(instance, rarity, ctx, extra, mod, fn);
    const reason = missing[0] || null;
    const parts = capacityParts({ rarity, cells: instanceCells(instance).length, fn, farmNear, category, mod, bonus });
    const entry = { category, family: instance.family, extra, mod, range, served: [], capacity, parts, rent: 0, reason, missing };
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

// Capacity a signature trait adds where it stands; Dispensaries nearby add once, the largest
export function signatureCapacity(instance, fn, rarity, modules, amenities = []) {
  const value = (stat) => functionValue(fn, stat, rarity);
  let bonus = 0;
  if (fn === 'soupkitchen') bonus += Math.min(value('upTo'), value('perFarm') * modules.filter((other) => SERVICE_FARM_FAMILIES.includes(other.family) && cellDistance(instance, other) <= value('cells')).length);
  if (fn === 'rooftopcourt' && !somethingAbove(instance, modules)) bonus += value('capacity');
  if (fn === 'shaded' && near(instance, modules, SIGNATURE_SHADE_FAMILIES, value('cells'))) bonus += value('capacity');
  if (serviceCategory(instance.family) === 'care') {
    const givers = amenities.filter((other) => other.fn === 'dispensary' && other.instance.id !== instance.id && cellDistance(instance, other.instance) <= functionValue('dispensary', 'cells', other.rarity));
    bonus += Math.max(0, ...givers.map((other) => functionValue('dispensary', 'capacity', other.rarity)));
  }
  return bonus;
}

// Ids of pieces whose trait keeps them from counting as industry; fnOf(id) gives a piece's function
// Functions and traits that give a light: the Lamp and every trait with a lit reach
export const LIGHT_FUNCTIONS = Object.keys(MODULE_FUNCTIONS).filter((fn) => fn === 'lamp' || MODULE_FUNCTIONS[fn].lit !== undefined);
export const lightIds = (modules, fnOf) => new Set(modules.filter((instance) => LIGHT_FUNCTIONS.includes(fnOf(instance.id))).map((instance) => instance.id));
export const calmIds = (modules, fnOf) => new Set(modules.filter((instance) => SIGNATURE_CALM.includes(fnOf(instance.id))).map((instance) => instance.id));
