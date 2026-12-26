import { SIDES, instanceCells, moduleAt, variantKey, worldFromModules } from './grid.js';
import { AMENITY_IDS, CROWN_FAMILIES, ARCH_FAMILY, ARCH_OVER_WATER, ARCH_ON_PLINTH, archForm, canSupport } from './catalog.js';
import { runMeets } from './climbs.js';
import { archBridges, bridgeBeds, withBridgeFields, isOpenTop } from './archbridge.js';
import { HOME_LOOK_FAMILIES } from './homelooks.js';

// Amenities fitted to where they stand: trimmed sides and roof feature
const FIT_FAMILIES = AMENITY_IDS;
// Climbs fitted so their railing keeps off a wall
const RAIL_FAMILIES = ['steps', 'ramp'];

// Another module at a cell and level, never this one
const otherAt = (world, x, y, level, id) => {
  const found = moduleAt(world, x, y, level);
  return !!found && found.id !== id;
};
// A walled module at a cell and level; open pieces (the arch bridge list) leave a railing in place
const wallAt = (world, x, y, level, id) => {
  const found = moduleAt(world, x, y, level);
  return !!found && found.id !== id && !isOpenTop(found);
};

// Local sides with a neighbour at any level from the base to the top level; near: what counts
function trimOf(world, instance, top, near = otherAt) {
  const cells = instanceCells(instance);
  const own = new Set(cells.map(([x, y]) => x + ',' + y));
  let trim = 0;
  for (let side = 0; side < 4; side++) {
    const [stepX, stepY] = SIDES[side];
    const edge = cells.filter(([x, y]) => !own.has(x + stepX + ',' + (y + stepY)));
    for (let level = instance.z; level <= top; level++) {
      if (!edge.some(([x, y]) => near(world, x + stepX, y + stepY, level, instance.id))) continue;
      trim |= 1 << ((side - instance.rot + 4) & 3);
      break;
    }
  }
  return trim;
}

// Local sides above the plinth with no module top in front, so floor props there would float
function floatingOf(world, instance) {
  if (instance.z === 0) return 0;
  const cells = instanceCells(instance);
  const own = new Set(cells.map(([x, y]) => x + ',' + y));
  let floating = 0;
  for (let side = 0; side < 4; side++) {
    const [stepX, stepY] = SIDES[side];
    const edge = cells.filter(([x, y]) => !own.has(x + stepX + ',' + (y + stepY)));
    if (edge.some(([x, y]) => otherAt(world, x + stepX, y + stepY, instance.z - 1, instance.id))) continue;
    floating |= 1 << ((side - instance.rot + 4) & 3);
  }
  return floating;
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
export const RAIL_JOIN = 8; // first of four bits: a flight's top railing meets this end and band
export const RAIL_JOIN_FOOT = 128; // first of four bits: a flight's foot railing meets this end and band
export const RAIL_BANDS = [3, 1]; // arch local side of each railing band: low y, high y
// Join bit for an end (0 high x, 1 low x) and a band (0 low y, 1 high y)
export const railJoinBit = (endIndex, bandIndex, foot) => (foot ? RAIL_JOIN_FOOT : RAIL_JOIN) << (endIndex * 2 + bandIndex);
export const RAIL_RING = 2048; // first of two bits: this arch draws the inner corner joins on a shared support, high end then low
export const RAIL_RING_OPEN = 8192; // first of eight bits: the shared support's local sides, four per end, where an arch arrives
// Ring opening bit for an end and a local side of the support cell
export const ringOpenBit = (endIndex, side) => RAIL_RING_OPEN << (endIndex * 4 + side);

const sameStep = (first, second) => first[0] === second[0] && first[1] === second[1];

// Railed local sides of a fitted steps or ramp flight, and the local side it climbs toward
function climbRails(flight) {
  const open = (side) => (((flight.trim || 0) >> side) & 1) === 0;
  if (flight.family === 'steps') {
    const seams = flight.sj || 0;
    return { up: 0, sides: [[3, STAIR_SEAM_RIGHT], [1, STAIR_SEAM_LEFT]].filter(([side, seam]) => !(seams & seam) && open(side)).map(([side]) => side) };
  }
  const [width, depth] = flight.fp.split('x').map(Number);
  const [low, high] = width >= depth ? [3, 1] : [2, 0];
  return { up: width >= depth ? 0 : 1, sides: open(low) ? [low] : open(high) ? [high] : [] };
}

// Join bits where a flight's railing ends against a bridge arch's band: its top beside the deck, or its foot on the roof past it
function railJoins(world, instance) {
  let bits = 0;
  const cells = instanceCells(instance);
  const own = new Set(cells.map(([x, y]) => x + ',' + y));
  const level = instance.z + instance.h;
  RAIL_ENDS.forEach(([local], endIndex) => {
    const out = SIDES[(local + instance.rot) & 3];
    RAIL_BANDS.forEach((band, bandIndex) => {
      const across = SIDES[(band + instance.rot) & 3];
      const corner = cells.find(([x, y]) => !own.has(x + out[0] + ',' + (y + out[1])) && !own.has(x + across[0] + ',' + (y + across[1])));
      if (!corner) return;
      const [x, y] = [corner[0] + out[0], corner[1] + out[1]];
      for (const foot of [false, true]) {
        const found = moduleAt(world, x, y, foot ? level : level - 1);
        if (!found || !RAIL_FAMILIES.includes(found.family)) continue;
        if (foot ? found.z !== level : found.z + found.h !== level) continue;
        // The cell must sit on the flight's edge on the band's side
        if (instanceCells(found).some(([cellX, cellY]) => cellX === x + across[0] && cellY === y + across[1])) continue;
        const rails = climbRails(fitAmenity(world, found));
        const up = SIDES[(rails.up + found.rot) & 3];
        if (!sameStep(up, foot ? out : [-out[0], -out[1]])) continue;
        if (rails.sides.some((side) => sameStep(SIDES[(side + found.rot) & 3], across))) bits |= railJoinBit(endIndex, bandIndex, foot);
      }
    });
  });
  return bits;
}

// Cells just past an arch's end on its floor: local end side 0 high x, 2 low x
function pastEnd(instance, local) {
  const cells = instanceCells(instance);
  const own = new Set(cells.map(([x, y]) => x + ',' + y));
  const [stepX, stepY] = SIDES[(local + instance.rot) & 3];
  return cells.filter(([x, y]) => !own.has(x + stepX + ',' + (y + stepY))).map(([x, y]) => [x + stepX, y + stepY]);
}

// An end runs on where its support's roof is clear at deck level
const runsOn = (world, instance, local) => pastEnd(instance, local).every(([x, y]) => moduleAt(world, x, y, instance.z + instance.h - 1) && !moduleAt(world, x, y, instance.z + instance.h));

// Bridge arches whose railed ends run on over one support cell, as {arch, local end side, world step from the arch to the cell}
function arrivals(world, [x, y], level, bridges) {
  const found = [];
  for (const [stepX, stepY] of SIDES) {
    const arch = moduleAt(world, x - stepX, y - stepY, level - 1);
    if (!arch || arch.family !== ARCH_FAMILY || arch.z + arch.h !== level || !bridges || !(bridges.get(arch.id) || {}).bridge) continue;
    for (const [local] of RAIL_ENDS) {
      const [endX, endY] = SIDES[(local + arch.rot) & 3];
      if (endX !== stepX || endY !== stepY) continue;
      const past = pastEnd(arch, local);
      if (past.length === 1 && past[0][0] === x && past[0][1] === y && runsOn(world, arch, local)) found.push({ arch, local, step: [stepX, stepY] });
    }
  }
  return found;
}

// Railing bits of a bridge arch: an end runs on where its support's roof is clear at deck level
// Where two or more bridge arches run on over one support cell, none runs on; the lowest id joins their inner corners
function bridgeRail(world, instance, bridges = null) {
  let bits = BRIDGE_RAIL;
  RAIL_ENDS.forEach(([local, bit], endIndex) => {
    if (!runsOn(world, instance, local)) return;
    const past = pastEnd(instance, local);
    const shared = past.length === 1 ? arrivals(world, past[0], instance.z + instance.h, bridges) : [];
    if (shared.length < 2) {
      bits |= bit;
      return;
    }
    if (shared.some((entry) => entry.arch.id < instance.id)) return;
    bits |= RAIL_RING << endIndex;
    // Each arriving arch opens the side of the cell it comes from, in this arch's own frame
    for (const { step } of shared) {
      const side = [0, 1, 2, 3].find((each) => SIDES[(each + instance.rot) & 3][0] === -step[0] && SIDES[(each + instance.rot) & 3][1] === -step[1]);
      bits |= ringOpenBit(endIndex, side);
    }
  });
  return bits | railJoins(world, instance);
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
    const br = !bridges ? instance.br || 0 : status && status.bridge ? bridgeRail(world, instance, bridges) : 0;
    if (av === (instance.av || 0) && trim === (instance.trim || 0) && br === (instance.br || 0)) return instance;
    const fitted = { ...instance, av, trim, br };
    if (!av) delete fitted.av;
    if (!trim) delete fitted.trim;
    if (!br) delete fitted.br;
    return fitted;
  }
  if (RAIL_FAMILIES.includes(instance.family)) {
    const trim = trimOf(world, instance, instance.z + instance.h - 1, wallAt);
    const sj = instance.family === 'steps' ? stairJoins(world, instance) : 0;
    if (trim === (instance.trim || 0) && sj === (instance.sj || 0)) return instance;
    const fitted = { ...instance, trim };
    if (sj) fitted.sj = sj;
    else delete fitted.sj;
    return fitted;
  }
  // A basic Home or Studio shows its roof feature only with nothing on top (Run M7)
  if (HOME_LOOK_FAMILIES.includes(instance.family) && (instance.lk !== undefined || Number.isInteger(instance.look) || instance.mo)) {
    const crown = instanceCells(instance).some(([x, y]) => otherAt(world, x, y, instance.z + instance.h, instance.id)) ? 0 : 1;
    return crown === (instance.crown ?? 1) ? instance : { ...instance, crown };
  }
  if (!FIT_FAMILIES.includes(instance.family)) return instance;
  // The story above counts too: a roof feature may reach it
  const cells = instanceCells(instance);
  const trim = trimOf(world, instance, instance.z + instance.h);
  const fitted = { ...instance, trim };
  // Sides with nothing to stand on in front: floor props there are left out
  const floating = floatingOf(world, instance);
  if (floating) fitted.fl = floating;
  else delete fitted.fl;
  if (CROWN_FAMILIES.includes(instance.family)) fitted.crown = cells.some(([x, y]) => otherAt(world, x, y, instance.z + instance.h, instance.id)) ? 0 : 1;
  return fitted;
}

// Every module of a structure, amenities fitted
export function fitModules(modules) {
  const world = worldFromModules(modules);
  const bridges = archBridges(modules, world);
  const planters = bridgeBeds(modules, bridges);
  return modules.map((instance) => withBridgeFields(fitAmenity(world, instance, bridges), planters.get(instance.id)));
}

// Mesh cache key: the variant key plus how an amenity is fitted
export const meshKey = (variant) => variantKey(variant) + (variant.trim ? `|t${variant.trim}` : '') + (variant.sj ? `|s${variant.sj}` : '') + (variant.av ? `|a${variant.av}${variant.av === 1 && variant.wx ? '.' + variant.wx : ''}` : '') + (variant.crown === 0 ? '|flat' : '') + (variant.br ? `|r${variant.br}` : '') + (variant.bp ? `|p${variant.bp}.${variant.bj || 0}.${variant.bw}.${variant.bq || 0}` : '') + (variant.wf === -1 ? '|wb' : '') + (variant.lk !== undefined ? `|l${variant.lk}${variant.le ? `.${variant.le}` : ''}` : '') + (Number.isInteger(variant.lg) ? `|y${variant.lg}` : '') + (variant.jn ? `|j${variant.jn}.${variant.js}` : '') + (variant.bs !== undefined ? `|b${variant.bm}.${variant.bs}.${variant.bg}.${variant.bz}` : '') + (variant.pe === 0 ? '|pe0' : '') + (variant.fl ? `|f${variant.fl}` : '') + (Number.isInteger(variant.ent) ? `|e${variant.ent}` : '') + (variant.tr ? `|g${variant.tr}` : '') + (Array.isArray(variant.wd) ? `|w${variant.wd.join('.')}` : '') + (variant.ms ? `|m${variant.ms}` : '') + (variant.hl ? `|h${variant.hl}` : '') + (variant.hq !== undefined ? `|q${variant.hq}` : '') + (Array.isArray(variant.mj) ? `|n${variant.mj.join('.')}` : '');
