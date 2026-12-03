import { WATER_SOURCES, WIRE_BUDGET_CELLS, HOME_DEMAND_FLOOR } from '../config.js';

// Module effects from perks, amenities and specials, set on scoring copies only (never stored)
const NO_FX = Object.freeze({ head: 0, budget: 0, bends: Object.freeze({ power: 0, water: 0 }), nolimit: false, lines: 0, lift: false, supply: 0, power: 0, rain: 0, heads: Object.freeze({}), baseBudget: null });

export const fxOf = (instance) => (instance && instance.fx) || NO_FX;

// Head of a running pump: the world's base for its family, plus perks and specials
export function pumpHead(instance, pump) {
  const fx = fxOf(instance);
  const base = fx.heads[instance.family] !== undefined ? fx.heads[instance.family] : WATER_SOURCES[pump][1];
  return base + fx.head;
}

// Drawn wire budget from a source or relay, cells
export function wireBudget(instance) {
  const fx = fxOf(instance);
  return (fx.baseBudget === null ? WIRE_BUDGET_CELLS : fx.baseBudget) + fx.budget;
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
    instance.fx = { ...NO_FX, ...own, bends: { ...NO_FX.bends, ...(own.bends || {}) }, heads: effects.rules.heads, baseBudget: effects.rules.budget };
  }
  return modules;
}
