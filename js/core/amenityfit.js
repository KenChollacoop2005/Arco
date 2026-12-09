import { SIDES, instanceCells, moduleAt, variantKey, worldFromModules } from './grid.js';
import { AMENITY_IDS, CROWN_FAMILIES } from './catalog.js';

// Amenities fitted to where they stand: trimmed sides and roof feature
const FIT_FAMILIES = AMENITY_IDS;
// Climbs fitted so their railing keeps off a wall
const RAIL_FAMILIES = ['steps', 'ramp'];

// Another module at a cell and level, never this one
const otherAt = (world, x, y, level, id) => {
  const found = moduleAt(world, x, y, level);
  return !!found && found.id !== id;
};

// Local sides with a neighbour at any level from the base to the top level
function trimOf(world, instance, top) {
  const cells = instanceCells(instance);
  const own = new Set(cells.map(([x, y]) => x + ',' + y));
  let trim = 0;
  for (let side = 0; side < 4; side++) {
    const [stepX, stepY] = SIDES[side];
    const edge = cells.filter(([x, y]) => !own.has(x + stepX + ',' + (y + stepY)));
    for (let level = instance.z; level <= top; level++) {
      if (!edge.some(([x, y]) => otherAt(world, x + stepX, y + stepY, level, instance.id))) continue;
      trim |= 1 << ((side - instance.rot + 4) & 3);
      break;
    }
  }
  return trim;
}

// Instance with trim sides and crown flag set
export function fitAmenity(world, instance) {
  if (RAIL_FAMILIES.includes(instance.family)) {
    const trim = trimOf(world, instance, instance.z + instance.h - 1);
    return trim === (instance.trim || 0) ? instance : { ...instance, trim };
  }
  if (!FIT_FAMILIES.includes(instance.family)) return instance;
  // The story above counts too: a roof feature may reach it
  const cells = instanceCells(instance);
  const trim = trimOf(world, instance, instance.z + instance.h);
  const fitted = { ...instance, trim };
  if (CROWN_FAMILIES.includes(instance.family)) fitted.crown = cells.some(([x, y]) => otherAt(world, x, y, instance.z + instance.h, instance.id)) ? 0 : 1;
  return fitted;
}

// Every module of a structure, amenities fitted
export function fitModules(modules) {
  const world = worldFromModules(modules);
  return modules.map((instance) => fitAmenity(world, instance));
}

// Mesh cache key: the variant key plus how an amenity is fitted
export const meshKey = (variant) => variantKey(variant) + (variant.trim ? `|t${variant.trim}` : '') + (variant.crown === 0 ? '|flat' : '') + (variant.lk !== undefined ? `|l${variant.lk}` : '') + (variant.jn ? `|j${variant.jn}.${variant.js}` : '') + (variant.bs !== undefined ? `|b${variant.bm}.${variant.bs}.${variant.bg}.${variant.bz}` : '');
