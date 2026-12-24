import { buildRecipe } from './recipes.js';
import { AMENITY_IDS } from './catalog.js';

const SKIN_PROBE_SEEDS = [0x51a7, 0x2b3c4d, 0x7e11ad, 0x1f2e3d4c]; // looks compared to see if a seed shows
const PROBE_CLEARANCE_MM = 0.1; // clearance for the probe builds only
const PROBE_OPTIONS = { forms: true, dress: true }; // as the mesh worker draws a piece
const FULL_MASK = 15; // every side a facade
const shown = new Map(); // probe results by shape

// The shape fields a look is built on; looks, skins and rolls left out
const shapeOf = (variant, mask) => ({ family: variant.family, fp: variant.fp, h: variant.h, mask, roof: !!variant.roof, prof: variant.prof, dock: variant.dock, jb: variant.jb, ends: variant.ends, bc: variant.bc, xp: variant.xp, pt: variant.pt, wet: variant.wet });

// A plain owned piece (no facades) wears the design's facades too; amenities have their own display build
export const takesFaces = (variant) => (variant.mask | 0) === 0 && !AMENITY_IDS.includes(variant.family);

// Facade mask a piece shows while wearing a design, or null to keep its own
export const wornMask = (variant, design) => (takesFaces(variant) && design && Number.isInteger(design.mask) ? design.mask & FULL_MASK : null);

// Shape a worn design brings, [mask, roof, prof]; an owned amenity keeps its display build, so null
export const wornShape = (variant, design) => (!variant || !design || AMENITY_IDS.includes(variant.family) ? null : [(design.mask | 0) & FULL_MASK, design.roof ? 1 : 0, design.prof | 0, ...(design.mo ? [design.mo === 2 ? 2 : 1] : [])]);

// True when some design can change how this piece looks (mask: the faces it would wear)
export function skinShows(variant, mask = takesFaces(variant) ? FULL_MASK : variant.mask | 0) {
  const shape = shapeOf(variant, mask);
  const key = JSON.stringify(shape);
  if (!shown.has(key)) {
    const bodies = SKIN_PROBE_SEEDS.map((seed) => {
      try {
        const worn = { ...shape, seed, lk: seed };
        // An owned amenity (mask 0) is shown by its display build, as in js/core/solids.js
        const display = AMENITY_IDS.includes(shape.family) && (shape.mask | 0) === 0 ? buildRecipe({ ...worn, mask: FULL_MASK }, PROBE_CLEARANCE_MM, { ...PROBE_OPTIONS, display: true }).ops : [];
        return JSON.stringify([buildRecipe(worn, PROBE_CLEARANCE_MM, PROBE_OPTIONS).ops, display]);
      } catch {
        return '';
      }
    });
    shown.set(key, bodies.some((body) => body !== bodies[0]));
  }
  return shown.get(key);
}

// Why a design can't go on a piece: another kind or size, or a piece it doesn't change; '' when it can
export function skinProblem(variant, design) {
  if (!variant || !design) return 'no-fit';
  if (design.family !== variant.family || design.fp !== variant.fp || (Number.isInteger(design.h) && design.h !== variant.h)) return 'no-fit';
  const mask = wornMask(variant, design);
  return skinShows(variant, mask === null ? variant.mask | 0 : mask) ? '' : 'fixed';
}
