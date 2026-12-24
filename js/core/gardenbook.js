import { CELL_MM } from '../config.js';
import { cropById, growsIn } from './crops.js';
import { isPlot, plotBeds, recipeTypeOf, slotLayout } from './plots.js';

// Garden mode book and seed tin logic: conditions, seed filters, bed shapes; pure

// Seeds that grow in a plot type; every seed when no plot is chosen (Run M8)
export const seedsFor = (known, type) => (type ? known.filter((id) => growsIn(id, type)) : [...known]);
export const CONDITIONS = [
  { id: 'open', kind: 'light' },
  { id: 'partial', kind: 'light' },
  { id: 'shade', kind: 'light' },
  { id: 'ground', kind: 'height' },
  { id: 'low', kind: 'height' },
  { id: 'high', kind: 'height' },
  { id: 'planter', kind: 'plot' },
  { id: 'farmplot', kind: 'plot' },
  { id: 'hydro', kind: 'plot' },
]; // every growth condition, in book order
export const CONDITION_IDS = CONDITIONS.map((entry) => entry.id);
export const ANY_SEED = ''; // a seed filter left open
export const HAS_CONDITION = ':has'; // condition filter: any condition
export const NO_CONDITION = ':none'; // condition filter: no condition
const TIER_FLOOR = 1; // starters file under tier 1

// Known condition ids only, once each, in book order
export const cleanConditions = (raw) => (Array.isArray(raw) ? CONDITION_IDS.filter((id) => raw.includes(id)) : []);

// Conditions a crop's cross asks for; a wet crop needs a hydroponic
export function cropConditions(id) {
  const crop = cropById(id);
  if (!crop) return [];
  const recipe = crop.recipe || {};
  const wanted = [recipe.light, recipe.height, recipe.plot, crop.wet ? 'hydro' : null].filter(Boolean);
  return CONDITION_IDS.filter((condition) => wanted.includes(condition));
}

// Tier a seed files under
export const seedTier = (id) => Math.max(TIER_FLOOR, (cropById(id) || {}).tier || 0);

// Seeds that pass every filter; choice {tier, condition, search}, nameOf(id) gives the shown name
export function filterSeeds(ids, choice, nameOf) {
  const text = (choice.search || '').trim().toLowerCase();
  return ids.filter((id) => {
    const conditions = cropConditions(id);
    const condition = choice.condition || ANY_SEED;
    const conditionOk = condition === ANY_SEED || (condition === HAS_CONDITION ? conditions.length > 0 : condition === NO_CONDITION ? conditions.length === 0 : conditions.includes(condition));
    return (!choice.tier || seedTier(id) === choice.tier) && conditionOk && (!text || nameOf(id).toLowerCase().includes(text));
  });
}

// Conditions active on a plot from its breeding facts: light, height, plot kind
export const plotConditions = (fact) => CONDITION_IDS.filter((id) => id === fact.light || id === fact.height || id === recipeTypeOf(fact.type));

// Known conditions plus any active now; the same list when nothing is new
export function withActive(known, facts) {
  const next = cleanConditions([...known, ...facts.flatMap(plotConditions)]);
  return next.length === known.length ? known : next;
}

// The plots drawn with one: its joined bed, else itself alone
export function bedWith(modules, plot) {
  const bed = plotBeds(modules).find((entry) => entry.some((instance) => instance.id === plot.id));
  return bed || [plot];
}

// A bed as seen from above: cells and slots in page units, x right and y down, scaled to fit width by height
// slotsOf(instance) gives world slots; returns {cells: [{x, y}], slots: [{module, pid, index, x, y}], cell, pitch}
export function bedShape(bed, width, height, slotsOf = slotLayout) {
  const slots = bed.filter(isPlot).flatMap((instance) => slotsOf(instance).map((slot) => ({ ...slot, module: instance.id, pid: instance.pid })));
  if (slots.length === 0) return { cells: [], slots: [], cell: 0, pitch: 0 };
  const owners = new Map(slots.map((slot) => [slot.cell.join(','), slot.module]));
  const cellKeys = [...owners.keys()].map((key) => key.split(',').map(Number));
  const minX = Math.min(...cellKeys.map(([x]) => x));
  const maxX = Math.max(...cellKeys.map(([x]) => x));
  const minY = Math.min(...cellKeys.map(([, y]) => y));
  const maxY = Math.max(...cellKeys.map(([, y]) => y));
  const across = maxX - minX + 1;
  const down = maxY - minY + 1;
  const cell = Math.min(width / across, height / down);
  const left = (width - across * cell) / 2;
  const top = (height - down * cell) / 2;
  // World mm to page: a cell's world span maps to one page cell, north is up
  const page = (worldX, worldY) => ({ x: left + (worldX / CELL_MM - minX) * cell, y: top + (maxY + 1 - worldY / CELL_MM) * cell });
  return {
    cells: cellKeys.map(([x, y]) => ({ module: owners.get(`${x},${y}`), x: left + (x - minX) * cell, y: top + (maxY - y) * cell })),
    slots: slots.map((slot) => ({ module: slot.module, pid: slot.pid, index: slot.index, ...page(slot.x, slot.y) })),
    cell,
    pitch: (slots[0].pitch / CELL_MM) * cell,
  };
}

