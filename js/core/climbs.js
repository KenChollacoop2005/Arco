import { SIDES, instanceCells, moduleAt, cellInPlinth } from './grid.js';
import { FAMILIES, BUTT_SIDES, canSupport } from './catalog.js';

// Steps and ramps: foot on a walkable level, top on the next
export const CLIMB_FAMILIES = ['steps', 'ramp'];
// Struts and buttresses: head against the building they hold
export const LEAN_FAMILIES = ['strut', 'buttress'];
// Open platforms whose floor is walkable at their own level
export const LANDING_FAMILIES = ['terrace', 'patio', 'balcony', 'walkway', 'bridge'];

export const CLIMB_REASON = 'Steps need a roof or deck at the top. Try turning them (R)'; // draft UI copy
export const FOOT_REASON = 'Steps need clear ground or a floor at the foot'; // draft UI copy
export const LEAN_REASON = 'A strut or buttress has to lean on the building it holds. Try turning it (R)'; // draft UI copy

// Cells just past one side of a module
function beyond(instance, side) {
  const [stepX, stepY] = SIDES[side];
  const cells = instanceCells(instance);
  const own = new Set(cells.map(([x, y]) => x + ',' + y));
  return cells.filter(([x, y]) => !own.has(x + stepX + ',' + (y + stepY))).map(([x, y]) => [x + stepX, y + stepY]);
}

// Another module at a cell and level, never the one checked
function otherAt(world, x, y, level, id) {
  const found = moduleAt(world, x, y, level);
  return found && found.id !== id ? found : null;
}

// True when a cell has a floor to walk on at this level
export function walkableAt(world, x, y, level, id) {
  if (!cellInPlinth(x, y)) return false;
  const here = otherAt(world, x, y, level, id);
  if (here) return LANDING_FAMILIES.includes(here.family) && here.z === level;
  if (level === 0) return true;
  const under = otherAt(world, x, y, level - 1, id);
  return !!under && canSupport(under) && under.z + under.h === level;
}

// True when a cell holds a solid wall at this level
const wallAt = (world, x, y, level, id) => {
  const found = otherAt(world, x, y, level, id);
  return !!found && FAMILIES[found.family].stack;
};

// A same-direction flight of steps meeting this one: its foot at this top, or its top at this foot
export function runMeets(world, instance, x, y, level, up) {
  if (instance.family !== 'steps') return false;
  const found = otherAt(world, x, y, up ? level : level - 1, instance.id);
  return !!found && found.family === 'steps' && (found.rot & 3) === (instance.rot & 3) && (up ? found.z === level : found.z + found.h === level);
}

// Why a climb or lean piece faces the wrong way here, or ''
export function facingProblem(world, instance) {
  const family = instance.family;
  if (!CLIMB_FAMILIES.includes(family) && !LEAN_FAMILIES.includes(family)) return '';
  const toward = (BUTT_SIDES[family] + instance.rot) & 3;
  const top = instance.z + instance.h;
  const id = instance.id;
  if (CLIMB_FAMILIES.includes(family)) {
    if (!beyond(instance, toward).every(([x, y]) => walkableAt(world, x, y, top, id) || runMeets(world, instance, x, y, top, true))) return CLIMB_REASON;
    if (!beyond(instance, (toward + 2) & 3).every(([x, y]) => walkableAt(world, x, y, instance.z, id) || runMeets(world, instance, x, y, instance.z, false))) return FOOT_REASON;
    return '';
  }
  const contact = beyond(instance, toward);
  // A buttress meets wall all the way up; a strut's head meets the wall or what it props
  if (family === 'buttress') {
    for (let level = instance.z; level < top; level++) if (!contact.every(([x, y]) => wallAt(world, x, y, level, id))) return LEAN_REASON;
    return '';
  }
  return contact.every(([x, y]) => wallAt(world, x, y, top - 1, id) || !!otherAt(world, x, y, top, id)) ? '' : LEAN_REASON;
}
