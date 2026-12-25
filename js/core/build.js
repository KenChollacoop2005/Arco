import { emptyWiring, keepWiring, mapWiring, withoutBrokenLines } from './wiring.js';
import { settleJoins } from './mainjoin.js';
import { CELL_MM, STORY_MM, MAX_MODULES } from '../config.js';
import { columnTop, footprintCells, footprintSize, worldFromModules, worldHeight, instanceCells, instanceInZone, moduleAt, SIDES } from './grid.js';
import { FAMILIES, isDocked, normalizeVariant } from './catalog.js';
import { checkPlacement, validateStructure, reopenSides } from './placement.js';
import { frontageReason } from './frontage.js';
import { ARCH_FAMILIES, archEnds } from './supports.js';
import { markArch } from './stream.js';
import { facingProblem, CLIMB_FAMILIES, LEAN_FAMILIES } from './climbs.js';

// Platform masks redone only beside the changed modules
function reopenNear(modules, changed, keepIds = []) {
  const near = new Set();
  for (const instance of changed) {
    for (const [cellX, cellY] of instanceCells(instance)) {
      for (let level = instance.z; level < instance.z + instance.h; level++) near.add(`${cellX},${cellY},${level}`);
    }
  }
  const beside = (instance) => instanceCells(instance).some(([cellX, cellY]) => SIDES.some(([stepX, stepY]) => near.has(`${cellX + stepX},${cellY + stepY},${instance.z + instance.h - 1}`)));
  const fresh = new Map(reopenSides(modules).map((instance) => [instance.id, instance]));
  const keep = new Set(keepIds);
  const changedIds = new Set(changed.map((instance) => instance.id));
  return modules.map((instance) => (!keep.has(instance.id) && (changedIds.has(instance.id) || beside(instance)) ? fresh.get(instance.id) : instance));
}

const UNDO_LIMIT = 100; // most steps kept for undo
const RAY_SLACK_MM = 0.5; // a level counts as visible this far under the surface hit
const RESTS_REASON = 'Something rests on this part'; // draft UI copy
const DISABLED_REASON = 'This part is switched off for now'; // draft UI copy
const LOCKED_REASON = 'This part anchors the site and stays put'; // draft UI copy
const SITE_PLINTH_REASON = 'A moved site piece has to sit on another module'; // draft UI copy
const BLOCKS_REASON = 'That would block steps or a strut beside it'; // draft UI copy
const FACING_FAMILIES = [...CLIMB_FAMILIES, ...LEAN_FAMILIES];

// Placement rules plus the facing of steps, ramps, struts and buttresses
function allowed(world, instance, options) {
  const result = checkPlacement(world, instance, { ...options, freeSides: true });
  if (!result.ok) return result;
  const reason = facingProblem(world, instance);
  if (reason) return { ok: false, reason };
  // Arcology: an amenity's entrance face stays open
  const front = options.arcology ? frontageReason([...world.modules.values()], instance) : '';
  if (front) return { ok: false, reason: front };
  return result;
}

// Ids of facing pieces that face wrong in a list
function badFacing(list) {
  const world = worldFromModules(list);
  return new Set(list.filter((instance) => FACING_FAMILIES.includes(instance.family) && facingProblem(world, instance)).map((instance) => instance.id));
}

// Removal ids plus struts and buttresses left leaning on nothing
export function withLeaners(list, ids) {
  const gone = new Set(ids);
  const leaners = list.filter((instance) => LEAN_FAMILIES.includes(instance.family));
  if (leaners.length === 0) return [...gone];
  const fine = new Set(leaners.filter((instance) => !facingProblem(worldFromModules(list), instance)).map((instance) => instance.id));
  for (let grew = true; grew; ) {
    grew = false;
    const world = worldFromModules(list.filter((instance) => !gone.has(instance.id)));
    for (const instance of leaners) {
      if (gone.has(instance.id) || !fine.has(instance.id) || !facingProblem(world, instance)) continue;
      gone.add(instance.id);
      grew = true;
    }
  }
  return list.filter((instance) => gone.has(instance.id)).map((instance) => instance.id);
}

// Footprint origin cell that centers it on a point
export function snapOrigin(xMm, yMm, footprintId, rot) {
  const [sizeX, sizeY] = footprintSize(footprintId, rot);
  return [Math.round(xMm / CELL_MM - sizeX / 2) + 0, Math.round(yMm / CELL_MM - sizeY / 2) + 0];
}

// Lowest level where the footprint clears every column
export function restLevel(world, footprintId, rot, originX, originY) {
  const top = worldHeight(world);
  return Math.max(...footprintCells(footprintId, rot).map(([cellX, cellY]) => columnTop(world, originX + cellX, originY + cellY, top)));
}

// Levels where the footprint is free for its height and something holds it, low to high
export function restLevels(world, footprintId, rot, originX, originY, height) {
  const cells = footprintCells(footprintId, rot).map(([cellX, cellY]) => [originX + cellX, originY + cellY]);
  const levels = [];
  for (let level = 0; level <= worldHeight(world); level++) {
    const free = cells.every(([cellX, cellY]) => Array.from({ length: height }, (unused, step) => moduleAt(world, cellX, cellY, level + step)).every((other) => !other));
    const held = level === 0 || cells.some(([cellX, cellY]) => {
      const below = moduleAt(world, cellX, cellY, level - 1);
      return !!below && below.z + below.h === level;
    });
    if (free && held) levels.push(level);
  }
  return levels;
}

// Rest level at or under a wanted level, then stepped by shift within the column
export function pickLevel(levels, wanted, shift = 0) {
  if (levels.length === 0) return wanted;
  let index = levels.length - 1;
  while (index > 0 && levels[index] > wanted) index--;
  return levels[Math.max(0, Math.min(levels.length - 1, index + shift))];
}

// Levels where an arch meets a module at both ends and its own cells are free, low to high
export function archLevels(world, instance) {
  const cells = instanceCells(instance);
  const levels = [];
  for (let level = 0; level <= worldHeight(world); level++) {
    const walls = archEnds(cells, instance.rot).every(([cellX, cellY]) => {
      const other = moduleAt(world, cellX, cellY, level);
      return !!other && other.id !== instance.id;
    });
    if (walls && cells.every(([cellX, cellY]) => !moduleAt(world, cellX, cellY, level))) levels.push(level);
  }
  return levels;
}

// An arch marked when it stands over the stream
function markWet(instance, stream) {
  if (!ARCH_FAMILIES.includes(instance.family)) return instance;
  return markArch(stream, instance);
}

// Lowest level where a docked bridge meets two docks
export function dockLevel(world, instance, cap = MAX_MODULES) {
  for (let level = instance.z; level <= worldHeight(world); level++) {
    if (checkPlacement(world, { ...instance, z: level }, { cap, freeSides: true }).ok) return level;
  }
  return instance.z;
}

export const nextRot = (rot) => (rot + 1) & 3;

// Wiring without any line or cut that touches one of the ids
export function withoutLinesOf(wiring, ids) {
  const gone = new Set(ids);
  return mapWiring(wiring, (id) => (gone.has(id) ? null : id));
}

// Grow keeps every current module and never makes one unit
export function growOptions(choices, modules, zone = null) {
  const options = { ...choices, scale: choices.scale === 'unit' ? 'block' : choices.scale, budget: 0, budgetMin: 0, locked: modules.map((instance) => ({ ...instance })) };
  if (zone) Object.assign(options, { zone, seed: zoneSeed(choices.seed, zone) });
  return options;
}

// Roof and cap pieces Grow here may clear to build over
export const CLUTTER_FAMILIES = ['smallpump', 'pumptank', 'tank', 'raincatcher', 'solar', 'turbine', 'antenna', 'vent', 'skylight'];

// True when other sits directly on top of piece
function restsOn(other, piece) {
  if (other.z !== piece.z + piece.h) return false;
  const under = new Set(instanceCells(piece).map(([x, y]) => x + ',' + y));
  return instanceCells(other).some(([x, y]) => under.has(x + ',' + y));
}

// Base for a grow, minus replaced roof clutter
export function growBase(modules, zone, replace) {
  if (!replace || !zone) return { base: modules, removed: [] };
  const removed = new Set(modules.filter((instance) => CLUTTER_FAMILIES.includes(instance.family) && instance.z > 0 && instanceInZone(instance, zone)).map((instance) => instance.id));
  // A piece stays when anything that stays rests on it
  for (let changed = true; changed; ) {
    changed = false;
    for (const piece of modules) {
      if (!removed.has(piece.id) || !modules.some((other) => !removed.has(other.id) && restsOn(other, piece))) continue;
      removed.delete(piece.id);
      changed = true;
    }
  }
  return { base: modules.filter((instance) => !removed.has(instance.id)), removed: [...removed] };
}

// Ids a grow added; null when it only cleared clutter, so nothing should land
export function grownIds(base, grown, removed = []) {
  const known = new Set(base.map((instance) => instance.id));
  const added = new Set(grown.filter((instance) => !known.has(instance.id)).map((instance) => instance.id));
  return added.size === 0 && removed.length > 0 ? null : added;
}

// Grow here zone: a sphere of whole cells around a point in mm
export const growZone = (point, cells) => ({ center: point.slice(0, 3), radius: cells * CELL_MM });

// Seed of a Grow here press: the seed text plus the zone's cell and story
export const zoneSeed = (seed, zone) => `${seed}@${Math.floor(zone.center[0] / CELL_MM)},${Math.floor(zone.center[1] / CELL_MM)},${Math.floor(zone.center[2] / STORY_MM)}`;

// Centre of the cell and story holding a point in mm
export const zoneCenter = (point) => [(Math.floor(point[0] / CELL_MM) + 0.5) * CELL_MM, (Math.floor(point[1] / CELL_MM) + 0.5) * CELL_MM, (Math.floor(Math.max(0, point[2]) / STORY_MM) + 0.5) * STORY_MM];

export function createBuild(initial = [], { cap = MAX_MODULES, stream = null } = {}) {
  let modules = initial.slice();
  let placeCap = cap;
  let placeStream = stream;
  let undoStack = [];
  let redoStack = [];
  // Manual connections and cuts, kept in the same history as the modules
  let wiring = emptyWiring();
  // Puzzle rules: locked ids, kept masks, cut lines
  let rules = { locked: new Set(), keepMasks: false, idBase: 0, cutLines: false, arcology: false };
  // Module picked up to move; placement checks leave it out
  let lifted = null;
  // Wiring from before a pick-up cut the lifted module's lines
  let liftedWiring = null;
  const cutFor = (ids) => (rules.cutLines ? withoutLinesOf(wiring, ids) : undefined);
  // A cancelled pick-up gets its lines back
  function unlift() {
    if (liftedWiring) wiring = liftedWiring;
    liftedWiring = null;
    lifted = null;
  }
  const standing = () => (lifted === null ? modules : modules.filter((instance) => instance.id !== lifted));
  const near = (list, changed, keepIds) => (rules.keepMasks ? list : reopenNear(list, changed, keepIds));
  const lockedIn = (ids) => ids.some((id) => rules.locked.has(id));
  // Puzzle site pieces have ids under the piece base
  const isSite = (id) => rules.idBase > 0 && id < rules.idBase;
  // A lifted piece put back on its own cell, turned or not
  const onOwnSpot = (id, instance) => {
    const own = modules.find((entry) => entry.id === id);
    return !!own && own.x === instance.x && own.y === instance.y && own.z === instance.z;
  };

  // Wiring follows the modules it names; a strict keep also needs them unmoved
  function commit(next, nextWiring = keepWiring(wiring, modules, next)) {
    // Drawn lines a change breaks go in the same undo step, so no outline outlives its line
    const checked = rules.arcology || rules.cutLines ? withoutBrokenLines(nextWiring, next, modules, { covers: rules.arcology }) : { wiring: nextWiring, removed: 0 };
    undoStack.push({ modules, wiring: liftedWiring || wiring });
    liftedWiring = null;
    if (undoStack.length > UNDO_LIMIT) undoStack.shift();
    redoStack = [];
    modules = next;
    wiring = checked.wiring;
    if (checked.removed > 0 && rules.covered) rules.covered(checked.removed);
  }

  // Main joins after a change in the Arcology; a pump whose join changes loses its lines (Run M13)
  function withJoins(next, ids, nextWiring) {
    if (!rules.arcology) return [next, nextWiring];
    const settled = settleJoins(next, ids);
    if (settled === next) return [next, nextWiring];
    const before = new Map(next.map((instance) => [instance.id, instance]));
    const changed = settled.filter((instance) => before.get(instance.id) !== instance).map((instance) => instance.id);
    return [settled, withoutLinesOf(nextWiring || keepWiring(wiring, modules, settled), changed)];
  }

  const problemIds = (list) => new Set(validateStructure(worldFromModules(list), { freeSides: true, arcology: rules.arcology }).map((problem) => problem.id));

  // True when a change breaks a module that was fine
  function breaksOthers(next, skipId) {
    return brokenBy(next, skipId).length > 0;
  }
  // Modules a change would leave broken that were fine before
  function brokenBy(next, skipId) {
    const before = problemIds(modules);
    return [...problemIds(next)].filter((id) => id !== skipId && !before.has(id));
  }

  function check(instance) {
    return allowed(worldFromModules(modules), instance, { cap: placeCap, stream: placeStream, arcology: rules.arcology });
  }

  // True when a change turns a facing piece that was fine into a bad one
  function blocksFacing(next, skipId) {
    const before = badFacing(modules);
    for (const id of badFacing(next)) {
      if (id !== skipId && !before.has(id)) return true;
    }
    return false;
  }

  return {
    get modules() {
      return modules;
    },
    get wiring() {
      return wiring;
    },
    // New wiring as one undo step; false when nothing changed
    setWiring(next) {
      if (next === wiring) return false;
      commit(modules, next);
      return true;
    },
    // A drawn line taken out while its end is carried; no undo step until it lands
    holdWiring(next) {
      if (liftedWiring || lifted !== null) return false;
      liftedWiring = wiring;
      wiring = next;
      return true;
    },
    // A cancelled line pick-up puts the line back
    releaseWiring() {
      if (!liftedWiring || lifted !== null) return false;
      wiring = liftedWiring;
      liftedWiring = null;
      return true;
    },
    holdingWiring: () => !!liftedWiring && lifted === null,
    // Most modules Build may place
    setCap(next) {
      placeCap = next;
    },
    // The plinth's stream, which only wheels and arches may stand on
    setStream(next) {
      placeStream = next || null;
    },
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    // Snapped candidate under a point in mm
    ghost(variant, xMm, yMm, rot, options = {}) {
      const turn = rot & 3;
      const [originX, originY] = snapOrigin(xMm, yMm, variant.fp, turn);
      return this.ghostCell(variant, originX, originY, turn, options);
    },
    // Candidate at an origin cell and wanted level
    ghostCell(variant, originX, originY, rot, { level = null, shift = 0, at } = {}) {
      const turn = rot & 3;
      const world = worldFromModules(standing());
      const top = restLevel(world, variant.fp, turn, originX, originY);
      const instance = { ...normalizeVariant(variant), x: originX, y: originY, z: top, rot: turn };
      if (isDocked(instance) && level === null) instance.z = dockLevel(world, instance, placeCap);
      if (ARCH_FAMILIES.includes(instance.family)) {
        // An arch sits where both its ends meet a module, highest first
        const levels = archLevels(world, instance);
        const wanted = at !== undefined ? at : level !== null ? level : levels.length > 0 ? levels[levels.length - 1] : instance.z;
        instance.z = pickLevel(levels, wanted, shift);
      } else if (level !== null || shift !== 0) instance.z = pickLevel(restLevels(world, variant.fp, turn, originX, originY, instance.h), level === null ? instance.z : level, shift);
      markWet(instance, placeStream);
      if (FAMILIES[instance.family].disabled) return { instance, ok: false, reason: DISABLED_REASON };
      if (lifted !== null && isSite(lifted) && instance.z === 0 && !onOwnSpot(lifted, instance)) return { instance, ok: false, reason: SITE_PLINTH_REASON };
      let result = allowed(world, instance, { cap: placeCap, stream: placeStream, arcology: rules.arcology });
      // Steps and struts turn to face what they climb to or lean on
      if (!result.ok && FACING_FAMILIES.includes(instance.family) && checkPlacement(world, instance, { cap: placeCap, stream: placeStream, freeSides: true, arcology: rules.arcology }).ok) {
        for (let step = 1; step < 4; step++) {
          const turned = { ...instance, rot: (turn + step) & 3 };
          turned.z = level === null && shift === 0 ? restLevel(world, variant.fp, turned.rot, originX, originY) : instance.z;
          if (allowed(world, turned, { cap: placeCap, stream: placeStream, arcology: rules.arcology }).ok) return { instance: turned, ok: true, reason: '' };
        }
      }
      if (result.ok && blocksFacing([...standing(), { ...instance, id: -1 }], -1)) result = { ok: false, reason: BLOCKS_REASON };
      return { instance, ok: result.ok, reason: result.reason };
    },
    // Candidate along a pointer ray {origin, direction} in mm: the highest level the ray crosses
    // where the module would rest, down to the visible surface at floorMm; ok ones first
    ghostOnRay(variant, ray, rot, floorMm = 0) {
      const [originX, originY, originZ] = ray.origin;
      const [stepX, stepY, stepZ] = ray.direction;
      if (stepZ >= 0) return null;
      let refused = null;
      for (let level = worldHeight(worldFromModules(standing())); level >= 0 && level * STORY_MM >= floorMm - RAY_SLACK_MM; level--) {
        const reach = (level * STORY_MM - originZ) / stepZ;
        if (reach < 0) continue;
        const candidate = this.ghost(variant, originX + stepX * reach, originY + stepY * reach, rot, { at: level });
        if (candidate.instance.z !== level) continue;
        if (candidate.ok) return candidate;
        refused = refused || candidate;
      }
      return refused;
    },
    place(spec) {
      const instance = markWet({ ...normalizeVariant(spec), x: spec.x, y: spec.y, z: spec.z, rot: spec.rot & 3 }, placeStream);
      if (FAMILIES[instance.family].disabled) return { ok: false, reason: DISABLED_REASON };
      const result = check(instance);
      if (!result.ok) return { ok: false, reason: result.reason };
      instance.id = Math.max(0, rules.idBase - 1, ...modules.map((placed) => placed.id)) + 1;
      if (blocksFacing([...modules, instance], instance.id)) return { ok: false, reason: BLOCKS_REASON };
      // A new piece may lock in extra fields, such as an Arcology look
      if (rules.stamp) Object.assign(instance, rules.stamp(instance));
      // The placed module keeps its saved mask; neighbours adapt
      commit(...withJoins(near([...modules, instance], [instance], [instance.id]), [instance.id]));
      return { ok: true, reason: '', id: instance.id };
    },
    // Picks a placed module up to move it; refused for anchors and supports
    lift(id) {
      const current = modules.find((instance) => instance.id === id);
      if (!current) return { ok: false, reason: '' };
      if (lockedIn([id])) return { ok: false, reason: LOCKED_REASON };
      if (breaksOthers(modules.filter((instance) => instance.id !== id), 0)) return { ok: false, reason: RESTS_REASON };
      lifted = id;
      if (rules.cutLines) {
        liftedWiring = wiring;
        wiring = withoutLinesOf(wiring, [id]);
      }
      const cut = !!liftedWiring && (wiring.connections.length !== liftedWiring.connections.length || wiring.cuts.length !== liftedWiring.cuts.length);
      return { ok: true, reason: '', instance: current, cut };
    },
    // Puts a lifted module down without moving it
    drop() {
      unlift();
    },
    lifted: () => lifted,
    // Moves a placed module to a new spot as one step, keeping its id
    move(id, spec) {
      const current = modules.find((instance) => instance.id === id);
      if (!current) return { ok: false, reason: '' };
      if (lockedIn([id])) return { ok: false, reason: LOCKED_REASON };
      const moved = markWet({ ...current, x: spec.x, y: spec.y, z: spec.z, rot: spec.rot & 3 }, placeStream);
      // A site piece that moves stays marked; undo and reset drop the mark with the step
      if (isSite(id) && (moved.x !== current.x || moved.y !== current.y || moved.z !== current.z || moved.rot !== (current.rot & 3))) {
        // Turning in place is allowed anywhere; a new spot must be on a module
        const sameCell = moved.x === current.x && moved.y === current.y && moved.z === current.z;
        if (moved.z === 0 && !sameCell) return { ok: false, reason: SITE_PLINTH_REASON };
        moved.siteMoved = 1;
      }
      const rest = modules.filter((instance) => instance.id !== id);
      const result = allowed(worldFromModules(rest), { ...moved, id: 0 }, { ignoreCap: true, stream: placeStream, arcology: rules.arcology });
      if (!result.ok) return { ok: false, reason: result.reason };
      const next = [...rest, moved];
      if (breaksOthers(next, id)) return { ok: false, reason: RESTS_REASON };
      if (blocksFacing(next, id)) return { ok: false, reason: BLOCKS_REASON };
      lifted = null;
      commit(...withJoins(near(next, [current, moved], [id]), [id], cutFor([id])));
      return { ok: true, reason: '', id };
    },
    remove(chosen) {
      const ids = withLeaners(modules, chosen);
      const next = modules.filter((instance) => !ids.includes(instance.id));
      if (next.length === modules.length) return { ok: false, reason: '' };
      if (lockedIn(ids)) return { ok: false, reason: LOCKED_REASON };
      if (breaksOthers(next, 0)) return { ok: false, reason: RESTS_REASON };
      if (ids.includes(lifted)) lifted = null;
      commit(...withJoins(near(next, modules.filter((instance) => ids.includes(instance.id))), ids, cutFor(ids)));
      return { ok: true, reason: '', removed: ids };
    },
    // Quarter turn of a placed module, in place
    rotate(id) {
      const current = modules.find((instance) => instance.id === id);
      if (!current) return { ok: false, reason: '' };
      if (lockedIn([id])) return { ok: false, reason: LOCKED_REASON };
      const turned = { ...current, rot: nextRot(current.rot) };
      if (isSite(id)) turned.siteMoved = 1;
      const rest = modules.filter((instance) => instance.id !== id);
      // Turning keeps the count, so the cap never refuses it
      const result = allowed(worldFromModules(rest), { ...turned, id: 0 }, { ignoreCap: true, stream: placeStream });
      if (!result.ok) return { ok: false, reason: result.reason };
      const front = rules.arcology ? frontageReason(rest, turned) : '';
      if (front) return { ok: false, reason: front };
      const next = modules.map((instance) => (instance.id === id ? turned : instance));
      if (breaksOthers(next, id)) return { ok: false, reason: RESTS_REASON };
      if (blocksFacing(next, id)) return { ok: false, reason: BLOCKS_REASON };
      commit(...withJoins(near(next, [current, turned]), [id], cutFor([id])));
      return { ok: true, reason: '' };
    },
    // Swap in a whole structure as one step
    replace(list) {
      const copies = list.map((instance) => ({ ...instance }));
      commit(rules.keepMasks ? copies : reopenSides(copies), keepWiring(wiring, modules, copies, true));
    },
    // Clears everything but locked modules
    clear() {
      const next = modules.filter((instance) => rules.locked.has(instance.id));
      if (next.length === modules.length) return false;
      commit(next);
      return true;
    },
    // Whole state, to park one build while another is shown
    snapshot: () => ({ modules, wiring: liftedWiring || wiring, undoStack, redoStack, cap: placeCap, stream: placeStream, rules }),
    restore(state) {
      lifted = null;
      liftedWiring = null;
      ({ modules, undoStack, redoStack, cap: placeCap, stream: placeStream, rules } = state);
      wiring = state.wiring || emptyWiring();
    },
    // Puzzle rules; locked ids can be selected but never moved or removed
    setRules({ locked = [], keepMasks = false, idBase = 0, cutLines = false, arcology = false, stamp = null, covered = null } = {}) {
      rules = { locked: new Set(locked), keepMasks, idBase, cutLines, arcology, stamp, covered };
    },
    isLocked: (id) => rules.locked.has(id),
    // Modules that would be left without support if these left
    restingOn(chosen) {
      const ids = withLeaners(modules, chosen);
      return brokenBy(modules.filter((instance) => !ids.includes(instance.id)), 0);
    },
    // What a removal takes with it: struts and buttresses that lean on it
    removalOf: (ids) => withLeaners(modules, ids),
    undo() {
      unlift();
      if (undoStack.length === 0) return false;
      redoStack.push({ modules, wiring });
      ({ modules, wiring } = undoStack.pop());
      return true;
    },
    redo() {
      unlift();
      if (redoStack.length === 0) return false;
      undoStack.push({ modules, wiring });
      ({ modules, wiring } = redoStack.pop());
      return true;
    },
  };
}
