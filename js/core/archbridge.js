import { ARCOLOGY_BASIC, BRIDGE_FAMILIES, OPEN_TOP_FAMILIES, OPEN_TOP_BASICS } from '../config.js';
import { ARCH_FAMILY } from './catalog.js';
import { archEnds } from './supports.js';
import { SIDES, instanceCells, moduleAt, worldFromModules } from './grid.js';
import { basicPlotOf, joinsWith } from './plots.js';

const BODY_FIELDS = ['family', 'fp', 'h', 'seed']; // fields that fix a basic piece's body

// Arcology basic piece id of a module, or null
const basicIdOf = (instance) => (ARCOLOGY_BASIC.find((entry) => BODY_FIELDS.every((field) => instance[field] === entry[field])) || {}).id || null;

// True for a piece with no full wall that nothing can be built on
export function isOpenTop(instance) {
  if (BRIDGE_FAMILIES.includes(instance.family)) return false;
  const basic = basicIdOf(instance);
  return basic ? OPEN_TOP_BASICS.includes(basic) : OPEN_TOP_FAMILIES.includes(instance.family);
}

const holds = (instance, [cellX, cellY], level) => instance.z <= level && level < instance.z + instance.h && instanceCells(instance).some(([x, y]) => x === cellX && y === cellY);

// Modules resting on an arch's deck
function topsOf(modules, arch) {
  const cells = instanceCells(arch);
  return modules.filter((other) => other.z === arch.z + arch.h && instanceCells(other).some(([x, y]) => cells.some(([cellX, cellY]) => cellX === x && cellY === y)));
}

// Modules touching one face to face: beside, above or below
function touching(world, instance) {
  const found = new Set();
  const add = (x, y, level) => {
    const other = moduleAt(world, x, y, level);
    if (other && other.id !== instance.id) found.add(other);
  };
  for (const [cellX, cellY] of instanceCells(instance)) {
    for (let level = instance.z; level < instance.z + instance.h; level++) for (const [stepX, stepY] of SIDES) add(cellX + stepX, cellY + stepY, level);
    add(cellX, cellY, instance.z - 1);
    add(cellX, cellY, instance.z + instance.h);
  }
  return found;
}

// True when two modules touch through others, without the skipped ones
function linked(world, from, to, skipped) {
  const seen = new Set([from.id]);
  const queue = [from];
  while (queue.length > 0) {
    const instance = queue.pop();
    if (instance.id === to.id) return true;
    for (const other of touching(world, instance)) {
      if (seen.has(other.id) || skipped.has(other.id)) continue;
      seen.add(other.id);
      queue.push(other);
    }
  }
  return false;
}

// Each arch's bridge status: { bridge, reason, ends, tops, blocker }
// reason: null, 'built-on' (blocker is the walled or stackable piece), 'linked' or 'one-side'
export function archBridges(modules, world = null) {
  const out = new Map();
  const arches = modules.filter((instance) => instance.family === ARCH_FAMILY);
  if (arches.length === 0) return out;
  const grid = world || worldFromModules(modules);
  const bridges = modules.filter((instance) => BRIDGE_FAMILIES.includes(instance.family)).map((instance) => instance.id);
  for (const arch of arches) {
    const ends = archEnds(instanceCells(arch), arch.rot).map((cell) => modules.find((other) => other.family !== ARCH_FAMILY && holds(other, cell, arch.z)) || null);
    const tops = topsOf(modules, arch);
    const blocker = tops.find((other) => !isOpenTop(other)) || null;
    const status = { bridge: false, reason: null, ends: ends.map((end) => (end ? end.id : null)), tops: tops.map((other) => other.id), blocker: blocker ? blocker.id : null };
    if (!ends[0] || !ends[1] || ends[0] === ends[1]) status.reason = ends[0] && ends[0] === ends[1] ? 'linked' : 'one-side';
    else if (blocker) status.reason = 'built-on';
    else if (linked(grid, ends[0], ends[1], new Set([arch.id, ...bridges]))) status.reason = 'linked';
    else status.bridge = true;
    out.set(arch.id, status);
  }
  return out;
}

const touchingSide = (first, second) => instanceCells(first).some(([x, y]) => instanceCells(second).some(([otherX, otherY]) => Math.abs(otherX - x) + Math.abs(otherY - y) === 1));

// Basic planters standing alone on a bridge arch's deck: planter id to the arch
export function bridgePlanters(modules, bridges = archBridges(modules)) {
  const out = new Map();
  const byId = new Map(modules.map((instance) => [instance.id, instance]));
  for (const [archId, status] of bridges) {
    if (!status.bridge) continue;
    for (const id of status.tops) {
      const top = byId.get(id);
      if ((basicPlotOf(top) || {}).plot !== 'planter') continue;
      if (modules.some((other) => joinsWith(top, other) && touchingSide(top, other))) continue;
      out.set(id, byId.get(archId));
    }
  }
  return out;
}

// Ids of arches that count as bridges
export const bridgeArchIds = (modules, world = null) => new Set([...archBridges(modules, world)].filter(([, status]) => status.bridge).map(([id]) => id));
