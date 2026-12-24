import { PIECE_QUIRKS, PIECE_QUIRK_CHANCE, PERK_TYPES, RESIDENT_RARITIES, DEFAULT_RESIDENT_RARITY } from '../config.js';
import { FAMILIES, normalizeVariant, sideType } from './catalog.js';

const SIDE_COUNT = 4; // local sides of a module
const ACCEPTING = ['connector', 'dock', 'plug']; // side types a neighbour may join

// Local faces that accept a neighbour, as a 4 bit mask
export function acceptingFaces(variant) {
  let faces = 0;
  for (let side = 0; side < SIDE_COUNT; side++) if (ACCEPTING.includes(sideType({ ...variant, rot: 0 }, side))) faces |= 1 << side;
  return faces;
}

// Saved design (a skin) from a saved module: family, footprint, look seed, accepting faces; never a quirk
export function designOf(variant) {
  return { family: variant.family, fp: variant.fp, seed: variant.seed >>> 0, faces: acceptingFaces(variant), ...(variant.prof ? { prof: variant.prof } : {}), ...(variant.mo ? { mo: variant.mo === 2 ? 2 : 1 } : {}) };
}

// Plain variant an owned piece shows as: its family at the lowest height, its own look seed
export function pieceVariant(piece) {
  const family = FAMILIES[piece.family];
  if (!family) return null;
  return normalizeVariant({ family: piece.family, fp: piece.fp, h: family.minStories, seed: piece.seed || 0, mask: 0, roof: false });
}

// A design worn by an owned piece: same family and footprint only; ports and function stay the piece's
export function applySkin(variant, design) {
  if (!variant || !design || design.family !== variant.family || design.fp !== variant.fp) return null;
  const family = FAMILIES[variant.family];
  const mask = family.rails ? ~design.faces & 15 : variant.mask;
  const skinned = normalizeVariant({ ...variant, seed: design.seed, mask, prof: design.prof });
  for (const field of ['xp', 'pt', 'jb', 'bc', 'dock']) {
    if (variant[field] === undefined) delete skinned[field];
    else skinned[field] = variant[field];
  }
  return skinned;
}

// Quirk roll for a new piece; none while the chance is 0
export const rollQuirk = (rng) => (PIECE_QUIRK_CHANCE > 0 && rng.next() < PIECE_QUIRK_CHANCE ? rng.pick(PIECE_QUIRKS) : null);

export const quirkOf = (piece) => (piece && PIECE_QUIRKS.includes(piece.quirk) ? piece.quirk : null);

// Checked perk {type, size}, or null
export function cleanPerk(perk) {
  if (!perk || !PERK_TYPES.includes(perk.type) || !Number.isInteger(perk.size) || perk.size < 1) return null;
  return { type: perk.type, size: perk.size };
}

// Perk size, 0 when there is none
export const perkSize = (perk, type = null) => {
  const clean = cleanPerk(perk);
  return clean && (!type || clean.type === type) ? clean.size : 0;
};

export const pieceRarity = (piece) => (piece && RESIDENT_RARITIES.includes(piece.rarity) ? piece.rarity : DEFAULT_RESIDENT_RARITY);
