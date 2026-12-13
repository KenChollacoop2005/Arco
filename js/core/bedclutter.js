import { CELL_MM, STORY_MM, PLOT_CLUTTER, PLOT_FITTING_HALF, PLOT_LOOK, PLOT_BED, PLOT_CORNER_SHARE, HUMAN_MM, PLOT_HUMAN_SHARES, PLOT_HUMAN_SPREAD } from '../config.js';
import { instanceCells, cellInPlinth } from './grid.js';
import { basicPlotOf, plotJoins, plotPortSpots, withBeds } from './plots.js';
import { bridgePlanters } from './archbridge.js';
import { frameOf, paveReach, hiddenSpots } from './plotbeds.js';
import { instanceMounts } from './mounts.js';
import { makeRng, mixSeed, hashString } from './rng.js';

// Odds and ends round the outside of plot beds, seeded from the cells: pure, render only
const SALT = 0xc107; // keeps prop rolls apart from bed rolls
const EDGE_MM = CELL_MM / 2; // cell edge from its centre
const PAVE_MM = 2.5; // paving height under planters and both hydroponics
const WALL_KEEP_MM = 1; // a prop stays this far inside its own cell edge
const FRAME_KEEP_MM = 0.3; // and this far off the frame's roughest reach
const OUT_MM = [0.4, 1.2]; // a prop outside the cell sits this far past the edge, plus up to the second
const MIN_SCALE = 1; // a prop shrinks no smaller than this to fit
const SCALE_STEP = 0.15; // shrink step while fitting a prop
const ALONG_TRIES = 8; // seeded spots tried along one side
const CORNER_LEAN_MM = 0.4; // a corner prop sits up to this much in from the cell edges
export const CLUTTER_RADIUS = { pile: 1.3, bag: 1.0, can: 1.1, trowel: 0.9, fork: 0.9, bucket: 0.9, crate: 1.2, pot: 0.75, tuft: 0.7, stone: 0.55, leaves: 0.9, mushroom: 0.45 }; // prop footprint radius, mm
const SIDE_STEPS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // world sides east, north, west, south
const PROP_UNIT_MM = { crate: 1.1, bucket: 1.07, can: 1.05, bag: 0.78, pot: 0.88, pile: 0.85, trowel: 1.8, fork: 1.8 }; // drawn prop height (tools: length) at scale 1

// A person-sized prop's scale from the human scale, spread by the seeded draw; others keep the draw
function propScale(kind, draw) {
  if (!PLOT_HUMAN_SHARES[kind]) return draw;
  const [low, high] = PLOT_CLUTTER.scale;
  const share = (draw - low) / (high - low);
  const spread = PLOT_HUMAN_SPREAD[0] + share * (PLOT_HUMAN_SPREAD[1] - PLOT_HUMAN_SPREAD[0]);
  return ((HUMAN_MM * PLOT_HUMAN_SHARES[kind]) / PROP_UNIT_MM[kind]) * spread;
}

// Outer reach of a plot type's frame at its roughest
function frameReach(type) {
  if (!PLOT_BED[type]) return PLOT_LOOK[type].half[1];
  const frame = frameOf(type);
  return frame.far + (frame.bulge || 0) + (frame.jitter || 0);
}

// Room a prop at a bed's outside corner keeps: the frame runs end at the smallest corner cut, then a cut or rounded board
function cornerRoom(type, shaped) {
  const frame = frameOf(type);
  const reach = frameReach(type);
  const size = shaped ? Math.min((PLOT_CORNER_SHARE[0] * CELL_MM) / Math.SQRT2, frame.cutMax) : 0;
  const end = frame.far - size;
  const line = shaped ? 2 * frame.far - (2 - Math.SQRT2) * size + frame.wall : 2 * reach;
  const pave = type === 'farmplot' ? -Infinity : line + (paveReach(type) - frame.far) * Math.SQRT2;
  // Clear distance from a point on the corner's diagonal to the frame, and whether it is off the paving
  return (at, radius) => {
    const run = Math.hypot(Math.max(0, frame.far - frame.wall - at, at - reach), Math.max(0, at - end));
    return Math.min(run, (2 * at - line) / Math.SQRT2) >= radius + FRAME_KEEP_MM && (2 * at - pave) / Math.SQRT2 >= radius;
  };
}

// A seeded spot along a side within reach that passes a check, or null
function alongFree(rng, reach, passes) {
  for (let tries = 0; tries < ALONG_TRIES; tries++) {
    const along = rng.range(-reach, reach);
    if (passes(along)) return along;
  }
  return null;
}

const xy = ([x, y]) => ({ x, y });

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

// Port points a prop keeps clear of: every port spot a plot still has after its bed's shape, world mm
function portPoints(modules) {
  const shaped = new Map(withBeds(modules).filter((instance) => instance.bs !== undefined).map((instance) => [instance.id, instance]));
  const points = [];
  for (const instance of modules) {
    const basic = basicPlotOf(instance);
    if (!basic) continue;
    const shape = shaped.get(instance.id);
    const gone = shape ? hiddenSpots(basic.plot, { mask: shape.bm, cell: shape.bs, group: shape.bg }) : new Set();
    for (const port of instanceMounts(instance)) if (!gone.has(port.index)) points.push(port.position);
  }
  return points;
}

// Props round the edge cells of every basic plot: [{kind, x, y, z, turn, scale, pick}], world mm
export function clutterSpots(modules) {
  const joins = plotJoins(modules);
  const ground = new Set();
  for (const instance of modules) if (instance.z === 0) for (const [cellX, cellY] of instanceCells(instance)) ground.add(`${cellX},${cellY}`);
  const ports = portPoints(modules);
  const shapedIds = new Set(withBeds(modules).filter((instance) => instance.bs !== undefined).map((instance) => instance.id));
  // A bridge planter's walkway and railings take no props
  const onBridge = bridgePlanters(modules);
  const spots = [];
  const clear = (x, y, radius) => spots.every((other) => Math.hypot(other.x - x, other.y - y) >= other.radius + radius);
  const offPorts = (x, y, z, radius) => ports.every(([portX, portY, portZ]) => Math.abs(portZ - z) > STORY_MM / 2 || Math.hypot(portX - x, portY - y) >= radius + PLOT_FITTING_HALF[0] + PLOT_CLUTTER.keepMm);
  for (const instance of modules) {
    const basic = basicPlotOf(instance);
    if (!basic || onBridge.has(instance.id)) continue;
    const type = basic.plot;
    const [[cellX, cellY]] = instanceCells(instance);
    const [centerX, centerY] = [(cellX + 0.5) * CELL_MM, (cellY + 0.5) * CELL_MM];
    const base = instance.z * STORY_MM;
    const mask = joins.get(instance.id) || 0;
    const open = [0, 1, 2, 3].filter((side) => !(mask & (1 << side)));
    if (open.length === 0) continue;
    const rng = makeRng(mixSeed(hashString(`${cellX},${cellY},${instance.z}`), SALT));
    if (!rng.chance(PLOT_CLUTTER.chance)) continue;
    const kind = pickKind(rng);
    const want = propScale(kind, rng.range(...PLOT_CLUTTER.scale));
    // A person-sized prop never shrinks to fit: it finds room or is left out
    const least = PLOT_HUMAN_SHARES[kind] ? want : MIN_SCALE;
    const turn = rng.range(0, Math.PI * 2);
    const pick = rng.next();
    // Along a side, clear of its port spots and the cell corners
    const fitsOf = (side) => plotPortSpots(type).filter(([, spotSide]) => spotSide === ((side - instance.rot + 4) & 3)).map(([, , share]) => (share - 0.5) * CELL_MM);
    const offFits = (side, along, radius) => fitsOf(side).every((fit) => Math.abs(along - fit) >= PLOT_FITTING_HALF[0] + PLOT_CLUTTER.keepMm + radius);
    const world = (side, across, along) => {
      const [normalX, normalY] = SIDE_STEPS[side];
      return [centerX + normalX * across - normalY * along, centerY + normalY * across + normalX * along];
    };
    const reach = frameReach(type);
    const paveHeight = type === 'farmplot' ? 0 : PAVE_MM;
    const paveEdge = type === 'farmplot' ? 0 : type === 'hydro' ? EDGE_MM - 3 : paveReach(type);
    const tries = [];
    // Outside corners first: the most room, past a cut or rounded frame corner
    const roomAt = PLOT_BED[type] ? cornerRoom(type, shapedIds.has(instance.id)) : null;
    for (const side of roomAt ? open : []) {
      if (!open.includes((side + 1) & 3)) continue;
      tries.push(() => {
        for (let scale = want; scale >= least; scale -= SCALE_STEP) {
          const radius = CLUTTER_RADIUS[kind] * scale;
          const at = EDGE_MM - WALL_KEEP_MM - radius - rng.range(0, CORNER_LEAN_MM);
          if (!roomAt(at, radius) || !offFits(side, at, radius) || !offFits((side + 1) & 3, -at, radius)) continue;
          const [normalX, normalY] = SIDE_STEPS[side];
          const [nextX, nextY] = SIDE_STEPS[(side + 1) & 3];
          return { x: centerX + (normalX + nextX) * at, y: centerY + (normalY + nextY) * at, z: base, radius, scale };
        }
        return null;
      });
    }
    // Then along an open side inside the cell, shrunk to fit if it must be
    for (const side of open) {
      tries.push(() => {
        for (let scale = want; scale >= least; scale -= SCALE_STEP) {
          const radius = CLUTTER_RADIUS[kind] * scale;
          const [low, high] = [reach + FRAME_KEEP_MM + radius, EDGE_MM - WALL_KEEP_MM - radius];
          const room = EDGE_MM - PLOT_CLUTTER.cornerMm - radius;
          if (high < low || room <= 0) continue;
          const along = alongFree(rng, room, (value) => offFits(side, value, radius));
          if (along === null) continue;
          let across = rng.range(low, high);
          if (across - radius < paveEdge && across + radius > paveEdge) across = paveEdge + radius <= high ? paveEdge + radius : paveEdge - radius;
          if (across < low) continue;
          const [x, y] = world(side, across, along);
          return { x, y, z: across + radius <= paveEdge ? base + paveHeight : base, radius, scale };
        }
        return null;
      });
    }
    // Last, on empty plinth just outside a ground bed, beside a side or past an outside corner
    const free = (stepX, stepY) => cellInPlinth(cellX + stepX, cellY + stepY) && !ground.has(`${cellX + stepX},${cellY + stepY}`);
    if (instance.z === 0) {
      const radius = CLUTTER_RADIUS[kind] * want;
      const out = () => EDGE_MM + OUT_MM[0] + radius + rng.range(0, OUT_MM[1]);
      for (const side of open) {
        tries.push(() => {
          if (!free(...SIDE_STEPS[side])) return null;
          const room = EDGE_MM - PLOT_CLUTTER.cornerMm - radius;
          const across = out();
          const along = room > 0 ? alongFree(rng, room, (value) => offPorts(...world(side, across, value), 0, radius)) : null;
          return along === null ? null : { ...xy(world(side, across, along)), z: 0, radius, scale: want };
        });
        if (!open.includes((side + 1) & 3)) continue;
        tries.push(() => {
          const [normalX, normalY] = SIDE_STEPS[side];
          const [nextX, nextY] = SIDE_STEPS[(side + 1) & 3];
          if (!free(normalX + nextX, normalY + nextY)) return null;
          const at = out();
          return { x: centerX + (normalX + nextX) * at, y: centerY + (normalY + nextY) * at, z: 0, radius, scale: want };
        });
      }
    }
    for (const attempt of tries) {
      const found = attempt();
      if (found && clear(found.x, found.y, found.radius) && offPorts(found.x, found.y, found.z, found.radius)) {
        spots.push({ kind, ...found, turn, pick });
        break;
      }
    }
  }
  return spots;
}
