import { impossiblePair } from './wantpairs.js';
import {
  FIRST_FLOOR,
  RESIDENT_WANTS, RESIDENT_HATES, RESIDENT_DREAM_CHANCE, RESIDENT_ROLL_TRIES, HIGH_FLOOR, LOW_FLOOR, HEIGHTS_FLOOR, INDUSTRY_CELLS, DISPOSAL_CELLS,
  AMENITY_STEPS, LONG_WALK_STEPS, CROWDING_HOMES, TALL_FLOORS, EXTRA_SUPPLY, OUTWARD_REACH_CELLS, BRIDGE_FAMILIES,
  DEMAND_PER_CELL, DEMAND_PER_MODULE, CELL_MM, STORY_MM, WALKING_ENABLED, AMENITY_NEAR_CELLS, SERVICE_CATEGORIES,
  RARITY_EXTRAS, DEMANDING_DREAM_FLOORS, DEFAULT_RESIDENT_RARITY, PERK_AMENITY_GROUPS, FARM_FAMILIES, FARM_WANT_FOOD, FARM_WANT_WEIGHT,
  EXOTIC_DREAM_RULES, DREAM_WATER_FAMILIES, POWER_RELAYS, CABLE_CLUTTER_CELLS, CABLE_CLUTTER_MIN, OLD_FLOOR_UNTIL, OLD_LOW_ALL_FROM,
  FAVOURITE_AMENITY_BOOST,
} from '../config.js';
import { FAMILIES, residentCapacity } from './catalog.js';
import { instanceCells } from './grid.js';
import { EMITTER_FAMILIES } from './emitters.js';
import { powerRole } from './power.js';
import { isNoisy } from './fx.js';
import { makeRng, mixSeed, hashString } from './rng.js';
import { residentName } from './names.js';
import { residentPoints } from './scoring.js';
import { planServices } from './services.js';
import { analyze } from './analysis.js';
import { walkingNetwork } from './walking.js';
import { lightPlan } from './lights.js';
import { bridgeArchIds } from './archbridge.js';

const LOOKS_SALT = 0x10c5; // keeps the looks seed apart from the trait rolls
const RARITY_TRAIT_SALT = 0x7a3f; // keeps rarity trait rolls apart from the base roll
const SIDE_DIRS = 4; // analysis face dirs below this are walls
export const FAVOURITE_SOURCE = 'favourite'; // boost source: the named amenity itself meets a want
export const COMMUNITY_NEIGHBOURS = 2; // people next door the community want needs
const SUPPLY_SLACK = 1e-6; // float slack when comparing supply units
const SUPPLY_PLACES = 100; // supply figures shown to two decimals

// A home's basic need from its report, a want's extra left out, shared over its slots
export function needSupply(report, wantExtra = 0, slots = 1) {
  const share = Math.max(1, slots);
  if (!report) return { got: 0, need: 0, met: false, status: 'none' };
  const need = Math.max(0, report.demand - wantExtra);
  const got = Math.min(report.received, need);
  const met = got >= need - SUPPLY_SLACK;
  return { got: (met ? need : got) / share, need: need / share, met, status: met ? 'full' : got > 0 ? 'partial' : 'none' };
}

// A home's supply against its basic need plus a wanted extra; tone full, wanted (basic only) or short
export function wantedSupply(report, extra = 0, slots = 1) {
  const basic = needSupply(report, extra, slots);
  if (!report || extra <= 0) return { ...basic, extra: 0, extraGot: 0, tone: basic.met ? 'full' : 'short' };
  const extraGot = Math.min(extra, Math.max(0, report.received - Math.max(0, report.demand - extra)));
  const done = extraGot >= extra - SUPPLY_SLACK;
  return { ...basic, extra, extraGot: done ? extra : extraGot, tone: !basic.met ? 'short' : done ? 'full' : 'wanted' };
}

// A supply figure as text; a short amount rounds down so it never reads as full
export function unitsText(value, short = false) {
  const scaled = value * SUPPLY_PLACES;
  const kept = short ? Math.floor(scaled + SUPPLY_SLACK) : Math.round(scaled);
  return String(kept / SUPPLY_PLACES);
}

// Families counted as industry
export const INDUSTRY_FAMILIES = Object.keys(FAMILIES).filter((id) => FAMILIES[id].categories.includes('industrial'));
export const isHome = (instance) => residentCapacity(instance) > 0;

// Floors count from 1 on the plinth; a module's floor is its lowest story
export { FIRST_FLOOR };
export const floorOf = (instance) => instance.z + FIRST_FLOOR;
export const topFloorOf = (instance) => instance.z + instance.h - 1 + FIRST_FLOOR;
export const floorsOf = (members) => Math.max(...members.map(topFloorOf));
// Every floor a home covers, lowest first
export const floorsCovered = (instance) => Array.from({ length: Math.max(1, instance.h || 1) }, (unused, index) => floorOf(instance) + index);
// Floor rules: every covered floor (Run M9), the lowest floor only (before), or lowest with a strict Floor N or lower (Run M10A)
export const FLOOR_RULES = { covered: 'covered', lowest: 'lowest', lowestAll: 'lowest-all' };
// Rule for a day: an old-rule account keeps the lowest floor before OLD_FLOOR_UNTIL, strict low from OLD_LOW_ALL_FROM
export const floorRuleOn = (oldFloor, day) => {
  if (!oldFloor || typeof day !== 'string' || day >= OLD_FLOOR_UNTIL) return FLOOR_RULES.covered;
  return day >= OLD_LOW_ALL_FROM ? FLOOR_RULES.lowestAll : FLOOR_RULES.lowest;
};
// True for either old rule
export const isOldFloorRule = (mode) => mode === FLOOR_RULES.lowest || mode === FLOOR_RULES.lowestAll;
const judgedFloors = (instance, mode) => (isOldFloorRule(mode) ? [floorOf(instance)] : floorsCovered(instance));
// Floor rule: a want passes on any judged floor, a hate needs every one
export const floorRule = (instance, test, every = false, mode = FLOOR_RULES.covered) => (every ? judgedFloors(instance, mode).every(test) : judgedFloors(instance, mode).some(test));
export const coversFloor = (instance, floor, mode = FLOOR_RULES.covered) => floorRule(instance, (covered) => covered === floor, false, mode);
// Floor N or lower: under the strict old rule every covered floor must be N or lower
export const lowEnough = (instance, floor, mode = FLOOR_RULES.covered) => (mode === FLOOR_RULES.lowestAll ? floorsCovered(instance).every((covered) => covered <= floor) : floorRule(instance, (covered) => covered <= floor, false, mode));

// Old trait records: 0-based story and mass stories, now floors
export function migrateTrait(trait) {
  if (!trait || typeof trait !== 'object') return trait;
  const out = { ...trait };
  if (out.story !== undefined && out.floor === undefined) out.floor = typeof out.story === 'number' ? out.story + FIRST_FLOOR : out.story;
  if (out.stories !== undefined && out.floors === undefined) out.floors = out.stories;
  delete out.story;
  delete out.stories;
  return out;
}

// Module voxels as [x, y, level]
function voxels(instance) {
  const out = [];
  for (const [cellX, cellY] of instanceCells(instance)) for (let level = instance.z; level < instance.z + instance.h; level++) out.push([cellX, cellY, level]);
  return out;
}

// Fewest cells between two modules along any axis
export function cellGap(first, second) {
  let best = Infinity;
  for (const [ax, ay, az] of voxels(first)) for (const [bx, by, bz] of voxels(second)) best = Math.min(best, Math.max(Math.abs(ax - bx), Math.abs(ay - by), Math.abs(az - bz)));
  return best;
}

const CABLE_SAMPLE_SHARE = 0.5; // wire paths sampled every half cell

// Cells a wire passes through, sampled along its path
function wireCells(points) {
  const cells = new Set();
  const cellOf = (point) => `${Math.floor(point[0] / CELL_MM)},${Math.floor(point[1] / CELL_MM)},${Math.floor(point[2] / STORY_MM)}`;
  points.forEach((point, index) => {
    cells.add(cellOf(point));
    const next = points[index + 1];
    if (!next) return;
    const steps = Math.ceil(Math.hypot(next[0] - point[0], next[1] - point[1], next[2] - point[2]) / (CELL_MM * CABLE_SAMPLE_SHARE));
    for (let step = 1; step < steps; step++) cells.add(cellOf(point.map((value, axis) => value + ((next[axis] - value) * step) / steps)));
  });
  return [...cells].map((key) => key.split(',').map(Number));
}

// Placed wires with a part within CABLE_CLUTTER_CELLS cell steps of the home, floors included
function cablesNear(ctx, home) {
  if (!ctx.wireCells) ctx.wireCells = ctx.wires.map((wire) => wireCells(wire.points || []));
  const own = voxels(home);
  return ctx.wireCells.filter((cells) => cells.some(([x, y, level]) => own.some(([homeX, homeY, homeLevel]) => Math.max(Math.abs(x - homeX), Math.abs(y - homeY), Math.abs(level - homeLevel)) <= CABLE_CLUTTER_CELLS))).length;
}

const within = (ctx, home, families, cells) => ctx.modules.some((other) => other.id !== home.id && families.includes(other.family) && cellGap(home, other) <= cells);
// Industry near a home, leaving out pieces whose trait keeps them clean (Run M2)
const industryWithin = (ctx, home, families, cells) => within({ ...ctx, modules: ctx.calm && ctx.calm.size > 0 ? ctx.modules.filter((other) => !ctx.calm.has(other.id)) : ctx.modules }, home, families, cells);
const walkOf = (ctx, home) => ctx.walking.modules[home.id] || { reached: false, stepFree: false, plinthSteps: Infinity, nearest: {} };
const amenitySteps = (ctx, home, type) => (walkOf(ctx, home).nearest[type] || { steps: Infinity }).steps;
// Fewest straight-line cells between two modules' voxels
export function cellDistance(first, second) {
  let best = Infinity;
  for (const [ax, ay, az] of voxels(first)) for (const [bx, by, bz] of voxels(second)) best = Math.min(best, Math.hypot(ax - bx, ay - by, az - bz));
  return best;
}
const amenityCells = (ctx, home, type) => Math.min(Infinity, ...ctx.modules.filter((other) => other.id !== home.id && FAMILIES[other.family].amenity === type).map((other) => cellDistance(home, other)));
// Near an amenity: walking steps, or straight-line cells while walking is off
function amenityNear(ctx, home, trait, farReason) {
  if (!WALKING_ENABLED) return verdict(amenityCells(ctx, home, trait.type) <= (trait.cells === undefined ? AMENITY_NEAR_CELLS : trait.cells), 'amenity-close', 'amenity-away');
  return verdict(amenitySteps(ctx, home, trait.type) <= trait.steps, 'amenity-near', farReason(amenitySteps(ctx, home, trait.type)));
}
const rollAmenity = (rng, setup) => (WALKING_ENABLED ? { type: rng.pick(setup.amenities), steps: rng.int(...AMENITY_STEPS) } : { type: rng.pick(setup.amenities), cells: AMENITY_NEAR_CELLS });
// Farms within straight-line cells; with effects, Canteens, Planted supports and doubled farms count too
const foodWeight = (ctx, other) => (ctx.food ? ctx.food.get(other.id) || 0 : FARM_FAMILIES.includes(other.family) ? 1 : 0);
export const foodNear = (ctx, home, cells) => ctx.modules.reduce((sum, other) => (other.id !== home.id && foodWeight(ctx, other) > 0 && cellDistance(home, other) <= cells ? sum + foodWeight(ctx, other) : sum), 0);
const outward = (ctx, home) => ctx.analysis.faces.some((face) => face.module === home.id && face.dir < SIDE_DIRS && face.reach >= OUTWARD_REACH_CELLS);
const litHome = (ctx, home) => voxels(home).some(([x, y, level]) => ctx.litKeys.has(`${x},${y},${level}`));
const adjacentHomes = (ctx, home) => ctx.adjacent(home.id).map((id) => ctx.byId.get(id)).filter(isHome);
const sameOrNext = (ctx, home, otherHome) => otherHome !== null && otherHome !== undefined && (otherHome === home.id || ctx.adjacent(home.id).includes(otherHome));
const nextHome = (ctx, home, otherHome) => otherHome !== null && otherHome !== undefined && otherHome !== home.id && ctx.adjacent(home.id).includes(otherHome);
const friendReason = (ctx, home, otherHome) => (nextHome(ctx, home, otherHome) ? 'next-to-friend' : otherHome === home.id ? 'friend-same-home' : 'friend-away');
const verdict = (met, yes, no) => ({ met: !!met, reason: met ? yes : no });
// People living in the homes next door, roommates there each counted
const neighboursOf = (ctx, home) => adjacentHomes(ctx, home).reduce((sum, other) => sum + ctx.occupants(other.id).length, 0);

// Base water demand of a home, from the same tables the solver reads
function waterBase(home) {
  return (DEMAND_PER_CELL[home.family] || 0) * instanceCells(home).length + (DEMAND_PER_MODULE[home.family] || 0);
}

function floodlit(ctx, home) {
  return ctx.lights.sources.some((source) => source.kind === 'floodlight' && source.lit && (source.glare ?? source.radius) > 0 && voxels(home).some(([x, y, level]) => {
    const centre = [(x + 0.5) * CELL_MM, (y + 0.5) * CELL_MM, (level + 0.5) * STORY_MM];
    if (Math.hypot(centre[0] - source.point[0], centre[1] - source.point[1], centre[2] - source.point[2]) > (source.glare ?? source.radius) * CELL_MM) return false;
    return !ctx.glareSight || clearSight(ctx, source.point, centre, [home.id, source.module]);
  }));
}

const SIGHT_STEP_SHARE = 0.2; // line of sight sampled every fifth of a cell

// True when no other module's cells lie on the straight line between two points, mm
function clearSight(ctx, from, to, skip) {
  if (!ctx.solid) {
    ctx.solid = new Map();
    for (const instance of ctx.modules) for (const [x, y, level] of voxels(instance)) ctx.solid.set(`${x},${y},${level}`, instance.id);
  }
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const steps = Math.max(1, Math.ceil(length / (Math.min(CELL_MM, STORY_MM) * SIGHT_STEP_SHARE)));
  const keyAt = (share) => [0, 1, 2].map((axis) => Math.floor((from[axis] + (to[axis] - from[axis]) * share) / (axis === 2 ? STORY_MM : CELL_MM))).join(',');
  // The light's own spot never blocks it
  const own = keyAt(0);
  for (let step = 1; step < steps; step++) {
    const key = keyAt(step / steps);
    const id = ctx.solid.get(key);
    if (key !== own && id !== undefined && !skip.includes(id)) return false;
  }
  return true;
}

// No start home here (the Arcology): judge by the kind of home they had in their puzzle
const byKind = (resident) => (resident.start === null || resident.start === undefined) && typeof resident.homeFamily === 'string';

// Trait table: roll(rng, setup) gives parameters, test(ctx, home, resident, trait) gives met and a reason code
export const WANTS = {
  high: { roll: (rng) => ({ floor: rng.int(...HIGH_FLOOR) }), test: (ctx, home, resident, trait) => verdict(floorRule(home, (floor) => floor >= trait.floor, false, ctx.floorMode), 'high-enough', 'too-low') },
  low: { roll: (rng) => ({ floor: rng.int(...LOW_FLOOR) }), test: (ctx, home, resident, trait) => verdict(lowEnough(home, trait.floor, ctx.floorMode), 'low-enough', 'too-high') },
  outward: { test: (ctx, home) => verdict(outward(ctx, home), 'has-outward-wall', 'no-outward-wall') },
  calm: { roll: (rng) => ({ cells: rng.int(...INDUSTRY_CELLS) }), test: (ctx, home, resident, trait) => verdict(!industryWithin(ctx, home, INDUSTRY_FAMILIES, trait.cells), 'no-industry-near', 'industry-near') },
  amenity: { needs: 'amenities', roll: rollAmenity, test: (ctx, home, resident, trait) => amenityNear(ctx, home, trait, (steps) => (steps === Infinity ? 'amenity-unreachable' : 'amenity-far')) },
  farm: { roll: () => ({ cells: AMENITY_NEAR_CELLS }), test: (ctx, home, resident, trait) => verdict(foodNear(ctx, home, trait.cells === undefined ? AMENITY_NEAR_CELLS : trait.cells) >= FARM_WANT_FOOD - 1e-9, 'farm-close', 'farm-away') },
  stepfree: { test: (ctx, home) => verdict(walkOf(ctx, home).stepFree, 'step-free', walkOf(ctx, home).reached ? 'stairs-only' : 'unreachable') },
  alone: { test: (ctx, home) => verdict(ctx.occupants(home.id).length === 1, 'alone', 'shares-home') },
  roommate: { test: (ctx, home) => verdict(ctx.occupants(home.id).length >= 2, 'has-roommate', 'lives-alone') },
  neighbour: { test: (ctx, home) => verdict(adjacentHomes(ctx, home).some((other) => ctx.occupants(other.id).length > 0), 'has-neighbour', 'no-neighbour') },
  community: { test: (ctx, home, resident, trait) => verdict((trait.homes ? adjacentHomes(ctx, home).filter((other) => ctx.occupants(other.id).length > 0).length : neighboursOf(ctx, home)) >= COMMUNITY_NEIGHBOURS, 'in-community', trait.homes ? 'too-few-homes' : 'too-few-neighbours') },
  nextto: { needs: 'others', roll: (rng, setup) => ({ resident: rng.pick(setup.others) }), test: (ctx, home, resident, trait) => ({ met: nextHome(ctx, home, ctx.homeOf(trait.resident)), reason: friendReason(ctx, home, ctx.homeOf(trait.resident)) }) },
  water: { test: (ctx, home) => verdict(ctx.waterIn(home) >= (needDemand(ctx, home, 'water') ?? waterBase(home)) + EXTRA_SUPPLY, 'extra-water', 'no-extra-water') },
  power: { test: (ctx, home) => verdict(ctx.powerIn(home) >= (needDemand(ctx, home, 'power') ?? ctx.powerBase(home)) + EXTRA_SUPPLY, 'extra-power', 'no-extra-power') },
  lit: { test: (ctx, home) => verdict(litHome(ctx, home), 'lit-outside', 'dark-outside') },
  stay: { needs: 'start', test: (ctx, home, resident) => (byKind(resident) ? verdict(home.family === resident.homeFamily, 'same-kind', 'other-kind') : verdict(home.id === resident.start, 'stayed', 'moved')) },
  move: { needs: 'start', test: (ctx, home, resident) => (byKind(resident) ? verdict(home.family !== resident.homeFamily, 'other-kind', 'same-kind') : verdict(home.id !== resident.start, 'moved', 'stayed')) },
};

// Hates: met means triggered
export const HATES = {
  industry: { roll: (rng) => ({ cells: rng.int(...INDUSTRY_CELLS) }), test: (ctx, home, resident, trait) => verdict(industryWithin(ctx, home, [...new Set([...INDUSTRY_FAMILIES, ...EMITTER_FAMILIES])], trait.cells), 'industry-or-smoke-near', 'clear-air') },
  noise: { test: (ctx, home) => verdict(ctx.adjacent(home.id).some((id) => !(ctx.hushed && ctx.hushed.has(id)) && isNoisy(ctx.byId.get(id))), 'noisy-room-adjacent', 'quiet') },
  disposal: { roll: (rng) => ({ cells: rng.int(...DISPOSAL_CELLS) }), test: (ctx, home, resident, trait) => verdict(within(ctx, home, ['disposal'], trait.cells), 'disposal-near', 'no-disposal-near') },
  heights: { roll: (rng) => ({ floor: rng.int(...HEIGHTS_FLOOR) }), test: (ctx, home, resident, trait) => verdict(floorRule(home, (floor) => floor > trait.floor, true, ctx.floorMode), 'too-high', 'low-enough') },
  ground: { test: (ctx, home) => verdict(floorRule(home, (floor) => floor === FIRST_FLOOR, true, ctx.floorMode), 'ground-floor', 'off-the-ground') },
  stairs: { test: (ctx, home) => verdict(!walkOf(ctx, home).stepFree, 'stairs-only', 'step-free') },
  walk: { roll: (rng) => ({ steps: rng.int(...LONG_WALK_STEPS) }), test: (ctx, home, resident, trait) => verdict(walkOf(ctx, home).plinthSteps > trait.steps, 'long-walk', 'short-walk') },
  dark: { test: (ctx, home) => verdict(!litHome(ctx, home), 'dark-outside', 'lit-outside') },
  glare: { test: (ctx, home) => verdict(floodlit(ctx, home), 'floodlit', 'no-floodlight') },
  // Cable clutter: wires running near the home (older Dailies: any wire on the home)
  cables: { test: (ctx, home) => (ctx.cableClutter ? verdict(cablesNear(ctx, home) >= CABLE_CLUTTER_MIN, 'cable-clutter', 'few-cables') : verdict(ctx.wired.has(home.id), 'cables-on-home', 'no-cables')) },
  crowding: { roll: (rng) => ({ homes: rng.int(...CROWDING_HOMES) }), test: (ctx, home, resident, trait) => verdict(adjacentHomes(ctx, home).length > trait.homes, 'crowded', 'room-to-breathe') },
  view: { test: (ctx, home) => verdict(!outward(ctx, home), 'no-view', 'has-view') },
  amenity: { needs: 'amenities', roll: rollAmenity, test: (ctx, home, resident, trait) => amenityNear(ctx, home, trait, () => 'amenity-far') },
  feud: { needs: 'others', roll: (rng, setup) => ({ resident: rng.pick(setup.others) }), test: (ctx, home, resident, trait) => verdict(sameOrNext(ctx, home, ctx.homeOf(trait.resident)), 'rival-near', 'rival-away') },
};

// Dreams about the building, the mass that holds the home
export const DREAMS = {
  tall: { roll: (rng) => ({ floors: rng.int(...TALL_FLOORS) }), test: (ctx, home, resident, trait) => verdict(ctx.mass(home.id).floors >= trait.floors, 'tall-enough', 'too-short') },
  bridge: { test: (ctx, home) => verdict(ctx.mass(home.id).bridged, 'bridged', 'no-bridge') },
  garden: { test: (ctx, home) => verdict(ctx.mass(home.id).members.some((other) => ctx.gardens.includes(other.family) && other.z > 0), 'roof-garden', 'no-roof-garden') },
  market: { test: (ctx, home) => verdict(ctx.mass(home.id).members.some((other) => other.family === 'market'), 'has-market', 'no-market') },
};

// Exotic dream helpers: straight-line cells, as the amenity want
const familyNear = (ctx, home, families, cells) => ctx.modules.filter((other) => other.id !== home.id && families.includes(other.family) && cellDistance(home, other) <= cells);
const amenityFamiliesNear = (ctx, home, cells) => new Set(ctx.modules.filter((other) => other.id !== home.id && FAMILIES[other.family].amenity && cellDistance(home, other) <= cells).map((other) => other.family));
const homeOfResident = (ctx, id) => (ctx.homeOf(id) === null ? null : ctx.byId.get(ctx.homeOf(id)) || null);
// Other housed residents whose home is within cells, sharing a home included
const residentsNear = (ctx, home, resident, cells) => ctx.residents.filter((other) => other !== resident.id && homeOfResident(ctx, other) && cellDistance(home, homeOfResident(ctx, other)) <= cells).length;
const fullPower = (ctx, instance) => (ctx.powerReport(instance) || {}).status === 'full';
// Powered: fully supplied itself, or touching a power source, relay or fully supplied module
const powered = (ctx, instance) => fullPower(ctx, instance) || ctx.adjacent(instance.id).map((id) => ctx.byId.get(id)).some((other) => other && ((powerRole(other) || {}).kind === 'source' || !!POWER_RELAYS[other.family] || fullPower(ctx, other)));
const penthouse = (ctx, home) => {
  const entry = ctx.analysis.modules[home.id];
  return !!entry && home.z > 0 && entry.above.length === 0 && entry.below.length > 0;
};
// No other resident's home covers this floor
const aloneOnFloor = (ctx, resident, floor) => ctx.residents.every((other) => {
  const there = other === resident.id ? null : homeOfResident(ctx, other);
  return !there || !coversFloor(there, floor);
});
const outwardFor = (ctx, home, cells) => ctx.analysis.faces.some((face) => face.module === home.id && face.dir < SIDE_DIRS && face.reach >= cells);
const dreamVerdict = (met) => verdict(met, 'dream-come-true', 'dream-not-yet');
const rule = (id) => EXOTIC_DREAM_RULES[id];

// Named Exotic dreams: never rolled, set by the Daily generator; they read only what the game shows
export const EXOTIC_DREAMS = {
  mentorlibrary: (ctx, home, resident) => familyNear(ctx, home, ['library'], rule('mentorlibrary').library).some((library) => powered(ctx, library)) && residentsNear(ctx, home, resident, rule('mentorlibrary').residentCells) >= rule('mentorlibrary').residents,
  mentorschool: (ctx, home) => familyNear(ctx, home, ['school'], rule('mentorschool').school).length > 0 && familyNear(ctx, home, ['lookout'], rule('mentorschool').lookout).length > 0,
  collectorrarities: (ctx, home) => new Set(ctx.modules.filter((other) => other.id !== home.id && ctx.specialRarity.has(other.id) && cellDistance(home, other) <= rule('collectorrarities').cells).map((other) => ctx.specialRarity.get(other.id))).size >= rule('collectorrarities').rarities,
  collectorfamilies: (ctx, home) => amenityFamiliesNear(ctx, home, rule('collectorfamilies').cells).size >= rule('collectorfamilies').families,
  hermittower: (ctx, home, resident) => floorRule(home, (floor) => floor >= rule('hermittower').floor && aloneOnFloor(ctx, resident, floor), false, ctx.floorMode) && familyNear(ctx, home, ['shrine'], rule('hermittower').shrine).length > 0,
  hermitretreat: (ctx, home, resident) => penthouse(ctx, home) && foodNear(ctx, home, rule('hermitretreat').farm) >= FARM_WANT_FOOD - 1e-9 && residentsNear(ctx, home, resident, rule('hermitretreat').alone) === 0,
  alchemistsprings: (ctx, home) => new Set(familyNear(ctx, home, DREAM_WATER_FAMILIES, rule('alchemistsprings').cells).map((other) => other.family)).size >= rule('alchemistsprings').sources && foodNear(ctx, home, rule('alchemistsprings').cells) >= FARM_WANT_FOOD - 1e-9,
  alchemistbaths: (ctx, home) => familyNear(ctx, home, ['bathhouse'], rule('alchemistbaths').bathhouse).length > 0 && familyNear(ctx, home, ['well'], rule('alchemistbaths').well).length > 0,
  mayorhomes: (ctx, home) => ctx.modules.filter((other) => isHome(other) && (other.id === home.id || cellDistance(home, other) <= rule('mayorhomes').cells) && fullPower(ctx, other)).length >= rule('mayorhomes').homes,
  mayornightlife: (ctx, home) => familyNear(ctx, home, rule('mayornightlife').families, rule('mayornightlife').cells).some((place) => powered(ctx, place)),
  ratundercroft: (ctx, home) => {
    const entry = ctx.analysis.modules[home.id];
    const shacksBy = !!entry && [...entry.side, ...entry.above].some((id) => (ctx.byId.get(id) || {}).family === 'shacks');
    return coversFloor(home, FIRST_FLOOR, ctx.floorMode) && shacksBy && !ctx.modules.some((other) => other.id !== home.id && FAMILIES[other.family].amenity && cellDistance(home, other) <= rule('ratundercroft').amenity);
  },
  ratshanties: (ctx, home) => ctx.modules.filter((other) => other.family === 'shacks' && (other.id === home.id || cellDistance(home, other) <= rule('ratshanties').cells)).length >= rule('ratshanties').shacks,
  cartovista: (ctx, home) => familyNear(ctx, home, ['lookout'], rule('cartovista').lookout).length > 0 && outwardFor(ctx, home, rule('cartovista').reach),
  cartosummit: (ctx, home) => penthouse(ctx, home) && floorRule(home, (floor) => floor >= rule('cartosummit').floor, false, ctx.floorMode),
};
for (const [id, test] of Object.entries(EXOTIC_DREAMS)) DREAMS[id] = { exotic: true, test: (ctx, home, resident) => dreamVerdict(test(ctx, home, resident)) };

// Families an Exotic dream names, each list any one of which will do, for the puzzle tray
export const EXOTIC_DREAM_FAMILIES = {
  mentorlibrary: [['library']],
  mentorschool: [['school'], ['lookout']],
  hermittower: [['shrine']],
  hermitretreat: [FARM_FAMILIES],
  alchemistsprings: [FARM_FAMILIES],
  alchemistbaths: [['bathhouse'], ['well']],
  mayornightlife: [['arcade', 'foodstall']],
  ratundercroft: [['shacks']],
  ratshanties: [['shacks']],
  cartovista: [['lookout']],
};

const TABLES = { want: WANTS, hate: HATES, dream: DREAMS };

// Traits that need walking; they never roll and drop from old records while walking is off
export const WALKING_TRAITS = ['want:stepfree', 'hate:stairs', 'hate:walk'];
const walkingOff = (kind, id) => !WALKING_ENABLED && WALKING_TRAITS.includes(`${kind}:${id}`);

// Traits of one kind as this build plays them: walking ones dropped, amenity steps as cells
export function liveTraits(kind, traits) {
  if (WALKING_ENABLED || !traits) return traits;
  return traits.filter((trait) => !walkingOff(kind, trait.id)).map((trait) => {
    if (trait.id !== 'amenity' || trait.steps === undefined) return trait;
    const { steps, ...rest } = trait;
    return { ...rest, cells: AMENITY_NEAR_CELLS };
  });
}

// Pairs that may not both appear on one resident; same marks a shared parameter
export const CONFLICTS = [
  ['want:alone', 'want:roommate'],
  ['want:roommate', 'want:nextto'],
  ['want:alone', 'want:community'],
  ['want:high', 'want:low'],
  ['want:high', 'hate:heights'],
  ['want:low', 'hate:ground'],
  ['want:stepfree', 'hate:stairs'],
  ['want:outward', 'hate:view'],
  ['want:lit', 'hate:dark'],
  ['want:calm', 'hate:industry'],
  ['want:community', 'hate:crowding'],
  ['want:stay', 'want:move'],
  ['want:amenity', 'hate:amenity', 'type'],
  ['want:nextto', 'hate:feud', 'resident'],
  ['want:amenity', 'want:amenity'],
  ['want:nextto', 'want:nextto'],
  ['hate:feud', 'hate:feud'],
  ['hate:amenity', 'hate:amenity'],
];

const tag = (trait) => `${trait.kind}:${trait.id}`;

// True when two traits may not sit on one resident: a listed conflict or a pair no layout can meet
export function conflicting(first, second) {
  if (tag(first) === tag(second) || impossiblePair(first, second)) return true;
  return CONFLICTS.some(([one, two, same]) => {
    const pair = (tag(first) === one && tag(second) === two) || (tag(first) === two && tag(second) === one);
    return pair && (!same || first[same] === second[same]);
  });
}

// Roll weights when a setup names none
const DEFAULT_WEIGHTS = { want: { farm: FARM_WANT_WEIGHT } };

// Trait ids open to a resident with this setup
function openIds(kind, setup) {
  return Object.entries(TABLES[kind]).filter(([id, rule]) => !rule.exotic && !walkingOff(kind, id) && (!rule.needs || (rule.needs === 'start' ? setup.start !== null && setup.start !== undefined : (setup[rule.needs] || []).length > 0))).map(([id]) => id);
}

// One trait of a kind that fits the chosen ones, or null
function rollTrait(rng, kind, setup, chosen) {
  const ids = openIds(kind, setup);
  const weights = { ...(DEFAULT_WEIGHTS[kind] || {}), ...((setup.weights && setup.weights[kind]) || {}) };
  for (let attempt = 0; attempt < RESIDENT_ROLL_TRIES && ids.length > 0; attempt++) {
    const id = rng.weighted(ids.map((entry) => [entry, weights[entry] === undefined ? 1 : weights[entry]]));
    const rule = TABLES[kind][id];
    const trait = { kind, id, ...(rule.roll ? rule.roll(rng, setup) : {}) };
    if (!chosen.some((other) => conflicting(other, trait))) return trait;
  }
  return null;
}

// setup: amenities, others, names, start, weights
export function rollResident(seed, id, setup = {}) {
  const rng = makeRng(mixSeed(seed >>> 0, hashString(String(id))));
  const chosen = [];
  const take = (kind, count, source = rng) => {
    const out = [];
    for (let slot = 0; slot < count; slot++) {
      const trait = rollTrait(source, kind, setup, chosen);
      if (!trait) break;
      chosen.push(trait);
      out.push(trait);
    }
    return out;
  };
  const wants = take('want', rng.int(...RESIDENT_WANTS));
  // Puzzles may set the hate range and dream chance (the weekly ramp)
  const hates = take('hate', rng.int(...(setup.hates || RESIDENT_HATES)));
  let dream = rng.chance(setup.dream === undefined ? RESIDENT_DREAM_CHANCE : setup.dream) ? take('dream', 1)[0] || null : null;
  // Rarity adds traits on its own stream, so a Common rolls as before
  const rarity = RARITY_EXTRAS[setup.rarity] ? setup.rarity : null;
  if (rarity && rarity !== DEFAULT_RESIDENT_RARITY) {
    const extra = RARITY_EXTRAS[rarity];
    const rare = makeRng(mixSeed(seed >>> 0, RARITY_TRAIT_SALT + hashString(String(id))));
    wants.push(...take('want', extra.wants, rare));
    hates.push(...take('hate', extra.hates, rare));
    if (extra.dream) dream = { kind: 'dream', id: 'tall', floors: rare.int(...DEMANDING_DREAM_FLOORS) };
  }
  const strip = ({ kind, ...rest }) => rest;
  return {
    ...(rarity && rarity !== DEFAULT_RESIDENT_RARITY ? { rarity } : {}),
    id,
    name: residentName(mixSeed(seed >>> 0, hashString('name:' + id)), setup.names || []),
    looks: mixSeed(seed >>> 0, LOOKS_SALT + hashString(String(id))),
    needs: ['water', 'power'],
    wants: wants.map(strip),
    hates: hates.map(strip),
    dream: dream ? strip(dream) : null,
    start: setup.start === undefined ? null : setup.start,
  };
}

// Hates a resident may have on a day: the week's range, plus the extra hates its rarity brings (Ken)
export const hateRange = (week, rarity) => [week.hates[0], week.hates[1] + ((RARITY_EXTRAS[rarity] || RARITY_EXTRAS[DEFAULT_RESIDENT_RARITY]).hates || 0)];

// Every trait of a resident, tagged by kind
export function traitsOf(resident) {
  return [...resident.wants.map((trait) => ({ kind: 'want', ...trait })), ...resident.hates.map((trait) => ({ kind: 'hate', ...trait })), ...(resident.dream ? [{ kind: 'dream', ...resident.dream }] : [])];
}

// Added demand per home for wants of extra water or power
export function residentExtras(residents, assignments) {
  const extra = { water: {}, power: {} };
  for (const resident of residents) {
    const home = assignments[resident.id];
    if (home === null || home === undefined) continue;
    for (const trait of resident.wants) if (trait.id === 'water' || trait.id === 'power') extra[trait.id][home] = EXTRA_SUPPLY;
  }
  return extra;
}

// Masses: modules joined by contact, bridges (and arches that count as bridges) left out and noted
function massesOf(modules, analysis, byId) {
  const massOf = new Map();
  const masses = [];
  const arches = bridgeArchIds(modules);
  const isBridge = (instance) => BRIDGE_FAMILIES.includes(instance.family) || arches.has(instance.id);
  const near = (id) => {
    const entry = analysis.modules[id];
    return entry ? [...entry.side, ...entry.above, ...entry.below] : [];
  };
  for (const start of modules) {
    if (massOf.has(start.id) || isBridge(start)) continue;
    const members = [];
    const queue = [start.id];
    massOf.set(start.id, masses.length);
    while (queue.length > 0) {
      const id = queue.pop();
      members.push(byId.get(id));
      for (const other of near(id)) {
        if (massOf.has(other) || isBridge(byId.get(other))) continue;
        massOf.set(other, masses.length);
        queue.push(other);
      }
    }
    masses.push({ members, floors: floorsOf(members), bridged: false });
  }
  for (const bridge of modules.filter(isBridge)) {
    const joined = [...new Set(near(bridge.id).filter((id) => massOf.has(id)).map((id) => massOf.get(id)))];
    if (joined.length >= 2) for (const index of joined) masses[index].bridged = true;
  }
  return { massOf, masses };
}

// Shared lookups for one evaluation
function evaluationContext(modules, { services, analysis, walking, lights }, assignments) {
  const byId = new Map(modules.map((instance) => [instance.id, instance]));
  const byHome = new Map();
  for (const [resident, home] of Object.entries(assignments)) {
    if (home === null || home === undefined) continue;
    if (!byHome.has(home)) byHome.set(home, []);
    byHome.get(home).push(resident);
  }
  const { massOf, masses } = massesOf(modules, analysis, byId);
  const wired = new Set();
  for (const wire of (services && services.wires) || []) for (const end of [wire.from, wire.to]) if (end) wired.add(end.module);
  const waterReports = (services && services.water && services.water.consumers) || {};
  const powerReports = (services && services.power && services.power.consumers) || {};
  return {
    supplyFull: (id, need) => ((need === 'water' ? waterReports : powerReports)[id] || {}).status === 'full',
    modules,
    byId,
    analysis,
    walking,
    lights,
    wired,
    // One entry per placed wire; extra strands on the same wire count once
    wires: [...new Map(((services && services.wires) || []).map((wire) => [wire.link ?? wire, wire])).values()],
    litKeys: new Set(((lights && lights.cells) || []).map(([x, y, level]) => `${x},${y},${level}`)),
    adjacent: (id) => {
      const entry = analysis.modules[id];
      return entry ? [...new Set([...entry.side, ...entry.above, ...entry.below])] : [];
    },
    occupants: (home) => byHome.get(home) || [],
    homeOf: (resident) => (assignments[resident] === undefined ? null : assignments[resident]),
    mass: (id) => masses[massOf.get(id)] || { members: [byId.get(id)], floors: floorsOf([byId.get(id)]), bridged: false },
    waterIn: (home) => (waterReports[home.id] || { received: 0 }).received,
    powerIn: (home) => (powerReports[home.id] || { received: 0 }).received,
    powerBase: (home) => (powerRole(home) || { demand: 0 }).demand,
    waterReport: (home) => waterReports[home.id] || null,
    powerReport: (home) => powerReports[home.id] || null,
  };
}

// Need met when the home is fully served
function needOf(ctx, home, need) {
  if (!home) return { id: need, met: false, reason: 'no-home' };
  const report = need === 'water' ? ctx.waterReport(home) : ctx.powerReport(home);
  if (!report) return { id: need, met: false, reason: need === 'water' ? 'no-water' : 'no-power' };
  // Arcology and Infinite: a want's extra never counts against the basic need
  if (ctx.wantExtra) {
    const supply = needSupply(report, ctx.wantExtra[need][home.id] || 0, residentCapacity(home));
    return { id: need, met: supply.met, reason: supply.status, got: supply.got, need: supply.need };
  }
  return { id: need, met: report.status === 'full', reason: report.status === 'full' ? 'full' : report.status === 'partial' ? 'partial' : 'none' };
}

// A need with its resident's wanted extra on top, where needs are shared
function withWanted(ctx, home, resident, judged) {
  if (!ctx.wantExtra || !home || !resident.wants.some((trait) => trait.id === judged.id)) return judged;
  const report = judged.id === 'water' ? ctx.waterReport(home) : ctx.powerReport(home);
  const extra = ctx.wantExtra[judged.id][home.id] || 0;
  if (!report || extra <= 0) return judged;
  const supply = wantedSupply(report, extra, residentCapacity(home));
  return { ...judged, wanted: supply.extra, wantedGot: supply.extraGot, tone: supply.tone };
}

// Basic demand of a home without its residents' wants, or null outside the Arcology and Infinite
function needDemand(ctx, home, need) {
  if (!ctx.wantExtra) return null;
  const report = need === 'water' ? ctx.waterReport(home) : ctx.powerReport(home);
  return report ? Math.max(0, report.demand - (ctx.wantExtra[need][home.id] || 0)) : null;
}

// Category of an amenity family, or null
const categoryOf = (family) => Object.keys(SERVICE_CATEGORIES).find((category) => SERVICE_CATEGORIES[category].includes(family)) || null;

// Arcology: a working amenity of the named one's category, within its own range, counts as the named one
function standIn(ctx, home, judged) {
  if (judged.met || judged.id !== 'amenity' || !ctx.standIns.length) return judged;
  const category = categoryOf(judged.type);
  const near = !!category && ctx.standIns.some((item) => item.category === category && ctx.byId.has(item.id) && item.supply.every((need) => ctx.supplyFull(item.id, need)) && cellDistance(home, ctx.byId.get(item.id)) <= item.range);
  return near ? { ...judged, met: true, reason: 'category-near' } : judged;
}

// A want a perk or amenity stands in for: amenity types they serve, a sun terrace for an outward wall
function servedWant(ctx, home, own, judged) {
  if (judged.met || !own) return judged;
  if (judged.id === 'amenity' && own.serves.some((group) => (PERK_AMENITY_GROUPS[group] || []).includes(judged.type))) return { ...judged, met: true, reason: 'perk-served' };
  if (judged.id === 'farm' && own.serves.includes('food')) return { ...judged, met: true, reason: 'canteen-served' };
  if (judged.id === 'outward' && ctx.sunlit.size > 0 && ctx.adjacent(home.id).some((id) => ctx.sunlit.has(id))) return { ...judged, met: true, reason: 'sun-terrace' };
  return judged;
}

// Triggered hates a Mediator or Shrine lets a resident ignore, first ones first
function ignoreHates(hates, count) {
  let left = count;
  return hates.map((hate) => {
    if (!hate.triggered || left <= 0) return hate;
    left -= 1;
    return { ...hate, met: false, triggered: false, ignored: true };
  });
}

// results: {services, analysis, walking, lights} for the structure; assignments: {residentId: homeId or null}
// effects: perks and amenity functions (Arcology and Infinite), or null for the Daily
// needShare: basic needs leave extra wants out (the Arcology, Infinite and newer Dailies)
export function evaluateResidents(modules, results, residents, assignments, effects = null, { needShare = !!effects, glareSight = true, cableClutter = true, floorRule: floorMode = FLOOR_RULES.covered } = {}) {
  const ctx = evaluationContext(modules, results, assignments);
  ctx.floorMode = floorMode;
  ctx.glareSight = glareSight;
  ctx.cableClutter = cableClutter;
  ctx.sunlit = new Set(effects ? effects.sunlit : []);
  ctx.standIns = (effects && effects.standIns) || [];
  ctx.arcology = !!(effects && effects.arcology);
  ctx.calm = new Set((effects && effects.calm) || []);
  ctx.hushed = new Set((effects && effects.hushed) || []);
  ctx.wantExtra = needShare ? residentExtras(residents, assignments) : null;
  ctx.residents = residents.map((resident) => resident.id);
  ctx.specialRarity = new Map(Object.entries((effects && effects.rarities) || {}).map(([id, rarity]) => [Number(id), rarity]));
  // Roof gardens: with effects (Arcology, Infinite) planters, farm plots and hydroponics count; the Daily keeps gardens only
  ctx.gardens = effects ? ['garden', ...FARM_FAMILIES] : ['garden'];
  ctx.food = effects && effects.farms ? new Map(Object.entries(effects.farms).map(([id, weight]) => [Number(id), weight])) : null;
  return residents.map((resident) => {
    const homeId = ctx.homeOf(resident.id);
    const home = homeId === null ? null : ctx.byId.get(homeId) || null;
    const own = effects && home ? effects.residents[resident.id] || null : null;
    const judge = (kind, trait) => {
      if (!home) return { ...trait, met: false, reason: 'no-home' };
      // A Patron lets nearby residents reach amenities from further away
      const shown = own && own.reach > 0 && kind === 'want' && (trait.id === 'amenity' || trait.id === 'farm') ? { ...trait, cells: (trait.cells === undefined ? AMENITY_NEAR_CELLS : trait.cells) + own.reach } : trait;
      const judged = { ...trait, ...TABLES[kind][trait.id].test(ctx, home, resident, shown) };
      if (kind === 'dream') return judged;
      // Arcology: the named amenity itself, not a stand-in, is their favourite
      if (ctx.arcology && kind === 'want' && judged.id === 'amenity' && judged.met) return { ...judged, favourite: true };
      return standIn(ctx, home, judged);
    };
    const perkWants = own ? own.wants.map((trait) => (trait.judge ? { ...judge('want', { id: trait.id }), perk: trait.perk } : { id: 'perk', perk: trait.perk, met: !!trait.met, reason: trait.met ? 'perk-met' : 'perk-unmet' })) : [];
    // Each effect hate keeps its source pieces, residents and the own traits it turns, for the card
    const perkHates = own ? own.hates.map((trait) => ({ id: 'perk', perk: trait.perk, met: !!trait.triggered, triggered: !!trait.triggered, reason: trait.triggered ? 'perk-triggered' : 'perk-clear', ...(trait.modules ? { modules: trait.modules } : {}), ...(trait.residents ? { residents: trait.residents } : {}), ...(trait.on ? { on: trait.on } : {}) })) : [];
    const result = {
      id: resident.id,
      home: home ? home.id : null,
      needs: resident.needs.map((need) => withWanted(ctx, home, resident, needOf(ctx, home, need))),
      wants: [...resident.wants.map((trait) => servedWant(ctx, home, own, judge('want', trait))), ...perkWants],
      hates: ignoreHates([...resident.hates.map((trait) => {
        const judged = judge('hate', trait);
        return { ...judged, triggered: judged.met };
      }), ...perkHates], own ? own.ignore : 0),
      dream: resident.dream ? judge('dream', resident.dream) : null,
    };
    result.happy = !!home && result.wants.every((trait) => trait.met) && result.hates.every((trait) => !trait.met) && (!result.dream || result.dream.met);
    // Boosts: perks and amenities nearby; a Night Mayor's only reach powered homes
    if (own) {
      const powered = result.needs.some((need) => need.id === 'power' && need.met);
      const mayors = powered ? effects.lit.filter((entry) => entry.key === resident.id) : [];
      const lit = mayors.reduce((sum, entry) => sum + entry.amount, 0);
      const favourites = result.wants.filter((want) => want.favourite).map(() => ({ source: FAVOURITE_SOURCE, value: FAVOURITE_AMENITY_BOOST }));
      result.boost = Math.round((own.boost + lit + favourites.length * FAVOURITE_AMENITY_BOOST) * 100) / 100;
      // Each boost with its source, for the happiness breakdown
      result.boosts = [...(own.boosts || []), ...mayors.map((entry) => ({ source: 'nightmayor', by: entry.by, value: entry.amount })), ...favourites];
    }
    result.points = residentPoints(result);
    return result;
  });
}

// The existing passes a resident evaluation reads, services with the residents' extra demand
// wiring: manual connections and cuts; base: a serviceBase reused while the structure is the same
export function structureResults(modules, seedText, extra = {}, { wiring = null, base = null, auto = true, decor = true, oldPower = false, oneFeed = false } = {}) {
  const services = planServices(modules, seedText, { extra, wiring, base, auto, decor, oldPower, oneFeed });
  if (base && !base.analysis) base.analysis = analyze(modules);
  if (base && !base.walking) base.walking = walkingNetwork(modules);
  return { services, analysis: base ? base.analysis : analyze(modules), walking: base ? base.walking : walkingNetwork(modules), lights: lightPlan(modules, services) };
}
