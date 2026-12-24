import { CROP_ROWS, CROP_STARTERS, CROP_STAGES, CROP_CHANCE, PLOT_TYPES } from '../config.js';

// The crop tree and growth from planted-at times; pure, shared with the Worker
const MINUTE_MS = 60000;

export const CROP_GROWS = ['soil', 'water', 'both']; // where a crop grows: soil only, water only, or either (Run M8)
export const CROPS = Object.fromEntries(CROP_ROWS.map(([id, tier, minutes, form, leaf, accent, height, recipe, grows = 'soil']) => [id, { id, tier, growMs: minutes * MINUTE_MS, form, leaf, accent, height, recipe, grows, wet: grows === 'water' }]));
export const CROP_IDS = Object.keys(CROPS);
export const cropById = (id) => CROPS[id] || null;
export const isStarter = (id) => CROP_STARTERS.includes(id);
// True when a crop grows in this plot type: water in a hydroponic, soil anywhere else
export function growsIn(id, type) {
  const crop = cropById(id);
  if (!crop) return false;
  return (PLOT_TYPES[type] || {}).wet ? crop.grows !== 'soil' : crop.grows !== 'water';
}
// Chance a try at this crop succeeds; most are certain
export const chanceOf = (id) => CROP_CHANCE[(cropById(id) || {}).tier] ?? 1;

// Time a plant has grown: from planted at to now (or the plot's pause), less its banked pause
export function grownMs(slot, now, pausedAt = null) {
  if (!slot || !Number.isFinite(slot.t)) return 0;
  const until = pausedAt !== null && pausedAt !== undefined ? Math.min(now, pausedAt) : now;
  return Math.max(0, until - slot.t - (slot.d || 0));
}

// Share of its grow time a plant has had, 0 to 1
export function growthOf(slot, now, pausedAt = null) {
  const crop = slot ? cropById(slot.c) : null;
  return crop ? Math.min(1, grownMs(slot, now, pausedAt) / crop.growMs) : 0;
}

// Stage name from a growth share: seedling, middle, grown
export const stageOf = (share) => (share >= CROP_STAGES[1] ? 'grown' : share >= CROP_STAGES[0] ? 'middle' : 'seedling');

// Time left until grown, ms
export function timeLeft(slot, now, pausedAt = null) {
  const crop = slot ? cropById(slot.c) : null;
  return crop ? Math.max(0, crop.growMs - grownMs(slot, now, pausedAt)) : 0;
}

// Server-time moment a plant is grown, never earlier than planted at plus its grow time
export function grownAt(slot) {
  const crop = slot ? cropById(slot.c) : null;
  return crop && Number.isFinite(slot.t) ? slot.t + (slot.d || 0) + crop.growMs : Infinity;
}

// Crops a player may plant: the starters and every discovery
export const knownCrops = (found) => [...CROP_STARTERS, ...found.filter((id) => cropById(id) && !isStarter(id))];
