import { groupCarried, jointGroups, moduleItems, archEnds, spanEnds, ARCH_FAMILIES, WALL_SPAN_FAMILIES } from './supports.js';
import { streamReason } from './stream.js';
import { MAX_MODULES, PLOT_TYPES } from '../config.js';
import { basicSourceId } from './fx.js';
import { basicPlotOf, isPlot, plotTypeOf, PLANTER_BOX } from './plots.js';
import {
  SIDES,
  claimedCells,
  cellInPlinth,
  footprintSize,
  instanceCells,
  moduleAt,
  worldHeight,
  worldFromModules,
} from './grid.js';
import { FAMILIES, OPEN_SIDE_FAMILIES, STANDING_FAMILIES, canSupport, defaultPlacement, isDocked, sideType, passEligible, facadeLike } from './catalog.js';

export const placementOf = (instance) => instance.placement || defaultPlacement(instance);

// Light fixtures placed by hand may stand under an overhang or bridge; they still carry nothing
export const UNDER_OK_FAMILIES = ['lamppost', 'floodlight'];
const strictCap = (instance, strict) => placementOf(instance) === 'Cap' && (strict || !UNDER_OK_FAMILIES.includes(instance.family));

// Platform mask from where it sits
export function outwardMask(world, instance) {
  let mask = 0;
  const own = new Set(instanceCells(instance).map(([cellX, cellY]) => cellX + ',' + cellY));
  for (let side = 0; side < 4; side++) {
    let walled = false;
    for (const [cellX, cellY] of instanceCells(instance)) {
      const nextX = cellX + SIDES[side][0];
      const nextY = cellY + SIDES[side][1];
      if (own.has(nextX + ',' + nextY)) continue;
      // Walls count at the deck, the top story
      const other = moduleAt(world, nextX, nextY, instance.z + instance.h - 1);
      if (other && other.id !== instance.id) walled = true;
    }
    if (!walled) mask |= 1 << ((side - instance.rot + 4) & 3);
  }
  return mask;
}

// Fresh platform masks for a module list; others kept as they are
// keepMade: a built piece keeps its made mask for ports; the generator makes them
export function reopenSides(modules, { keepMade = true } = {}) {
  const world = worldFromModules(modules);
  return modules.map((instance) => {
    if (!OPEN_SIDE_FAMILIES.includes(instance.family)) return instance;
    const mask = outwardMask(world, instance);
    if (mask === instance.mask) return instance;
    if (!keepMade) {
      const fresh = { ...instance, mask };
      // A platform that loses the wall its pass-through needs drops it
      if (fresh.pt && !passEligible(fresh.family, mask)) delete fresh.pt;
      return fresh;
    }
    // Ports keep the mask the piece was made with (pm), so they never move
    const made = instance.pm === undefined ? instance.mask : instance.pm;
    const fresh = { ...instance, mask, pm: made };
    if (mask === made) delete fresh.pm;
    return fresh;
  });
}

// Per cell: 'plinth', a module, or null
export function supportsUnder(world, instance) {
  return instanceCells(instance).map(([cellX, cellY]) => {
    if (instance.z === 0) return 'plinth';
    const below = moduleAt(world, cellX, cellY, instance.z - 1);
    return below && below.id !== instance.id && below.z + below.h === instance.z ? below : null;
  });
}

// True when both bridge ends meet a dock
function hasTwoDocks(world, instance) {
  const cells = instanceCells(instance);
  const own = (cellX, cellY) => cells.some((cell) => cell[0] === cellX && cell[1] === cellY);
  let ends = 0;
  for (const [cellX, cellY] of cells) {
    for (let side = 0; side < 4; side++) {
      const nextX = cellX + SIDES[side][0];
      const nextY = cellY + SIDES[side][1];
      if (sideType(instance, side) !== 'plug' || own(nextX, nextY)) continue;
      const other = moduleAt(world, nextX, nextY, instance.z);
      if (!other || other.z !== instance.z || sideType(other, (side + 2) & 3) !== 'dock') return false;
      ends++;
    }
  }
  return ends === 2;
}

// What holds each end of a span: a top under it, a wall at its level, or nothing
export function spanHolds(world, instance) {
  const cells = instanceCells(instance);
  const supports = supportsUnder(world, instance);
  return spanEnds(cells).map(({ end, past }) => {
    const under = end.map((cell) => supports[cells.findIndex((own) => own[0] === cell[0] && own[1] === cell[1])]).find(Boolean);
    if (under) return { kind: 'floor', id: under === 'plinth' ? null : under.id };
    const wall = past.map(([cellX, cellY]) => moduleAt(world, cellX, cellY, instance.z)).find((other) => other && other.id !== instance.id && !isArch(other));
    return wall ? { kind: 'wall', id: wall.id } : { kind: 'none', id: null };
  });
}

// Arcology gantries: each end on a top below or against a wall at its own level
const wallSpan = (instance, options) => !!options.arcology && WALL_SPAN_FAMILIES.includes(instance.family) && !isDocked(instance);

export function hasTwoSupports(world, instance) {
  if (isDocked(instance)) return hasTwoDocks(world, instance);
  const cells = instanceCells(instance);
  const supports = supportsUnder(world, instance);
  const [sizeX, sizeY] = footprintSize(instance.fp, instance.rot);
  const axes = sizeX === sizeY ? [0, 1] : [sizeX > sizeY ? 0 : 1];
  return axes.some((axis) => {
    const low = Math.min(...cells.map((cell) => cell[axis]));
    const high = Math.max(...cells.map((cell) => cell[axis]));
    if (low === high) return false;
    const lowHeld = cells.some((cell, index) => cell[axis] === low && supports[index]);
    const highHeld = cells.some((cell, index) => cell[axis] === high && supports[index]);
    return lowHeld && highHeld;
  });
}

// Draft UI copy
const SIDE_REASON = 'Facade meets a connector face. Try rotating it (R)';
const DOCK_REASON = 'A dock face only takes a bridge end at its base';
const PLUG_REASON = 'A docked bridge needs a dock face at both ends, at its own level';
const GAP_REASON = 'A docked bridge needs an open gap under it';
const CLOSE_REASON = 'That would close the gap under a docked bridge';
const CAP_REASON = 'A roof piece needs a top under every cell';
const ARCH_END_REASON = 'An arch needs a wall at both ends, on its own floor';
const ARCH_GAP_REASON = 'An arch needs an open gap under it';
const ARCH_CLOSE_REASON = 'That would close the gap under an arch';
const ARCH_HOLD_REASON = 'This arch cannot carry its load into both walls';

const isArch = (instance) => ARCH_FAMILIES.includes(instance.family);

// Module holding an arch end: any module on the arch's floor but another arch
function archWall(world, instance, [cellX, cellY]) {
  const other = moduleAt(world, cellX, cellY, instance.z);
  return other && other.id !== instance.id && !isArch(other) ? other : null;
}

// Reason an arch may not span here, or ''
// Generate keeps the gap open; by hand anything may stand under
function archReason(world, instance, cells, handPlaced) {
  if (!archEnds(cells, instance.rot).every((cell) => archWall(world, instance, cell))) return ARCH_END_REASON;
  if (!handPlaced && instance.z > 0 && cells.some(([cellX, cellY]) => moduleAt(world, cellX, cellY, instance.z - 1))) return ARCH_GAP_REASON;
  const others = [...world.modules.values()].filter((other) => other.id !== instance.id);
  const held = jointGroups(moduleItems([...others, instance], instanceCells)).some((group) => group.members.includes(instance.id));
  return held ? '' : ARCH_HOLD_REASON;
}

// Reason two facing sides cannot meet, or ''
function facingReason(first, rawFirst, second, rawSecond, freeSides = false) {
  // Open faces meet as facades do
  const firstType = facadeLike(rawFirst) ? 'facade' : rawFirst;
  const secondType = facadeLike(rawSecond) ? 'facade' : rawSecond;
  if (firstType === 'clear' || secondType === 'clear') return '';
  const types = [firstType, secondType];
  if (types.includes('plug')) return types.includes('dock') && first.z === second.z ? '' : PLUG_REASON;
  if (firstType === secondType) return '';
  // Placed pieces turn freely: facades and connectors may meet
  if (freeSides && !types.includes('dock')) return '';
  if (!types.includes('dock')) return SIDE_REASON;
  if (types.includes('facade')) return SIDE_REASON;
  // A rail may only run above the lip
  const dock = firstType === 'dock' ? first : second;
  const railed = firstType === 'dock' ? second : first;
  return railed.z > dock.z ? '' : DOCK_REASON;
}

function sideConflict(world, instance, freeSides = false) {
  const cells = instanceCells(instance);
  const own = (cellX, cellY) => cells.some((cell) => cell[0] === cellX && cell[1] === cellY);
  for (const [cellX, cellY] of cells) {
    for (let side = 0; side < 4; side++) {
      const mine = sideType(instance, side);
      if (mine === 'clear' || own(cellX + SIDES[side][0], cellY + SIDES[side][1])) continue;
      for (let level = instance.z; level < instance.z + instance.h; level++) {
        const other = moduleAt(world, cellX + SIDES[side][0], cellY + SIDES[side][1], level);
        if (!other || other.id === instance.id) {
          if (mine === 'plug') return PLUG_REASON;
          continue;
        }
        const reason = facingReason(instance, mine, other, sideType(other, (side + 2) & 3), freeSides);
        if (reason) return reason;
      }
    }
  }
  return '';
}

// True when no module touches the underside of some cell
function overGap(world, instance) {
  return instance.z > 0 && supportsUnder(world, instance).some((support) => !support);
}

// Reason a module closes a bridge or arch gap, or ''
function closesGap(world, instance, cells, handPlaced) {
  const top = instance.z + instance.h;
  const mine = (cellX, cellY) => cells.some((cell) => cell[0] === cellX && cell[1] === cellY);
  const held = (cellX, cellY) => {
    const below = moduleAt(world, cellX, cellY, top - 1);
    return mine(cellX, cellY) || (!!below && below.z + below.h === top);
  };
  for (const [cellX, cellY] of cells) {
    const above = moduleAt(world, cellX, cellY, top);
    if (!above || above.id === instance.id || above.z !== top) continue;
    if (isArch(above)) {
      if (handPlaced) continue;
      return ARCH_CLOSE_REASON;
    }
    if (!isDocked(above)) continue;
    if (instanceCells(above).every(([overX, overY]) => held(overX, overY))) return CLOSE_REASON;
  }
  return '';
}

// A hand placed arch stops the column: it carries what stands on it
function anythingAbove(world, instance, top, archStops = false) {
  for (const [cellX, cellY] of instanceCells(instance)) {
    for (let level = instance.z + instance.h; level < top; level++) {
      const other = moduleAt(world, cellX, cellY, level);
      if (other && archStops && isArch(other)) break;
      if (other && other.id !== instance.id) return true;
    }
  }
  return false;
}

// In the Arcology a plot may be shaded by pieces above it, never with one resting on it
function capBelow(world, instance, strict, arcology = false, archStops = false) {
  if (archStops && isArch(instance)) return false;
  for (const [cellX, cellY] of instanceCells(instance)) {
    for (let level = instance.z - 1; level >= 0; level--) {
      const other = moduleAt(world, cellX, cellY, level);
      if (other && archStops && isArch(other)) break;
      if (other && other.id !== instance.id && strictCap(other, strict) && !(arcology && isPlot(other) && plotTypeOf(other) !== PLANTER_BOX)) return true;
    }
  }
  return false;
}

const RESERVED_REASON = 'That space is kept clear for a balcony or bulge'; // draft UI copy
const CORE_FRONT_REASON = 'That space is kept clear for lines from the Core'; // draft UI copy

// World side the Core's ports face: the lowest port side bit, turned with it
export const coreFrontSide = (core) => ((Math.max(0, Math.log2((core.ps || 1) & -(core.ps || 1))) | 0) + core.rot) & 3;
const frontOf = (core) => [core.x + SIDES[coreFrontSide(core)][0], core.y + SIDES[coreFrontSide(core)][1]];
const levelsMeet = (first, second) => first.z < second.z + second.h && second.z < first.z + first.h;

// The cell in front of the Core's ports stays clear at its level, so lines can leave it
function coreFrontConflict(world, instance, cells) {
  if (instance.hub) {
    const [frontX, frontY] = frontOf(instance);
    for (let level = instance.z; level < instance.z + instance.h; level++) {
      const other = moduleAt(world, frontX, frontY, level);
      if (other && other.id !== instance.id) return CORE_FRONT_REASON;
    }
    return '';
  }
  for (const [cellX, cellY] of cells) {
    for (const [stepX, stepY] of SIDES) {
      for (let level = instance.z; level < instance.z + instance.h; level++) {
        const core = moduleAt(world, cellX + stepX, cellY + stepY, level);
        if (!core || !core.hub || core.id === instance.id || !levelsMeet(core, instance)) continue;
        const [frontX, frontY] = frontOf(core);
        if (frontX === cellX && frontY === cellY) return CORE_FRONT_REASON;
      }
    }
  }
  return '';
}
const AROUND = [...SIDES, [1, 1], [-1, 1], [-1, -1], [1, -1]]; // cells a claim can come from

// Claims other modules hold on one voxel
function claimsOn(world, cellX, cellY, level, skipId) {
  const found = [];
  const seen = new Set();
  for (const [stepX, stepY] of AROUND) {
    const other = moduleAt(world, cellX + stepX, cellY + stepY, level);
    if (!other || !other.prof || other.id === skipId || seen.has(other.id)) continue;
    seen.add(other.id);
    for (const claim of claimedCells(other)) {
      if (claim.x === cellX && claim.y === cellY) found.push(claim);
    }
  }
  return found;
}

// Reason a protrusion is illegal, or ''
function reserveConflict(world, instance, cells) {
  for (let level = instance.z; level < instance.z + instance.h; level++) {
    for (const [cellX, cellY] of cells) {
      if (claimsOn(world, cellX, cellY, level, instance.id).length > 0) return RESERVED_REASON;
    }
    for (const claim of claimedCells(instance)) {
      if (!cellInPlinth(claim.x, claim.y)) return 'A balcony or bulge would pass the plinth edge';
      const other = moduleAt(world, claim.x, claim.y, level);
      if (other && other.id !== instance.id) return 'A balcony or bulge needs open air on that side';
      const clash = claimsOn(world, claim.x, claim.y, level, instance.id).some(
        (theirs) => claim.side >= 0 && theirs.side >= 0 && theirs.side !== ((claim.side + 2) & 3)
      );
      if (clash) return 'Two balconies or bulges would meet there';
    }
  }
  return '';
}

// Reason text is draft UI copy; strictCaps: lights too keep everything off their column (the generator); freeSides: facades and connectors may meet
export function checkPlacement(world, instance, options = {}) {
  const family = FAMILIES[instance.family];
  const cells = instanceCells(instance);
  const exists = world.modules.has(instance.id);
  if (!exists && !options.ignoreCap && world.modules.size >= (options.cap || MAX_MODULES)) {
    return { ok: false, reason: 'Module limit reached' };
  }
  for (const [cellX, cellY] of cells) {
    if (!cellInPlinth(cellX, cellY)) return { ok: false, reason: 'Off the plinth' };
    for (let level = instance.z; level < instance.z + instance.h; level++) {
      const other = moduleAt(world, cellX, cellY, level);
      if (other && other.id !== instance.id) return { ok: false, reason: 'Overlaps another module' };
    }
  }
  // The stream takes only wheels and arches, turned with the flow
  if (options.stream !== undefined) {
    const wet = streamReason(options.stream, instance, cells);
    if (wet) return { ok: false, reason: wet };
  }
  const reserve = reserveConflict(world, instance, cells) || coreFrontConflict(world, instance, cells);
  if (reserve) return { ok: false, reason: reserve };
  if (family.ground && instance.z !== 0 && !family.raises) return { ok: false, reason: 'Ground level only' };
  // The Arcology's water main runs into the ground, so it sits only on the plinth
  if (options.arcology && basicSourceId(instance) === 'water' && instance.z !== 0) return { ok: false, reason: 'Plinth only' };
  // A farm plot is dug into the plinth
  if (options.arcology && basicPlotOf(instance) && PLOT_TYPES[basicPlotOf(instance).plot].rule === 'ground' && instance.z !== 0) return { ok: false, reason: 'Plinth only' };
  const docked = isDocked(instance);
  // An arch bears on both end walls, never on what is under it
  if (isArch(instance)) {
    const reason = archReason(world, instance, cells, !!options.freeSides);
    if (reason) return { ok: false, reason };
  }
  const supports = isArch(instance) ? [] : supportsUnder(world, instance);
  if (docked && !overGap(world, instance)) return { ok: false, reason: GAP_REASON };
  // A module with nothing under it may hang in a support's rigid group
  const hangs = !STANDING_FAMILIES.includes(instance.family) && groupCarried([...world.modules.values()], instance, instanceCells);
  const spanOk = wallSpan(instance, options) && spanHolds(world, instance).every((hold) => hold.kind !== 'none');
  if (!docked && !isArch(instance) && !supports.some(Boolean) && !hangs && !spanOk) return { ok: false, reason: 'No support below' };
  // Roof pieces (never stackable) sit fully on tops; roofed buildings may still cantilever
  if (!docked && !family.stack && placementOf(instance) === 'Cap' && supports.some((support) => !support)) return { ok: false, reason: CAP_REASON };
  // Raised steps and ramps sit fully on a top
  if (family.raises && instance.z > 0 && supports.some((support) => !support)) return { ok: false, reason: CAP_REASON };
  for (const support of supports) {
    if (!docked && support && support !== 'plinth' && !canSupport(support)) {
      return { ok: false, reason: 'Nothing can sit on that part' };
    }
  }
  if (!docked && placementOf(instance) === 'Spanning' && !(wallSpan(instance, options) ? spanOk : hasTwoSupports(world, instance))) {
    return { ok: false, reason: 'Needs support at both ends' };
  }
  const top = worldHeight(world) + 1;
  if (strictCap(instance, options.strictCaps) && anythingAbove(world, instance, top, !!options.freeSides)) {
    return { ok: false, reason: 'Top level only' };
  }
  if (capBelow(world, instance, options.strictCaps, !!options.arcology, !!options.freeSides)) return { ok: false, reason: 'Nothing can sit over a cap' };
  if (!canSupport(instance)) {
    for (const [cellX, cellY] of cells) {
      const above = moduleAt(world, cellX, cellY, instance.z + instance.h);
      // A hand placed arch bears on its walls, not on this
      if (above && above.id !== instance.id && above.z === instance.z + instance.h && !(options.freeSides && isArch(above))) {
        return { ok: false, reason: 'Something rests on this spot' };
      }
    }
  }
  const closes = closesGap(world, instance, cells, !!options.freeSides);
  if (closes) return { ok: false, reason: closes };
  const sides = sideConflict(world, instance, !!options.freeSides);
  if (sides) return { ok: false, reason: sides };
  return { ok: true, reason: '' };
}

// Rule violations across a finished structure
export function validateStructure(world, options = {}) {
  const problems = [];
  for (const instance of world.modules.values()) {
    const result = checkPlacement(world, instance, options);
    if (!result.ok) problems.push({ id: instance.id, reason: result.reason });
  }
  return problems;
}
