import { CONNECTOR_CLEARANCE_MM } from '../config.js';
import { instanceCells } from './grid.js';
import { buildRecipe } from './recipes.js';
import { variantMounts } from './mounts.js';
import { profileKinds, FLUSH, WRAP } from './profiles.js';

const SIDE_STEP = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // cell step out of each world side
export const FRONTAGE_REASON = 'Keep the entrance clear'; // draft UI copy
export const SKIN_FACE_REASON = 'Keep the balcony or inset on that face clear'; // draft UI copy

const FULL_MASK = 15; // every face drawn, nothing built against
const doorFaces = new Map(); // drawn door face by piece look

// Face the door is drawn on, before turning: the stored face unless the build moved it (Run M4)
export function doorFace(instance) {
  if (!Number.isInteger(instance.ent)) return null;
  const { id, x, y, z, rot, trim, siteMoved, ...look } = instance;
  const key = JSON.stringify(look);
  if (!doorFaces.has(key)) {
    const plain = { ...look, mask: 0 };
    const { kit } = buildRecipe({ ...plain, mask: FULL_MASK }, CONNECTOR_CLEARANCE_MM, { dress: true, forms: true, ports: variantMounts(plain), display: true });
    doorFaces.set(key, kit.entrance ? kit.entrance.side : instance.ent);
  }
  return doorFaces.get(key);
}

// World side an amenity's door faces, or null
export const entranceSide = (instance) => {
  const face = doorFace(instance);
  return face === null ? null : (face + (instance.rot || 0)) & 3;
};

// Cells just outside an amenity's entrance face, on its ground story
export function frontCells(instance) {
  const side = entranceSide(instance);
  if (side === null) return [];
  const cells = instanceCells(instance);
  const own = new Set(cells.map(([x, y]) => `${x},${y}`));
  const [stepX, stepY] = SIDE_STEP[side];
  return cells.map(([x, y]) => [x + stepX, y + stepY]).filter(([x, y]) => !own.has(`${x},${y}`));
}

// True when a module fills a cell at a story
const fills = (instance, [x, y], z) => z >= instance.z && z < instance.z + instance.h && instanceCells(instance).some(([cellX, cellY]) => cellX === x && cellY === y);

// True when one module stands against the other's entrance
const blocks = (amenity, other) => amenity.id !== other.id && frontCells(amenity).some((cell) => fills(other, cell, amenity.z));

// World faces a worn design's shape keeps clear: profiled sides (a wrap turns its corner); a roof is never kept (Run M13)
export function skinFaces(instance) {
  if (!Array.isArray(instance.wd)) return [];
  const local = new Set();
  profileKinds(instance.wd[2]).forEach((kind, side) => {
    if (kind === FLUSH) return;
    local.add(side);
    if (kind === WRAP) local.add((side + 1) & 3);
  });
  return [...local].map((side) => (side + (instance.rot || 0)) & 3).sort();
}

// A worn design's recessed roof fills flat, level with its edge, while something stands on it; drawn only (Run M13)
export function withFilledRoofs(modules) {
  const tops = new Set();
  for (const instance of modules) for (const [x, y] of instanceCells(instance)) tops.add(`${x},${y},${instance.z}`);
  return modules.map((instance) => (Array.isArray(instance.wd) && instance.wd[1] && instanceCells(instance).some(([x, y]) => tops.has(`${x},${y},${instance.z + instance.h}`)) ? { ...instance, wd: [instance.wd[0], 0, ...instance.wd.slice(2)] } : instance));
}

// Cells and stories in front of one kept face, every story of the piece; the roof is the story above
function faceCells(instance, face) {
  const cells = instanceCells(instance);
  const own = new Set(cells.map(([x, y]) => `${x},${y}`));
  const [stepX, stepY] = SIDE_STEP[face];
  const front = cells.map(([x, y]) => [x + stepX, y + stepY]).filter(([x, y]) => !own.has(`${x},${y}`));
  return front.flatMap(([x, y]) => Array.from({ length: instance.h }, (unused, story) => [x, y, instance.z + story]));
}

// First kept face of a worn piece that another module stands against, or null
const skinBlocker = (worn, other) => (worn.id === other.id ? null : skinFaces(worn).find((face) => faceCells(worn, face).some(([x, y, z]) => fills(other, [x, y], z))) ?? null);

// First face of a piece about to wear a design that something already stands against, or null
export function skinBlockedFace(modules, worn) {
  for (const other of modules) {
    const face = skinBlocker(worn, other);
    if (face !== null) return face;
  }
  return null;
}

// Why an instance may not stand here: it blocks an entrance or a worn design's face, or has its own blocked; '' when fine
export function frontageReason(modules, instance) {
  for (const other of modules) {
    if (other.id === instance.id) continue;
    if (blocks(other, instance) || blocks(instance, other)) return FRONTAGE_REASON;
    if (skinBlocker(other, instance) !== null || skinBlocker(instance, other) !== null) return SKIN_FACE_REASON;
  }
  return '';
}

// True when an instance would block an entrance or a worn face, or have its own blocked
export const frontageBlocked = (modules, instance) => frontageReason(modules, instance) !== '';
