import {
  CELL_MM, WATER_QUARTERS, POWER_SUPPLY, TURBINE_FLOOR_SUPPLY, SOLAR_FLOOR_SUPPLY, FLOOR_SUPPLY_STEP, FIRST_FLOOR, WHEEL_PER_UNIT, WHEEL_UP_CAP, POWER_RELAYS, POWER_DEMAND,
  POWER_FANOUT, POWER_CHILD_FANOUT, MAX_CHAIN_LINKS, REJOIN_CHANCE, POWER_SHORT_REACH, POWER_JITTER, POWER_OVERBOOK, WIRE_SLACK, WIRE_CABLES, MAX_WIRES_PER_PAIR,
} from '../config.js';
import { fxOf, demandWith, boostedUnits, sourceUnits, slotDemand, plotDemand, coreUnits, sourceLines, cleanBoost } from './fx.js';
import { lightDemand } from './lights.js';
import { hasPump, residentCapacity } from './catalog.js';
import { hashString, mixSeed, makeRng } from './rng.js';
import { splitWater, topoOrder } from './water.js';
import { serviceBeds } from './plots.js';
import { makeString } from './strings.js';
import { createHeap } from './pipes.js';
import { wireGraph, wireSearch, wirePath, drapeRoute, layCable, cablePoints, bundleCables, cableBlocked, conduitClear, rehang } from './wires.js';

const POWER_SEED = 0x90e4; // keeps wire rolls apart from other rolls
const MID_SLACK = (WIRE_SLACK[0] + WIRE_SLACK[1]) / 2; // slack used to test a route
const MAX_REACH = Math.max(...Object.values(POWER_RELAYS).map((row) => row[0]), ...Object.values(POWER_SUPPLY).map((row) => row[1])); // longest reach of any node
const SEARCH_MM = (MAX_REACH + POWER_SHORT_REACH) * CELL_MM; // wire searches stop past this length
const REACH_ROUND = 2; // shortfalls round up to half cells
const OFFER_BATCH = 4; // waiting nodes a feeder offers to at a time
const SLACK_TIGHTEN = 4; // halvings of a cable's slack before it is pulled taut
const SEARCHES_KEPT = 2000; // wire searches kept per structure
const BLOCKED_KEPT = 20000; // cable collision results kept per structure

// Cable collision on a route, cached on graph
function blockedOn(graph, context, route, slack, ends) {
  const corners = route.pieces.flatMap((piece) => [...piece.points[0], ...piece.points[piece.points.length - 1]]);
  const key = [route.drape ? 1 : 0, route.length.toFixed(5), slack, ...ends, ...corners.map((value) => value.toFixed(4))].join(',');
  if (!graph.blocked) graph.blocked = new Map();
  if (graph.blocked.has(key)) return graph.blocked.get(key);
  const hit = cableBlocked(context, layCable(route, slack), ends);
  if (graph.blocked.size >= BLOCKED_KEPT) graph.blocked.clear();
  graph.blocked.set(key, hit);
  return hit;
}

const toQuarters = (units) => Math.round(units * WATER_QUARTERS);
const toUnits = (quarters) => quarters / WATER_QUARTERS;
const roundReach = (cells) => Math.round(cells * 1e6) / 1e6;

// Source, relay or consumer role of one module, or null
// Supply on a floor from a table
export function floorSupply(table, floor) {
  if (floor <= table[0][0]) return table[0][1];
  const after = table.findIndex(([rowFloor]) => rowFloor >= floor);
  if (after < 0) return table[table.length - 1][1];
  const [highFloor, highUnits] = table[after];
  const [lowFloor, lowUnits] = table[after - 1];
  const exact = lowUnits + ((highUnits - lowUnits) * (floor - lowFloor)) / (highFloor - lowFloor);
  return Math.floor(exact / FLOOR_SUPPLY_STEP + 1e-9) * FLOOR_SUPPLY_STEP;
}

const FLOOR_TABLES = { turbine: TURBINE_FLOOR_SUPPLY, solar: SOLAR_FLOOR_SUPPLY }; // sources whose supply rises with height

// Height bonus of a turbine or solar
export function heightBonus(instance) {
  const table = FLOOR_TABLES[instance.family];
  if (!table) return null;
  const floor = instance.z + FIRST_FLOOR;
  const supply = floorSupply(table, floor);
  return { floor, supply, base: table[0][1], bonus: supply - table[0][1] };
}

export function powerRole(instance, wheels = {}, extra = {}) {
  const family = instance.family;
  // Perk and special additions: more output, longer reach
  const fx = fxOf(instance);
  const tier = sourceLines(instance);
  // The Arcology Core supplies a fixed share; the Arcology fixes every other source's units too
  if (instance.hub) return { kind: 'source', supply: coreUnits(instance, 'power') + fx.power, reach: POWER_SUPPLY.generator[1] + fx.budget };
  if (FLOOR_TABLES[family]) return { kind: 'source', supply: boostedUnits(sourceUnits(instance, 'power', family, heightBonus(instance).supply, true), fx.boost + cleanBoost(instance)) + fx.power, reach: (tier ? tier.wire : POWER_SUPPLY[family][1]) + fx.budget };
  if (family === 'generator') return { kind: 'source', supply: boostedUnits(sourceUnits(instance, 'power', family, POWER_SUPPLY.generator[0]), fx.boost) + fx.power, reach: (tier ? tier.wire : POWER_SUPPLY.generator[1]) + fx.budget };
  if (family === 'wheel') return { kind: 'source', supply: sourceUnits(instance, 'power', family, POWER_SUPPLY.wheel[0]) + fx.power, reach: POWER_SUPPLY.wheel[1] + fx.budget };
  if (family === 'wheelup') return { kind: 'source', supply: Math.min(WHEEL_UP_CAP, Math.floor((wheels[instance.id] || 0) * WHEEL_PER_UNIT * 2) / 2), reach: POWER_SUPPLY.wheelup[1] };
  if (POWER_RELAYS[family]) return { kind: 'relay', reach: Math.round(POWER_RELAYS[family][0] * (1 + fx.boost)) + fx.budget, throughput: POWER_RELAYS[family][1] };
  const perSlot = slotDemand(instance, 'power', residentCapacity(instance));
  const perPlot = plotDemand(instance, 'power');
  const base = perSlot !== null ? perSlot : perPlot !== null ? perPlot : family === 'plant' ? (hasPump(instance) ? POWER_DEMAND.plantpump : 0) : POWER_DEMAND[family] || 0;
  // Lights draw power all day, the module's own and strung from it
  const demand = demandWith(base + lightDemand(instance), extra[instance.id] || 0);
  return demand > 0 ? { kind: 'consumer', demand } : null;
}

// Power flow; reach resets at relays
// Power flows: first lines first, then extra lines into fed pieces add what is left, so they never take from another piece
export function solvePower({ nodes, links }) {
  if (!links.some((link) => link.extra)) return solveOnce(nodes, links);
  const first = solveOnce(nodes, links.filter((link) => !link.extra));
  const passed = (id) => links.filter((link) => link.from === id && !link.extra).reduce((sum, link) => sum + first.links[link.id].units, 0);
  const rest = nodes.map((node) => {
    const was = first.nodes[node.id];
    if (node.kind === 'source') return { ...node, supply: Math.max(0, node.supply - passed(node.id)) };
    if (node.kind === 'relay') return { ...node, throughput: Math.max(0, (node.throughput || 0) - passed(node.id)) };
    if (node.kind === 'consumer') return { ...node, demand: Math.max(0, node.demand - was.taken) };
    return node;
  });
  const second = solveOnce(rest, links);
  const result = { nodes: {}, links: {}, totals: {} };
  for (const node of nodes) {
    const [one, two] = [first.nodes[node.id], second.nodes[node.id]];
    const unused = node.kind === 'source' ? two.unused : one.unused + two.unused;
    result.nodes[node.id] = { received: one.received + two.received, taken: one.taken + two.taken, demand: one.demand, reach: one.received > 0 || node.kind === 'source' ? one.reach : two.reach, capped: one.capped || two.capped, unused };
  }
  for (const link of links) {
    const [one, two] = [first.links[link.id], second.links[link.id]];
    result.links[link.id] = one ? { ...one, units: one.units + two.units, runs: one.runs || two.runs } : two;
  }
  const delivered = Object.values(result.nodes).reduce((sum, entry) => sum + entry.taken, 0);
  result.totals = { supplied: first.totals.supplied, delivered, unused: Math.max(0, first.totals.supplied - delivered) };
  return result;
}

// One pass of the power flow over the given links
function solveOnce(nodes, links) {
  const order = topoOrder(nodes, links);
  const outOf = new Map(nodes.map((node) => [node.id, links.filter((link) => link.from === node.id)]));
  const want = new Map();
  for (const node of [...order].reverse()) {
    const below = outOf.get(node.id).reduce((sum, link) => sum + want.get(link.to), 0);
    if (node.kind === 'relay') want.set(node.id, Math.min(toQuarters(node.throughput), below));
    else if (node.kind === 'consumer') want.set(node.id, toQuarters(node.demand) + below);
    else want.set(node.id, below);
  }
  const received = new Map(nodes.map((node) => [node.id, 0]));
  const arrivals = new Map(nodes.map((node) => [node.id, []]));
  const state = new Map();
  const linkState = new Map();
  const totals = { supplied: 0, delivered: 0, unused: 0 };
  for (const node of order) {
    const inflow = received.get(node.id);
    const reaches = arrivals.get(node.id).filter((arrival) => arrival.units > 0).map((arrival) => arrival.reach);
    let available = inflow;
    let reach = reaches.length > 0 ? Math.min(...reaches) : 0;
    let capped = false;
    let excess = 0;
    if (node.kind === 'source') {
      available += toQuarters(node.supply);
      totals.supplied += toQuarters(node.supply);
      reach = node.reach;
    } else if (node.kind === 'relay') {
      available = Math.min(inflow, toQuarters(node.throughput));
      excess = inflow - available;
      const below = outOf.get(node.id).reduce((sum, link) => sum + want.get(link.to), 0);
      capped = inflow > 0 && available >= toQuarters(node.throughput) && below > available;
      reach = inflow > 0 ? node.reach : 0;
    }
    const taken = node.kind === 'consumer' ? Math.min(available, toQuarters(node.demand)) : 0;
    available -= taken;
    const runs = [];
    // Parallel wires to one piece share its want, so none over-sends
    const asked = new Map();
    for (const link of outOf.get(node.id)) {
      const left = roundReach(reach - link.length);
      const runnable = available > 0 && left >= 0;
      linkState.set(link.id, { units: 0, reachLeft: left, short: Math.max(0, roundReach(link.length - reach)), runs: runnable });
      if (!runnable) continue;
      const room = Math.max(0, want.get(link.to) - received.get(link.to) - (asked.get(link.to) || 0));
      asked.set(link.to, (asked.get(link.to) || 0) + room);
      runs.push({ link, want: room, length: link.length, port: link.port || 0, order: link.order });
    }
    const given = splitWater(available, runs);
    runs.forEach((run, index) => {
      if (given[index] <= 0) return;
      received.set(run.link.to, received.get(run.link.to) + given[index]);
      arrivals.get(run.link.to).push({ reach: linkState.get(run.link.id).reachLeft, units: given[index] });
      linkState.get(run.link.id).units = given[index];
    });
    const left = available - given.reduce((sum, amount) => sum + amount, 0);
    totals.delivered += taken;
    totals.unused += left + excess;
    state.set(node.id, { received: inflow, taken, reach, capped, unused: left + excess });
  }
  const result = { nodes: {}, links: {}, totals: { supplied: toUnits(totals.supplied), delivered: toUnits(totals.delivered), unused: toUnits(totals.unused) } };
  for (const node of nodes) {
    const entry = state.get(node.id);
    result.nodes[node.id] = { received: toUnits(entry.received), taken: toUnits(entry.taken), demand: node.kind === 'consumer' ? node.demand : 0, reach: entry.reach, capped: entry.capped, unused: toUnits(entry.unused) };
  }
  for (const link of links) {
    const entry = linkState.get(link.id);
    result.links[link.id] = { units: toUnits(entry.units), reachLeft: entry.reachLeft, short: entry.short, runs: entry.runs };
  }
  return result;
}

// Upstream relays of a node that ran at their throughput
function cappedAbove(nodeId, links, solved) {
  const seen = new Set();
  const queue = [nodeId];
  while (queue.length > 0) {
    const at = queue.shift();
    for (const link of links) {
      if (link.to !== at || seen.has(link.from)) continue;
      seen.add(link.from);
      if (solved.nodes[link.from].capped) return true;
      queue.push(link.from);
    }
  }
  return false;
}

// Status of a consumer and the reason it is short
export function powerStatus(node, solved, links, fail) {
  const entry = solved.nodes[node.id];
  const status = entry.taken >= entry.demand ? 'full' : entry.taken > 0 ? 'partial' : 'dry';
  const into = links.filter((link) => link.to === node.id);
  const arrived = into.filter((link) => solved.links[link.id].units > 0).map((link) => solved.links[link.id].reachLeft);
  const report = { received: entry.taken, demand: entry.demand, reachLeft: arrived.length > 0 ? Math.max(...arrived) : null, status, reason: null, short: 0 };
  if (status === 'full') return report;
  const stuck = into.filter((link) => !solved.links[link.id].runs && solved.links[link.id].short > 0);
  if (into.length === 0) Object.assign(report, fail || { reason: 'no route' });
  else if (stuck.length > 0) Object.assign(report, { reason: 'out of reach', short: Math.ceil(Math.min(...stuck.map((link) => solved.links[link.id].short)) * REACH_ROUND) / REACH_ROUND });
  else report.reason = cappedAbove(node.id, links, solved) ? 'relay at throughput' : 'source empty';
  return report;
}

// Stable key of a module from where it stands, not its id
const placeKey = (instance) => `${instance.family}:${instance.x},${instance.y},${instance.z}:${instance.rot}`;

// Power network of a structure: a seeded branching tree of wires, flows and diagnostics
// Wire surface graph of a structure's power ports
export function powerGraph(modules, ports, context, shared = {}) {
  const byModule = new Map(modules.map((instance) => [instance.id, instance]));
  const live = ports.filter((port) => port.active && port.type === 'power').map((port) => ({ ...port, left: port.capacity + fxOf(byModule.get(port.module)).lines }));
  if (!shared.graph) shared.graph = wireGraph(modules, live, context);
  live.forEach((port, index) => {
    port.node = shared.graph.portNodes[index];
  });
  return { graph: shared.graph, live };
}

export const MANUAL_REACH = MAX_REACH; // longest manual wire, cells
const portKeyOf = (port) => port.module + ':' + port.index;
const pairKeyOf = (first, second) => [portKeyOf(first), portKeyOf(second)].sort().join('|');

// Shortest clear wire between two given ports by the auto rules: {route, cells} or {fail, blocked}
export function wireBetween(graph, context, from, to, limitMm = MANUAL_REACH * CELL_MM) {
  const options = [];
  if (from.node !== null && to.node !== null) {
    const search = wireSearch(graph, context, [from.node], limitMm);
    if (search.reached(to.node)) {
      const path = wirePath(graph, search, to.node);
      options.push({ pieces: [...path.pieces].reverse().map((piece) => ({ ...piece, points: [...piece.points].reverse() })), length: path.length });
    }
  }
  options.push(drapeRoute(from, to));
  options.sort((first, second) => first.length - second.length);
  let blocked = null;
  for (const route of options) {
    if (route.length > limitMm + 1e-9) continue;
    const hit = blockedOn(graph, context, route, 0, [from.module, to.module]);
    if (hit) {
      blocked = blocked || { route, hit };
      continue;
    }
    return { route, cells: route.length / CELL_MM };
  }
  if (blocked) return { fail: 'blocked', blocked };
  return { fail: 'too-long', blocked: { route: options[0], hit: null } };
}

// pinned wires, cut pairs, auto flag
export function planPower(modules, seedText, { ports, context, wheels = {}, pairCap = MAX_WIRES_PER_PAIR, shared = {}, extra = {}, pinned = [], cuts = new Set(), auto = true, oldPower = false, oneFeed = false }) {
  // Fixed rule: power ports take power in only, relays send it out only
  const fixed = !oldPower;
  const seed = mixSeed(hashString(String(seedText)), POWER_SEED);
  const localRng = (key) => makeRng(mixSeed(seed, hashString(key)));
  const byId = new Map(modules.map((instance) => [instance.id, instance]));
  const { graph, live } = powerGraph(modules, ports, context, shared);
  if (!shared.searches) shared.searches = new Map();
  const kept = shared.searches;
  // One node per module with a role; junction boxes are relays of their own
  const nodes = [];
  // Joined plots take power as one bed: one consumer with every plot's ports and their summed demand
  const bedOf = new Map();
  for (const bed of serviceBeds(modules)) if (bed.length > 1) for (const instance of bed) bedOf.set(instance.id, bed);
  const ownDemand = (instance) => ((powerRole(instance, wheels, extra) || {}).kind === 'consumer' ? powerRole(instance, wheels, extra).demand : 0);
  for (const instance of modules) {
    const own = live.filter((port) => port.module === instance.id);
    const role = powerRole(instance, wheels, extra);
    const box = own.filter((port) => port.relay);
    if (box.length > 0) nodes.push({ id: `${instance.id}:box`, module: instance.id, kind: 'relay', reach: POWER_RELAYS.junction[0], throughput: POWER_RELAYS.junction[1], ports: box, key: placeKey(instance) + ':box' });
    const bed = role && role.kind === 'consumer' ? bedOf.get(instance.id) || null : null;
    if (bed && bed[0].id !== instance.id) continue;
    if (bed) {
      const members = new Set(bed.map((member) => member.id));
      nodes.push({ id: String(instance.id), module: instance.id, ...role, demand: bed.reduce((sum, member) => sum + ownDemand(member), 0), bed, ports: live.filter((port) => members.has(port.module) && !port.relay), key: placeKey(instance) });
    } else if (role) nodes.push({ id: String(instance.id), module: instance.id, ...role, ports: own.filter((port) => !port.relay), key: placeKey(instance) });
  }
  nodes.sort((first, second) => (first.key < second.key ? -1 : first.key > second.key ? 1 : 0));
  for (const node of nodes) {
    const instance = byId.get(node.module);
    const rng = localRng(node.key);
    node.level = instance.z + instance.h;
    node.fanout = node.kind === 'consumer' ? rng.int(POWER_CHILD_FANOUT[0], POWER_CHILD_FANOUT[1]) : rng.int(POWER_FANOUT[0], POWER_FANOUT[1]);
    node.rejoin = rng.chance(REJOIN_CHANCE);
    node.in = [];
    node.out = [];
    node.connected = false;
    node.fails = new Set();
  }
  // A box on a module's wall: a relay that never feeds its host
  const isBox = (node) => node.ports.some((port) => port.relay);
  const searches = new Map();
  // Route search from free ports, regrown for longer reach
  const searchOf = (node, reach) => {
    const free = node.ports.filter((port) => port.left > 0 && port.node !== null);
    const key = node.id + ':' + free.map((port) => port.index).join(',');
    const bound = Math.min(SEARCH_MM, Math.ceil(reach) * CELL_MM);
    const known = searches.get(key);
    if (known && known.bound >= bound) return known;
    // Searches depend only on the graph, so later runs on this structure reuse them
    const shareKey = free.map((port) => port.node).join(',');
    const shared = kept.get(shareKey);
    const search = free.length === 0 ? null : shared && shared.bound >= bound ? shared.search : wireSearch(graph, context, free.map((port) => port.node), bound);
    if (search && !(shared && shared.bound >= bound)) {
      if (kept.size >= SEARCHES_KEPT) kept.clear();
      kept.set(shareKey, { bound, search });
    }
    const fresh = { free, bound: search && shared && shared.bound >= bound ? shared.bound : bound, search };
    searches.set(key, fresh);
    return fresh;
  };
  const jitter = (from, to) => localRng(from.key + '>' + to.key).range(0, POWER_JITTER);
  const lowerBound = (from, to) => {
    let best = Infinity;
    for (const first of from.ports) for (const second of to.ports) best = Math.min(best, Math.hypot(...[0, 1, 2].map((axis) => first.position[axis] - second.position[axis])));
    return best / CELL_MM;
  };
  // Shortest clear route within reach, searched from the feeder
  function bestRoute(from, to, reach) {
    const { free: fromPorts, search } = searchOf(from, reach);
    const free = to.ports.filter((port) => port.left > 0);
    if (from.ports.every((port) => port.left <= 0) || free.length === 0) return { fail: 'no free port' };
    const options = [];
    for (const end of free) {
      if (search && end.node !== null && search.reached(end.node)) options.push({ kind: 'graph', toPort: end, length: search.dist(end.node) });
      for (const port of from.ports.filter((entry) => entry.left > 0)) options.push({ kind: 'drape', fromPort: port, toPort: end, length: drapeRoute(port, end).length });
    }
    options.sort((first, second) => first.length - second.length || first.toPort.index - second.toPort.index || (first.kind < second.kind ? -1 : 1) || (first.fromPort ? first.fromPort.index : 0) - (second.fromPort ? second.fromPort.index : 0));
    let blocked = null;
    for (const option of options) {
      const cells = option.length / CELL_MM;
      if (cells > reach + 1e-9) break;
      let route;
      let fromPort = option.fromPort;
      if (option.kind === 'graph') {
        // The search runs out from the feeder, so the path comes back from the child
        const path = wirePath(graph, search, option.toPort.node);
        fromPort = live[path.end];
        if (!fromPorts.includes(fromPort)) continue;
        const pieces = [...path.pieces].reverse().map((piece) => ({ ...piece, points: [...piece.points].reverse() }));
        route = { pieces, length: path.length };
      } else route = drapeRoute(fromPort, option.toPort);
      if (cuts.size > 0 && (cuts.has(pairKeyOf(fromPort, option.toPort)) || cuts.has(portKeyOf(fromPort)) || cuts.has(portKeyOf(option.toPort)))) continue;
      // A route counts when the cable pulled taut is clear; slack is fitted later
      const hit = blockedOn(graph, context, route, 0, [from.module, to.module]);
      if (hit) {
        blocked = blocked || { route, fromPort, toPort: option.toPort, hit };
        continue;
      }
      return { route, fromPort, toPort: option.toPort, cells: route.length / CELL_MM };
    }
    const beyond = options.some((option) => option.length / CELL_MM > reach + 1e-9);
    return { fail: beyond ? 'out of reach' : blocked ? 'blocked by module' : 'no route', blocked };
  }
  const chainOf = (node) => {
    if (node.in.length !== 1 || node.out.length !== 1) return 0;
    return 1 + chainOf(nodes.find((other) => other.id === node.in[0].from));
  };
  const pools = new Map();
  const canFeed = (node) => !(fixed && node.kind === 'consumer') && node.connected && node.out.length < node.fanout && node.reachLeft > 0 && node.ports.some((port) => port.left > 0) && pools.get(node.id).every((pool) => pool.spare > 0);
  // A first child on a one-in node must not stretch a chain past the limit
  const chainOk = (from) => from.out.length > 0 || from.in.length !== 1 || 1 + chainOf(nodes.find((other) => other.id === from.in[0].from)) <= MAX_CHAIN_LINKS;
  const links = [];
  const heap = createHeap();
  const entries = [];
  const push = (cost, entry) => {
    entries.push(entry);
    heap.push(cost, entries.length - 1);
  };
  // Fixed rule: sources feed anything; relays feed only other modules' power ports
  const feedsInto = (from, to) => from.kind === 'source' || (from.kind === 'relay' && to.kind !== 'relay' && to.module !== from.module);
  // A feeder offers to its nearest nodes in batches
  const offer = (from) => {
    if (!auto || !canFeed(from)) return;
    if (!from.queue) {
      from.queue = nodes.filter((to) => to.kind !== 'source' && to !== from && !to.connected && !(fixed && !feedsInto(from, to))).map((to) => ({ to, bound: lowerBound(from, to) })).filter(({ to, bound }) => {
        if (bound <= from.reachLeft + 1e-9) return true;
        to.fails.add('out of reach');
        return false;
      }).sort((first, second) => first.bound - second.bound || (first.to.key < second.to.key ? -1 : 1));
      from.pending = 0;
    }
    while (from.pending < OFFER_BATCH && from.queue.length > 0) {
      const { to, bound } = from.queue.shift();
      if (to.connected) continue;
      from.pending++;
      push(bound + jitter(from, to), { from, to, exact: null });
    }
  };
  const settle = (from) => {
    from.pending--;
    if (from.pending <= 0) offer(from);
  };
  function connect(from, to, found) {
    if (!found.pin && !found.internal) {
      found.fromPort.left--;
      found.toPort.left--;
    }
    const link = { id: links.length, from: from.id, to: to.id, length: roundReach(found.cells), port: found.toPort.module * 1000 + found.toPort.index, fromPort: found.fromPort, toPort: found.toPort, route: found.route, ...(found.pin ? { manual: true, order: found.pin.order } : {}), ...(found.internal ? { internal: true } : {}), ...(to.connected ? { extra: true } : {}) };
    if (found.pin) found.pin.linked = true;
    links.push(link);
    from.out.push(link);
    to.in.push(link);
    if (to.connected) return;
    to.connected = true;
    to.reachLeft = to.kind === 'relay' ? to.reach : roundReach(from.reachLeft - found.cells);
    const above = pools.get(from.id);
    pools.set(to.id, to.kind === 'relay' ? [...above, { spare: to.throughput }] : above);
    if (to.kind === 'consumer') for (const pool of above) pool.spare -= to.demand / POWER_OVERBOOK;
    pinFrom(to);
    offer(to);
  }
  // Manual wires: ports held first; a wire carries power once either end has it, within reach
  const nodeOfPort = (port) => nodes.find((node) => node.ports.includes(port)) || null;
  const pins = [];
  const dropped = [];
  for (const pin of pinned) {
    const first = live.find((port) => portKeyOf(port) === portKeyOf(pin.a));
    const second = live.find((port) => portKeyOf(port) === portKeyOf(pin.b));
    const ends = [first && nodeOfPort(first), second && nodeOfPort(second)];
    const reason = !ends[0] || !ends[1] ? 'not-power' : ends[0] === ends[1] ? 'same-part' : first.left <= 0 || second.left <= 0 ? 'port-full' : null;
    if (reason) {
      dropped.push({ pin, reason });
      continue;
    }
    first.left--;
    second.left--;
    pins.push({ ports: [first, second], ends, route: pin.route, cells: pin.route.length / CELL_MM, linked: false, drawn: !!pin.drawn, order: pins.length });
  }
  // A powered module feeds its own box; a box never feeds its module
  // Fixed rule: a host passes power to its own box only when a source feeds it directly
  const fedBySource = (node) => node.kind === 'source' || node.in.some((link) => nodes.find((entry) => entry.id === link.from).kind === 'source');
  function joinOwnBoxes() {
    let any = false;
    for (let joined = true; joined;) {
      joined = false;
      for (const node of nodes) {
        const other = nodes.find((entry) => entry.module === node.module && entry !== node);
        if (isBox(node)) continue;
        if (fixed && !fedBySource(node)) continue;
        if (!node.connected || !other || other.connected || other.kind === 'source' || !pins.some((pin) => !pin.linked && pin.ends.includes(other)) || !pools.get(node.id).every((pool) => pool.spare > 0)) continue;
        connect(node, other, { fromPort: node.ports[0] || other.ports[0], toPort: other.ports[0] || node.ports[0], route: null, cells: 0, internal: true });
        joined = true;
        any = true;
      }
    }
    return any;
  }
  function pinFrom(node) {
    if (fixed && node.kind === 'consumer') return;
    for (const pin of pins) {
      if (pin.linked) continue;
      const side = pin.ends.indexOf(node);
      if (side < 0) continue;
      const other = pin.ends[1 - side];
      if (fixed && !feedsInto(node, other)) continue;
      // Drawn wires into a fed piece add up; the old rule linked only the first
      if (other.kind === 'source' || (other.connected && (!fixed || oneFeed)) || (!pin.drawn && pin.cells > node.reachLeft + 1e-9) || !pools.get(node.id).every((pool) => pool.spare > 0)) continue;
      connect(node, other, { fromPort: pin.ports[side], toPort: pin.ports[1 - side], route: pin.route, cells: pin.cells, pin });
    }
  }
  for (const node of nodes) {
    if (node.kind !== 'source') continue;
    node.connected = true;
    node.reachLeft = node.reach;
    pools.set(node.id, [{ spare: node.supply }]);
  }
  for (const node of nodes) if (node.kind === 'relay') node.throughput = node.throughput || 0;
  for (const node of nodes) if (node.kind === 'source') pinFrom(node);
  joinOwnBoxes();
  for (const node of nodes) if (node.kind === 'source') offer(node);
  // Cheapest link first; routes are found when an entry first comes up
  // Fixed rule: hosts a source fed late still pass power to their boxes
  for (let round = true; round; round = fixed && joinOwnBoxes()) while (heap.size > 0) {
    const [, index] = heap.pop();
    const entry = entries[index];
    const { from, to } = entry;
    if (to.connected || !canFeed(from)) {
      // A feeder out of supply, or out of children and ports
      if (!to.connected) to.fails.add(pools.get(from.id).every((pool) => pool.spare > 0) ? 'no free port' : 'source empty');
      settle(from);
      continue;
    }
    if (!chainOk(from)) {
      to.fails.add('no free port');
      settle(from);
      continue;
    }
    const stale = entry.exact && (entry.exact.fromPort.left <= 0 || entry.exact.toPort.left <= 0);
    if (!entry.exact || stale) {
      const found = bestRoute(from, to, from.reachLeft);
      if (found.fail) {
        to.fails.add(found.fail);
        if (found.fail === 'blocked by module' && !to.blocked) to.blocked = found.blocked;
        settle(from);
        continue;
      }
      push(found.cells + jitter(from, to), { from, to, exact: found });
      continue;
    }
    connect(from, to, entry.exact);
    settle(from);
  }
  // A few branch ends rejoin a relay higher up
  const downstream = (from, to) => {
    const seen = new Set([from]);
    const queue = [from];
    while (queue.length > 0) {
      const at = queue.shift();
      if (at === to) return true;
      for (const link of links) if (link.from === at && !seen.has(link.to)) seen.add(link.to) && queue.push(link.to);
    }
    return false;
  };
  for (const leaf of fixed ? [] : nodes) {
    if (!leaf.connected || leaf.kind !== 'consumer' || leaf.out.length > 0 || !leaf.rejoin || leaf.reachLeft <= 0 || !chainOk(leaf)) continue;
    let best = null;
    for (const relay of nodes) {
      if (relay.kind !== 'relay' || !relay.connected || relay.level <= leaf.level || downstream(relay.id, leaf.id)) continue;
      if (lowerBound(leaf, relay) > leaf.reachLeft) continue;
      const found = bestRoute(leaf, relay, leaf.reachLeft);
      if (!found.fail && (!best || found.cells < best.found.cells)) best = { relay, found };
    }
    if (best) connect(leaf, best.relay, best.found);
  }
  const solved = solvePower({ nodes, links });
  // Why unwired nodes got nothing: one search from all feeders
  const feeders = nodes.filter((node) => node.connected && node.reachLeft > 0);
  const spend = Math.max(0, ...feeders.map((node) => node.reachLeft)) * CELL_MM;
  const feederPorts = feeders.flatMap((node) => node.ports.filter((port) => port.node !== null).map((port) => ({ port, offset: spend - node.reachLeft * CELL_MM })));
  const reachSearch = feederPorts.length > 0 ? wireSearch(graph, context, feederPorts.map(({ port }) => port.node), spend + POWER_SHORT_REACH * CELL_MM, feederPorts.map(({ offset }) => offset)) : null;
  const shortOf = (node) => {
    let best = Infinity;
    for (const port of node.ports) if (reachSearch && port.node !== null && reachSearch.reached(port.node)) best = Math.min(best, (reachSearch.dist(port.node) - spend) / CELL_MM);
    // Straight drapes count only when they hang clear
    const drapes = [];
    for (const from of feeders) for (const first of from.ports) for (const second of node.ports) drapes.push({ from, route: drapeRoute(first, second) });
    drapes.sort((first, second) => first.route.length / CELL_MM - first.from.reachLeft - (second.route.length / CELL_MM - second.from.reachLeft));
    for (const { from, route } of drapes) {
      const short = route.length / CELL_MM - from.reachLeft;
      if (short >= best) break;
      if (!blockedOn(graph, context, route, 0, [from.module, node.module])) best = short;
    }
    return best;
  };
  const report = {};
  for (const node of nodes) {
    if (node.kind === 'source') continue;
    let fail = null;
    if (node.in.length === 0) {
      const short = node.ports.length > 0 ? shortOf(node) : Infinity;
      if (node.ports.length === 0) fail = { reason: 'no free port' };
      else if (short > 1e-9 && short <= POWER_SHORT_REACH) fail = { reason: 'out of reach', short: Math.ceil(short * REACH_ROUND) / REACH_ROUND };
      else if (short > POWER_SHORT_REACH) fail = { reason: feeders.length > 0 ? 'out of reach' : 'no route', short: feeders.length > 0 ? null : 0 };
      else if (node.fails.has('blocked by module')) fail = { reason: 'blocked by module' };
      else if (node.fails.has('source empty') || !node.fails.has('no free port')) fail = { reason: 'source empty' };
      else fail = { reason: 'no free port' };
    }
    if (node.kind === 'consumer') {
      report[node.module] = powerStatus(node, solved, links, fail);
      // A bed's power split by each plot's own use; the whole bed's figure rides along for display
      const whole = report[node.module];
      if (node.bed) for (const member of node.bed) report[member.id] = { ...whole, demand: ownDemand(member), received: whole.demand > 0 ? (whole.received * ownDemand(member)) / whole.demand : 0, bed: { demand: whole.demand, received: whole.received, plots: node.bed.length } };
    } else report[node.id] = { relay: true, fed: solved.nodes[node.id].received > 0, received: solved.nodes[node.id].received, capped: solved.nodes[node.id].capped, reason: node.in.length === 0 ? fail && fail.reason : null };
  }
  // Short consumers: the nearest other relay whose reach covers them, and its state
  for (const node of nodes) {
    const entry = node.kind === 'consumer' ? report[node.module] : null;
    if (!entry || entry.status === 'full') continue;
    let nearest = null;
    for (const relay of nodes) {
      if (relay.kind !== 'relay' || relay.module === node.module || relay.ports.length === 0) continue;
      const cells = lowerBound(relay, node);
      if (cells <= relay.reach && (!nearest || cells < nearest.cells)) nearest = { relay, cells };
    }
    if (!nearest) continue;
    const state = solved.nodes[nearest.relay.id];
    entry.nearestRelay = { id: nearest.relay.id, module: nearest.relay.module, cells: Math.ceil(nearest.cells * REACH_ROUND) / REACH_ROUND, fed: state.received > 0, capped: !!state.capped, linked: links.some((link) => link.from === nearest.relay.id && link.to === node.id) };
  }
  // Cables per link, own slack, under the pair cap
  const cables = [];
  const perPair = new Map();
  const pairOf = (link) => [link.fromPort.module + ':' + link.fromPort.index, link.toPort.module + ':' + link.toPort.index].sort().join('|');
  // Manual wires first, one cable each, so the pair cap counts them; unpowered ones hang too
  const manualLinks = [...links.filter((link) => link.manual), ...pins.filter((pin) => !pin.linked).map((pin) => ({ id: -1, fromPort: pin.ports[0], toPort: pin.ports[1], route: pin.route, manual: true, idle: true }))];
  // Cables per port, and auto links still owed their first cable there
  const portCables = new Map();
  const owed = new Map();
  const endsOf = (link) => [link.fromPort, link.toPort];
  const bump = (map, port, step) => map.set(portKeyOf(port), (map.get(portKeyOf(port)) || 0) + step);
  for (const link of manualLinks) {
    perPair.set(pairOf(link), (perPair.get(pairOf(link)) || 0) + 1);
    cables.push({ link, laid: layCable(link.route, 0) });
    for (const port of endsOf(link)) bump(portCables, port, 1);
  }
  for (const link of links) if (!link.manual && !link.internal) for (const port of endsOf(link)) bump(owed, port, 1);
  // An extra cable needs room past the first cables other links are owed
  const roomAt = (port) => (portCables.get(portKeyOf(port)) || 0) + (owed.get(portKeyOf(port)) || 0) < port.capacity;
  for (const link of links) {
    if (link.manual || link.internal) continue;
    const rng = localRng(nodes.find((node) => node.id === link.from).key + '~' + nodes.find((node) => node.id === link.to).key);
    const count = rng.int(WIRE_CABLES[0], WIRE_CABLES[1]);
    let strung = 0;
    for (let cable = 0; cable < count; cable++) {
      if ((perPair.get(pairOf(link)) || 0) >= pairCap) break;
      if (strung > 0 && !endsOf(link).every(roomAt)) break;
      const ends = [link.fromPort.module, link.toPort.module];
      // Seeded slack, pulled tighter in halves until the cable hangs clear
      let slack = rng.range(WIRE_SLACK[0], WIRE_SLACK[1]);
      let laid = layCable(link.route, slack);
      for (let tighten = 0; tighten < SLACK_TIGHTEN && blockedOn(graph, context, link.route, slack, ends); tighten++) {
        slack = tighten === SLACK_TIGHTEN - 1 ? 0 : slack / 2;
        laid = layCable(link.route, slack);
      }
      if (blockedOn(graph, context, link.route, slack, ends)) continue;
      perPair.set(pairOf(link), (perPair.get(pairOf(link)) || 0) + 1);
      cables.push({ link, laid });
      for (const port of [link.fromPort, link.toPort]) {
        bump(portCables, port, 1);
        if (strung === 0) bump(owed, port, -1);
      }
      strung++;
    }
    if (strung === 0) for (const port of [link.fromPort, link.toPort]) bump(owed, port, -1);
  }
  // Bundle shared runs; undo shifts that hit something
  const unshifted = cables.map((cable) => cable.laid.pieces.map((piece) => piece.points.map((point) => [...point])));
  bundleCables(cables, ([first, second]) => conduitClear(context, graph.solids, first, second).ok);
  cables.forEach((cable, index) => {
    const offWall = cable.laid.pieces.some((piece) => piece.kind === 'run' && !conduitClear(context, graph.solids, piece.points[0], piece.points[1]).ok);
    if (offWall || cableBlocked(context, cable.laid, [cable.link.fromPort.module, cable.link.toPort.module])) {
      cable.laid.pieces.forEach((piece, at) => (piece.points = unshifted[index][at]));
      rehang(cable.laid);
    }
  });
  const strings = cables.map(({ link, laid }) => {
    const { points, spans } = cablePoints(laid);
    const pieces = laid.pieces.map(({ kind, points: piecePoints, cable }) => ({ kind, points: piecePoints, cable }));
    return makeString('wire', link.fromPort, link.toPort, points, { spans, link: link.id, slack: laid.slack, total: laid.total, pieces, conduit: pieces.some((piece) => piece.kind === 'run'), ...(link.manual ? { manual: true, idle: !!link.idle } : {}) });
  });
  const blocked = nodes.filter((node) => node.in.length === 0 && node.blocked).map((node) => ({ ...makeString('wire', node.blocked.fromPort, node.blocked.toPort, cablePoints(layCable(node.blocked.route, MID_SLACK)).points), blocked: node.blocked.hit }));
  const powered = [...new Set(nodes.filter((node) => (node.kind === 'source' && node.supply > 0) || (node.kind === 'relay' && solved.nodes[node.id].received > 0) || (node.kind === 'consumer' && report[node.module].status === 'full')).flatMap((node) => (node.bed && node.kind === 'consumer' ? node.bed.map((member) => member.id) : [node.module])))].sort((first, second) => first - second);
  return {
    nodes: nodes.map(({ id, module, kind, supply, demand, reach, throughput, level }) => ({ id, module, kind, supply: supply || 0, demand: demand || 0, reach: reach || 0, throughput: throughput || 0, level })),
    links: links.map(({ id, from, to, length, port, fromPort, toPort }) => ({ id, from, to, length, port, fromPort: { module: fromPort.module, index: fromPort.index }, toPort: { module: toPort.module, index: toPort.index } })),
    solved,
    consumers: report,
    cables: strings,
    powered,
    blocked,
    dropped,
  };
}
