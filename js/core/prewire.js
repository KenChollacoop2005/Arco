import { PIPE_LENGTH_CELLS, WIRE_BUDGET_CELLS, CELL_MM, DRAWABLE_MM, PIVOT_OFF_MM, SURFACE_STEP_MM } from '../config.js';
import { plinthReachMm } from './grid.js';
import { checkWiring, emptyWiring, drawnRoute, endKey } from './wiring.js';
import { planServices } from './services.js';
import { powerRole } from './power.js';
import { nearWall, checkSegment, solidAt } from './drawn.js';

const SAME_MM = 0.3; // points closer than this merge
const STRAIGHT_SIN = 0.02; // corners flatter than this are dropped
const CABLE_TOL_MM = 1.2; // cable sag kept within this when simplifying
const SDS_SHARE = 0.25; // share of a run kept straight at each end of a straight, diagonal, straight line
const STUB_MM = 2.5; // route corners this close to a port are its stub, left out
const FILL_TRIES = 400; // most extra lines tried for consumers still short
const AXIS_ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]; // ways to square a route
const SETTLE_REACH_MM = CELL_MM / 2; // a generated pivot looks this far for the real wall
const AXIS_STEPS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]; // the six ways to a wall
export { DRAWABLE_MM };

const sub = (first, second) => [0, 1, 2].map((axis) => first[axis] - second[axis]);
const length = (vector) => Math.hypot(...vector);

// Points without repeats or straight-through corners
export function simplify(points) {
  const kept = [];
  for (const point of points) if (kept.length === 0 || length(sub(point, kept[kept.length - 1])) > SAME_MM) kept.push(point);
  for (let index = kept.length - 2; index >= 1; index--) {
    const before = sub(kept[index], kept[index - 1]);
    const after = sub(kept[index + 1], kept[index]);
    const cross = [before[1] * after[2] - before[2] * after[1], before[2] * after[0] - before[0] * after[2], before[0] * after[1] - before[1] * after[0]];
    if (length(cross) <= STRAIGHT_SIN * length(before) * length(after)) kept.splice(index, 1);
  }
  return kept;
}

// Douglas Peucker: fewest points within a tolerance of the curve
function thinCurve(points, tolerance) {
  if (points.length <= 2) return points;
  const [first, last] = [points[0], points[points.length - 1]];
  const span = sub(last, first);
  const spanLength = length(span) || 1;
  let far = 0;
  let at = 0;
  for (let index = 1; index < points.length - 1; index++) {
    const offset = sub(points[index], first);
    const cross = [offset[1] * span[2] - offset[2] * span[1], offset[2] * span[0] - offset[0] * span[2], offset[0] * span[1] - offset[1] * span[0]];
    const gap = length(cross) / spanLength;
    if (gap > far) {
      far = gap;
      at = index;
    }
  }
  if (far <= tolerance) return [first, last];
  return [...thinCurve(points.slice(0, at + 1), tolerance).slice(0, -1), ...thinCurve(points.slice(at), tolerance)];
}

const endOf = (end) => ({ module: end.module, index: end.index });

// A path in straight runs: each move split by axis
export function squared(points, order = null) {
  const out = [points[0]];
  for (let index = 1; index < points.length; index++) {
    const at = [...out[out.length - 1]];
    const to = points[index];
    const axes = order || [0, 1, 2].sort((first, second) => Math.abs(to[second] - at[second]) - Math.abs(to[first] - at[first]));
    for (const axis of axes) {
      if (Math.abs(to[axis] - at[axis]) <= 1e-6) continue;
      at[axis] = to[axis];
      out.push([...at]);
    }
  }
  return simplify(out);
}

// Fewest corners of a route
export function shortcut(context, type, points) {
  const kept = [points[0]];
  let at = 0;
  while (at < points.length - 1) {
    let next = at + 1;
    for (let later = points.length - 1; later > at + 1; later--) {
      if (checkSegment(context, type, points[at], points[later]).ok) {
        next = later;
        break;
      }
    }
    kept.push(points[next]);
    at = next;
  }
  return kept;
}

// Straight, diagonal, straight: a straight leg out of each end along one axis, a diagonal between
export function bentRoute(start, finish, axis) {
  const leg = (finish[axis] - start[axis]) * SDS_SHARE;
  const first = start.map((value, index) => (index === axis ? value + leg : value));
  const second = finish.map((value, index) => (index === axis ? value - leg : value));
  return simplify([start, first, second, finish]);
}

// Tidy shapes between two ends: squared runs in every axis order, then straight, diagonal, straight
const tidyRoutes = (start, finish) => [...AXIS_ORDERS.map((order) => squared([start, finish], order)), ...[0, 1, 2].map((axis) => bentRoute(start, finish, axis))];
const squaredOnly = (start, finish) => AXIS_ORDERS.map((order) => squared([start, finish], order));
const bentOnly = (start, finish) => [0, 1, 2].map((axis) => bentRoute(start, finish, axis));

// Route corners of a cable, stubs at the ports left out
function cableCorners(wire) {
  const corners = simplify((wire.pieces || []).flatMap((piece) => [piece.points[0], piece.points[piece.points.length - 1]]));
  const [first, last] = [wire.points[0], wire.points[wire.points.length - 1]];
  return corners.slice(1, -1).filter((point) => length(sub(point, first)) > STUB_MM && length(sub(point, last)) > STUB_MM);
}

// A generated pivot moved onto the real wall nearest it, off by the hand pivot gap
export function settlePivot(context, point) {
  let best = null;
  const onPlinth = Math.hypot(point[0], point[1]) <= plinthReachMm() && point[2] > 0 && point[2] <= SETTLE_REACH_MM;
  if (onPlinth) best = { step: [0, 0, -1], gap: point[2] + SURFACE_STEP_MM / 2 };
  for (const step of AXIS_STEPS) {
    for (let gap = 0; gap <= SETTLE_REACH_MM && (!best || gap < best.gap); gap += SURFACE_STEP_MM) {
      if (!solidAt(context, point.map((value, axis) => value + step[axis] * gap))) continue;
      if (gap === 0) return point;
      best = { step, gap };
      break;
    }
  }
  if (!best) return point;
  const move = best.gap - SURFACE_STEP_MM / 2 - PIVOT_OFF_MM;
  return point.map((value, axis) => value + best.step[axis] * move);
}

// The same line with every pivot settled on its wall
const settled = (context, connection) => ({ ...connection, pivots: connection.pivots.map((point) => settlePivot(context, point)) });
// Settled, with pivots still in the air left out
const grounded = (context, connection) => ({ ...connection, pivots: settled(context, connection).pivots.filter((point) => nearWall(context, point)) });
// Settled, then squared again between the two ends, so runs stay on one axis
const resquared = (context, connection, start, finish) => ({ ...connection, pivots: squared([start, ...settled(context, connection).pivots, finish]).slice(1, -1) });

const ALIGN_MM = 0.05; // a segment moving less than this off one axis counts as straight
// True when every segment from start through the pivots to finish runs along one axis
export function squareLine(start, finish, pivots) {
  const points = [start, ...pivots, finish];
  return points.slice(1).every((point, index) => [0, 1, 2].filter((axis) => Math.abs(point[axis] - points[index][axis]) > ALIGN_MM).length <= 1);
}

// A square option never takes a settled form that runs off axis
const keepsSquare = (start, finish, source, form) => !squareLine(start, finish, source.pivots) || squareLine(start, finish, form.pivots);

// Every form of each option, square forms of all options before any diagonal one
function ordered(context, options, start, finish) {
  const forms = options.flatMap((connection) => [connection, resquared(context, connection, start, finish), ...[settled(context, connection), grounded(context, connection)].filter((form) => keepsSquare(start, finish, connection, form))]);
  const square = forms.filter((connection) => squareLine(start, finish, connection.pivots));
  return [...square, ...forms.filter((connection) => !square.includes(connection))];
}

// Candidate drawn lines from automatic pipes and wires, most faithful first
function candidates(services, context, positionOf) {
  const out = [];
  for (const pipe of services.pipes || []) {
    if (pipe.from.module === pipe.to.module) continue;
    const ends = { a: endOf(pipe.from), b: endOf(pipe.to), type: 'water' };
    const [start, finish] = [pipe.points[0], pipe.points[pipe.points.length - 1]];
    const route = squared(simplify(pipe.points));
    // The route moved onto the real walls, squared again so runs stay on one axis
    const onWalls = squared([start, ...route.slice(1, -1).map((point) => settlePivot(context, point)), finish]);
    // Square runs first; a diagonal only where none fits, best as straight, diagonal, straight
    const options = [onWalls, route, ...squaredOnly(start, finish), ...bentOnly(start, finish), shortcut(context, 'water', onWalls), shortcut(context, 'water', route)];
    out.push({ ends: [positionOf(pipe.from) || start, positionOf(pipe.to) || finish], options: options.map((points) => ({ ...ends, pivots: points.slice(1, -1) })) });
  }
  for (const wire of services.wires || []) {
    if (wire.from.module === wire.to.module) continue;
    const thinned = thinCurve(simplify(wire.points), CABLE_TOL_MM).slice(1, -1).filter((point) => nearWall(context, point));
    const ends = { a: endOf(wire.from), b: endOf(wire.to), type: 'power' };
    const corners = cableCorners(wire);
    const [start, finish] = [wire.points[0], wire.points[wire.points.length - 1]];
    const short = shortcut(context, 'power', [start, ...corners, finish]).slice(1, -1);
    const square = squared([start, ...corners.map((point) => settlePivot(context, point)), finish]);
    // Square runs first; a diagonal only where none fits, best as straight, diagonal, straight
    const tidy = [square, squared([start, ...corners, finish]), ...tidyRoutes(start, finish)].map((points) => ({ ...ends, pivots: points.slice(1, -1) }));
    out.push({ ends: [positionOf(wire.from) || start, positionOf(wire.to) || finish], options: [...tidy, { ...ends, pivots: corners }, { ...ends, pivots: short }, { ...ends, pivots: [] }, { ...ends, pivots: thinned }] });
  }
  return out.map(({ ends, options }) => ordered(context, options, ...ends));
}

// Extra lines for consumers still short: square routes from any port with room, water or power
function fill(base, wiring, seedText, type, oldPower = false, oneFeed = false) {
  const services = planServices(base.modules, seedText, { base, wiring, auto: false, oldPower, oneFeed });
  const reports = (type === 'water' ? services.water.consumers : services.power.consumers) || {};
  const short = new Set(Object.entries(reports).filter(([, report]) => report.status !== 'full').map(([id]) => Number(id)));
  if (short.size === 0) return wiring;
  const load = new Map();
  for (const connection of wiring.connections) for (const end of [connection.a, connection.b]) load.set(endKey(end), (load.get(endKey(end)) || 0) + 1);
  const free = (port) => port.active && (load.get(endKey(port)) || 0) < port.capacity;
  const [fromType, toType] = type === 'water' ? ['water-out', 'water-in'] : ['power', 'power'];
  const sources = base.mounts.filter((port) => port.type === fromType && free(port) && !short.has(port.module));
  const targets = base.mounts.filter((port) => port.type === toType && short.has(port.module) && free(port));
  const reach = (type === 'water' ? PIPE_LENGTH_CELLS : WIRE_BUDGET_CELLS) * CELL_MM;
  // Fixed rule: only source and relay ports send power, and relays take it only from sources
  const roleOf = new Map(base.modules.map((instance) => [instance.id, (powerRole(instance) || {}).kind]));
  const sends = (port) => oldPower || type === 'water' || port.relay || roleOf.get(port.module) === 'source' || roleOf.get(port.module) === 'relay';
  const takes = (port, source) => oldPower || type === 'water' || (!port.relay && roleOf.get(port.module) !== 'relay') || roleOf.get(source.module) === 'source';
  const pairs = [];
  for (const target of targets) for (const source of sources) {
    if (source.module === target.module || !sends(source) || !takes(target, source)) continue;
    const gap = length(sub(source.position, target.position));
    if (gap <= reach) pairs.push({ source, target, gap });
  }
  pairs.sort((first, second) => first.gap - second.gap);
  let next = wiring;
  let tries = 0;
  for (const { source, target } of pairs) {
    if (!short.has(target.module) || tries >= FILL_TRIES || !free(source) || !free(target)) continue;
    const routes = type === 'water' ? tidyRoutes(source.position, target.position) : [...tidyRoutes(source.position, target.position), [source.position, target.position]];
    for (const points of routes) {
      tries++;
      const plain = { a: endOf(source), b: endOf(target), type: type === 'water' ? 'water' : 'power', pivots: points.slice(1, -1) };
      const connection = [plain, resquared(base.context, plain, source.position, target.position)].find((option) => option.pivots.every((point) => nearWall(base.context, point)) && drawnRoute(base, option, next).ok);
      if (!connection) continue;
      next = { connections: [...next.connections, connection], cuts: [] };
      for (const end of [source, target]) load.set(endKey(end), (load.get(endKey(end)) || 0) + 1);
      short.delete(target.module);
      break;
    }
  }
  return next;
}

// Lines that still pass on this structure; failing ones drop out until the rest all pass
export function keepPassing(base, wiring) {
  let kept = wiring.connections;
  for (;;) {
    const checked = checkWiring(base, { connections: kept, cuts: [] }).connections;
    if (checked.every((result) => result.ok)) return { connections: kept, cuts: [] };
    kept = kept.filter((connection, index) => checked[index].ok);
  }
}

// Automatic lines that pass every drawing rule
export function prewire(base, services, seedText = '', { oldPower = false, oneFeed = false } = {}) {
  const positionOf = (end) => {
    const port = base.mounts.find((entry) => entry.module === end.module && entry.index === end.index);
    return port ? port.position : null;
  };
  const options = candidates(services, base.context, positionOf).map((list) => list.filter((connection) => connection.pivots.every((point) => nearWall(base.context, point))));
  let chosen = options.map((list) => list[0]).filter(Boolean);
  // Enough rounds for a line to try every option it has
  const passes = Math.max(0, ...options.map((list) => list.length));
  for (let pass = 0; pass < passes; pass++) {
    const checked = checkWiring(base, { connections: chosen, cuts: [] }).connections;
    if (checked.every((result) => result.ok)) break;
    // A refused line tries its next option, else drops out
    chosen = chosen.map((connection, index) => {
      if (checked[index].ok) return connection;
      const list = options.find((entry) => entry.includes(connection));
      const next = list ? list[list.indexOf(connection) + 1] : null;
      return next || null;
    }).filter(Boolean);
  }
  chosen = keepPassing(base, { connections: chosen, cuts: [] }).connections;
  const filled = fill(base, fill(base, { connections: chosen, cuts: [] }, seedText, 'power', oldPower, oneFeed), seedText, 'water', oldPower, oneFeed);
  return filled.connections.length === 0 ? emptyWiring() : filled;
}
