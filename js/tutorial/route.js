import { drawnRoute, orient, endKey } from '../core/wiring.js';
import { squared, bentRoute } from '../core/prewire.js';
import { nearWall } from '../core/drawn.js';

const AXIS_ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]; // ways to square a route

// Square, bent and straight routes between two points
const routesBetween = (from, to) => [...AXIS_ORDERS.map((order) => squared([from, to], order)), ...[0, 1, 2].map((axis) => bentRoute(from, to, axis)), [from, to]];

// Fewest-bend drawn line between two modules' ports that passes the drawing rules, or null
// from and to: {module, type}; lineType: water or power
export function routeLine(base, wiring, from, to, lineType) {
  const used = new Map();
  for (const connection of wiring.connections) for (const end of [connection.a, connection.b]) used.set(endKey(end), (used.get(endKey(end)) || 0) + 1);
  const free = (port) => port.active !== false && (used.get(endKey(port)) || 0) < port.capacity;
  const starts = base.mounts.filter((port) => port.module === from.module && port.type === from.type && free(port));
  const ends = base.mounts.filter((port) => port.module === to.module && port.type === to.type && free(port));
  const options = [];
  for (const start of starts) for (const end of ends) for (const points of routesBetween(start.position, end.position)) options.push({ start, end, points });
  options.sort((first, second) => first.points.length - second.points.length);
  for (const { start, end, points } of options) {
    const pivots = points.slice(1, -1);
    if (!pivots.every((point) => nearWall(base.context, point))) continue;
    const oriented = orient(start, end).connection;
    const forward = oriented.a.module === start.module && oriented.a.index === start.index;
    const connection = { ...oriented, type: lineType, pivots: forward ? pivots : [...pivots].reverse() };
    if (drawnRoute(base, connection, wiring).ok) return connection;
  }
  return null;
}
