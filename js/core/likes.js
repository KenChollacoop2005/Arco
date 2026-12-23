import { RESIDENT_LIKE_CHANCE, RESIDENT_LIKE_TIERS, RESIDENT_LIKE_CELLS, RESIDENT_LIKE_BOOST, CELL_MM } from '../config.js';
import { CROPS, CROP_IDS } from './crops.js';
import { makeRng, mixSeed } from './rng.js';
import { instanceCells } from './grid.js';

// Resident likes: some owned residents like one crop; a grown plant of it nearby is half a want in the Arcology
const LIKE_SALT = 0x11ce; // keeps the like roll apart from looks and perks
const LIKABLE = CROP_IDS.filter((id) => CROPS[id].tier >= RESIDENT_LIKE_TIERS[0] && CROPS[id].tier <= RESIDENT_LIKE_TIERS[1]);

// A resident's like from their looks seed: a crop id, or '' for none (stored, so rolled once)
export function rollLike(seed) {
  const rng = makeRng(mixSeed(seed >>> 0, LIKE_SALT));
  if (rng.next() >= RESIDENT_LIKE_CHANCE) return '';
  return LIKABLE[Math.floor(rng.next() * LIKABLE.length)];
}

// A stored like as a crop id, or null
export const likeOf = (stored) => (typeof stored === 'string' && CROPS[stored] ? stored : null);

// True when a grown plant of the crop stands within reach of a home: plants are {x, y, crop, share}
export function likeMet(home, crop, plants) {
  if (!home || !crop) return false;
  const cells = instanceCells(home).map(([cellX, cellY]) => [(cellX + 0.5) * CELL_MM, (cellY + 0.5) * CELL_MM]);
  return plants.some((plant) => plant.crop === crop && !plant.sprout && plant.share >= 1 && cells.some(([x, y]) => Math.hypot(plant.x - x, plant.y - y) <= RESIDENT_LIKE_CELLS * CELL_MM));
}

// Evaluations with likes: a met like adds RESIDENT_LIKE_BOOST to the boost; likeFor(id) gives a crop or null
export function withLikeBoosts(evaluations, likeFor, modules, plants) {
  const byId = new Map(modules.map((instance) => [instance.id, instance]));
  return evaluations.map((entry) => {
    const crop = likeFor(entry.id);
    if (!crop || entry.home === null) return entry;
    const met = likeMet(byId.get(entry.home), crop, plants);
    return { ...entry, like: { crop, met }, ...(met ? { boost: Math.round(((entry.boost || 0) + RESIDENT_LIKE_BOOST) * 100) / 100, boosts: [...(entry.boosts || []), { source: 'like', by: crop, value: RESIDENT_LIKE_BOOST }] } : {}) };
  });
}
