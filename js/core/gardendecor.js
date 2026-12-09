import { ARCOLOGY_BASIC } from '../config.js';
import { box } from './kit.js';
import { makeRng } from './rng.js';

// Field Journal decor: pergola, trellis fin and garden stairs, drawn on looked basic pieces only
const SAME = ['family', 'fp', 'h', 'seed']; // fields that pick a garden piece
const PIECES = ARCOLOGY_BASIC.filter((entry) => entry.garden);
const POST_MM = 1.1; // pergola post half width
const BEAM_MM = [1.6, 0.9]; // pergola beam depth and half width
const SLAT_MM = [0.8, 0.45, 4]; // pergola slat depth, half width, count per cell
const PAVE_MM = 1.2; // paving under a pergola and stairs
const TRELLIS_MM = [0.9, 0.35, 3.4]; // fin half thickness, lattice bar half width, lattice spacing
const LEAF_MM = [1.2, 2.4]; // leaf clump half size range
const LEAVES = 7; // leaf clumps on a trellis or pergola
const TREADS = 4; // garden stair treads
const CHEEK_MM = [3.2, 2.2]; // stair planter width and rim height over the tread
const LEAF_TONES = ['plant', 'plantDark', 'plantLight'];

// The garden piece of a variant by its fixed family, size and seed, or null
export const gardenPieceOf = (variant) => (variant && PIECES.find((entry) => SAME.every((field) => variant[field] === entry[field]))) || null;

// Seeded leaf clumps between two heights, kept inside the cell
function leaves(kit, rng, count, low, high, near) {
  for (let leaf = 0; leaf < count; leaf++) {
    const half = LEAF_MM[0] + (LEAF_MM[1] - LEAF_MM[0]) * rng.next();
    const [x, y] = near(rng);
    const z = low + (high - low - half * 2) * rng.next();
    kit.add(LEAF_TONES[leaf % LEAF_TONES.length], box(x - half, y - half, z, x + half, y + half, z + half * 2));
  }
}

// Posts at the corners, two beams, slats across, a vine on one post
function pergola(kit, rng) {
  const [low, high] = [kit.clear, kit.W - kit.clear];
  const top = kit.H;
  kit.slab('concrete', kit.clear, 0, PAVE_MM);
  for (const x of [low + POST_MM, high - POST_MM]) for (const y of [low + POST_MM, kit.D - kit.clear - POST_MM]) kit.add('wood', box(x - POST_MM, y - POST_MM, PAVE_MM, x + POST_MM, y + POST_MM, top - SLAT_MM[0]));
  for (const y of [low + POST_MM, kit.D - kit.clear - POST_MM]) kit.add('wood', box(low, y - BEAM_MM[1], top - SLAT_MM[0] - BEAM_MM[0], high, y + BEAM_MM[1], top - SLAT_MM[0]));
  const slats = SLAT_MM[2] * kit.cells.length;
  for (let slat = 0; slat < slats; slat++) {
    const x = low + ((slat + 0.5) / slats) * (high - low);
    kit.add('woodPale', box(x - SLAT_MM[1], low, top - SLAT_MM[0], x + SLAT_MM[1], kit.D - kit.clear, top));
  }
  leaves(kit, rng, LEAVES, PAVE_MM, top - SLAT_MM[0], (roll) => [low + POST_MM + roll.next() * 2, low + POST_MM + roll.next() * (kit.D - low * 2 - POST_MM * 2)]);
}

// A thin concrete fin with a wooden lattice and climbing leaves
function trellis(kit, rng) {
  const [fin, bar, gap] = TRELLIS_MM;
  const middle = kit.D / 2;
  const [low, high] = [kit.clear, kit.W - kit.clear];
  kit.add('concrete', box(low, middle - fin, 0, low + fin * 2, middle + fin, kit.H));
  kit.add('concrete', box(high - fin * 2, middle - fin, 0, high, middle + fin, kit.H));
  for (let x = low + gap; x < high - gap / 2; x += gap) kit.add('wood', box(x - bar, middle - bar, 0, x + bar, middle + bar, kit.H - 1));
  for (let z = gap; z < kit.H - 1; z += gap) kit.add('wood', box(low, middle - bar, z - bar, high, middle + bar, z + bar));
  leaves(kit, rng, LEAVES, 0, kit.H - 1, (roll) => [low + 2 + roll.next() * (high - low - 4), middle + (roll.next() - 0.5) * 2]);
}

// Treads rising along x between two planter cheeks with leaves
function stairs(kit, rng) {
  const [low, high] = [kit.clear, kit.W - kit.clear];
  const [cheek, rim] = CHEEK_MM;
  const rise = kit.H / TREADS;
  const run = (high - low) / TREADS;
  for (let tread = 0; tread < TREADS; tread++) kit.add('concrete', box(low + tread * run, low + cheek, 0, high, kit.D - kit.clear - cheek, (tread + 1) * rise));
  for (const [from, to] of [[low, low + cheek], [kit.D - kit.clear - cheek, kit.D - kit.clear]]) {
    for (let tread = 0; tread < TREADS; tread++) {
      const top = Math.min(kit.H, (tread + 1) * rise + rim);
      kit.add('dark', box(low + tread * run, from, 0, low + (tread + 1) * run, to, top));
      kit.add('soil', box(low + tread * run + 0.4, from + 0.4, top - 0.6, low + (tread + 1) * run - 0.4, to - 0.4, top - 0.2));
    }
    leaves(kit, rng, 3, rise, kit.H - LEAF_MM[1], (roll) => [low + roll.next() * (high - low), (from + to) / 2]);
  }
}

const SHAPES = { pergola, trellis, stairs };

// Draws a garden piece; false when the variant is not one or has no basic look
export function gardenDecor(kit) {
  const piece = gardenPieceOf({ ...kit.variant, seed: kit.baseSeed });
  if (!piece || !kit.basicLook) return false;
  SHAPES[piece.garden](kit, makeRng(kit.variant.seed >>> 0));
  return true;
}
