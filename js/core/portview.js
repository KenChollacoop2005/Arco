import { endKey } from './wiring.js';

// Which port glyphs show, and in what state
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
  return visiblePorts(ports, { showLines, hovered, selection }).map((port) => ({ ...port, state: endKey(port) === hoverKey ? 'hover' : 'shown' }));
}

// Show lines shows all; otherwise the settled hover and the selection
export function visiblePorts(ports, { showLines, hovered = null, selection = [] }) {
  if (showLines) return ports;
  return ports.filter((port) => (hovered !== null && port.module === hovered) || selection.includes(port.module));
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
