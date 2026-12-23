import { CELL_MM, STORY_MM, LIGHT_DEMAND, LIGHT_RADIUS_CELLS, WINDOW_LIT_SHARE, FLICKER_SHARE, SCRAP_LAMP, CAMERA_AZIMUTH_DEG } from '../config.js';
import { isScrapLamp, fxOf } from './fx.js';
import { instancePose, poseApply, cellInPlinth, instanceCells } from './grid.js';
import { buildRecipe } from './recipes.js';

// Families that are outdoor lights in their own right
export const LIGHT_FAMILIES = ['lamppost', 'floodlight'];

// Power a module's own lights draw, always on
export const lightDemand = (instance) => (fxOf(instance).sunlamp ? 0 : isScrapLamp(instance) ? SCRAP_LAMP.power : LIGHT_DEMAND[instance.family] || 0) + (instance.bc ? LIGHT_DEMAND.beacon : 0);

// Outdoor light reach in cells; the Scrappy lamp reaches 1 module round it
export const lightRadius = (instance) => (isScrapLamp(instance) ? SCRAP_LAMP.radius : LIGHT_RADIUS_CELLS[instance.family] || 0) * (1 + fxOf(instance).boost) + (fxOf(instance).light || 0);

// Glare reach in cells: the light's own, a Searchlight's glare step instead of its light step (Run M2)
export const glareRadius = (instance) => lightRadius(instance) - (fxOf(instance).light || 0) + (fxOf(instance).glare || 0);

// Share of demand met, 0 when not a consumer
export function powerShare(report) {
  if (!report || !(report.demand > 0)) return 0;
  return Math.min(1, report.received / report.demand);
}

// Lit window share and flicker flag from a power share
export function windowLight(share) {
  if (share <= 0) return [0, 0];
  return [share >= 1 ? WINDOW_LIT_SHARE : WINDOW_LIT_SHARE * share, share < FLICKER_SHARE ? 1 : 0];
}

// Top centre of a module in world mm, where a Lamp function's light sits
const BRACKET_DROP_MM = 6; // wall lamp bulb this far under the piece top
const BRACKET_REACH_MM = 3.5; // wall lamp arm length out from the cell edge
const POST_LAMP_MM = 8; // roof post lamp height, used when every side is covered
const SIDE_STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]]; // the four cell sides
const FACING = [Math.sin((CAMERA_AZIMUTH_DEG * Math.PI) / 180), -Math.cos((CAMERA_AZIMUTH_DEG * Math.PI) / 180)]; // ground direction toward the home camera

// The Lamp function's fixture: a wall bracket on the open side that faces the home camera most, else a short roof post
export function lampFixture(instance, taken = new Set()) {
  const cells = instanceCells(instance);
  const level = instance.z + instance.h - 1;
  const own = new Set(cells.map(([x, y]) => `${x},${y}`));
  let best = null;
  for (const [x, y] of cells) {
    for (const [dx, dy] of SIDE_STEPS) {
      if (own.has(`${x + dx},${y + dy}`) || taken.has(`${x + dx},${y + dy},${level}`)) continue;
      const score = dx * FACING[0] + dy * FACING[1] + ((x + 0.5) * FACING[0] + (y + 0.5) * FACING[1]) * 1e-3;
      if (!best || score > best.score) best = { score, x, y, dx, dy };
    }
  }
  const top = (instance.z + instance.h) * STORY_MM;
  if (!best) {
    const [x, y] = lampTop(instance);
    return { kind: 'post', base: [x, y, top], bulb: [x, y, top + POST_LAMP_MM] };
  }
  const wall = [(best.x + 0.5 + best.dx / 2) * CELL_MM, (best.y + 0.5 + best.dy / 2) * CELL_MM, top - BRACKET_DROP_MM];
  return { kind: 'wall', wall, normal: [best.dx, best.dy], bulb: [wall[0] + best.dx * BRACKET_REACH_MM, wall[1] + best.dy * BRACKET_REACH_MM, wall[2]] };
}

function lampTop(instance) {
  const cells = instanceCells(instance);
  const middle = (axis) => (cells.reduce((sum, cell) => sum + cell[axis], 0) / cells.length + 0.5) * CELL_MM;
  return [middle(0), middle(1), (instance.z + instance.h) * STORY_MM];
}

// Lamp and beacon points of one module in world mm
export function lampPoints(instance) {
  const { anchors } = buildRecipe(instance);
  const pose = instancePose(instance);
  return {
    lamps: anchors.lamps.map((point) => poseApply(pose, ...point)),
    beacons: (anchors.beacons || []).map((point) => poseApply(pose, ...point)),
  };
}

// Voxels whose centre is within a light's radius, inside the plinth
export function litCells(sources, topLevel) {
  const keys = new Set();
  const cells = [];
  for (const source of sources) {
    if (!source.lit || !(source.radius > 0)) continue;
    const reach = source.radius * CELL_MM;
    const [lowX, highX] = [Math.floor((source.point[0] - reach) / CELL_MM), Math.floor((source.point[0] + reach) / CELL_MM)];
    const [lowY, highY] = [Math.floor((source.point[1] - reach) / CELL_MM), Math.floor((source.point[1] + reach) / CELL_MM)];
    const [lowZ, highZ] = [Math.max(0, Math.floor((source.point[2] - reach) / STORY_MM)), Math.min(topLevel, Math.floor((source.point[2] + reach) / STORY_MM))];
    for (let cellX = lowX; cellX <= highX; cellX++) {
      for (let cellY = lowY; cellY <= highY; cellY++) {
        if (!cellInPlinth(cellX, cellY)) continue;
        for (let level = lowZ; level <= highZ; level++) {
          const centre = [(cellX + 0.5) * CELL_MM, (cellY + 0.5) * CELL_MM, (level + 0.5) * STORY_MM];
          if (Math.hypot(centre[0] - source.point[0], centre[1] - source.point[1], centre[2] - source.point[2]) > reach) continue;
          const key = cellX + ',' + cellY + ',' + level;
          if (keys.has(key)) continue;
          keys.add(key);
          cells.push([cellX, cellY, level]);
        }
      }
    }
  }
  return cells.sort((first, second) => first[2] - second[2] || first[1] - second[1] || first[0] - second[0]);
}

// Window shares, outdoor lights, string lights and lit cells from a services plan
export function lightPlan(modules, services) {
  const consumers = (services && services.power && services.power.consumers) || {};
  const shares = new Map(modules.map((instance) => [instance.id, powerShare(consumers[instance.id])]));
  const perModule = {};
  const sources = [];
  const beacons = [];
  // Cells held at each level, so a wall lamp never sits inside a neighbour
  const taken = new Set();
  for (const instance of modules) for (const [x, y] of instanceCells(instance)) for (let level = instance.z; level < instance.z + instance.h; level++) taken.add(`${x},${y},${level}`);
  for (const instance of modules) {
    const share = shares.get(instance.id);
    const radius = lightRadius(instance);
    perModule[instance.id] = { share, window: windowLight(share), radius: LIGHT_FAMILIES.includes(instance.family) ? radius : 0 };
    // A Lamp module function: one light on the piece's top, no power needed (Arcology)
    const lamp = fxOf(instance).lamp;
    if (lamp > 0) sources.push({ module: instance.id, kind: 'lamp', point: lampTop(instance), base: instance.z * STORY_MM, radius: lamp, lit: true, fixture: lampFixture(instance, taken) });
    if (!LIGHT_FAMILIES.includes(instance.family) && !instance.bc) continue;
    const points = lampPoints(instance);
    const fx = fxOf(instance);
    for (const point of points.lamps) sources.push({ module: instance.id, kind: instance.family, point, base: instance.z * STORY_MM, radius, lit: share > 0 || fx.sunlamp, glare: fx.warm ? 0 : glareRadius(instance) });
    for (const point of points.beacons) beacons.push({ module: instance.id, point, lit: share > 0 });
  }
  const strings = ((services && services.lights) || []).map((run) => ({ ...run, lit: shares.get(run.owner) > 0 }));
  for (const run of strings) {
    const owner = perModule[run.owner];
    if (owner) owner.radius = Math.max(owner.radius, LIGHT_RADIUS_CELLS.stringlights);
    const middle = run.points[Math.floor(run.points.length / 2)];
    sources.push({ module: run.owner, kind: 'stringlights', point: middle, base: null, radius: LIGHT_RADIUS_CELLS.stringlights, lit: run.lit });
  }
  const topLevel = Math.max(0, ...modules.map((instance) => instance.z + instance.h)) + 1;
  return { modules: perModule, sources, beacons, strings, cells: litCells(sources, topLevel) };
}

// Lights to show: the plan's, or while a new one is worked out, the last shown for modules still standing
export function shownLights(plan, previous, modules) {
  if (plan) return new Map(Object.entries(plan.modules).map(([id, entry]) => [Number(id), entry.window]));
  const standing = new Set(modules.map((instance) => instance.id));
  return new Map([...previous].filter(([id]) => standing.has(id)));
}
