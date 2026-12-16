import { ARCOLOGY_BASIC, ARCOLOGY_CORE, ARCOLOGY_PLAN_PORTS, PIECE_ID_BASE } from '../config.js';
import { normalizeVariant } from './catalog.js';
import { variantKey } from './grid.js';
import { instanceMounts, OLD_HUB_PORTS, V2_HUB_PORTS } from './mounts.js';
import { cleanPlan, planModules, basicById, coreCellOf, withArcologyRules, arcologySeedText, chainFrom, migratePlan } from './arcology.js';
import { serviceBase, checkWiring, endKey, pairKey } from './wiring.js';
import { structureResults } from './residents.js';
import { prewire } from './prewire.js';

const FULL_FACADE = 15; // mask with every side a facade
const OLD_CORE_STORIES = 2; // the Core's height before Run F4E
const FIRST_VERSION = 1; // port version of a plan that has none
const F4E_VERSION = 2; // port version from Run F4E: new basic keys, the one story Core

// Old key of each basic piece whose ports changed in Run F4E, to its id
const oldKeys = () => new Map(ARCOLOGY_BASIC.filter((entry) => entry.ports).map((entry) => [variantKey(normalizeVariant({ family: entry.family, fp: entry.fp, h: entry.h, seed: entry.seed, mask: entry.mask ?? FULL_FACADE, roof: false })), entry.id]));

// Port version of a plan
const versionOf = (plan) => plan.ports || FIRST_VERSION;

// True when a plan has older ports than the current version
export const needsPorts = (plan) => !!plan && plan.ports !== ARCOLOGY_PLAN_PORTS;

// The two story Core of a plan, as it was before Run F4E
function oldCore(cell) {
  const variant = normalizeVariant({ family: ARCOLOGY_CORE.family, fp: ARCOLOGY_CORE.fp, h: OLD_CORE_STORIES, seed: ARCOLOGY_CORE.seed, mask: FULL_FACADE, hub: 1 });
  return { ...variant, id: ARCOLOGY_CORE.id, x: cell[0], y: cell[1], z: 0, rot: ARCOLOGY_CORE.rot };
}

const gap = (first, second) => Math.hypot(...first.position.map((value, axis) => value - second.position[axis]));

// Old and new world ports of every module whose ports changed, by id
function changedPorts(plan, modules, keys, version) {
  const changed = new Map();
  const byId = new Map(modules.map((instance) => [instance.id, instance]));
  plan.pieces.forEach((piece, index) => {
    const id = PIECE_ID_BASE + index;
    if (!keys.has(piece.key) || !byId.has(id)) return;
    const now = byId.get(id);
    const { ps, ...before } = now;
    changed.set(id, { before: instanceMounts(before), after: instanceMounts(now) });
  });
  const cell = coreCellOf(plan);
  if (!cell) return changed;
  const before = version < F4E_VERSION ? instanceMounts(oldCore(cell), OLD_HUB_PORTS) : instanceMounts(byId.get(ARCOLOGY_CORE.id), V2_HUB_PORTS);
  changed.set(ARCOLOGY_CORE.id, { before, after: instanceMounts(byId.get(ARCOLOGY_CORE.id)) });
  return changed;
}

// New port for an old line end: same type, same side first, then nearest, with room left; null when none
function newEnd(end, changed, used) {
  const entry = changed.get(end.module);
  if (!entry) return end;
  const old = entry.before[end.index];
  if (!old) return null;
  const options = entry.after.filter((port) => port.type === old.type).sort((first, second) => (first.side !== old.side) - (second.side !== old.side) || gap(first, old) - gap(second, old));
  const port = options.find((option) => (used.get(endKey(option)) || 0) < option.capacity);
  if (!port) return null;
  used.set(endKey(port), (used.get(endKey(port)) || 0) + 1);
  return { module: port.module, index: port.index };
}

// Planner lines that rejoin what a dropped line joined: a chain from the Core, else a direct line
function redrawn(modules, wiring, targets, seed) {
  if (targets.length === 0) return { added: [], missed: [] };
  const ruled = withArcologyRules(modules.map((instance) => ({ ...instance })));
  const base = serviceBase(ruled);
  const seedText = arcologySeedText(seed);
  // Old power rule: the lines rejoin what they joined when the plan was saved
  const offered = prewire(base, structureResults(ruled, seedText, {}, { base, oldPower: true }).services, seedText, { oldPower: true }).connections;
  const have = new Set(wiring.connections.map((line) => pairKey(line.a, line.b)));
  const pathOf = (target, lines) => {
    const typed = lines.filter((line) => line.type === target.type);
    if (target.a === ARCOLOGY_CORE.id || target.b === ARCOLOGY_CORE.id) return chainFrom(typed, ARCOLOGY_CORE.id, target.a === ARCOLOGY_CORE.id ? target.b : target.a);
    const direct = typed.filter((line) => [line.a.module, line.b.module].sort().join() === [target.a, target.b].sort().join());
    return direct.length > 0 ? direct.slice(0, 1) : null;
  };
  const chosen = new Set();
  for (const target of targets) for (const line of pathOf(target, offered) || []) if (!have.has(pairKey(line.a, line.b))) chosen.add(line);
  let added = offered.filter((line) => chosen.has(line));
  // New lines that break a rule drop out; the player's own lines stay as they were
  for (;;) {
    const checked = checkWiring(base, { connections: [...wiring.connections, ...added], cuts: wiring.cuts }).connections.slice(wiring.connections.length);
    if (checked.every((result) => result.ok)) break;
    added = added.filter((line, index) => checked[index].ok);
  }
  const all = [...wiring.connections, ...added];
  return { added, missed: targets.filter((target) => !pathOf(target, all)) };
}

// Moved lines that no longer pass are dropped and rejoined by the planner; lines to unseen owned pieces are kept as moved
function repairLines(plan, seed, groups, touched) {
  const modules = planModules(plan, groups);
  const known = new Set(modules.map((instance) => instance.id));
  const base = serviceBase(withArcologyRules(modules.map((instance) => ({ ...instance }))));
  const results = checkWiring(base, plan.wires).connections;
  const gone = [];
  const connections = plan.wires.connections.filter((line, index) => {
    const mine = touched(line) && known.has(line.a.module) && known.has(line.b.module);
    if (!mine || results[index].ok) return true;
    gone.push({ a: line.a.module, b: line.b.module, type: line.type });
    return false;
  });
  const unique = gone.filter((target, index) => gone.findIndex((other) => other.type === target.type && [other.a, other.b].sort().join() === [target.a, target.b].sort().join()) === index);
  const wires = { connections, cuts: plan.wires.cuts };
  const fresh = redrawn(modules, wires, unique, seed);
  return { plan: { ...plan, wires: { connections: [...connections, ...fresh.added], cuts: plan.wires.cuts } }, failed: gone.length, redrawn: fresh.added.length, dropped: fresh.missed };
}

// Line ends moved to the new ports and old keys renamed; lines with no matching port are dropped
function remapPorts(plan, groups) {
  const version = versionOf(plan);
  const keys = version < F4E_VERSION ? oldKeys() : new Map();
  const pieces = plan.pieces.map((piece) => (keys.has(piece.key) ? { ...piece, key: basicById(keys.get(piece.key)).key } : piece));
  const next = { ...plan, pieces, ports: ARCOLOGY_PLAN_PORTS };
  const changed = changedPorts(plan, planModules(next, groups), keys, version);
  const used = new Map();
  const gone = [];
  const connections = [];
  let touched = 0;
  for (const line of plan.wires.connections) {
    const [a, b] = [newEnd(line.a, changed, used), newEnd(line.b, changed, used)];
    if (!a || !b) gone.push({ a: line.a.module, b: line.b.module, type: line.type });
    else connections.push({ ...line, a, b });
    if (a && b && (changed.has(line.a.module) || changed.has(line.b.module))) touched += 1;
  }
  const cuts = plan.wires.cuts.map((cut) => ({ ...cut, a: newEnd(cut.a, changed, new Map()), b: newEnd(cut.b, changed, new Map()) })).filter((cut) => cut.a && cut.b);
  return { plan: { ...next, wires: { connections, cuts } }, changed: new Set(changed.keys()), touched, gone };
}

// Lines on a ported basic piece or the Core
const portedTouch = (plan) => {
  const ported = new Set([...oldKeys().values()].map((id) => basicById(id).key));
  const ids = new Set([ARCOLOGY_CORE.id, ...plan.pieces.map((piece, index) => (ported.has(piece.key) ? PIECE_ID_BASE + index : null)).filter((id) => id !== null)]);
  return (line) => ids.has(line.a.module) || ids.has(line.b.module);
};

// A plan with the current ports: basic homes renamed to their Run F4E keys, line ends moved to the matching new port,
// lines that no longer pass redrawn by the planner. Returns {plan, moved, redrawn, dropped} or null; dropped lists lines not rejoined
export function migratePorts(raw, seed, groups = []) {
  const plan = cleanPlan(raw);
  if (!plan) return null;
  if (!needsPorts(plan)) return { plan, moved: 0, redrawn: 0, dropped: [] };
  const remapped = remapPorts(plan, groups);
  const repaired = repairLines(remapped.plan, seed, groups, (line) => remapped.changed.has(line.a.module) || remapped.changed.has(line.b.module));
  return { plan: repaired.plan, moved: remapped.touched - repaired.failed, redrawn: repaired.redrawn, dropped: [...remapped.gone, ...repaired.dropped] };
}

// True when a plan with older ports holds something they change: an old basic key or a line on the Core
export function oldPorts(plan) {
  if (!needsPorts(plan)) return false;
  const keys = oldKeys();
  const onCore = (line) => line.a.module === ARCOLOGY_CORE.id || line.b.module === ARCOLOGY_CORE.id;
  return plan.pieces.some((piece) => keys.has(piece.key)) || [...plan.wires.connections, ...plan.wires.cuts].some(onCore);
}

// An older plan brought up to date; one from before the Core gets its ports moved, then the Core, then its lines checked
export function upgradePlan(raw, seed) {
  const plan = cleanPlan(raw);
  if (!plan) return null;
  if (coreCellOf(plan)) return migratePorts(plan, seed);
  const remapped = needsPorts(plan) ? remapPorts(plan, []) : { plan, gone: [] };
  const cored = migratePlan(remapped.plan, seed);
  if (!cored) return null;
  const repaired = repairLines(cored.plan, seed, [], portedTouch(cored.plan));
  return { ...cored, plan: repaired.plan, redrawn: cored.redrawn + repaired.redrawn, dropped: [...remapped.gone, ...repaired.dropped] };
}

// True when a water line's outlet end is no longer an outlet: a roof gutter before the water source rule (Run F4L)
const onGutter = (portsById) => (line) => {
  if (line.type !== 'water' || !portsById.has(line.a.module) || !portsById.has(line.b.module)) return false;
  const port = portsById.get(line.a.module)[line.a.index];
  return !port || port.type !== 'water-out';
};

// A plan without lines from old gutter outlets, rejoined by the planner where it can. Returns {plan, removed, redrawn, dropped} or null
export function migrateGutters(raw, seed, groups = []) {
  const plan = cleanPlan(raw);
  if (!plan) return null;
  const modules = planModules(plan, groups);
  const gutter = onGutter(new Map(modules.map((instance) => [instance.id, instanceMounts(instance)])));
  const removed = plan.wires.connections.filter(gutter).map((line) => ({ a: line.a.module, b: line.b.module, type: line.type }));
  if (removed.length === 0) return { plan, removed, redrawn: 0, dropped: [] };
  const wires = { connections: plan.wires.connections.filter((line) => !gutter(line)), cuts: plan.wires.cuts.filter((cut) => !gutter({ type: 'water', ...cut })) };
  const fresh = redrawn(modules, wires, removed, seed);
  return { plan: { ...plan, wires: { connections: [...wires.connections, ...fresh.added], cuts: wires.cuts } }, removed, redrawn: fresh.added.length, dropped: fresh.missed };
}
