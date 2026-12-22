import { instanceCells } from './grid.js';

const SIDE_STEP = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // cell step out of each world side
export const FRONTAGE_REASON = 'Keep the entrance clear'; // draft UI copy

// World side an amenity's entrance faces, or null
export const entranceSide = (instance) => (Number.isInteger(instance.ent) ? (instance.ent + (instance.rot || 0)) & 3 : null);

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
