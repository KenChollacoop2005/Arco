import { NOISY_FAMILIES, WATER_SOURCES, WIRE_BUDGET_CELLS, WIRE_BENDS, PIPE_BENDS, GRAVITY_HEAD, ARCOLOGY_SOURCE_LINES, HOME_DEMAND_FLOOR, ARCOLOGY_BASIC, ARCOLOGY_SCRAPPY_SUPPLY, ARCOLOGY_MID_SUPPLY, ARCOLOGY_HIGH_SUPPLY, PLOT_TYPES, ARCOLOGY_CORE_SUPPLY, MODULE_TEST_SUPPLY,
  ARCOLOGY_HEIGHT_PER_FLOOR, ARCOLOGY_HEIGHT_MAX, ARCOLOGY_MAIN_LIFT, ARCOLOGY_HEIGHT_ROUND, MODULE_UTILITY_STEP, POWER_RELAYS } from '../config.js';
import { basicPlotOf } from './plots.js';

// Module effects from perks, amenities and specials, set on scoring copies only (never stored)
const NO_FX = Object.freeze({ head: 0, budget: 0, bends: Object.freeze({ power: 0, water: 0 }), nolimit: false, lines: 0, lift: false, supply: 0, power: 0, rain: 0, boost: 0, lamp: 0, light: 0, glare: 0, warm: false, sunlamp: false, floors: 0, clean: 0, spring: 0, washed: false, heads: Object.freeze({}), baseBudget: null, arc: null });

export const fxOf = (instance) => (instance && instance.fx) || NO_FX;

// Units raised by a rarity boost share, to the nearest step (owned utilities in the Arcology)
export const boostedUnits = (units, boost) => (boost > 0 && units > 0 ? Math.round((units * (1 + boost)) / MODULE_UTILITY_STEP) * MODULE_UTILITY_STEP : units);

// Head of a running pump: the world's base for its family, plus perks and specials
export function pumpHead(instance, pump) {
  const fx = fxOf(instance);
  const base = fx.heads[instance.family] !== undefined ? fx.heads[instance.family] : WATER_SOURCES[pump][1];
  return boostedUnits(base, fx.boost) + fx.head;
}

// Drawn wire budget from a source or relay, cells
export function wireBudget(instance) {
  const fx = fxOf(instance);
  const tier = sourceLines(instance);
  const base = tier ? tier.wire : fx.baseBudget === null ? WIRE_BUDGET_CELLS : fx.baseBudget;
  // A relay's rarity boost is its reach
  return (instance && POWER_RELAYS[instance.family] ? Math.round(base * (1 + fx.boost)) : base) + fx.budget;
}

// Demand after cuts and additions; a home never needs less than the floor
export function demandWith(base, extra) {
  const total = base + extra;
  if (extra >= 0 || base <= 0) return total;
  return Math.max(Math.min(base, HOME_DEMAND_FLOOR), total);
}

// Sets each module's effects from computed effects; clears stale ones
export function attachFx(modules, effects) {
  for (const instance of modules) {
    delete instance.fx;
    if (!effects) continue;
    const own = effects.fx[instance.id] || {};
    instance.fx = { ...NO_FX, ...own, bends: { ...NO_FX.bends, ...(own.bends || {}) }, heads: effects.rules.heads, baseBudget: effects.rules.budget, arc: effects.rules.arc || null };
  }
  return modules;
}

// Arcology supply rules on a module, or null in the Daily and Infinite
export const arcOf = (instance) => fxOf(instance).arc;

const BASIC_TANK = ARCOLOGY_BASIC.find((entry) => entry.id === 'water'); // the Arcology's paid water source

// The Arcology's basic tank, by its fixed family, size and seed
export const isBasicTank = (instance) => !!instance && ['family', 'fp', 'h', 'seed'].every((field) => instance[field] === BASIC_TANK[field]);

const SCRAPPY = ARCOLOGY_BASIC.filter((entry) => entry.scrappy); // makeshift tier 1 sources
const SOURCE_IDS = ['power', 'water', 'scrapsolar', 'scrapwater', 'solararray', 'cistern', 'scraplamp']; // basic pieces with their own body and fixed ports
const HIGH_IDS = ['power', 'water']; // late basic sources: generator room and water main
const SOURCES = ARCOLOGY_BASIC.filter((entry) => SOURCE_IDS.includes(entry.id));
// Basic source id of a piece by its fixed family, size and seed, or null
export const basicSourceId = (instance) => (instance && SOURCES.find((entry) => ['family', 'fp', 'h', 'seed'].every((field) => instance[field] === entry[field]))?.id) || null;
const BASIC_PUMP = ARCOLOGY_BASIC.find((entry) => entry.id === 'pump'); // the Arcology's basic pump
// The Arcology's basic pump, by its fixed family, size and seed
export const isBasicPump = (instance) => !!instance && ['family', 'fp', 'h', 'seed'].every((field) => instance[field] === BASIC_PUMP[field]);
// The Scrappy lamp, a basic light with its own body
export const isScrapLamp = (instance) => basicSourceId(instance) === 'scraplamp';
// Noisy for hates about noise: the noisy rooms and the Scrappy lamp's generator
export const isNoisy = (instance) => !!instance && (NOISY_FAMILIES.includes(instance.family) || isScrapLamp(instance));
const BASIC_RELAY = ARCOLOGY_BASIC.find((entry) => entry.id === 'relay'); // the Arcology's basic relay
// The Arcology's basic relay, by its fixed family, size and seed
export const isBasicRelay = (instance) => !!instance && ['family', 'fp', 'h', 'seed'].every((field) => instance[field] === BASIC_RELAY[field]);
// A scrappy basic source, by its fixed family, size and seed
export const isScrappy = (instance) => !!instance && SCRAPPY.some((entry) => ['family', 'fp', 'h', 'seed'].every((field) => instance[field] === entry[field]));
// A mid tier basic source (solar array, rain cistern)
export const isMidSource = (instance) => !!instance && !!(ARCOLOGY_BASIC.find((entry) => entry.id === basicSourceId(instance)) || {}).mid;

// Line limits of an Arcology basic source by its tier, or null
export const sourceLines = (instance) => (arcOf(instance) ? tierLines(instance) : null);

// Line limits of a basic source's tier, read from the piece alone (Arcology screens only)
export function tierLines(instance) {
  if (isScrappy(instance)) return ARCOLOGY_SOURCE_LINES.scrappy;
  if (isMidSource(instance)) return ARCOLOGY_SOURCE_LINES.mid;
  return HIGH_IDS.includes(basicSourceId(instance)) ? ARCOLOGY_SOURCE_LINES.high : null;
}

// Head of a gravity source's water: its tier's in the Arcology, else the world's
export const gravityHead = (instance) => (sourceLines(instance) || { head: GRAVITY_HEAD }).head;

// Floors the water main's built-in pump lifts its water (Arcology only)
export const builtInLift = (instance) => (arcOf(instance) && isBasicTank(instance) && !fxOf(instance).lift ? ARCOLOGY_MAIN_LIFT : 0);

// Extra bends a source's tier gives lines that end on it
export function tierBends(instance, type) {
  const tier = sourceLines(instance);
  if (!tier) return 0;
  return type === 'water' ? tier.pipeBends - PIPE_BENDS : type === 'power' ? tier.wireBends - WIRE_BENDS : 0;
}

// Units a source supplies: the Arcology's fixed number when it sets one, else the world's own
// rise: the solar height bonus, which a mid tier solar array keeps
// height: a solar or wind source, which gains a share of its own output per floor above the plinth in the Arcology
export function sourceUnits(instance, table, row, fallback, height = false) {
  const arc = arcOf(instance);
  if (arc && arc.unlimited) return MODULE_TEST_SUPPLY;
  const raised = (units) => (height ? raisedUnits(units, instance) : units);
  if (arc && isScrappy(instance)) return raised(ARCOLOGY_SCRAPPY_SUPPLY);
  if (arc && isMidSource(instance)) return raised(ARCOLOGY_MID_SUPPLY);
  if (arc && HIGH_IDS.includes(basicSourceId(instance))) return ARCOLOGY_HIGH_SUPPLY;
  return arc && arc.supply[table][row] !== undefined ? raised(arc.supply[table][row]) : fallback;
}

// Arcology height share: per floor above the plinth, capped
export const arcologyHeightShare = (instance) => Math.min(ARCOLOGY_HEIGHT_MAX, ARCOLOGY_HEIGHT_PER_FLOOR * Math.max(0, (instance.z || 0) + (fxOf(instance).floors || 0)));

// Power share a washed Self-cleaning solar adds (Run M2)
export const cleanBoost = (instance) => (fxOf(instance).washed ? fxOf(instance).clean || 0 : 0);
// Own output raised by height, rounded down to the step
const raisedUnits = (units, instance) => Math.floor((units * (1 + arcologyHeightShare(instance))) / ARCOLOGY_HEIGHT_ROUND + 1e-9) * ARCOLOGY_HEIGHT_ROUND;

// Units the Arcology Core gives of a need; the module test page may lift the limit
export const coreUnits = (instance, need) => ((arcOf(instance) || {}).unlimited ? MODULE_TEST_SUPPLY : ARCOLOGY_CORE_SUPPLY[need]);

// Demand of a home in the Arcology, by resident slots; null elsewhere or for a non-home
export function slotDemand(instance, need, slots) {
  const arc = arcOf(instance);
  return arc && slots > 0 ? slots * arc.slot[need] : null;
}

// Demand of a basic plot in the Arcology, from its plot type; null elsewhere or for other pieces
export function plotDemand(instance, need) {
  const plot = arcOf(instance) ? basicPlotOf(instance) : null;
  return plot ? PLOT_TYPES[plot.plot][need] : null;
}
