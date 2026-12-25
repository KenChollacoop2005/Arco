import { structureMounts } from './mounts.js';
import { stringContext, makeString, solidEntries } from './strings.js';
import { planWater } from './water.js';
import { planPower, powerRole } from './power.js';
import { planLines } from './lines.js';
import { PUMP_KINDS, LIGHT_DEMAND, COLLAR_END_MM } from '../config.js';
import { hasPump } from './catalog.js';
import { checkWiring, wiringEmpty } from './wiring.js';

const WHEEL_FAMILIES = ['wheelup']; // wheels driven by water passing through them
const NO_DECOR = Object.freeze({ lines: [], laundry: [], tarps: [], lights: [], dropped: [] }); // plain lines when decoration is off

const portKey = (module, index) => module + ':' + index;

// Ports with at least one string, pipe, wire, line or tarp on them
export function usedPorts(services) {
  const used = new Set();
  if (!services) return used;
  for (const string of [...services.pipes, ...services.wires, ...services.lines, ...(services.lights || [])]) {
    used.add(portKey(string.from.module, string.from.index));
    used.add(portKey(string.to.module, string.to.index));
  }
  for (const tarp of services.tarps) for (const anchor of tarp.anchors) used.add(portKey(anchor.module, anchor.index));
  return used;
}

// Used out of capacity per port type of one module, in port type order
export function portUse(ports, services, moduleId) {
  const ends = new Map();
  const count = (end) => ends.set(portKey(end.module, end.index), (ends.get(portKey(end.module, end.index)) || 0) + 1);
  if (services) {
    for (const string of [...services.pipes, ...services.wires, ...services.lines, ...(services.lights || [])]) {
      count(string.from);
      count(string.to);
    }
    for (const tarp of services.tarps) for (const anchor of tarp.anchors) count(anchor);
  }
  const byType = new Map();
  for (const port of ports) {
    if (port.module !== moduleId || port.active === false) continue;
    const row = byType.get(port.type) || { type: port.type, used: 0, capacity: 0 };
    row.used += Math.min(port.capacity, ends.get(portKey(port.module, port.index)) || 0);
    row.capacity += port.capacity;
    byType.set(port.type, row);
  }
  return [...byType.values()];
}

// Ports drawn in the main view: active (or not marked) and in use
export function drawnPorts(ports, services) {
  const used = usedPorts(services);
  return ports.filter((port) => port.active !== false && used.has(portKey(port.module, port.index)));
}

// Extra power per module for the string lights it feeds
export function stringLightDemand(runs = []) {
  const extra = {};
  for (const run of runs) extra[run.owner] = (extra[run.owner] || 0) + LIGHT_DEMAND.stringlights;
  return extra;
}

// Water, power and plain lines of a structure as strings, seeded and render only
// extra: added demand per module id, {water, power}, for residents' wants
// wiring, reused base and auto flag
// decor false: no clotheslines, laundry, tarps or string lights (puzzles)
export function planServices(modules, seedText, { base = null, mounts = base ? base.mounts : structureMounts(modules), context = base ? base.context : stringContext(modules), extra = {}, wiring = null, auto = true, decor = true, oldPower = false, oneFeed = false } = {}) {
  const addWater = extra.water || {};
  const byKey = new Map(mounts.map((port) => [portKey(port.module, port.index), port]));
  const portOf = (end) => byKey.get(portKey(end.module, end.index));
  const shared = base ? base.water : {};
  const powerShared = base ? base.power : {};
  const manual = wiringEmpty(wiring) ? null : checkWiring(base || { modules, mounts, context, water: shared, power: powerShared, inletSearches: new Map() }, wiring);
  const pinned = manual ? manual.pinned : { power: [], water: [], line: [] };
  const cuts = manual ? manual.cuts : new Set();
  // Gravity water, then power, then pumped water
  const gravity = planWater(modules, seedText, { ports: mounts, context, powered: new Set(), shared, extra: addWater, pinned: pinned.water, cuts, auto });
  // Self-cleaning solar: washed when its water came in by gravity, before power is solved (Run M2)
  for (const instance of modules) if (instance.fx && instance.fx.clean > 0) instance.fx = { ...instance.fx, washed: (gravity.consumers[instance.id] || {}).status === 'full' };
  const wheels = {};
  for (const instance of modules) if (WHEEL_FAMILIES.includes(instance.family)) wheels[instance.id] = (gravity.solved.nodes[String(instance.id)] || { received: 0 }).received;
  // Lines first: string lights add demand to the module that feeds them
  const owners = new Set(modules.filter((instance) => {
    const role = powerRole(instance);
    return (!role || role.kind === 'consumer') && mounts.some((port) => port.module === instance.id && port.active && port.type === 'power' && !port.relay);
  }).map((instance) => instance.id));
  const plain = decor ? planLines(modules, seedText, { ports: mounts, context, owners, pinned: pinned.line, cuts }) : NO_DECOR;
  const lightExtra = stringLightDemand(plain.lights);
  for (const [id, amount] of Object.entries(extra.power || {})) lightExtra[id] = (lightExtra[id] || 0) + amount;
  const power = planPower(modules, seedText, { ports: mounts, context, wheels, extra: lightExtra, shared: powerShared, pinned: pinned.power, cuts, auto, oldPower, oneFeed });
  const pumpsOn = new Set(modules.filter((instance) => PUMP_KINDS[instance.family] && hasPump(instance) && power.consumers[instance.id] && power.consumers[instance.id].status === 'full').map((instance) => instance.id));
  const water = planWater(modules, seedText, { ports: mounts, context, powered: pumpsOn, shared, extra: addWater, pinned: pinned.water, cuts, auto });
  // A main join's link is the main's own pipe, drawn with the pump (Run M13)
  const pipes = water.links.filter((link) => !link.joined).map((link) => ({
    ...makeString('pipe', portOf(link.fromPort), portOf(link.toPort), link.points, { spans: link.spans, collars: pipeCollars(context, link.points) }),
    units: water.solved.links[link.id].units,
    link: link.id,
    ...(link.manual ? { manual: true } : {}),
  }));
  const blockedPipes = water.blocked.map((attempt) => ({ ...makeString('pipe', attempt.from, attempt.to, attempt.points), blocked: attempt.blocked }));
  // Overflow sheets, basin to basin or down to the roof or plinth
  const sheets = water.solved.sheets.filter((sheet) => sheet.points).map((sheet) => ({ from: sheet.from, to: sheet.to, units: sheet.units, points: sheet.points }));
  const result = { water: { ...water, pumps: water.pumps, sources: sourceUse(water.nodes, water.links, water.solved.links) }, power: { links: power.links, powered: power.powered, consumers: power.consumers, nodes: power.nodes, totals: power.solved.totals, sources: sourceUse(power.nodes, power.links, power.solved.links) }, pipes, sheets, wires: power.cables, lines: plain.lines, laundry: plain.laundry, tarps: plain.tarps, lights: plain.lights, blocked: [...blockedPipes, ...power.blocked] };
  if (manual) result.manual = manualStatus(manual, [...water.dropped, ...power.dropped, ...plain.dropped]);
  return result;
}

// Units each source supplies and sends down its links, by module
function sourceUse(nodes, links, solvedLinks) {
  const sources = {};
  for (const node of nodes) {
    if (node.kind !== 'source' && !(node.kind === 'pump' && node.supply > 0)) continue;
    const sent = links.filter((link) => link.from === node.id).reduce((sum, link) => sum + ((solvedLinks[link.id] || {}).units || 0), 0);
    const entry = sources[node.module] || { supply: 0, sent: 0 };
    sources[node.module] = { supply: entry.supply + node.supply, sent: entry.sent + Math.min(node.supply, sent) };
  }
  return sources;
}

// Needed and supplied water and power across a structure, from its services
// isPlot(id): true for garden plots, whose demand is also counted on its own as plots
export function supplyTotals(services, isPlot = () => false) {
  const totals = {};
  for (const need of ['water', 'power']) {
    const part = services && services[need];
    const entries = Object.entries((part && part.consumers) || {}).filter(([, report]) => !report.relay);
    const consumers = entries.map(([, report]) => report);
    const supply = Object.values((part && part.sources) || {}).reduce((sum, entry) => sum + entry.supply, 0);
    const plots = entries.filter(([id]) => isPlot(Number(id))).reduce((sum, [, report]) => sum + (report.demand || 0), 0);
    totals[need] = { needed: consumers.reduce((sum, report) => sum + (report.demand || 0), 0), received: consumers.reduce((sum, report) => sum + (report.received || 0), 0), supply, plots };
  }
  return totals;
}

// Each manual connection: ok, or the reason the checks or a planner refused it
function manualStatus(manual, dropped) {
  const late = new Map(dropped.map(({ pin, reason }) => [pin.at, reason]));
  return manual.connections.map((entry, at) => {
    const { route, size, line, ...shown } = entry;
    return late.has(at) ? { ...shown, ok: false, reason: late.get(at) } : shown;
  });
}

// Collars where a pipe passes into a solid, away from its two ends
function pipeCollars(context, points) {
  const ends = [points[0], points[points.length - 1]];
  return solidEntries(context, points).filter((entry) => ends.every((end) => Math.hypot(...end.map((value, axis) => value - entry.at[axis])) > COLLAR_END_MM));
}

