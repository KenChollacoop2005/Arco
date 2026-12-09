import { ARCOLOGY_BASIC, PLOT_TYPES, PLOT_OWNED_SLOTS, PLOT_LOOK, PLOT_BOARD_TURN_DEG, PLOT_WEAR_MAX, PLOT_TONES, CELL_MM, STORY_MM, FARM_FAMILIES } from '../config.js';
import { FOOTPRINTS, instancePose, poseApply } from './grid.js';
import { makeRng, mixSeed } from './rng.js';

// Farming plots: plot type by piece, slot layout, the seeded bed look; pure, shared with the Worker
const BASIC_PLOTS = ARCOLOGY_BASIC.filter((entry) => entry.plot); // basic pieces that are plots
const LOOK_SALT = 0x9107; // keeps bed looks apart from shape rolls
const OWNED_BED = { half: 6.6, soil: 5.2 }; // a farm recipe's bed inner half width and soil top (owned farms, plain planters)
const SAME = ['family', 'fp', 'h', 'seed'];

// Basic plot entry of a piece by its fixed family, size and seed, or null
export const basicPlotOf = (instance) => (instance && BASIC_PLOTS.find((entry) => SAME.every((field) => instance[field] === entry[field]))) || null;

// Plot type of a piece: a basic plot's own, an owned farm's by height (3x3 on the plinth, 2x2 raised), else null
export function plotTypeOf(instance) {
  if (!instance) return null;
  const basic = basicPlotOf(instance);
  if (basic) return basic.plot;
  return FARM_FAMILIES.includes(instance.family) ? (instance.z > 0 ? 'planter' : 'farmplot') : null;
}
export const isPlot = (instance) => plotTypeOf(instance) !== null;

// Slots across one cell: the type's own, or an owned farm's by height
export function slotsAcross(instance) {
  if (basicPlotOf(instance)) return PLOT_TYPES[basicPlotOf(instance).plot].slots;
  return instance.z > 0 ? PLOT_OWNED_SLOTS.raised : PLOT_OWNED_SLOTS.ground;
}

// Slot count of a plot: per footprint cell, across times along
export const slotCount = (instance) => (isPlot(instance) ? (FOOTPRINTS[instance.fp] || [[0, 0]]).length * slotsAcross(instance) ** 2 : 0);

// Seeded bed look from a look seed: half width, wall, rim top, soil top, board turn, tone, worn notches
export function plotLook(type, seed) {
  const ranges = PLOT_LOOK[type] || PLOT_LOOK.planter;
  const rng = makeRng(mixSeed(seed >>> 0, LOOK_SALT));
  const pick = ([low, high]) => low + (high - low) * rng.next();
  const look = { half: pick(ranges.half), wall: pick(ranges.wall), top: pick(ranges.top), soil: pick(ranges.soil) };
  look.soil = Math.min(look.soil, look.top - 0.4);
  look.turn = (rng.next() * 2 - 1) * PLOT_BOARD_TURN_DEG;
  look.tone = PLOT_TONES[rng.int(0, PLOT_TONES.length - 1)];
  look.wear = rng.int(0, PLOT_WEAR_MAX);
  look.wearSeed = rng.int(0, 0xffff);
  return look;
}

// Look seed a placed basic piece shows: its render seed, a worn design's, its locked look, or none
const lookOf = (instance) => (instance.lk !== undefined ? instance.lk : Number.isInteger(instance.ws) ? instance.ws : Number.isInteger(instance.look) ? instance.look : null);

// True when a basic plot draws its own bed: every looked plot, and plain farm plots and trays
export function drawsBed(type, looked) {
  return looked || type !== 'planter';
}

// Bed of a placed plot: inner half width and soil top, matching the body the recipe draws
export function bedOf(instance) {
  const basic = basicPlotOf(instance);
  const look = basic ? lookOf(instance) : null;
  if (!basic || !drawsBed(basic.plot, look !== null)) return { inner: OWNED_BED.half, soil: OWNED_BED.soil };
  const shown = plotLook(basic.plot, look !== null ? look : instance.seed);
  return { inner: shown.half - shown.wall, soil: shown.soil };
}

// Slots of a placed plot in world mm, index order fixed in the piece's own frame so a turned plot keeps its plants
// Each: index, x, y, z (soil top), cell [x, y], pitch (mm between slot centres)
export function slotLayout(instance) {
  if (!isPlot(instance)) return [];
  const across = slotsAcross(instance);
  const { inner, soil } = bedOf(instance);
  const pitch = (inner * 2) / across;
  const pose = instancePose(instance);
  const slots = [];
  for (const [cellX, cellY] of FOOTPRINTS[instance.fp] || [[0, 0]]) {
    const middle = [(cellX + 0.5) * CELL_MM, (cellY + 0.5) * CELL_MM];
    for (let row = 0; row < across; row++) {
      for (let column = 0; column < across; column++) {
        const local = [middle[0] - inner + (column + 0.5) * pitch, middle[1] - inner + (row + 0.5) * pitch];
        const [x, y, z] = poseApply(pose, local[0], local[1], soil);
        slots.push({ index: slots.length, x, y, z, cell: [Math.floor(x / CELL_MM), Math.floor(y / CELL_MM)], pitch });
      }
    }
  }
  return slots;
}

// Height band of a plot: ground on the plinth, low at levels 1 to 3, high from 4
export const heightOf = (instance) => (instance.z === 0 ? 'ground' : instance.z <= 3 ? 'low' : 'high');

// Story top of a plot in mm, where its bed stands
export const plotBase = (instance) => instance.z * STORY_MM;
