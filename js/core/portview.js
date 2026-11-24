import { PORT_PAST_MM, PORT_STEM_MAX_MM, PORT_SIDE_SLACK_MM, PORT_END_SNAP_MM, POWER_SUPPLY, POWER_RELAYS, SOURCE_FAMILIES, PUMP_KINDS } from '../config.js';
import { hasPump } from './catalog.js';
import { endKey, stringTypeOf } from './wiring.js';

const SIDE_AXIS_MAX = 0.5; // normal parts below this are sideways axes
export const HIDDEN_PORT_TYPES = ['line']; // decoration hooks: never shown, hovered or pressed

// A port the player sees and may draw from
export const playablePort = (port) => port.active !== false && !!stringTypeOf(port.type) && !HIDDEN_PORT_TYPES.includes(port.type);

// Which port glyphs show, and in what state; ports out of view rest idle
export function portStates(ports, view) {
  const { drawing, showLines, hovered = null, selection = [], hoverPort = null } = view;
  if (drawing) {
    const lit = new Set(drawing.finish.map(endKey));
    const start = endKey(drawing.start);
    const target = drawing.target ? endKey(drawing.target) : null;
    return ports.map((port) => {
      const key = endKey(port);
      const state = key === start ? 'start' : !lit.has(key) ? 'dim' : key === target ? 'hover' : 'lit';
      return { ...port, state };
    });
  }
  const hoverKey = hoverPort ? endKey(hoverPort) : null;
  const shown = new Set(visiblePorts(ports, { showLines, hovered, selection }).map(endKey));
  return ports.map((port) => {
    const key = endKey(port);
    return { ...port, state: key === hoverKey ? 'hover' : shown.has(key) ? 'shown' : 'idle' };
  });
}

// Show lines shows all; otherwise the settled hover and the selection
export function visiblePorts(ports, { showLines, hovered = null, selection = [] }) {
  if (showLines) return ports;
  return ports.filter((port) => (hovered !== null && port.module === hovered) || selection.includes(port.module));
}

// Port stem: from its wall out to just past its module's outer face
// bodies: world body boxes {module, min, max}
export function portStem(port, bodies) {
  const length = Math.hypot(...port.normal) || 1;
  const out = port.normal.map((value) => value / length);
  const along = port.position.reduce((sum, value, axis) => sum + value * out[axis], 0);
  let face = along;
  for (const box of bodies) {
    if (box.module !== port.module) continue;
    const beside = [0, 1, 2].every((axis) => Math.abs(out[axis]) >= SIDE_AXIS_MAX || (port.position[axis] >= box.min[axis] - PORT_SIDE_SLACK_MM && port.position[axis] <= box.max[axis] + PORT_SIDE_SLACK_MM));
    if (!beside) continue;
    const reach = [0, 1, 2].reduce((sum, axis) => sum + (out[axis] > 0 ? box.max[axis] : box.min[axis]) * out[axis], 0);
    face = Math.max(face, reach);
  }
  const stem = Math.min(face - along, PORT_STEM_MAX_MM) + PORT_PAST_MM;
  return { length: stem, out, tip: port.position.map((value, axis) => value + out[axis] * stem) };
}

// Line ends moved from the port onto its stem tip; stemOf(end) gives a stem or null
export function tipEnds(string, stemOf) {
  const points = string.points;
  if (!points || points.length < 2) return string;
  const moved = [...points];
  for (const [end, index] of [[string.from, 0], [string.to, points.length - 1]]) {
    const stem = end && end.position ? stemOf(end) : null;
    if (!stem) continue;
    const gap = Math.hypot(...points[index].map((value, axis) => value - end.position[axis]));
    if (gap <= PORT_END_SNAP_MM) moved[index] = stem.tip;
  }
  return { ...string, points: moved };
}

// Hover that only changes after it holds still for a delay
export function settledHover(delayMs) {
  let settled = null;
  let pending = null;
  let since = 0;
  return {
    // A new reading at a time; returns the settled module
    update(id, now) {
      if (id !== pending) {
        pending = id;
        since = now;
      }
      if (pending !== settled && now - since >= delayMs) settled = pending;
      return settled;
    },
    // Time left before the pending reading settles, or null
    waiting(now) {
      return pending === settled ? null : Math.max(0, delayMs - (now - since));
    },
    current: () => settled,
    clear() {
      settled = null;
      pending = null;
    },
  };
}

// Port skins: one look per role
export const PORT_SKINS = ['power-source', 'power-relay', 'power', 'water-source', 'water-out', 'water-in'];

// Skin of a port from its module: sources, relays, supplied water, plain ends
export function portSkin(port, instance) {
  const family = instance ? instance.family : null;
  if (port.type === 'power') {
    if (port.relay || POWER_RELAYS[family]) return 'power-relay';
    return POWER_SUPPLY[family] ? 'power-source' : 'power';
  }
  if (port.type === 'water-out') {
    const supplied = port.roof || !!SOURCE_FAMILIES[family] || (!!PUMP_KINDS[family] && !!instance && hasPump(instance));
    return supplied && !port.pass ? 'water-source' : 'water-out';
  }
  return port.type;
}
