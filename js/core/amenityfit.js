import { SIDES, instanceCells, moduleAt, variantKey, worldFromModules } from './grid.js';
import { AMENITY_IDS, CROWN_FAMILIES, ARCH_FAMILY, ARCH_OVER_WATER, ARCH_ON_PLINTH, archForm, canSupport } from './catalog.js';
import { runMeets } from './climbs.js';
import { archBridges, bridgePlanters } from './archbridge.js';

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

// Steps joins: a same-direction flight beside its left or right side, or one it runs on into
export const STAIR_SEAM_LEFT = 1;
export const STAIR_SEAM_RIGHT = 2;
export const STAIR_RUN_UP = 4;
export const STAIR_RUN_DOWN = 8;
function stairJoins(world, instance) {
  const cells = instanceCells(instance);
  const own = new Set(cells.map(([x, y]) => x + ',' + y));
  const beyond = (side) => {
    const [stepX, stepY] = SIDES[side];
    return cells.filter(([x, y]) => !own.has(x + stepX + ',' + (y + stepY))).map(([x, y]) => [x + stepX, y + stepY]);
  };
  const turn = instance.rot & 3;
  // A flight beside it: steps the same way, same level and height
  const beside = ([x, y]) => {
    const found = moduleAt(world, x, y, instance.z);
    return !!found && found.id !== instance.id && found.family === 'steps' && (found.rot & 3) === turn && found.z === instance.z && found.h === instance.h;
  };
  let joins = 0;
  if (beyond((1 + turn) & 3).every(beside)) joins |= STAIR_SEAM_LEFT;
  if (beyond((3 + turn) & 3).every(beside)) joins |= STAIR_SEAM_RIGHT;
  const top = instance.z + instance.h;
  if (beyond(turn).every(([x, y]) => runMeets(world, instance, x, y, top, true))) joins |= STAIR_RUN_UP;
  if (beyond((turn + 2) & 3).every(([x, y]) => runMeets(world, instance, x, y, instance.z, false))) joins |= STAIR_RUN_DOWN;
  return joins;
}

// True when a full module tops out under every cell of a raised arch
export function archOverFull(world, instance) {
  if (instance.z === 0) return false;
  return instanceCells(instance).every(([x, y]) => {
    const below = moduleAt(world, x, y, instance.z - 1);
    return !!below && below.id !== instance.id && below.z + below.h === instance.z && canSupport(below);
  });
}

// Bridge arch railing bits: railed, and each end running on over its support
export const BRIDGE_RAIL = 1;
export const RAIL_ON_HIGH = 2;
export const RAIL_ON_LOW = 4;
const RAIL_ENDS = [[0, RAIL_ON_HIGH], [2, RAIL_ON_LOW]]; // local end side, bit: high x, low x

// Railing bits of a bridge arch: an end runs on where its support's roof is clear at deck level
function bridgeRail(world, instance) {
  let bits = BRIDGE_RAIL;
  const cells = instanceCells(instance);
  const own = new Set(cells.map(([x, y]) => x + ',' + y));
  for (const [local, bit] of RAIL_ENDS) {
    const [stepX, stepY] = SIDES[(local + instance.rot) & 3];
    const beyond = cells.filter(([x, y]) => !own.has(x + stepX + ',' + (y + stepY))).map(([x, y]) => [x + stepX, y + stepY]);
    const level = instance.z + instance.h;
    if (beyond.every(([x, y]) => moduleAt(world, x, y, level - 1) && !moduleAt(world, x, y, level))) bits |= bit;
  }
  return bits;
}

// Instance with trim sides and crown flag set
// bridges: arch bridge status by id; left out, an arch keeps its railing bits
export function fitAmenity(world, instance, bridges = null) {
  // An arch takes its plinth, water or air look from where it stands
  if (instance.family === ARCH_FAMILY) {
    const av = archOverFull(world, instance) ? ARCH_ON_PLINTH : archForm(instance);
    // Pipes over the stream keep off faces with a neighbour on the arch's floor
    const trim = av === ARCH_OVER_WATER ? trimOf(world, instance, instance.z) : 0;
    const status = bridges ? bridges.get(instance.id) : null;
    const br = !bridges ? instance.br || 0 : status && status.bridge ? bridgeRail(world, instance) : 0;
    if (av === (instance.av || 0) && trim === (instance.trim || 0) && br === (instance.br || 0)) return instance;
    const fitted = { ...instance, av, trim, br };
    if (!av) delete fitted.av;
    if (!trim) delete fitted.trim;
    if (!br) delete fitted.br;
    return fitted;
  }
  if (RAIL_FAMILIES.includes(instance.family)) {
    const trim = trimOf(world, instance, instance.z + instance.h - 1);
    const sj = instance.family === 'steps' ? stairJoins(world, instance) : 0;
    if (trim === (instance.trim || 0) && sj === (instance.sj || 0)) return instance;
    const fitted = { ...instance, trim };
    if (sj) fitted.sj = sj;
    else delete fitted.sj;
    return fitted;
  }
  if (!FIT_FAMILIES.includes(instance.family)) return instance;
  // The story above counts too: a roof feature may reach it
  const cells = instanceCells(instance);
  const trim = trimOf(world, instance, instance.z + instance.h);
  const fitted = { ...instance, trim };
  if (CROWN_FAMILIES.includes(instance.family)) fitted.crown = cells.some(([x, y]) => otherAt(world, x, y, instance.z + instance.h, instance.id)) ? 0 : 1;
  return fitted;
}

// A planter on a bridge arch: bp is 1 with the walkway along its local x, 2 along its local y
function withBridgeBed(instance, arch) {
  const bp = arch ? 1 + ((arch.rot - instance.rot) & 1) : 0;
  if (bp === (instance.bp || 0)) return instance;
  const fitted = { ...instance, bp };
  if (!bp) delete fitted.bp;
  return fitted;
}

// Every module of a structure, amenities fitted
export function fitModules(modules) {
  const world = worldFromModules(modules);
  const bridges = archBridges(modules, world);
  const planters = bridgePlanters(modules, bridges);
  return modules.map((instance) => withBridgeBed(fitAmenity(world, instance, bridges), planters.get(instance.id)));
}

// Mesh cache key: the variant key plus how an amenity is fitted
export const meshKey = (variant) => variantKey(variant) + (variant.trim ? `|t${variant.trim}` : '') + (variant.sj ? `|s${variant.sj}` : '') + (variant.av ? `|a${variant.av}${variant.av === 1 && variant.wx ? '.' + variant.wx : ''}` : '') + (variant.crown === 0 ? '|flat' : '') + (variant.br ? `|r${variant.br}` : '') + (variant.bp ? `|p${variant.bp}` : '') + (variant.wf === -1 ? '|wb' : '') + (variant.lk !== undefined ? `|l${variant.lk}` : '') + (variant.jn ? `|j${variant.jn}.${variant.js}` : '') + (variant.bs !== undefined ? `|b${variant.bm}.${variant.bs}.${variant.bg}.${variant.bz}` : '');
