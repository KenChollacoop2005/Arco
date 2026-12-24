import { ARCOLOGY_BASIC, BRIDGE_FAMILIES, OPEN_TOP_FAMILIES, OPEN_TOP_BASICS, BRIDGE_BED_SHARE, BRIDGE_RUN_MAX, BRIDGE_RIM_STEPS, BRIDGE_SPLIT, BRIDGE_BED_WALL_MM, SLOT_RING_REACH, CELL_MM } from '../config.js';
import { ARCH_FAMILY } from './catalog.js';
import { archEnds } from './supports.js';
import { SIDES, instanceCells, moduleAt, worldFromModules } from './grid.js';
import { basicPlotOf, joinsWith, lookOf, slotLayout, bridgeCode } from './plots.js';
import { makeRng, mixSeed } from './rng.js';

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

const SHARE_SALT = 0xb5a7; // keeps the bridge bed width roll apart
const TURNS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // cos and sin of each quarter turn

// Walkway axis of a bridge planter in its own frame: 1 along local x, 2 along local y
export const bridgeAxis = (instance, arch) => 1 + ((arch.rot - instance.rot) & 1);

// A world step along the walkway as a local end bit: 1 the low end, 2 the high end
function endBit(instance, bp, step) {
  const [cos, sin] = TURNS[instance.rot & 3];
  const local = [step[0] * cos + step[1] * sin, -step[0] * sin + step[1] * cos];
  return local[bp - 1] < 0 ? 1 : 2;
}

const ROW_SALT = 0x70a5; // keeps the bridge row bed roll apart

// Local unit vector of a planter turned into the world
function toWorld(instance, [x, y]) {
  const [cos, sin] = TURNS[instance.rot & 3];
  return [x * cos - y * sin, x * sin + y * cos];
}

// Seeded beds on each world side of a row's walkway: a split in cells from the row start (or null), and each bed's rim step
// A split lands on quarter cells where its bed walls clear every slot ring
function rowLayout(run, seed) {
  const rng = makeRng(mixSeed(seed >>> 0, ROW_SALT));
  const pitches = run.map((instance) => (slotLayout(instance)[0] || {}).pitch || 0);
  const reach = BRIDGE_SPLIT[1] / 2 + BRIDGE_BED_WALL_MM[0];
  const clear = (cut) => {
    const cell = Math.floor(cut);
    if (cut === cell) return true;
    const pitch = pitches[cell];
    const at = (cut - cell - 0.5) * CELL_MM;
    return [-pitch / 2, pitch / 2].every((centre) => Math.abs(at - centre) >= SLOT_RING_REACH * pitch + reach);
  };
  const cuts = [];
  for (let quarter = 2; quarter <= run.length * 4 - 2; quarter++) if (clear(quarter / 4)) cuts.push(quarter / 4);
  return [0, 1].map(() => {
    const cut = run.length > 1 && cuts.length > 0 && rng.chance(BRIDGE_SPLIT[0]) ? cuts[rng.int(0, cuts.length - 1)] : null;
    const first = rng.int(0, BRIDGE_RIM_STEPS - 1);
    const second = cut === null ? first : (first + rng.int(1, BRIDGE_RIM_STEPS - 1)) % BRIDGE_RIM_STEPS;
    return { cut, rims: [first, second] };
  });
}

// One planter's bed code from its row's layout: its two local sides, cuts in quarter cells off its middle
function localCode(instance, index, layout, bp, axis) {
  const along = Math.sign(toWorld(instance, bp === 1 ? [1, 0] : [0, 1])[axis]);
  const across = toWorld(instance, bp === 1 ? [0, 1] : [1, 0])[1 - axis];
  return bridgeCode([-1, 1].map((sign) => {
    const { cut, rims } = layout[sign * across > 0 ? 1 : 0];
    if (cut !== null && cut >= index && cut <= index + 1) return { cut: Math.round(along * (cut - index - 0.5) * 4), rims: along > 0 ? rims : [rims[1], rims[0]] };
    const rim = rims[cut !== null && cut < index ? 1 : 0];
    return { cut: null, rims: [rim, rim] };
  }));
}

const BRIDGE_BED_PLOTS = ['planter', 'hydro']; // plots that split into two sides on a bridge arch; the Scrappy hydroponic from Run M8
// Basic planters on bridge arch decks, alone or in a straight row of up to BRIDGE_RUN_MAX along the walkway
// id to {arch, bp (walkway axis), bj (joined end bits), bw (bed width, hundredths of the arch), bq (bed code), run (ids in row order)}
export function bridgeBeds(modules, bridges = archBridges(modules)) {
  const out = new Map();
  const byId = new Map(modules.map((instance) => [instance.id, instance]));
  const onArch = new Map();
  for (const [archId, status] of bridges) {
    if (!status.bridge) continue;
    for (const id of status.tops) if (BRIDGE_BED_PLOTS.includes((basicPlotOf(byId.get(id)) || {}).plot)) onArch.set(id, byId.get(archId));
  }
  const seen = new Set();
  for (const [id, arch] of onArch) {
    if (seen.has(id)) continue;
    const run = [byId.get(id)];
    seen.add(id);
    let straight = true;
    for (let index = 0; index < run.length; index++) {
      for (const other of modules) {
        if (!joinsWith(run[index], other) || !touchingSide(run[index], other)) continue;
        if (!onArch.has(other.id)) straight = false;
        else if (!seen.has(other.id)) {
          seen.add(other.id);
          run.push(other);
        }
      }
    }
    // One row along the walkway: every arch the same way, one line of cells
    const axis = arch.rot & 1;
    const cellOf = (instance) => instanceCells(instance)[0];
    straight = straight && run.length <= BRIDGE_RUN_MAX && run.every((instance) => (onArch.get(instance.id).rot & 1) === axis && cellOf(instance)[1 - axis] === cellOf(run[0])[1 - axis]);
    if (!straight) continue;
    run.sort((first, second) => cellOf(first)[axis] - cellOf(second)[axis]);
    const seed = lookOf(run[0]) ?? run[0].seed;
    const bw = Math.round(makeRng(mixSeed(seed >>> 0, SHARE_SALT)).range(...BRIDGE_BED_SHARE) * 100);
    const step = axis === 0 ? [1, 0] : [0, 1];
    const layout = rowLayout(run, seed);
    run.forEach((instance, index) => {
      const bp = bridgeAxis(instance, onArch.get(instance.id));
      let bj = 0;
      if (index > 0) bj |= endBit(instance, bp, step.map((value) => -value));
      if (index < run.length - 1) bj |= endBit(instance, bp, step);
      const bq = localCode(instance, index, layout, bp, axis);
      out.set(instance.id, { arch: onArch.get(instance.id), bp, bj, bw, bq, run: run.map((member) => member.id) });
    });
  }
  return out;
}

// Planters with the bridge look: planter id to its arch
export const bridgePlanters = (modules, bridges = archBridges(modules)) => new Map([...bridgeBeds(modules, bridges)].map(([id, entry]) => [id, entry.arch]));

// A planter with its bridge bed fields set, or cleared when it has none
export function withBridgeFields(instance, entry) {
  const fields = entry ? { bp: entry.bp, bj: entry.bj, bw: entry.bw, bq: entry.bq } : {};
  const keys = ['bp', 'bj', 'bw', 'bq'];
  if (keys.every((key) => (instance[key] || 0) === (fields[key] || 0))) return instance;
  const fitted = { ...instance, ...fields };
  for (const key of keys) if (!fields[key]) delete fitted[key];
  return fitted;
}

// One plot as it is drawn among these modules, bridge bed fields included
export function bridgeFitted(modules, instance) {
  return withBridgeFields(instance, bridgeBeds(modules).get(instance.id));
}

// Ids of arches that count as bridges
export const bridgeArchIds = (modules, world = null) => new Set([...archBridges(modules, world)].filter(([, status]) => status.bridge).map(([id]) => id));
