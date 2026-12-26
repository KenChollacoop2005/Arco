import { CELL_MM, AXIS_TOL_MM, PIPE_MAX_MM, MAX_WIRES_PER_PAIR, MAX_PIPES_PER_PAIR, MAX_LINES_PER_PAIR, PIPE_HOP_SAG, WIRE_SAG, CURVE_STEPS } from '../config.js';
import { structureMounts, coveredEnds } from './mounts.js';
import { stringContext, pathBlocked, sagPoints, makeString } from './strings.js';
import { pipeSearch, pipePath, pathHead } from './pipes.js';
import { layCable, cablePoints } from './wires.js';
import { waterGraph, linkCost } from './water.js';
import { powerGraph, wireBetween, powerRole } from './power.js';
import { lineBetween } from './lines.js';
import { checkLine, headAt, wireStartAt, linePoints, stemLine, waterPaid, pullAt } from './drawn.js';
import { fxOf, tierBends } from './fx.js';
import { joinedBends } from './mainjoin.js';

export const WIRE_TYPES = ['power', 'water', 'line']; // string types a player can connect
export const PAIR_CAPS = { power: MAX_WIRES_PER_PAIR, water: MAX_PIPES_PER_PAIR, line: MAX_LINES_PER_PAIR }; // most strings per port pair
const COST_ROUND = 10; // costs shown to a tenth
const HEAD_EPS = 1e-6; // head shortfall below this counts as none

// String type a port takes, or null
export function stringTypeOf(portType) {
  if (portType === 'power') return 'power';
  if (portType === 'water-in' || portType === 'water-out') return 'water';
  if (portType === 'line') return 'line';
  return null;
}

export const endKey = (end) => end.module + ':' + end.index;
// One key for a port pair in either order
export const pairKey = (first, second) => [endKey(first), endKey(second)].sort().join('|');
const endOf = (port) => ({ module: port.module, index: port.index });
const sameEnd = (first, second) => first.module === second.module && first.index === second.index;

export const emptyWiring = () => ({ connections: [], cuts: [] });
export const wiringEmpty = (wiring) => !wiring || (wiring.connections.length === 0 && wiring.cuts.length === 0);

const endOk = (end) => !!end && typeof end === 'object' && Number.isInteger(end.module) && Number.isInteger(end.index) && end.index >= 0;

// Checked copy of stored wiring, or null when malformed
export function parseWiring(raw) {
  if (raw === undefined || raw === null) return emptyWiring();
  if (typeof raw !== 'object' || !Array.isArray(raw.connections) || !Array.isArray(raw.cuts)) return null;
  const entry = (item) => (item && endOk(item.a) && endOk(item.b) && WIRE_TYPES.includes(item.type) ? { a: endOf(item.a), b: endOf(item.b), type: item.type } : null);
  const drawn = (item) => {
    const base = entry(item);
    if (!base || item.pivots === undefined) return base;
    return pivotsOk(item.pivots) ? { ...base, pivots: item.pivots.map((point) => [...point]) } : null;
  };
  const connections = raw.connections.map(drawn);
  // A cut with ports set keeps both its ports out of automatic wiring
  const cuts = raw.cuts.map((item) => {
    const base = entry(item);
    return base && item.ports === true ? { ...base, ports: true } : base;
  });
  if (connections.includes(null) || cuts.includes(null)) return null;
  return { connections, cuts };
}

// Lines whose port a neighbour now covers come out (the Arcology's rule); removed: how many
export function withoutCoveredLines(wiring, modules) {
  if (!wiring || wiring.connections.length === 0) return { wiring, removed: 0 };
  const covered = coveredEnds(modules, new Set(wiring.connections.flatMap((connection) => [connection.a.module, connection.b.module])));
  if (covered.size === 0) return { wiring, removed: 0 };
  const connections = wiring.connections.filter((connection) => !covered.has(endKey(connection.a)) && !covered.has(endKey(connection.b)));
  const removed = wiring.connections.length - connections.length;
  return removed > 0 ? { wiring: { ...wiring, connections }, removed } : { wiring, removed: 0 };
}

// Drawn lines a structure change broke: a covered end (covers), or a route that passed before and now fails
export function withoutBrokenLines(wiring, modules, before = null, { covers = true } = {}) {
  const covered = covers ? withoutCoveredLines(wiring, modules) : { wiring, removed: 0 };
  if (!before || !covered.wiring || !covered.wiring.connections.some(isDrawn)) return covered;
  const ends = covered.wiring.connections.every(isDrawn) ? new Set(covered.wiring.connections.flatMap((connection) => [connection.a.module, connection.b.module])) : null;
  const [baseBefore, baseAfter] = [lineBase(before, ends), lineBase(modules, ends)];
  const connections = covered.wiring.connections.filter((connection) => !isDrawn(connection) || drawnRoute(baseAfter, connection, covered.wiring).ok || !drawnRoute(baseBefore, connection, covered.wiring).ok);
  const removed = covered.wiring.connections.length - connections.length;
  return removed > 0 ? { wiring: { ...covered.wiring, connections }, removed: covered.removed + removed } : covered;
}

// Pivots: a list of finite [x, y, z] points in mm
const pivotsOk = (pivots) => Array.isArray(pivots) && pivots.every((point) => Array.isArray(point) && point.length === 3 && point.every(Number.isFinite));
export const isDrawn = (connection) => Array.isArray(connection.pivots);

// Two ends on one part: only a module's relay port to its own power port may join
export const samePart = (first, second) => first.module === second.module && !(first.type === 'power' && second.type === 'power' && !!first.relay !== !!second.relay);

// Two ports as a connection: water runs out to in; else why not
export function orient(first, second) {
  if (sameEnd(first, second)) return { ok: false, reason: 'same-port' };
  const type = stringTypeOf(first.type);
  if (!type || type !== stringTypeOf(second.type)) return { ok: false, reason: 'incompatible' };
  if (type === 'water') {
    if (first.type === second.type) return { ok: false, reason: 'incompatible' };
    const [out, inlet] = first.type === 'water-out' ? [first, second] : [second, first];
    return { ok: true, connection: { a: endOf(out), b: endOf(inlet), type } };
  }
  return { ok: true, connection: { a: endOf(first), b: endOf(second), type } };
}

// Wiring with a connection added
export const withConnection = (wiring, connection) => ({ connections: [...wiring.connections, connection], cuts: wiring.cuts.filter((cut) => pairKey(cut.a, cut.b) !== pairKey(connection.a, connection.b)) });

// Cutting a string: a manual one is removed, an automatic one is recorded as cut
export function withCut(wiring, first, second, type, manual) {
  const key = pairKey(first, second);
  if (manual) {
    const at = wiring.connections.findIndex((connection) => pairKey(connection.a, connection.b) === key);
    return at < 0 ? wiring : { connections: wiring.connections.filter((unused, index) => index !== at), cuts: wiring.cuts };
  }
  if (wiring.cuts.some((cut) => pairKey(cut.a, cut.b) === key)) return wiring;
  return { connections: wiring.connections, cuts: [...wiring.cuts, { a: endOf(first), b: endOf(second), type }] };
}

// Pick up a drawn line's end
export function pickUpEnd(wiring, end) {
  const key = endKey(end);
  let at = -1;
  wiring.connections.forEach((connection, index) => {
    if (isDrawn(connection) && (endKey(connection.a) === key || endKey(connection.b) === key)) at = index;
  });
  if (at < 0) return null;
  const connection = wiring.connections[at];
  const fromA = endKey(connection.b) === key;
  return {
    connection,
    wiring: { connections: wiring.connections.filter((unused, index) => index !== at), cuts: wiring.cuts },
    from: fromA ? connection.a : connection.b,
    pivots: (fromA ? connection.pivots : [...connection.pivots].reverse()).map((point) => [...point]),
  };
}

// Cut a line for good: a drawn one goes, and both ports leave automatic wiring
export function cutLine(wiring, first, second, type, manual) {
  const removed = manual ? withCut(wiring, first, second, type, true) : wiring;
  const key = pairKey(first, second);
  return { connections: removed.connections, cuts: [...removed.cuts.filter((cut) => pairKey(cut.a, cut.b) !== key), { a: endOf(first), b: endOf(second), type, ports: true }] };
}

// Ids mapped one by one; entries whose module maps to null are left out
export function mapWiring(wiring, mapId) {
  const move = (item) => {
    const a = mapId(item.a.module);
    const b = mapId(item.b.module);
    return a === null || a === undefined || b === null || b === undefined ? null : { ...item, a: { module: a, index: item.a.index }, b: { module: b, index: item.b.index } };
  };
  return { connections: wiring.connections.map(move).filter(Boolean), cuts: wiring.cuts.map(move).filter(Boolean) };
}

// Wiring kept across a structure change
export function keepWiring(wiring, before, after, strict = false) {
  if (wiringEmpty(wiring)) return wiring;
  const sign = (instance) => (strict ? [instance.family, instance.x, instance.y, instance.z, instance.rot & 3].join(':') : instance.family);
  const signBefore = new Map(before.map((instance) => [instance.id, sign(instance)]));
  const signAfter = new Map(after.map((instance) => [instance.id, sign(instance)]));
  const kept = mapWiring(wiring, (id) => (signAfter.has(id) && signAfter.get(id) === signBefore.get(id) ? id : null));
  return kept.connections.length === wiring.connections.length && kept.cuts.length === wiring.cuts.length ? wiring : kept;
}

// Ports, string context and route graphs of one structure, reused while only the wiring changes
// only: ids whose ports to list, for checks that read no other port
export function serviceBase(modules, { only = null } = {}) {
  return { modules, mounts: structureMounts(modules, undefined, { only }), context: stringContext(modules), water: {}, power: {}, inletSearches: new Map() };
}

// Base for checking drawn lines: ports of the line ends only (ends null: every port); kept per structure
const lineBases = new WeakMap();
export function lineBase(modules, ends = null) {
  const key = ends ? [...ends].sort((first, second) => first - second).join(',') : '*';
  const kept = lineBases.get(modules);
  if (kept && kept.key === key) return kept.base;
  const base = serviceBase(modules, { only: ends });
  lineBases.set(modules, { key, base });
  return base;
}

const BASES_KEPT = 4; // structure bases a cache keeps
const BASE_PREFIX = 'base:'; // cache keys of structure bases

// Cached base per structure key
export function baseFrom(store, key, modules) {
  if (!store) return serviceBase(modules);
  const found = store.get(BASE_PREFIX + key);
  if (found) return found;
  const made = serviceBase(modules);
  store.set(BASE_PREFIX + key, made);
  const kept = [...store.keys()].filter((name) => typeof name === 'string' && name.startsWith(BASE_PREFIX));
  for (const name of kept.slice(0, Math.max(0, kept.length - BASES_KEPT))) store.delete(name);
  return made;
}

const portIn = (base, end) => base.mounts.find((port) => port.module === end.module && port.index === end.index && port.active) || null;
const round = (value) => Math.round(value * COST_ROUND) / COST_ROUND;

// Automatic route of one connection, or a reason
export function manualRoute(base, connection) {
  const context = base.context;
  const first = portIn(base, connection.a);
  const second = portIn(base, connection.b);
  if (!first || !second) return { ok: false, reason: 'missing-port', points: [], blocker: null };
  const oriented = orient(first, second);
  if (!oriented.ok) return { ok: false, reason: oriented.reason, points: [], blocker: null };
  if (oriented.connection.type !== connection.type || !sameEnd(oriented.connection.a, connection.a)) return { ok: false, reason: 'incompatible', points: [], blocker: null };
  const straight = [first.position, second.position];
  const between = (ends) => pathBlocked(context, straight, ends);
  if (samePart(first, second)) return { ok: false, reason: 'same-part', points: straight, blocker: null };
  if (connection.type === 'power') {
    const { graph, live } = powerGraph(base.modules, base.mounts, context, base.power);
    const from = live.find((port) => sameEnd(port, first));
    const to = live.find((port) => sameEnd(port, second));
    const found = wireBetween(graph, context, from, to);
    if (found.fail) {
      const points = cablePoints(layCable(found.blocked.route, 0)).points;
      return { ok: false, reason: found.fail, points, blocker: found.blocked.hit ? found.blocked.hit.module : null };
    }
    return { ok: true, type: 'power', route: found.route, points: cablePoints(layCable(found.route, 0)).points, length: found.route.length, cost: { reach: round(found.cells) } };
  }
  if (connection.type === 'water') {
    if (Math.hypot(...[0, 1, 2].map((axis) => first.position[axis] - second.position[axis])) > PIPE_MAX_MM) return { ok: false, reason: 'too-long', points: straight, blocker: null };
    const { graph, waterPorts } = waterGraph(base.modules, base.mounts, context, base.water);
    const out = waterPorts.find((port) => sameEnd(port, first));
    const inlet = waterPorts.find((port) => sameEnd(port, second));
    if (out.node === null || inlet.node === null) return { ok: false, reason: 'no-route', points: straight, blocker: null };
    if (!base.inletSearches.has(inlet.node)) base.inletSearches.set(inlet.node, pipeSearch(graph, [inlet.node], false));
    const search = base.inletSearches.get(inlet.node);
    if (!search.reached(out.node)) {
      const hit = between([first.module, second.module]);
      return { ok: false, reason: hit ? 'blocked' : 'no-route', points: straight, blocker: hit ? hit.module : null };
    }
    const path = pipePath(graph, search, out.node);
    const size = pathHead(path.points);
    const length = path.points.slice(1).reduce((sum, point, index) => sum + Math.hypot(...[0, 1, 2].map((axis) => point[axis] - path.points[index][axis])), 0);
    return { ok: true, type: 'water', route: { points: path.points, spans: path.spans, length }, size, points: path.points, length, cost: { head: round(linkCost(size)), climbs: size.up > 0 } };
  }
  const found = lineBetween(context, first, second);
  if (found.fail) return { ok: false, reason: found.fail, points: found.line ? found.line.points : straight, blocker: found.line && found.line.blocked ? found.line.blocked.module : null };
  return { ok: true, type: 'line', line: found.line, points: found.line.points, length: found.line.length, cost: { cells: round(found.line.length / CELL_MM) } };
}

// Plain route of a connection, cached on the base by its two ends
function plainRoute(base, connection) {
  if (!base.plainRoutes) base.plainRoutes = new Map();
  const key = endKey(connection.a) + '>' + endKey(connection.b);
  if (!base.plainRoutes.has(key)) base.plainRoutes.set(key, manualRoute(base, connection));
  return base.plainRoutes.get(key);
}

// Lines of one type as {a, b, points}, for upstream budgets; skip leaves one out
function drawnLines(base, wiring, type, skip = null) {
  const out = [];
  for (const connection of wiring.connections) {
    if (connection === skip || connection.type !== type) continue;
    const first = portIn(base, connection.a);
    const second = portIn(base, connection.b);
    if (!first || !second) continue;
    if (isDrawn(connection)) out.push({ a: first, b: second, points: linePoints(first, second, connection.pivots) });
    // Plain pipes spend the head of their routed pipe
    else if (type === 'water') {
      const route = plainRoute(base, connection);
      if (route.ok) out.push({ a: first, b: second, points: route.points, head: linkCost(route.size), up: route.size.up });
    }
  }
  return out;
}

// Plain pipes spend head like drawn ones
function plainHead(base, wiring, connection, first, second, result) {
  const start = { ...headAt(base.modules, drawnLines(base, wiring, 'water', connection), first), pull: pullAt(base.modules, second) };
  const paid = waterPaid(start, linkCost(result.size), result.size.up);
  if (!paid.ok) return { ok: false, reason: 'gravity-climb', points: result.points, blocker: null };
  if (paid.head > start.head + HEAD_EPS) return { ok: false, reason: 'out-of-head', points: result.points, blocker: null };
  return result;
}

// Where a drawn line starts its budget: head at its outlet, or wire already spent upstream
export function drawnStart(base, wiring, connection, first, second) {
  const ended = [...new Set([first, second].filter(Boolean).map((port) => port.module))].map((id) => base.modules.find((instance) => instance.id === id));
  // Perks and source tiers at either end: more bends, or none counted for wires
  const bends = ended.reduce((sum, instance) => sum + (fxOf(instance).bends[connection.type] || 0) + tierBends(instance, connection.type) + (connection.type === 'water' ? joinedBends(base.modules, instance) : 0), 0);
  const extra = { ...(bends > 0 ? { bends } : {}), ...(connection.type === 'power' && ended.some((instance) => fxOf(instance).nolimit) ? { nolimit: true } : {}) };
  if (connection.type === 'water') return { ...headAt(base.modules, drawnLines(base, wiring, 'water', connection), first), pull: pullAt(base.modules, second), ...extra };
  if (connection.type === 'line') return { used: 0 };
  const lines = drawnLines(base, wiring, 'power', connection);
  const roleOf = (instance) => (instance ? powerRole(instance) : null);
  const ends = [first, second].filter(Boolean).map((port) => wireStartAt(base.modules, lines, port.module, roleOf));
  const best = ends.reduce((top, end) => (end.budget - end.used > top.budget - top.used ? end : top));
  return { used: best.used, budget: best.budget, ...extra };
}

// Points of a drawn line as it hangs: hops and spans sag a little
function hangPoints(points, kinds, sagShare) {
  const out = [points[0]];
  kinds.forEach((kind, index) => {
    const from = points[index];
    const to = points[index + 1];
    if (kind === 'hop' || kind === 'span') out.push(...sagPoints(from, to, Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) * sagShare, CURVE_STEPS).slice(1));
    else out.push(to);
  });
  return out;
}

// Route of a drawn connection checked by the drawing rules, shaped for the planners
export function drawnRoute(base, connection, wiring) {
  const first = portIn(base, connection.a);
  const second = portIn(base, connection.b);
  if (!first || !second) return { ok: false, reason: 'missing-port', points: [], blocker: null };
  const oriented = orient(first, second);
  if (!oriented.ok) return { ok: false, reason: oriented.reason, points: [], blocker: null };
  if (oriented.connection.type !== connection.type || !sameEnd(oriented.connection.a, connection.a)) return { ok: false, reason: 'incompatible', points: [], blocker: null };
  if (samePart(first, second)) return { ok: false, reason: 'same-part', points: [first.position, second.position], blocker: null };
  const points = linePoints(first, second, connection.pivots);
  const start = drawnStart(base, wiring, connection, first, second);
  const checked = checkLine(base.context, connection.type, points, start, [stemLine(first), stemLine(second)]);
  if (!checked.ok) return { ok: false, reason: checked.reason, points, blocker: checked.blocker, at: checked.at };
  const length = checked.totals.length;
  const cost = connection.type === 'water' ? { head: round(checked.totals.head) } : { reach: round(checked.totals.cells) };
  if (connection.type === 'water') {
    const hung = hangPoints(points, checked.kinds, PIPE_HOP_SAG);
    return { ok: true, type: 'water', drawn: true, route: { points: hung, spans: [], length }, size: pathHead(points), points: hung, length, cost };
  }
  if (connection.type === 'power') {
    const pieces = checked.kinds.map((kind, index) => ({ kind: kind === 'span' ? 'span' : 'stub', points: [points[index], points[index + 1]], normal: null }));
    const route = { pieces, length, drawn: true };
    return { ok: true, type: 'power', drawn: true, route, points: cablePoints(layCable(route, 0)).points, length, cost };
  }
  const hung = hangPoints(points, checked.kinds, WIRE_SAG[0]);
  return { ok: true, type: 'line', drawn: true, line: makeString('line', first, second, hung, { drawn: true }), points: hung, length, cost };
}

// Every connection checked in order
export function checkWiring(base, wiring) {
  const used = new Map();
  const pairs = new Map();
  const pinned = { power: [], water: [], line: [] };
  const connections = wiring.connections.map((connection, at) => {
    const first = portIn(base, connection.a);
    const second = portIn(base, connection.b);
    let result = !first || !second ? { ok: false, reason: 'missing-port', points: [], blocker: null } : null;
    if (!result && [first, second].some((port) => (used.get(endKey(port)) || 0) >= port.capacity + (port.type === 'power' ? fxOf(base.modules.find((instance) => instance.id === port.module)).lines : 0))) result = { ok: false, reason: 'port-full', points: [first.position, second.position], blocker: null };
    if (!result && (pairs.get(pairKey(first, second)) || 0) >= PAIR_CAPS[connection.type]) result = { ok: false, reason: 'pair-cap', points: [first.position, second.position], blocker: null };
    if (!result) result = isDrawn(connection) ? drawnRoute(base, connection, wiring) : plainRoute(base, connection);
    if (result.ok && result.type === 'water' && !isDrawn(connection)) result = plainHead(base, wiring, connection, first, second, result);
    if (result.ok) {
      for (const port of [first, second]) used.set(endKey(port), (used.get(endKey(port)) || 0) + 1);
      pairs.set(pairKey(first, second), (pairs.get(pairKey(first, second)) || 0) + 1);
      pinned[connection.type].push({ at, a: connection.a, b: connection.b, out: connection.a, in: connection.b, route: result.route, size: result.size, line: result.line, drawn: isDrawn(connection) });
    }
    return { ...connection, ...result };
  });
  // A cut blocks its pair, and with ports set each of its two ports too
  return { connections, pinned, cuts: new Set(wiring.cuts.flatMap((cut) => (cut.ports ? [pairKey(cut.a, cut.b), endKey(cut.a), endKey(cut.b)] : [pairKey(cut.a, cut.b)]))) };
}

// Manual connections that break the rules, as indices, for the validator
export function wiringProblems(base, wiring) {
  if (wiringEmpty(wiring)) return [];
  const portAt = (end) => base.mounts.find((port) => port.module === end.module && port.index === end.index) || null;
  // Points for a highlight: the two ports and the bends between
  const pointsOf = (result) => {
    const ends = [portAt(result.a), portAt(result.b)];
    if (ends.some((port) => !port)) return result.points || [];
    return [ends[0].position, ...(result.pivots || []), ends[1].position];
  };
  return checkWiring(base, wiring).connections.map((result, index) => (result.ok ? null : { index, reason: result.reason, type: result.type, a: result.a, b: result.b, points: pointsOf(result) })).filter(Boolean);
}
