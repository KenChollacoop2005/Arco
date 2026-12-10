import { CELL_MM, STORY_MM, PLOT_CLUTTER, PLOT_FITTING_HALF, PLOT_LOOK, PLOT_BED } from '../config.js';
import { instanceCells, cellInPlinth } from './grid.js';
import { basicPlotOf, plotJoins, plotPortSpots } from './plots.js';
import { frameOf, paveReach } from './plotbeds.js';
import { makeRng, mixSeed, hashString } from './rng.js';

// Odds and ends round the outside of plot beds, seeded from the cells: pure, render only
const SALT = 0xc107; // keeps prop rolls apart from bed rolls
const EDGE_MM = CELL_MM / 2; // cell edge from its centre
const PAVE_MM = 2.5; // paving height under planters and both hydroponics
const WALL_KEEP_MM = 1; // a prop stays this far inside its own cell edge
const FRAME_KEEP_MM = 0.3; // and this far off the frame's roughest reach
const OUT_MM = [0.4, 1.2]; // a prop outside the cell sits this far past the edge, plus up to the second
const SCALE = [0.85, 1.15]; // seeded prop size
export const CLUTTER_RADIUS = { pile: 1.3, bag: 1.0, can: 1.1, trowel: 0.9, fork: 0.9, bucket: 0.9, crate: 1.2, pot: 0.75, tuft: 0.7, stone: 0.55, leaves: 0.9, mushroom: 0.45 }; // prop footprint radius, mm
const SIDE_STEPS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // world sides east, north, west, south

// Outer reach of a plot type's frame at its roughest
function frameReach(type) {
  if (!PLOT_BED[type]) return PLOT_LOOK[type].half[1];
  const frame = frameOf(type);
  return frame.far + (frame.bulge || 0) + (frame.jitter || 0);
}

// A seeded kind from the weighted list
function pickKind(rng) {
  const entries = Object.entries(PLOT_CLUTTER.kinds);
  let roll = rng.next() * entries.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [kind, weight] of entries) {
    roll -= weight;
    if (roll <= 0) return kind;
  }
  return entries[entries.length - 1][0];
}

// Props round the open sides of every basic plot: [{kind, x, y, z, turn, scale, pick}], world mm
export function clutterSpots(modules) {
  const joins = plotJoins(modules);
  const ground = new Set();
  for (const instance of modules) if (instance.z === 0) for (const [cellX, cellY] of instanceCells(instance)) ground.add(`${cellX},${cellY}`);
  const spots = [];
  const clear = (x, y, radius) => spots.every((other) => Math.hypot(other.x - x, other.y - y) >= other.radius + radius);
  for (const instance of modules) {
    const basic = basicPlotOf(instance);
    if (!basic) continue;
    const type = basic.plot;
    const [[cellX, cellY]] = instanceCells(instance);
    const [centerX, centerY] = [(cellX + 0.5) * CELL_MM, (cellY + 0.5) * CELL_MM];
    const base = instance.z * STORY_MM;
    const mask = joins.get(instance.id) || 0;
    for (let side = 0; side < 4; side++) {
      if (mask & (1 << side)) continue;
      const rng = makeRng(mixSeed(hashString(`${cellX},${cellY},${instance.z}`), SALT + side));
      if (!rng.chance(PLOT_CLUTTER.chance)) continue;
      const kind = pickKind(rng);
      const scale = rng.range(...SCALE);
      const radius = CLUTTER_RADIUS[kind] * scale;
      // Keep along the side clear of its port fittings and the cell corners
      const local = (side - instance.rot + 4) & 3;
      const fits = plotPortSpots(type).filter(([, spotSide]) => spotSide === local).map(([, , share]) => (share - 0.5) * CELL_MM);
      const reach = EDGE_MM - PLOT_CLUTTER.cornerMm - radius;
      let along = null;
      for (let tries = 0; tries < 6 && along === null && reach > 0; tries++) {
        const pick = rng.range(-reach, reach);
        if (fits.every((fit) => Math.abs(pick - fit) >= PLOT_FITTING_HALF[0] + PLOT_CLUTTER.keepMm + radius)) along = pick;
      }
      if (along === null) continue;
      // Inside the cell past the frame, else on empty plinth just outside it
      const [low, high] = [frameReach(type) + FRAME_KEEP_MM + radius, EDGE_MM - WALL_KEEP_MM - radius];
      const paveHeight = type === 'farmplot' ? 0 : PAVE_MM;
      const setback = type === 'farmplot' ? EDGE_MM : type === 'hydro' ? 3 : EDGE_MM - paveReach(type);
      let across = null;
      let z = base;
      if (high >= low) {
        across = rng.range(low, high);
        const paveEdge = EDGE_MM - setback;
        if (across - radius < paveEdge && across + radius > paveEdge) across = paveEdge + radius <= high ? paveEdge + radius : paveEdge - radius;
        if (across < low) across = null;
        else if (across + radius <= paveEdge) z = base + paveHeight;
      }
      if (across === null && instance.z === 0) {
        const [stepX, stepY] = SIDE_STEPS[side];
        const [outX, outY] = [cellX + stepX, cellY + stepY];
        if (cellInPlinth(outX, outY) && !ground.has(`${outX},${outY}`)) [across, z] = [EDGE_MM + OUT_MM[0] + radius + rng.range(0, OUT_MM[1]), 0];
      }
      if (across === null) continue;
      const [normalX, normalY] = SIDE_STEPS[side];
      const [x, y] = [centerX + normalX * across - normalY * along, centerY + normalY * across + normalX * along];
      if (!clear(x, y, radius)) continue;
      spots.push({ kind, x, y, z, radius, turn: rng.range(0, Math.PI * 2), scale, pick: rng.next() });
    }
  }
  return spots;
}
