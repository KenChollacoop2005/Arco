import { CONNECTOR_CLEARANCE_MM } from '../config.js';
import { instanceCells } from './grid.js';
import { buildRecipe } from './recipes.js';
import { variantMounts } from './mounts.js';

const SIDE_STEP = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // cell step out of each world side
export const FRONTAGE_REASON = 'Keep the entrance clear'; // draft UI copy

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

// True when an instance would block an entrance or have its own blocked
export function frontageBlocked(modules, instance) {
  return modules.some((other) => other.id !== instance.id && (blocks(other, instance) || blocks(instance, other)));
}
