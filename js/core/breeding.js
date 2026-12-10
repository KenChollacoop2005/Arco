import { CELL_MM, LIGHT_ENCLOSED_SIDES, CROP_PITY_TRIES } from '../config.js';
import { FOOTPRINTS, SIDES, instanceCells, instancePose, poseApply, moduleAt, worldFromModules, worldHeight } from './grid.js';
import { plotTypeOf, slotsAcross, heightOf, recipeTypeOf } from './plots.js';
import { CROPS, CROP_IDS, cropById, grownAt, chanceOf } from './crops.js';
import { hashString, mixSeed } from './rng.js';

// Breeding: plot light, slot neighbours across touching plots, recipe matches and the seeded chance; pure, shared with the Worker
const REACH_SLACK = 1.05; // neighbour reach past half the two slot pitches
const SECTORS = 8; // directions a slot has neighbours in
const UNIT = 2 ** 32; // seeded rolls are 32 bit

// Light on a plot: open with nothing above it, shade when covered and mostly enclosed, else partial
export function lightOf(world, instance) {
  const top = worldHeight(world) + 1;
  const cells = instanceCells(instance);
  const own = new Set(cells.map((cell) => cell.join(',')));
  const covered = cells.some(([cellX, cellY]) => {
    for (let level = instance.z + instance.h; level < top; level++) {
      const other = moduleAt(world, cellX, cellY, level);
      if (other && other.id !== instance.id) return true;
    }
    return false;
  });
  if (!covered) return 'open';
  let edges = 0;
  let filled = 0;
  for (const [cellX, cellY] of cells) {
    for (const [stepX, stepY] of SIDES) {
      if (own.has(`${cellX + stepX},${cellY + stepY}`)) continue;
      edges += 1;
      if (moduleAt(world, cellX + stepX, cellY + stepY, instance.z)) filled += 1;
    }
  }
  return filled * SIDES.length >= LIGHT_ENCLOSED_SIDES * edges ? 'shade' : 'partial';
}

// Slot spots in cell units, in the same frame for every plot, so slots on touching plots meet
function slotUnits(instance) {
  const across = slotsAcross(instance);
  const pose = instancePose(instance);
  const units = [];
  for (const [cellX, cellY] of FOOTPRINTS[instance.fp] || [[0, 0]]) {
    for (let row = 0; row < across; row++) {
      for (let column = 0; column < across; column++) {
        const [x, y] = poseApply(pose, (cellX + (column + 0.5) / across) * CELL_MM, (cellY + (row + 0.5) / across) * CELL_MM, 0);
        units.push({ u: x / CELL_MM, v: y / CELL_MM, pitch: 1 / across });
      }
    }
  }
  return units;
}

// Every plot on the plinth: type, height, light, slot spots; gardens by plot id give the slots' plants
export function plotFacts(modules) {
  const world = worldFromModules(modules);
  return modules.filter((instance) => instance.pid !== undefined && plotTypeOf(instance)).map((instance) => ({
    instance, pid: instance.pid, type: plotTypeOf(instance), height: heightOf(instance), light: lightOf(world, instance), units: slotUnits(instance), z: instance.z,
  }));
}

// Neighbours of one slot: the nearest slot in each of 8 directions, on this plot or touching plots at the same level
export function neighboursOf(facts, plot, index) {
  const own = plot.units[index];
  const best = new Map();
  for (const other of facts) {
    if (other.z !== plot.z) continue;
    other.units.forEach((spot, otherIndex) => {
      if (other === plot && otherIndex === index) return;
      const [stepU, stepV] = [spot.u - own.u, spot.v - own.v];
      const reach = ((own.pitch + spot.pitch) / 2) * REACH_SLACK;
      if (Math.max(Math.abs(stepU), Math.abs(stepV)) > reach) return;
      const sector = ((Math.round(Math.atan2(stepV, stepU) / ((Math.PI * 2) / SECTORS)) % SECTORS) + SECTORS) % SECTORS;
      const gap = Math.hypot(stepU, stepV);
      if (!best.has(sector) || gap < best.get(sector).gap) best.set(sector, { pid: other.pid, index: otherIndex, gap });
    });
  }
  return [...best.values()].map(({ pid, index: slot }) => ({ pid, index: slot }));
}

// Recipe key: the exact grown neighbours, crop and count, sorted
export const nearKey = (near) => Object.entries(near).filter(([, count]) => count > 0).sort(([first], [second]) => (first < second ? -1 : 1)).map(([id, count]) => `${id}:${count}`).join(',');

const RECIPES = new Map();
for (const id of CROP_IDS) {
  const recipe = CROPS[id].recipe;
  if (!recipe) continue;
  const key = nearKey(recipe.near);
  if (!RECIPES.has(key)) RECIPES.set(key, []);
  RECIPES.get(key).push(id);
}
// Crops whose recipe has these exact neighbours, before conditions
export const recipesFor = (key) => RECIPES.get(key) || [];

// True when a recipe's conditions hold for a plot
export const conditionsHold = (recipe, plot) => (!recipe.light || recipe.light === plot.light) && (!recipe.height || recipe.height === plot.height) && (!recipe.plot || recipe.plot === recipeTypeOf(plot.type));

// The crop an empty slot would sprout from its grown neighbours, with the parents, or null
// slotAt(pid, index): the plant there; grownBy(slot, pid): true when that plant counts as grown
export function matchAt(facts, plot, index, slotAt, grownBy) {
  const parents = neighboursOf(facts, plot, index).map((spot) => ({ ...spot, slot: slotAt(spot.pid, spot.index) })).filter((spot) => spot.slot && spot.slot.q !== 1 && grownBy(spot.slot, spot.pid));
  const near = {};
  for (const parent of parents) near[parent.slot.c] = (near[parent.slot.c] || 0) + 1;
  const crop = recipesFor(nearKey(near)).find((id) => conditionsHold(CROPS[id].recipe, plot)) || null;
  return crop ? { crop, parents } : null;
}

// A seedling's parents: its locked slots when given, else grown neighbours that make its recipe; null when they no longer do
// locked: [[pid, index, crop]] kept when it sprouted; other neighbours never count
export function parentsOf(facts, plot, index, slotAt, grownBy, crop, locked) {
  const recipe = (CROPS[crop] || {}).recipe;
  if (!recipe || !conditionsHold(recipe, plot)) return null;
  const near = neighboursOf(facts, plot, index);
  const isNear = (spot) => near.some((other) => other.pid === spot.pid && other.index === spot.index);
  const spots = locked ? locked.map(([pid, at, id]) => ({ pid, index: at, id })) : near;
  const grown = spots.filter(isNear).map((spot) => ({ pid: spot.pid, index: spot.index, id: spot.id, slot: slotAt(spot.pid, spot.index) }))
    .filter((spot) => spot.slot && spot.slot.q !== 1 && (!spot.id || spot.slot.c === spot.id) && grownBy(spot.slot, spot.pid));
  const parents = [];
  for (const [id, count] of Object.entries(recipe.near)) {
    if (count <= 0) continue;
    const ofCrop = grown.filter((spot) => spot.slot.c === id).slice(0, count);
    if (ofCrop.length < count) return null;
    parents.push(...ofCrop);
  }
  if (locked && parents.length !== locked.length) return null;
  return parents.map(({ pid, index: at, slot }) => ({ pid, index: at, slot }));
}

// Locked parents as a slot keeps them
export const lockOf = (parents) => parents.map((parent) => [parent.pid, parent.index, parent.slot.c]);

// One try's key: the slot and its parents' planted-at times, so a reload or a wait never makes a new try
export const tryKey = (pid, index, parents) => `${pid}.${index}:${parents.map((parent) => `${parent.slot.c}@${parent.slot.t}`).sort().join('|')}`;

// Seeded roll of a try: certain crops always succeed, the pity try always does, else the player's own roll
export function trySucceeds(playerId, crop, key, triesBefore) {
  const chance = chanceOf(crop);
  if (chance >= 1 || triesBefore + 1 >= CROP_PITY_TRIES) return true;
  const roll = (mixSeed(hashString(String(playerId)), hashString(`${crop}#${key}`)) >>> 0) / UNIT;
  return roll < chance;
}

// Parents grown in server time before the seedling started, and the seedling grown by now
export function timingHolds(parents, sprout, now) {
  return parents.every((parent) => grownAt(parent.slot) <= sprout.t) && grownAt(sprout) <= now;
}

export { cropById };
