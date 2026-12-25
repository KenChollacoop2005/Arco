import { PORT_ERA, CELL_MM, STORY_MM, PORT_RAY_OUT_MM, PORT_RAY_IN_MM, PORT_RAY_STEP_MM, PORT_TRIES, PORT_FRONT_MM, PORT_FALLBACK_TRIES, PORT_FALLBACK_ALONG, PORT_STEM_MM, PORT_SKIN_MM, PORT_SKIN_DEPTH_MM, PORT_SEAT_MM, PORT_SEAT_RIM_MM, PORT_PAST_MM, PORT_STEM_MAX_MM, PORT_STEM_SLACK_MM, PORT_SIDE_SLACK_MM, ARCOLOGY_CORE_PORT_CAPACITY, ARCOLOGY_BASIC, PLOT_FITTING, PLOT_FITTING_HALF, BRIDGE_WALK_HALF_MM } from '../config.js';
import { FOOTPRINTS, SIDES, instancePose, poseApply, variantKey, worldFromModules, moduleAt, instanceCells } from './grid.js';
import { FAMILIES, normalizeVariant, hasPump, JUNCTION_FAMILIES, XP_POWER, XP_WATER, PASS_FAMILIES, PT_POWER, PT_WATER, ARCH_FAMILY } from './catalog.js';
import { PORT_TYPES } from './ports.js';
import { buildRecipe } from './recipes.js';
import { variantColliders } from './physics.js';
import { makeRng, mixSeed, hashString } from './rng.js';
import { inShape, groupAt, inBox } from './kit.js';
import { basicSourceId, isBasicPump } from './fx.js';
import { joinedPumpLayout, mainJoins } from './mainjoin.js';
import { basicPlotOf, joinsWith, plotPortSpots, plotBeds, bedPortCount, joinTypeOf, withBeds, lookOf, lookEraOf, isScrappy, scrappyGroups, scrappyLinks } from './plots.js';
import { isPvcLook } from './hydroplan.js';
import { bridgeBeds } from './archbridge.js';
import { arraySideOf, ARRAY_SECOND_SIDES, MAIN_PORT_SPOTS_MM } from './salvage.js';
import { hiddenSpots, bridgeInletSpot } from './plotbeds.js';
import { bridgeHydroPlan } from './hydrolooks.js';

export { inShape, groupAt };

const MOUNT_SEED = 0x90b7; // keeps port rolls apart from shape rolls
const FALLBACK_SEED = 0x5f1d; // keeps fallback tries apart from the base rolls
const EXTRA_MOUNT_SEED = 0x2c4b; // keeps extra port spots apart from the base rolls
const WATER_TYPES = ['water-in', 'water-out']; // string ports that carry water
const REFINE_STEPS = 14; // halvings after the probe hits
const ALONG = [0.15, 0.85]; // default spot along a cell edge, share
const WIDE_Z = [0.08, 0.96]; // height range of the fallback tries, share
// Groups a bracket never sits on
const NO_MOUNT = new Set(['glass', 'pane', 'plant', 'plantDark', 'plantLight', 'soil', 'rotor', 'blade', 'wheel', 'tarpTerracotta', 'tarpMustard', 'tarpTeal']);
export const MOUNT_EACH = ['module', 'side', 'cell', 'story'];
const CLEAR_ANGLES = 16; // samples round each clearance ring
const CLEAR_STEP_MM = 0.5; // sample spacing along a stem
const CLEAR_START_MM = 0.05; // first sample off the wall
const SEAT_FIRST_MM = 0.1; // first seat sample under the wall face
const STEM_FOOT_MM = 0.5; // stem length that may sit into a curved wall
const SCAN_FINE_MM = [1, 0.25]; // grid along and up, in the rule's own band
const REGION_PAD_MM = 0.5; // slack round the space a port test reads
const NUDGE_MM = 6; // furthest a missed first spot moves up or down
const NUDGE_STEP_MM = 0.25; // nudge step
const SCAN_MAX = 400; // most spots one grid scan visits
const SPREAD_SHARE = 0.618034; // golden ratio step spreads scan visits
const SCAN_COARSE_MM = [1, 1]; // grid along and up, over the whole wall
const HYDRO_SPOT_MM = { step: 0.5, reach: 9, span: 3.5, floor: 1.5, behind: 0.15 }; // hydroponic port search: step, furthest along and up or down, lowest centre, probe depth behind the face
const HYDRO_BRIDGE_Z_MM = 2.6; // a bridge hydroponic's ports start their search here and go no lower, so their skin clears the deck

// Rule presets: type, sides, each, height share (z) or mm (zMm), along, capacity, roof
const TOP_IN = { type: 'water-in', sides: 'facade', each: 'module', z: [0.86, 0.96], roof: true }; // a home's high inlet where its gutter was, dark when roofed
const LIT = { type: 'power', sides: 'facade', each: 'module', z: [0.55, 0.9] };
const HOME = [
  { type: 'power', sides: 'facade', each: 'side', z: [0.55, 0.9] },
  { type: 'water-in', sides: 'facade', each: 'module', z: [0.15, 0.45] },
  { type: 'line', sides: 'facade', each: 'side', z: [0.5, 0.85] },
  TOP_IN,
];
const BED = (low, high) => [
  { type: 'water-in', sides: 'any', each: 'module', zMm: [low, high], along: [0.3, 0.7] },
  { type: 'water-out', sides: 'any', each: 'module', zMm: [low, high], along: [0.3, 0.7] },
];
const TANK = [
  { type: 'water-out', sides: 'any', each: 'module', zMm: [4, 9], along: [0.4, 0.6] },
  { type: 'water-in', sides: 'any', each: 'module', z: [0.5, 0.7], along: [0.4, 0.6] },
];
const MACHINE = (low, high) => [{ type: 'power', sides: 'any', each: 'module', zMm: [low, high], along: [0.35, 0.65] }];
const JUNCTION = { type: 'power', sides: 'facade', each: 'module', z: [0.3, 0.6], along: [0.25, 0.75], capacity: 4, relay: true, when: 'jbox' };

// Physical string ports per family, resolved on the real surface
export const MOUNT_PORTS = {
  housing: HOME,
  studio: HOME,
  penthouse: HOME,
  shacks: HOME,
  flared: HOME,
  hall: [LIT],
  shop: [LIT],
  deck: [{ type: 'line', sides: 'facade', each: 'module', z: [0.5, 0.85] }],
  spout: [{ type: 'water-out', sides: 'facade', each: 'module', z: [0.3, 0.7] }],
  balcony: [{ type: 'line', sides: 'any', each: 'module', zMm: [3, 7.5] }],
  terrace: [{ type: 'line', sides: 'any', each: 'side', zMm: [3, 5.5] }],
  market: [{ type: 'line', sides: 'any', each: 'side', zMm: [2.5, 11] }],
  farm: BED(2.8, 5.2),
  planter: BED(3.2, 6.5),
  planted: BED(3.2, 6.5),
  garden: BED(3.2, 6.5),
  greenhouse: BED(0.6, 2.6),
  tank: TANK,
  pumptank: TANK,
  turbine: [{ type: 'power', sides: 'any', each: 'module', zMm: [5, 12], along: [0.45, 0.55], capacity: 4 }],
  solar: [{ type: 'power', sides: 'any', each: 'module', zMm: [2.8, 4.5], along: [0.3, 0.7], capacity: 4 }],
  plant: [
    ...MACHINE(4, 15),
    { type: 'water-in', sides: 'any', each: 'module', zMm: [3, 15], when: 'pump' },
    { type: 'water-out', sides: 'any', each: 'module', zMm: [3, 15], when: 'pump' },
  ],
  smokestack: MACHINE(1, 4),
  chimney: MACHINE(1, 4),
  cooling: MACHINE(0.5, 2),
  tankfarm: MACHINE(3, 8),
  pumproom: [
    { type: 'water-in', sides: 'any', each: 'side', z: [0.12, 0.5] },
    { type: 'water-out', sides: 'any', each: 'side', z: [0.12, 0.5] },
    { type: 'power', sides: 'any', each: 'module', z: [0.6, 0.9] },
  ],
  watermain: [
    { type: 'water-in', sides: 'any', each: 'side', zMm: [4, 9], along: [0.42, 0.58] },
    { type: 'water-out', sides: 'any', each: 'story', z: [0.15, 0.3], along: [0.42, 0.58] },
  ],
  powerroom: [{ type: 'power', sides: 'any', each: 'cell', zMm: [5.5, 11], along: [0.38, 0.62], capacity: 4 }],
  smallpump: [
    { type: 'water-in', sides: 'any', each: 'module', zMm: [5, 13], along: [0.4, 0.5] },
    { type: 'water-out', sides: 'any', each: 'module', zMm: [5, 13], along: [0.4, 0.5] },
    ...MACHINE(1.5, 3.5),
  ],
  generator: [{ type: 'power', sides: 'any', each: 'side', z: [0.2, 0.5], along: [0.3, 0.7], capacity: 4 }],
  spring: [
    { type: 'water-out', sides: 'any', each: 'module', zMm: [5.3, 5.8], along: [0.35, 0.65] },
    { type: 'water-in', sides: 'any', each: 'module', zMm: [5.3, 5.8], along: [0.35, 0.65] },
  ],
  raincatcher: [{ type: 'water-out', sides: 'any', each: 'module', zMm: [3, 9], along: [0.4, 0.6] }],
  well: [
    { type: 'water-out', sides: 'any', each: 'module', zMm: [1.5, 5.5], along: [0.4, 0.6] },
    { type: 'power', sides: 'any', each: 'module', zMm: [7, 10], along: [0.3, 0.7] },
  ],
  wheel: [{ type: 'power', sides: 'any', each: 'module', zMm: [4, 10], along: [0.2, 0.4], capacity: 4 }],
  wheelup: [
    { type: 'water-in', sides: 'any', each: 'module', zMm: [21.5, 23], along: [0.25, 0.4] },
    { type: 'water-out', sides: 'any', each: 'module', zMm: [1.5, 3.5], along: [0.4, 0.6] },
    { type: 'power', sides: 'any', each: 'module', zMm: [6, 12], along: [0.2, 0.35] },
  ],
  runoff: [{ type: 'water-in', sides: 'any', each: 'module', zMm: [2, 6], along: [0.4, 0.6] }],
  disposal: [{ type: 'water-in', sides: 'any', each: 'module', zMm: [2, 6], along: [0.4, 0.6] }],
};
// A pumped tank gets a power bracket after its water ports
MOUNT_PORTS.pumptank = [...TANK, ...MACHINE(4, 9)];
// Lights take one feed on their post
MOUNT_PORTS.lamppost = [{ type: 'power', sides: 'any', each: 'module', zMm: [6, 12], along: [0.46, 0.54], capacity: 1 }];
MOUNT_PORTS.floodlight = [{ type: 'power', sides: 'any', each: 'module', zMm: [6, 14], along: [0.44, 0.56], capacity: 1 }];
// A junction box sits on an outward wall of wall-bearing families that carry one
for (const family of JUNCTION_FAMILIES) MOUNT_PORTS[family] = [...(MOUNT_PORTS[family] || []), JUNCTION];
// Pass-through ports go last, so base indices never move
const PASS_POWER = { type: 'power', sides: 'any', each: 'module', z: [0.25, 0.75], along: [0.3, 0.7], capacity: JUNCTION.capacity, relay: true, pass: true, when: 'passPower' };
const PASS_IN = { type: 'water-in', sides: 'any', each: 'module', z: [0.15, 0.85], along: [0.3, 0.7], pass: true, when: 'passWater' };
const PASS_OUT = { ...PASS_IN, type: 'water-out' };
for (const family of PASS_FAMILIES) MOUNT_PORTS[family] = [...(MOUNT_PORTS[family] || []), PASS_POWER, PASS_IN, PASS_OUT];

// First surface along a ray: the last free point and the group hit
export function probeSurface(ops, start, direction, reach) {
  const along = (distance) => [0, 1, 2].map((axis) => start[axis] + direction[axis] * distance);
  if (groupAt(ops, start)) return null;
  for (let distance = PORT_RAY_STEP_MM; distance <= reach; distance += PORT_RAY_STEP_MM) {
    if (!groupAt(ops, along(distance))) continue;
    let free = distance - PORT_RAY_STEP_MM;
    let solid = distance;
    for (let step = 0; step < REFINE_STEPS; step++) {
      const middle = (free + solid) / 2;
      if (groupAt(ops, along(middle))) solid = middle;
      else free = middle;
    }
    return { point: along(free), group: groupAt(ops, along(solid)), depth: free };
  }
  return null;
}

// Outer cell edges of one local side
function sideEdges(cells, side) {
  const normal = SIDES[side];
  const has = (cellX, cellY) => cells.some((cell) => cell[0] === cellX && cell[1] === cellY);
  return cells.filter(([cellX, cellY]) => !has(cellX + normal[0], cellY + normal[1]));
}

// Cell edges a rule may use, grouped as the rule repeats
function edgeGroups(rule, variant, cells) {
  const facade = variant.ps ? variant.ps & variant.mask : variant.mask;
  const sides = [0, 1, 2, 3].filter((side) => (rule.sides === 'any' || ((facade >> side) & 1) === 1) && (!rule.only || rule.only.includes(side)));
  const edges = sides.flatMap((side) => sideEdges(cells, side).map((cell) => ({ side, cell })));
  if (rule.each === 'module') return edges.length > 0 ? [edges] : [];
  if (rule.each === 'side') return sides.map((side) => edges.filter((edge) => edge.side === side)).filter((group) => group.length > 0);
  if (rule.each === 'cell') return edges.map((edge) => [edge]);
  return edges.flatMap((edge) => Array.from({ length: variant.h }, (unused, story) => [{ ...edge, story }]));
}

// Points on rings round an axis: radii, distances out along the normal
export function ringPoints(origin, normal, radii, distances) {
  const side = Math.abs(normal[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  const across = [normal[1] * side[2] - normal[2] * side[1], normal[2] * side[0] - normal[0] * side[2], normal[0] * side[1] - normal[1] * side[0]];
  const up = [normal[1] * across[2] - normal[2] * across[1], normal[2] * across[0] - normal[0] * across[2], normal[0] * across[1] - normal[1] * across[0]];
  const points = [];
  for (const distance of distances) {
    for (const radius of radii) {
      const count = radius > 0 ? CLEAR_ANGLES : 1;
      for (let step = 0; step < count; step++) {
        const angle = (step / count) * Math.PI * 2;
        const [cos, sin] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
        points.push([0, 1, 2].map((axis) => origin[axis] + normal[axis] * distance + across[axis] * cos + up[axis] * sin));
      }
    }
  }
  return points;
}

// Sample distances from one depth to another
export const clearSteps = (from, to) => Array.from({ length: Math.max(1, Math.ceil((to - from) / CLEAR_STEP_MM)) + 1 }, (unused, step) => Math.min(to, from + step * CLEAR_STEP_MM));

// Cuts open at a port; cuts refilled under it left out
export function openingsAt(ops, position, normal) {
  const [foot] = ringPoints(position, normal, [0], [-SEAT_FIRST_MM]);
  return ops.filter((op) => op.cut && !inShape(op.shape, foot));
}

// True when a cut took material away at a point, not its overshoot
export const carvedAt = (ops, cuts, point) => cuts.some((cut) => inShape(cut.shape, point) && ops.some((op) => !op.cut && op.group === cut.group && inShape(op.shape, point)));

// True when a point is in solid or inside one of the given cuts
export const blockedAt = (ops, cuts, point) => !!groupAt(ops, point) || carvedAt(ops, cuts, point);

// True when solid wall lies under the whole stem foot
export function seated(ops, position, normal) {
  const depths = clearSteps(SEAT_FIRST_MM, PORT_SEAT_MM).map((depth) => -depth);
  for (const radius of [0, PORT_STEM_MM / 2, PORT_STEM_MM, PORT_STEM_MM + PORT_SEAT_RIM_MM]) {
    const columns = ringPoints(position, normal, [radius], [0]);
    for (const column of columns) {
      const under = ringPoints(column, normal, [0], depths).map((point) => groupAt(ops, point));
      if (!under.some((group) => group && !NO_MOUNT.has(group))) return false;
    }
  }
  return true;
}

// Depth from a port out to the face of the body box it sits in
export function frontFace(position, out, boxes) {
  const along = position.reduce((sum, value, axis) => sum + value * out[axis], 0);
  let face = along;
  for (const box of boxes) {
    const holds = [0, 1, 2].every((axis) => position[axis] >= box.min[axis] - PORT_SIDE_SLACK_MM && position[axis] <= box.max[axis] + PORT_SIDE_SLACK_MM);
    if (holds) face = Math.max(face, [0, 1, 2].reduce((sum, axis) => sum + (out[axis] > 0 ? box.max[axis] : box.min[axis]) * out[axis], 0));
  }
  return face - along;
}

// Stem about 1 mm off its wall with the skin clear of everything, or null
export function stemClear(ops, position, normal) {
  if (!seated(ops, position, normal)) return null;
  const cuts = openingsAt(ops, position, normal);
  let reached = CLEAR_START_MM;
  for (let length = PORT_PAST_MM; length <= PORT_PAST_MM + PORT_STEM_SLACK_MM + 1e-9; length += CLEAR_STEP_MM) {
    // The foot may sit into a curved wall; openings count from the face
    const stem = ringPoints(position, normal, [0, PORT_STEM_MM], clearSteps(reached, length));
    if (stem.some((point) => carvedAt(ops, cuts, point))) return null;
    const clearOf = ringPoints(position, normal, [0, PORT_STEM_MM], clearSteps(Math.max(reached, STEM_FOOT_MM), length));
    if (clearOf.some((point) => groupAt(ops, point))) return null;
    reached = length;
    const skin = ringPoints(position, normal, [0, PORT_STEM_MM, PORT_SKIN_MM / 2, PORT_SKIN_MM], clearSteps(length, length + PORT_SKIN_DEPTH_MM));
    if (skin.some((point) => blockedAt(ops, cuts, point))) continue;
    const ahead = ringPoints(position, normal, [0], clearSteps(length, PORT_RAY_OUT_MM));
    return ahead.some((point) => groupAt(ops, point)) ? null : length;
  }
  return null;
}

const boundsCache = new WeakMap();
// Box round one kit shape
function shapeBounds(shape) {
  if (boundsCache.has(shape)) return boundsCache.get(shape);
  let bounds;
  if (shape.kind === 'box') bounds = { min: shape.min, max: shape.max };
  else if (shape.kind === 'cyl') {
    const radius = Math.max(shape.radiusLow, shape.radiusHigh);
    bounds = { min: [shape.center[0] - radius, shape.center[1] - radius, shape.from], max: [shape.center[0] + radius, shape.center[1] + radius, shape.to] };
  } else {
    const corners = shape.poly.flatMap(([first, second]) => [shape.from, shape.to].map((sweep) => [0, 1, 2].map((axis) => shape.origin[axis] + shape.axes[0][axis] * first + shape.axes[1][axis] * second + shape.axes[2][axis] * sweep)));
    bounds = { min: [0, 1, 2].map((axis) => Math.min(...corners.map((corner) => corner[axis]))), max: [0, 1, 2].map((axis) => Math.max(...corners.map((corner) => corner[axis]))) };
  }
  boundsCache.set(shape, bounds);
  return bounds;
}

// Ops whose shapes reach into a box, in order
function opsNear(ops, min, max) {
  return ops.filter((op) => { const bounds = shapeBounds(op.shape); return [0, 1, 2].every((axis) => bounds.max[axis] >= min[axis] && bounds.min[axis] <= max[axis]); });
}

// Shortest distance between two segments
function segmentGap(fromA, toA, fromB, toB) {
  const minus = (a, b) => a.map((value, axis) => value - b[axis]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const [lineA, lineB, gap] = [minus(toA, fromA), minus(toB, fromB), minus(fromA, fromB)];
  const [aa, bb, ab, ag, bg] = [dot(lineA, lineA), dot(lineB, lineB), dot(lineA, lineB), dot(lineA, gap), dot(lineB, gap)];
  const clamp = (value) => Math.max(0, Math.min(1, value));
  const denominator = aa * bb - ab * ab;
  let shareA = denominator > 1e-12 ? clamp((ab * bg - bb * ag) / denominator) : 0;
  const shareB = clamp((ab * shareA + bg) / bb);
  shareA = clamp((ab * shareB - ag) / aa);
  const pointA = fromA.map((value, axis) => value + lineA[axis] * shareA);
  const pointB = fromB.map((value, axis) => value + lineB[axis] * shareB);
  return Math.hypot(...minus(pointA, pointB));
}

// Stem axis of a placed port, wall to skin face
const stemAxis = (port) => [port.position, port.position.map((value, axis) => value + port.normal[axis] * (port.stemMm + PORT_SKIN_DEPTH_MM))];

// True when two ports keep their stems and skins apart
function apart(port, other) {
  const [fromA, toA] = stemAxis(port);
  const [fromB, toB] = stemAxis(other);
  const tips = Math.hypot(...port.position.map((value, axis) => value + port.normal[axis] * port.stemMm - other.position[axis] - other.normal[axis] * other.stemMm));
  return tips >= 2 * PORT_SKIN_MM + REGION_PAD_MM && segmentGap(fromA, toA, fromB, toB) >= PORT_STEM_MM + PORT_SKIN_MM + REGION_PAD_MM;
}

// Port spot with its stem, or null when blocked or crowded
function portSpot(ops, rule, hit, side, others) {
  const normal = [SIDES[side][0], SIDES[side][1], 0];
  const spot = { side, position: hit.point, normal, surface: hit.group };
  if (rule.type === 'line') return spot;
  if (others.some((other) => other.type !== 'line' && Math.hypot(...other.position.map((value, axis) => value - hit.point[axis])) < 2 * PORT_SKIN_MM)) return null;
  const reach = PORT_STEM_MAX_MM + PORT_PAST_MM + PORT_SKIN_DEPTH_MM + PORT_RAY_OUT_MM;
  const pad = (axis) => (normal[axis] ? PORT_SEAT_MM : PORT_SKIN_MM) + REGION_PAD_MM;
  const near = opsNear(ops, hit.point.map((value, axis) => value + Math.min(0, normal[axis] * reach) - pad(axis)), hit.point.map((value, axis) => value + Math.max(0, normal[axis] * reach) + pad(axis)));
  const stem = stemClear(near, hit.point, normal);
  if (stem === null) return null;
  const placed = { ...spot, stemMm: stem };
  if (rule.keepOut && inKeepOut(placed.position, normal, stem, rule.keepOut)) return null;
  return others.every((other) => other.type === 'line' || apart(placed, other)) ? placed : null;
}

// A second outlet on any wall at the first one's height, clear of keep-out boxes (a cistern ladder)
function levelSpot(ops, rule, variant, ports, rng, keepOut = []) {
  const first = ports[0];
  if (!first) return null;
  const ruled = { ...rule, zMm: [first.position[2], first.position[2]], keepOut };
  const level = (port) => (port && Math.abs(port.position[2] - first.position[2]) < LEVEL_SLACK_MM ? port : null);
  for (const group of edgeGroups(ruled, variant, FOOTPRINTS[variant.fp])) {
    const port = level(placePort(ops, ruled, variant, group, rng, PORT_TRIES, ports)) || level(groupScan(ops, ruled, variant, group, rng, ports));
    if (port) return port;
  }
  return null;
}

// A port straight over or under the first one on its face: each offset in turn until one has room (port era 0)
function stackOn(ops, rule, ports) {
  const base = ports[0];
  if (!base) return null;
  const normal = SIDES[base.side];
  const cell = [0, 1].map((axis) => Math.floor((base.position[axis] - normal[axis] * PORT_SEAT_MM) / CELL_MM));
  const tangent = [-normal[1], normal[0]];
  const along = tangent[0] * (base.position[0] / CELL_MM - cell[0] - 0.5) + tangent[1] * (base.position[1] / CELL_MM - cell[1] - 0.5);
  for (const offset of rule.stack) {
    const hit = edgeHit(ops, base.side, cell, along, base.position[2] + offset);
    const port = hit && portSpot(ops, rule, hit, base.side, ports);
    if (port) return port;
  }
  return null;
}

// A stacked outlet with no room stacked: the rule's face spots in turn, a seeded try then a scan (port era 0)
function faceSpot(ops, rule, variant, ports, rng) {
  for (const spot of rule.face || []) {
    const face = { ...spot, type: rule.type };
    const group = edgeGroups(face, variant, FOOTPRINTS[variant.fp])[0];
    const port = group && (placePort(ops, face, variant, group, rng, PORT_TRIES, ports) || groupScan(ops, face, variant, group, rng, ports));
    if (port) return port;
  }
  return null;
}

// A second outlet by its rule: stacked (era 0), on its block, or level
const secondSpot = (ops, rule, variant, ports, rng, lookSeed, keepOut) => (rule.stack ? stackOn(ops, rule, ports) || faceSpot(ops, rule, variant, ports, rng) : rule.block ? blockSpot(ops, rule, variant, ports, rng, lookSeed) : levelSpot(ops, rule, variant, ports, rng, keepOut));

// A solar array's second port, on the block its look seed puts north, west or south
function blockSpot(ops, rule, variant, ports, rng, lookSeed) {
  const ruled = { ...rule, only: [arraySideOf(lookSeed)] };
  const group = edgeGroups(ruled, variant, FOOTPRINTS[variant.fp])[0];
  return group ? placePort(ops, ruled, variant, group, rng, PORT_TRIES, ports) || groupScan(ops, ruled, variant, group, rng, ports) : null;
}

// True when a port's stem and skin reach into a keep-out box
function inKeepOut(position, normal, stemMm, boxes) {
  const reach = PORT_SKIN_MM + REGION_PAD_MM;
  const tip = position.map((value, axis) => value + normal[axis] * (stemMm + PORT_SKIN_DEPTH_MM));
  const min = [0, 1, 2].map((axis) => Math.min(position[axis], tip[axis]) - reach);
  const max = [0, 1, 2].map((axis) => Math.max(position[axis], tip[axis]) + reach);
  return boxes.some((area) => [0, 1, 2].every((axis) => max[axis] > area.min[axis] && min[axis] < area.max[axis]));
}

// Surface hit from outside one cell edge
function edgeHit(ops, side, cell, along, height) {
  const normal = SIDES[side];
  const tangent = [-normal[1], normal[0]];
  const edgeX = (cell[0] + 0.5 + normal[0] / 2 + tangent[0] * along) * CELL_MM;
  const edgeY = (cell[1] + 0.5 + normal[1] / 2 + tangent[1] * along) * CELL_MM;
  const start = [edgeX + normal[0] * PORT_RAY_OUT_MM, edgeY + normal[1] * PORT_RAY_OUT_MM, height];
  const end = [edgeX - normal[0] * PORT_RAY_IN_MM, edgeY - normal[1] * PORT_RAY_IN_MM, height];
  const near = opsNear(ops, start.map((value, axis) => Math.min(value, end[axis]) - REGION_PAD_MM), start.map((value, axis) => Math.max(value, end[axis]) + REGION_PAD_MM));
  const hit = probeSurface(near, start, [-normal[0], -normal[1], 0], PORT_RAY_OUT_MM + PORT_RAY_IN_MM);
  return hit && !NO_MOUNT.has(hit.group) ? hit : null;
}

// Nearest valid spot above or below a missed one on the same wall
function nudgePort(ops, rule, side, cell, along, level, height, others) {
  for (let offset = NUDGE_STEP_MM; offset <= NUDGE_MM; offset += NUDGE_STEP_MM) {
    for (const shifted of [level - offset, level + offset]) {
      if (shifted < 0 || shifted > height) continue;
      const hit = edgeHit(ops, side, cell, along, shifted);
      const port = hit && portSpot(ops, rule, hit, side, others);
      if (port) return port;
    }
  }
  return null;
}

// One port on a real surface, or null when every try misses
function placePort(ops, rule, variant, group, rng, tries = PORT_TRIES, others = []) {
  const height = variant.h * STORY_MM;
  const [alongLow, alongHigh] = rule.along || ALONG;
  for (let attempt = 0; attempt < tries * 2; attempt++) {
    // Second half of the tries uses the whole wall height
    const wide = attempt >= tries;
    const { side, cell, story } = rng.pick(group);
    let low = rule.zMm ? rule.zMm[0] : rule.z[0] * height;
    let high = rule.zMm ? rule.zMm[1] : rule.z[1] * height;
    if (story !== undefined) {
      low = story * STORY_MM + (rule.z ? rule.z[0] : 0) * STORY_MM;
      high = story * STORY_MM + (rule.z ? rule.z[1] : 1) * STORY_MM;
    }
    if (wide && rule.z) [low, high] = story === undefined ? [WIDE_Z[0] * height, WIDE_Z[1] * height] : [story * STORY_MM, (story + 1) * STORY_MM];
    const along = rng.range(alongLow, alongHigh) - 0.5;
    const level = rng.range(low, Math.min(high, height));
    const hit = edgeHit(ops, side, cell, along, level);
    const port = (hit && portSpot(ops, rule, hit, side, others)) || (attempt === 0 && rule.type !== 'line' && nudgePort(ops, rule, side, cell, along, level, height, others));
    if (port) return port;
  }
  return null;
}

// Step through n spots that visits each once, spread evenly
function spreadStride(total) {
  const common = (a, b) => (b === 0 ? a : common(b, a % b));
  let stride = Math.max(1, Math.round(total * SPREAD_SHARE));
  while (common(total, stride) !== 1) stride++;
  return stride;
}

// Grid spots over the walls in a band, seeded order
function scanPort(ops, rule, group, rng, others, [low, high], [alongStep, levelStep]) {
  const alongs = Math.max(1, Math.round(CELL_MM / alongStep));
  const levels = Math.max(1, Math.round((high - low) / levelStep));
  const total = group.length * alongs * levels;
  const first = Math.floor(rng.range(0, total));
  const stride = spreadStride(total);
  for (let count = 0; count < Math.min(total, SCAN_MAX); count++) {
    const index = (first + count * stride) % total;
    const { side, cell } = group[index % group.length];
    const along = (Math.floor(index / group.length) % alongs + 0.5) / alongs - 0.5;
    const level = low + ((Math.floor(index / (group.length * alongs)) + 0.5) / levels) * (high - low);
    const hit = edgeHit(ops, side, cell, along, level);
    const port = hit && portSpot(ops, rule, hit, side, others);
    if (port) return port;
  }
  return null;
}

// Grid scans over one rule group: its band, then the whole wall
function groupScan(ops, rule, variant, group, rng, others) {
  const height = variant.h * STORY_MM;
  const story = group[0].story;
  const whole = story === undefined ? [0, height] : [story * STORY_MM, (story + 1) * STORY_MM];
  const share = rule.z || [0, 1];
  const band = rule.zMm && story === undefined ? [rule.zMm[0], Math.min(rule.zMm[1], height)] : [whole[0] + share[0] * (whole[1] - whole[0]), whole[0] + share[1] * (whole[1] - whole[0])];
  return scanPort(ops, rule, group, rng, others, band, SCAN_FINE_MM) || scanPort(ops, rule, group, rng, others, whole, SCAN_COARSE_MM);
}

// Wider tries for a missing port, then grid scans
function fallbackPort(ops, rule, variant, cells, rng, others = []) {
  const wide = { ...rule, sides: 'any', each: 'module', along: PORT_FALLBACK_ALONG, z: [0, 1], zMm: undefined };
  const group = edgeGroups(wide, variant, cells)[0];
  if (!group) return null;
  const height = variant.h * STORY_MM;
  const band = rule.zMm ? [rule.zMm[0], Math.min(rule.zMm[1], height)] : [rule.z[0] * height, rule.z[1] * height];
  return placePort(ops, wide, variant, group, rng, PORT_FALLBACK_TRIES, others)
    || scanPort(ops, wide, group, rng, others, band, SCAN_FINE_MM)
    || scanPort(ops, wide, group, rng, others, [0, height], SCAN_COARSE_MM);
}

// Rules for the seeded extra ports, copied from the family's own rules
function extraRules(variant, used, rng) {
  const extras = [];
  const firstOf = (types) => used.find((rule) => types.includes(rule.type) && !rule.roof) || used.find((rule) => types.includes(rule.type));
  const power = firstOf(['power']);
  if (variant.xp & XP_POWER && power) extras.push({ ...power, each: 'module', relay: undefined, capacity: undefined });
  const waters = WATER_TYPES.filter((type) => used.some((rule) => rule.type === type));
  if (variant.xp & XP_WATER && waters.length > 0) extras.push({ ...firstOf([rng.pick(waters)]), each: 'module' });
  return extras.map((rule) => ({ ...rule, extra: true }));
}

const portCache = new Map();

// The Arcology Core: one water out and one power port, both on its port side
const HUB_PORTS = [
  { type: 'water-out', sides: 'facade', each: 'module', zMm: [8.75, 8.75], along: [0.375, 0.375], capacity: ARCOLOGY_CORE_PORT_CAPACITY },
  { type: 'power', sides: 'facade', each: 'module', zMm: [8.75, 8.75], along: [0.625, 0.625], capacity: ARCOLOGY_CORE_PORT_CAPACITY },
];
// The Core's ports in plan port version 2 (Run F4E), for plan migration only
export const V2_HUB_PORTS = [
  { type: 'water-out', sides: 'facade', each: 'module', zMm: [4, 9], along: [0.25, 0.4], capacity: ARCOLOGY_CORE_PORT_CAPACITY },
  { type: 'power', sides: 'facade', each: 'module', zMm: [14, 21], along: [0.6, 0.75], capacity: ARCOLOGY_CORE_PORT_CAPACITY },
];
// The two story Core before Run F4E, for plan migration only
export const OLD_HUB_PORTS = [
  { type: 'water-out', sides: 'any', each: 'side', zMm: [4, 9], along: [0.4, 0.6] },
  { type: 'power', sides: 'any', each: 'side', zMm: [33, 42], along: [0.4, 0.6], capacity: 4 },
];
const NO_PORTS = []; // families without string ports
const COVER_FIRST_MM = 0.1; // nearest depth checked for a neighbour's solid
const COVER_PAST_MM = 1; // checked this far past the port's front space
// Arcology sources: three outlets on sides east, north and west, or one on the east for a scrappy source
const THREE_SIDES = [0, 1, 2]; // local sides of a late source's outlets
const SCRAP_SOLAR_LOW_MM = PORT_SKIN_MM + 0.2; // a scrappy solar's port clears the roof it stands on
const ARRAY_PORT_LOW_MM = PORT_SKIN_MM + 0.2; // a solar array's port clears the roof it stands on
const ARRAY_PORT_HIGH_MM = 4; // solar array port top, still on its junction box
const ARRAY_PORT_ALONG = [0.46, 0.54]; // solar array port spread, inside the junction box
const LEVEL_SLACK_MM = 1e-6; // a level outlet sits at exactly the first one's height
// Solar array: one port on the front block (east), one on the second block, its side by look
const arrayRule = (side) => ({ type: 'power', sides: 'any', each: 'side', only: [side], zMm: [ARRAY_PORT_LOW_MM, ARRAY_PORT_HIGH_MM], along: ARRAY_PORT_ALONG, capacity: 4 });
export const SOURCE_PORTS = {
  power: [{ type: 'power', sides: 'any', each: 'side', only: THREE_SIDES, z: [0.2, 0.5], along: [0.3, 0.7], capacity: 4 }],
  water: [{ type: 'water-out', sides: 'any', each: 'side', only: THREE_SIDES, zMm: [5, 6], along: [0.46, 0.54], spots: MAIN_PORT_SPOTS_MM }],
  scrapsolar: [{ type: 'power', sides: 'any', each: 'side', only: [0], zMm: [SCRAP_SOLAR_LOW_MM, 4.5], along: [0.4, 0.6], capacity: 4 }],
  scrapwater: [{ type: 'water-out', sides: 'any', each: 'side', only: [0], zMm: [6, 9], along: [0.42, 0.58] }],
  solararray: [arrayRule(0), { ...arrayRule(ARRAY_SECOND_SIDES[0]), block: true, looked: true }],
  cistern: [{ type: 'water-out', sides: 'any', each: 'side', only: [0], zMm: [7, 7], along: [0.5, 0.5] }, { type: 'water-out', sides: 'any', each: 'module', along: [0.15, 0.85], level: true, looked: true }],
  scraplamp: [{ type: 'power', sides: 'any', each: 'side', only: [0], zMm: [SCRAP_SOLAR_LOW_MM, 4], along: [0.44, 0.56], capacity: 1 }],
};
const PORT_STACK_MM = 5.5; // era 0: a stacked outlet over or under its first
const CISTERN_STACK_HIGHER = [6, 6.5, 7, 7.5]; // era 0: further heights over the first cistern outlet
const CISTERN_FACE = [{ sides: 'any', each: 'side', only: [0], z: [0.05, 0.95], along: [0.15, 0.85] }, { sides: 'any', each: 'module', z: [0.05, 0.95], along: [0.15, 0.85] }]; // era 0: cistern face spots with no stacked room
// Source ports before Run T9, for pieces stamped with port era 0
const OLD_SOURCE_PORTS = {
  solararray: [arrayRule(0), { type: 'power', stack: [PORT_STACK_MM], capacity: 4 }],
  cistern: [SOURCE_PORTS.cistern[0], { type: 'water-out', stack: [PORT_STACK_MM, ...CISTERN_STACK_HIGHER, -PORT_STACK_MM], face: CISTERN_FACE, looked: true }],
};
// True for a piece whose ports depend on its port era
export const hasPortEras = (variant) => !!OLD_SOURCE_PORTS[basicSourceId(variant)];
// Stamp for a newly placed piece: today's port era, only where eras differ
export const stampPorts = (instance) => (hasPortEras(instance) ? { pe: PORT_ERA } : {});
// Basic plots: water, and power on hydroponics, on fittings on every side at one height
function plotRules(type) {
  const { z } = PLOT_FITTING[type];
  return plotPortSpots(type).map(([kind, side, along]) => ({ type: kind, sides: 'any', each: 'side', only: [side], zMm: [z, z], along: [along, along] }));
}
const PLOT_PORTS = Object.fromEntries(ARCOLOGY_BASIC.filter((entry) => entry.plot).map((entry) => [entry.id, plotRules(entry.plot)]));
// Arcology amenity service ports, after every other port so no index moves (Run M1)
export const SV_WATER = 1; // service flag: a water inlet
export const SV_POWER = 2; // service flag: a power feed
export const SV_RELAY = 4; // service flag: a Relay core's relay port
export const SV_SOURCE = 8; // service flag: a signature trait's water source port (Run M2)
const SERVICE_PORT_RULES = [[SV_WATER, { type: 'water-in', sides: 'any', each: 'module', z: [0.15, 0.45], along: [0.3, 0.7] }], [SV_POWER, { type: 'power', sides: 'any', each: 'module', z: [0.55, 0.85], along: [0.3, 0.7] }], [SV_RELAY, { type: 'power', sides: 'any', each: 'module', z: [0.3, 0.7], along: [0.25, 0.75], capacity: 4, relay: true }], [SV_SOURCE, { type: 'water-out', sides: 'any', each: 'module', z: [0.1, 0.35], along: [0.25, 0.75] }]];
const serviceRules = new Map(); // base rules to {flag: rules with service ports}
function withService(rules, flag) {
  if (!flag) return rules;
  if (!serviceRules.has(rules)) serviceRules.set(rules, {});
  const byFlag = serviceRules.get(rules);
  if (!byFlag[flag]) byFlag[flag] = [...rules, ...SERVICE_PORT_RULES.filter(([bit]) => flag & bit).map(([, rule]) => rule)];
  return byFlag[flag];
}
// Port rules of a variant: the Core's own, an Arcology source's or plot's, else its family's; plus Arcology service ports
export const portRulesOf = (variant) => withService(variant.hub ? HUB_PORTS : (variant.pe === 0 && OLD_SOURCE_PORTS[basicSourceId(variant)]) || SOURCE_PORTS[basicSourceId(variant)] || PLOT_PORTS[(basicPlotOf(variant) || {}).id] || MOUNT_PORTS[variant.family] || NO_PORTS, variant.sv | 0);

// String ports of a variant in its local mesh frame, from its seed
export function variantMounts(variant, rules = portRulesOf(variant)) {
  // A pump joined to a Water main: fixed spots from its joined layout, the inlet hidden (Run M13)
  if (Array.isArray(variant.mj) && isBasicPump(variant)) return joinedPumpLayout(variant.mj).ports.map((port, index) => ({ index, type: port.type, capacity: PORT_TYPES[port.type].capacity, roof: false, side: port.side, position: [...port.position], normal: [SIDES[port.side][0], SIDES[port.side][1], 0], surface: 'steel', stemMm: PORT_PAST_MM, ...(port.joined ? { joined: true } : {}) }));
  // A skinned piece keeps the ports of its plain self
  if (variant.sk !== undefined) return variantMounts({ ...normalizeVariant({ ...variant, sk: undefined, mask: 0 }), ...(variant.pe !== undefined ? { pe: variant.pe } : {}), ...(variant.sv ? { sv: variant.sv } : {}) }, rules);
  // A hydroponic's look places its ports on its own containers (Run M10)
  if (ownLookPorts(variant)) return hydroPorts(variant, rules);
  // A basic piece's look never moves its ports, nor does a bridge planter's or bridge arch's
  if (variant.lk !== undefined || variant.bp !== undefined || variant.br !== undefined) {
    const { lk, bp, bj, bw, bq, br, ...plain } = variant;
    const ports = variantMounts(plain, rules);
    return lk !== undefined && rules.some((rule) => rule.looked) ? lookedStack(variant, ports, rules) : ports;
  }
  // A reopened platform keeps the ports of the mask it was made with
  if (variant.pm !== undefined) {
    const { pm, ...rest } = variant;
    return variantMounts({ ...rest, mask: pm }, rules);
  }
  const key = variantKey(variant) + (variant.pe === 0 ? '|pe0' : '') + (variant.sv ? `|sv${variant.sv}` : '');
  if (rules === portRulesOf(variant) && portCache.has(key)) return portCache.get(key);
  const ports = [];
  const applies = (rule) => PORT_TYPES[rule.type] && !(rule.when === 'pump' && !hasPump(variant)) && !(rule.when === 'jbox' && !variant.jb) && !(rule.when === 'passPower' && variant.pt !== PT_POWER) && !(rule.when === 'passWater' && variant.pt !== PT_WATER);
  if (rules.some(applies)) {
    const { ops, kit } = buildRecipe(variant);
    const cells = FOOTPRINTS[variant.fp];
    const rng = makeRng(mixSeed(variant.seed >>> 0, MOUNT_SEED));
    const add = (rule, port) => ports.push({ index: ports.length, type: rule.type, capacity: rule.capacity === undefined ? PORT_TYPES[rule.type].capacity : rule.capacity, roof: !!rule.roof, ...(rule.relay ? { relay: true } : {}), ...(rule.pass ? { pass: true } : {}), ...(rule.extra ? { extra: true } : {}), ...port });
    const used = rules.filter(applies);
    for (const rule of used) {
      // Fixed spots on pipe ends: the water main's outlets stay where its old plates put them (Run M11)
      if (rule.spots) {
        for (const [side, position] of rule.spots) add(rule, { side, position: [...position], normal: [SIDES[side][0], SIDES[side][1], 0], surface: 'steel', stemMm: PORT_PAST_MM });
        continue;
      }
      // A level outlet: any wall at the first port's height, clear of the ladder; a block outlet: on its block
      if (rule.level || rule.block || rule.stack) {
        const port = secondSpot(ops, rule, variant, ports, rng, variant.seed, kit.keepOut);
        if (port) add(rule, port);
        continue;
      }
      for (const group of edgeGroups(rule, variant, cells)) {
        const port = placePort(ops, rule, variant, group, rng, PORT_TRIES, ports) || groupScan(ops, rule, variant, group, rng, ports);
        if (port) add(rule, port);
      }
    }
    // A needed type with no spot gets wider tries on any wall
    const fallbackRng = makeRng(mixSeed(variant.seed >>> 0, FALLBACK_SEED));
    for (const rule of used) {
      if (rule.level || rule.block || rule.stack || rule.spots) continue;
      if (ports.some((port) => port.type === rule.type && !!port.pass === !!rule.pass && !!port.relay === !!rule.relay)) continue;
      const port = fallbackPort(ops, rule, variant, cells, fallbackRng, ports);
      if (port) add(rule, port);
    }
    // A water pass-through is both ports or none
    const passWater = ports.filter((port) => port.pass && port.type !== 'power');
    if (passWater.length === 1) {
      ports.splice(ports.indexOf(passWater[0]), 1);
      ports.forEach((port, index) => { port.index = index; });
    }
    // Seeded extras go after the base set so base indices never move
    const extraRng = makeRng(mixSeed(variant.seed >>> 0, EXTRA_MOUNT_SEED));
    for (const rule of extraRules(variant, used.filter((rule) => !rule.pass), extraRng)) {
      const group = edgeGroups({ ...rule, each: 'module' }, variant, cells)[0];
      const port = (group && placePort(ops, rule, variant, group, extraRng, PORT_TRIES, ports)) || fallbackPort(ops, rule, variant, cells, extraRng, ports);
      if (port) add(rule, port);
    }
  }
  if (rules === portRulesOf(variant)) portCache.set(key, ports);
  return ports;
}

// A hydroponic look that places its own ports: a Scrappy one off the bridges, or a full one of the PVC look
function ownLookPorts(variant) {
  if (lookOf(variant) === null || variant.bp !== undefined || variant.br !== undefined || variant.sk !== undefined) return false;
  const plot = (basicPlotOf(variant) || {}).plot;
  return plot === 'hydro' || (plot === 'hydrofull' && isPvcLook(lookOf(variant), lookEraOf(variant)));
}

// Body ops of a looked piece with its render-only fields off
const RENDER_ONLY = ['hl', 'hq', 'bm', 'bs', 'bg', 'bz', 'jn', 'js', 'look'];
const bodyOps = (variant) => buildRecipe(Object.fromEntries(Object.entries(variant).filter(([field]) => !RENDER_ONLY.includes(field)))).ops;

// A port on a container face near a spot: along the face first, then up or down, never on a leg, pipe or gap
function containerSpot(ops, containers, rule, side, share, level, others, floor = HYDRO_SPOT_MM.floor) {
  const { step, reach, span, behind } = HYDRO_SPOT_MM;
  const normal = SIDES[side];
  const levels = [level];
  for (let offset = step; offset <= span + 1e-9; offset += step) levels.push(level - offset, level + offset);
  const alongs = [0];
  for (let offset = step; offset <= reach + 1e-9; offset += step) alongs.push(-Math.sign(share || 1) * offset, Math.sign(share || 1) * offset);
  for (const height of levels.filter((each) => each >= floor)) {
    for (const offset of alongs) {
      const hit = edgeHit(ops, side, [0, 0], share + offset / CELL_MM, height);
      if (!hit) continue;
      const inside = [hit.point[0] - normal[0] * behind, hit.point[1] - normal[1] * behind, hit.point[2]];
      if (!groupAt(containers, inside)) continue;
      const port = portSpot(ops, rule, hit, side, others);
      if (port) return port;
    }
  }
  return null;
}

const hydroCache = new Map(); // ports per hydroponic look
// Each spot moves onto the nearest container face; a spot with none keeps its plain one so no index moves
function hydroPorts(variant, rules) {
  const [lk, le] = [lookOf(variant), lookEraOf(variant)];
  const key = `${variantKey(variant)}:l${lk}:${le}`;
  if (hydroCache.has(key)) return hydroCache.get(key);
  const ops = bodyOps({ ...variant, lk, le });
  const containers = ops.filter((op) => !op.cut && op.role === 'container');
  const { lk: shownLook, le: shownEra, look, ...plain } = variant;
  const fallback = variantMounts(Object.fromEntries(Object.entries(plain).filter(([field]) => !RENDER_ONLY.includes(field))), rules);
  const ports = [];
  rules.forEach((rule, index) => {
    const spot = containerSpot(ops, containers, rule, rule.only[0], rule.along[0] - 0.5, rule.zMm[0], ports);
    const port = spot ? { index, type: rule.type, capacity: rule.capacity === undefined ? PORT_TYPES[rule.type].capacity : rule.capacity, roof: false, ...spot } : fallback[index];
    if (port) ports.push(port);
  });
  hydroCache.set(key, ports);
  return ports;
}

const bridgeCache = new Map(); // water and power spots per bridge hydroponic body
// A two-sided Scrappy hydroponic's water and power: on the walkway-end faces of the containers at its feed end, one each side (Run M10)
export function bridgeHydroSpots(variant) {
  const key = `${variant.lk}:${lookEraOf(variant)}:${variant.bp}:${variant.bw}:${variant.bj || 0}:${variant.bq || 0}`;
  if (bridgeCache.has(key)) return bridgeCache.get(key);
  const axis = variant.bp - 1;
  const plan = bridgeHydroPlan(variant.lk ?? variant.seed, variant.bw);
  const ops = bodyOps({ ...variant, le: lookEraOf(variant), rot: 0 });
  const containers = ops.filter((op) => !op.cut && op.role === 'container');
  const side = SIDES.findIndex(([stepX, stepY]) => stepX === (axis === 0 ? plan.end : 0) && stepY === (axis === 0 ? 0 : plan.end));
  const tangent = [-SIDES[side][1], SIDES[side][0]];
  const middle = (plan.span[0] + plan.span[1]) / 2;
  const spots = {};
  const placed = [];
  for (const [kind, type, sign] of [['water', 'water-in', plan.side], ['power', 'power', -plan.side]]) {
    const across = axis === 0 ? [0, sign * middle] : [sign * middle, 0];
    const share = (tangent[0] * across[0] + tangent[1] * across[1]) / CELL_MM;
    const port = containerSpot(ops, containers, { type }, side, share, HYDRO_BRIDGE_Z_MM, placed, HYDRO_BRIDGE_Z_MM);
    if (port) placed.push({ ...port, type });
    spots[kind] = port;
  }
  bridgeCache.set(key, spots);
  return spots;
}

const lookedCache = new Map(); // level outlets per piece look
// A look's own body places its level outlets, clear of its ladder; the first port never moves
function lookedStack(variant, ports, rules) {
  const key = `${variantKey(variant)}:l${variant.lk}:${variant.le ?? ''}:${variant.pe === 0 ? 0 : ''}`;
  if (lookedCache.has(key)) return lookedCache.get(key);
  const { ops, kit } = buildRecipe(variant);
  const rng = makeRng(mixSeed(variant.seed >>> 0, MOUNT_SEED + variant.lk));
  const kept = ports.filter((port, index) => !(rules[index] && rules[index].looked));
  for (const rule of rules.filter((entry) => entry.looked)) {
    const port = secondSpot(ops, rule, variant, kept, rng, variant.lk, kit.keepOut);
    if (port) kept.push({ index: kept.length, type: rule.type, capacity: rule.capacity === undefined ? PORT_TYPES[rule.type].capacity : rule.capacity, roof: false, ...port });
  }
  lookedCache.set(key, kept);
  return kept;
}

// String ports of a placed module in world mm
export function instanceMounts(instance, rules = portRulesOf(instance)) {
  const pose = instancePose(instance);
  return variantMounts(instance, rules).map((port) => {
    const turned = poseApply({ turns: pose.turns, x: 0, y: 0, z: 0 }, port.normal[0], port.normal[1], port.normal[2]);
    return {
      ...port,
      module: instance.id,
      side: (port.side + instance.rot) & 3,
      position: poseApply(pose, port.position[0], port.position[1], port.position[2]),
      normal: turned.map((part) => Math.round(part)),
    };
  });
}

// Collider boxes of every module in world mm
export function worldColliders(modules) {
  const boxes = [];
  for (const instance of modules) {
    const pose = instancePose(instance);
    for (const shape of variantColliders(instance)) {
      const cornerA = poseApply(pose, shape.min[0], shape.min[1], shape.min[2]);
      const cornerB = poseApply(pose, shape.max[0], shape.max[1], shape.max[2]);
      boxes.push({ module: instance.id, min: cornerA.map((value, axis) => Math.min(value, cornerB[axis])), max: cornerA.map((value, axis) => Math.max(value, cornerB[axis])) });
    }
  }
  return boxes;
}

// The plain piece a module's ports and cover come from
function plainOf(variant) {
  if (variant.sk !== undefined) return normalizeVariant({ ...variant, sk: undefined, mask: 0 });
  if (variant.lk === undefined) return variant;
  const { lk, ...plain } = variant;
  return plain;
}

const coverCache = new Map();
// Solid recipe ops of a module's plain piece, cached by key
function coverOps(instance) {
  const plain = plainOf(instance);
  const key = variantKey(plain) + (plain.pe === 0 ? '|pe0' : '');
  if (!coverCache.has(key)) coverCache.set(key, buildRecipe(plain).ops);
  return coverCache.get(key);
}

// World point in a module's local mesh frame
function localPoint(instance, point) {
  const pose = instancePose(instance);
  const turns = [[1, 0], [0, 1], [-1, 0], [0, -1]][pose.turns];
  const shiftX = point[0] - pose.x;
  const shiftY = point[1] - pose.y;
  return [shiftX * turns[0] + shiftY * turns[1], -shiftX * turns[1] + shiftY * turns[0], point[2] - pose.z];
}

// Covered wall to wall: the neighbour's real solid fills the space in front of the whole port
export function coveredBy(port, neighbour) {
  const ops = coverOps(neighbour);
  const depths = clearSteps(COVER_FIRST_MM, PORT_FRONT_MM + COVER_PAST_MM);
  const solidAt = (point) => !!groupAt(ops, localPoint(neighbour, point));
  return ringPoints(port.position, port.normal, [0, PORT_SKIN_MM / 2], [0]).every((column) => depths.some((depth) => solidAt(column.map((value, axis) => value + port.normal[axis] * depth))));
}

const TOUCH_RADII = [0, PORT_STEM_MM, PORT_SKIN_MM]; // stem and skin rings a neighbour may not reach, Arcology

// Arcology: a neighbour's solid anywhere in the space in front of the port, so a shown port never clips
export function touchedBy(port, neighbour) {
  const ops = coverOps(neighbour);
  const depths = clearSteps(COVER_FIRST_MM, PORT_FRONT_MM + COVER_PAST_MM);
  return ringPoints(port.position, port.normal, TOUCH_RADII, depths).some((point) => !!groupAt(ops, localPoint(neighbour, point)));
}

// Box round the space in front of a port, out to the cover check's reach
function frontBox(port) {
  const reach = PORT_FRONT_MM + COVER_PAST_MM;
  const far = port.position.map((value, axis) => value + port.normal[axis] * reach);
  return { min: [0, 1, 2].map((axis) => Math.min(port.position[axis], far[axis]) - (port.normal[axis] ? 0 : PORT_SKIN_MM)), max: [0, 1, 2].map((axis) => Math.max(port.position[axis], far[axis]) + (port.normal[axis] ? 0 : PORT_SKIN_MM)) };
}
const overlaps = (first, second) => [0, 1, 2].every((axis) => first.min[axis] <= second.max[axis] && second.min[axis] <= first.max[axis]);

// A plot's port on a side another plot joins: the bed runs on through it
function joinedOver(port, instance, other) {
  // Scrappy hydroponics side by side link through these ports (Run M8)
  const linked = isScrappy(instance) && isScrappy(other) && instance.z === other.z && instance.id !== other.id;
  if (!linked && !joinsWith(instance, other)) return false;
  const [stepX, stepY] = SIDES[port.side];
  const ahead = [Math.floor(port.position[0] / CELL_MM) + stepX, Math.floor(port.position[1] / CELL_MM) + stepY];
  return instanceCells(other).some(([cellX, cellY]) => cellX === ahead[0] && cellY === ahead[1]);
}

// Why a port is covered, or null; strict (the Arcology) counts any touch and joined plots
function coverOf(port, instance, boxes, byId, strict) {
  if (!strict) {
    const front = port.position.map((value, axis) => value + port.normal[axis] * PORT_FRONT_MM);
    return boxes.some((shape) => shape.module !== instance.id && inBox(shape, front) && coveredBy(port, byId.get(shape.module))) ? 'neighbour' : null;
  }
  const space = frontBox(port);
  for (const other of byId.values()) if (other.id !== instance.id && joinedOver(port, instance, other)) return 'joined';
  return boxes.some((shape) => shape.module !== instance.id && overlaps(shape, space) && touchedBy(port, byId.get(shape.module))) ? 'neighbour' : null;
}

// Ports one bed shows: per kind, the rounded-up root of its cells, spread round its open edge
function bedPicks(bed, open) {
  const sides = new Map();
  for (const { instance, port } of open) {
    const key = `${instance.id}:${port.side}`;
    if (!sides.has(key)) sides.set(key, { key, ports: [], at: [0, 0] });
    const entry = sides.get(key);
    entry.ports.push(port);
    entry.at = [entry.at[0] + port.position[0], entry.at[1] + port.position[1]];
  }
  const cells = bed.flatMap((instance) => instanceCells(instance));
  const middle = [0, 1].map((axis) => ((cells.reduce((sum, cell) => sum + cell[axis], 0) / cells.length) + 0.5) * CELL_MM);
  const angleOf = (entry) => Math.atan2(entry.at[1] / entry.ports.length - middle[1], entry.at[0] / entry.ports.length - middle[0]);
  const first = open.find(({ port }) => port.type === 'water-in') || open[0];
  const start = angleOf(sides.get(`${first.instance.id}:${first.port.side}`));
  const turn = (entry) => (angleOf(entry) - start + Math.PI * 4) % (Math.PI * 2);
  const count = bedPortCount(cells.length);
  const picked = new Set();
  const used = new Set();
  // The free side nearest a target turn that holds one of the kinds, then its port of the first kind it has
  const take = (target, kinds) => {
    const away = (entry) => Math.min(Math.abs(turn(entry) - target), Math.PI * 2 - Math.abs(turn(entry) - target));
    const group = kinds.includes('power') ? ':power' : ':water';
    const holds = [...sides.values()].filter((entry) => !used.has(entry.key + group) && entry.ports.some((port) => kinds.includes(port.type)));
    const entry = holds.sort((one, two) => away(one) - away(two) || (one.key < two.key ? -1 : 1))[0];
    if (!entry) return;
    used.add(entry.key + group);
    const port = kinds.map((kind) => entry.ports.find((each) => each.type === kind)).find(Boolean);
    picked.add(`${port.module}:${port.index}`);
  };
  for (let step = 0; step < count; step++) {
    take((step * Math.PI * 2) / count, step % 2 === 0 ? ['water-in', 'water-out'] : ['water-out', 'water-in']);
    take(((step + 0.5) * Math.PI * 2) / count, ['power']);
  }
  return picked;
}

// A bridge planter's water inlet: on an end of the walkway, beside it in a planter, clear of both railings
function bridgeEnd(port, instance, arch) {
  const across = 1 - (arch.rot & 1);
  const [cell] = instanceCells(instance);
  const offset = Math.abs(port.position[across] - (cell[across] + 0.5) * CELL_MM);
  return port.type === 'water-in' && (port.side & 1) === (arch.rot & 1) && offset >= BRIDGE_WALK_HALF_MM + PLOT_FITTING_HALF[0] - 1e-6;
}

// A two-sided Scrappy hydroponic's ports: its first water inlet and power feed move onto its feed box (Run M8)
// Returns a map of port index to the port in world terms, or null for any other piece
function bridgeHydroMoves(instance, entry) {
  if (!entry || (basicPlotOf(instance) || {}).plot !== 'hydro') return null;
  const spots = bridgeHydroSpots({ ...instance, lk: lookOf(instance) ?? instance.seed, bp: entry.bp, bw: entry.bw, bj: entry.bj || 0, bq: entry.bq || 0 });
  const pose = instancePose(instance);
  const turn = { turns: pose.turns, x: 0, y: 0, z: 0 };
  const moved = new Map();
  for (const port of instanceMounts(instance)) {
    const kind = port.type === 'water-in' ? 'water' : port.type === 'power' ? 'power' : null;
    if (!kind || !spots[kind] || [...moved.values()].some((entry) => entry.type === port.type)) continue;
    const normal = poseApply(turn, ...spots[kind].normal).map((part) => Math.round(part));
    const side = SIDES.findIndex(([stepX, stepY]) => stepX === normal[0] && stepY === normal[1]);
    moved.set(port.index, { ...port, position: poseApply(pose, ...spots[kind].position), normal, side });
  }
  return moved;
}

export const JOINED = 'joined'; // a port a Water main join hides (Run M13)
export const GROUPED = 'grouped'; // a linked Scrappy group's extra port: hidden, but an old line on it still feeds the group

// A lone full hydroponic of the PVC look: its tables leave every port spot in place
const lonePvc = (instance, shape) => !shape.bm && (basicPlotOf(instance) || {}).plot === 'hydrofull' && isPvcLook(lookOf(instance) ?? instance.seed, instance.le);

// A linked group's one water inlet and one power feed: from its end unit (one link, lowest id), else the next that has one
function groupPicks(group, open, links) {
  const degree = (instance) => [0, 1, 2, 3].filter((side) => (links.get(instance.id) || 0) & (1 << side)).length;
  const order = [...group].sort((first, second) => (degree(first) === 1 ? 0 : 1) - (degree(second) === 1 ? 0 : 1) || first.id - second.id);
  const picked = new Set();
  for (const kinds of [['water-in'], ['power']]) {
    for (const instance of order) {
      const found = open.find((entry) => entry.instance.id === instance.id && kinds.includes(entry.port.type));
      if (found) {
        picked.add(`${instance.id}:${found.port.index}`);
        break;
      }
    }
  }
  return picked;
}

// Covered reasons of every plot port, and the open ones each bed shows (the Arcology's rule)
// A bridge planter shows only an inlet on an end of its walkway, or its usual ports when every such inlet is covered
// A row of bridge planters shares one inlet: the first open one on the row's outer ends
function plotCover(modules, boxes, byId) {
  const reasons = new Map();
  const shown = new Set();
  const rows = bridgeBeds(modules);
  const bridges = new Map([...rows].map(([id, entry]) => [id, entry.arch]));
  const shared = new Map();
  const rowInlet = (entry) => {
    const key = entry.run.join(',');
    if (shared.has(key)) return shared.get(key);
    let found = null;
    entry.run.forEach((id, index) => {
      const member = byId.get(id);
      const axis = entry.arch.rot & 1;
      const middle = (instanceCells(member)[0][axis] + 0.5) * CELL_MM;
      for (const port of instanceMounts(member)) {
        const outer = port.position[axis] < middle ? index === 0 : index === entry.run.length - 1;
        if (!found && outer && bridgeEnd(port, member, rows.get(id).arch) && !coverOf(port, member, boxes, byId, true)) found = `${id}:${port.index}`;
      }
    });
    shared.set(key, found);
    return found;
  };
  const unused = (instance) => {
    const entry = rows.get(instance.id);
    if (!entry) return () => false;
    if (entry.run.length > 1) {
      const inlet = rowInlet(entry);
      return inlet ? (port) => `${instance.id}:${port.index}` !== inlet : () => false;
    }
    const ports = instanceMounts(instance);
    if (ports.some((port) => bridgeEnd(port, instance, entry.arch) && !coverOf(port, instance, boxes, byId, true))) return (port) => !bridgeEnd(port, instance, entry.arch);
    return () => false;
  };
  const groups = scrappyGroups(modules);
  const linkedSet = new Set(groups);
  const grouped = new Set(groups.flat().map((instance) => instance.id));
  const beds = [...plotBeds(modules), ...groups, ...modules.filter((instance) => basicPlotOf(instance) && !joinTypeOf(instance) && !grouped.has(instance.id)).map((instance) => [instance])];
  // Spots a shaped bed's corners leave without straight frame, as the render draws it
  const shaped = new Map(withBeds(modules).filter((instance) => instance.bs !== undefined).map((instance) => [instance.id, instance]));
  for (const bed of beds) {
    const open = [];
    for (const instance of bed) {
      const shape = shaped.get(instance.id);
      // A bridge planter's square end walls hide no spot
      const gone = shape && !bridges.has(instance.id) && !lonePvc(instance, shape) ? hiddenSpots(basicPlotOf(instance).plot, { mask: shape.bm, cell: shape.bs, group: shape.bg }) : new Set();
      const spare = unused(instance);
      const moves = bridgeHydroMoves(instance, rows.get(instance.id));
      for (const plain of instanceMounts(instance)) {
        const port = moves ? moves.get(plain.index) || plain : plain;
        if (moves && !moves.has(plain.index)) {
          reasons.set(`${instance.id}:${port.index}`, 'spare');
          continue;
        }
        const reason = coverOf(port, instance, boxes, byId, true) || (gone.has(port.index) ? 'shape' : null) || (spare(port) ? 'spare' : null);
        reasons.set(`${instance.id}:${port.index}`, reason);
        if (!reason) open.push({ instance, port });
      }
    }
    if (open.length === 0) continue;
    if (!linkedSet.has(bed)) {
      for (const key of bedPicks(bed, open)) shown.add(key);
      continue;
    }
    // A linked Scrappy group: one water inlet and one power feed at its end; the rest keep only old lines (Run M9B)
    const picked = groupPicks(bed, open, scrappyLinks(bed));
    for (const { instance, port } of open) {
      const key = `${instance.id}:${port.index}`;
      if (picked.has(key)) shown.add(key);
      else reasons.set(key, GROUPED);
    }
  }
  return { reasons, shown };
}

// Why a port is hidden in the Arcology: covered, or a plot port its bed does not show
function strictReason(port, instance, boxes, byId, plots) {
  const key = `${instance.id}:${port.index}`;
  if (!plots.reasons.has(key)) return coverOf(port, instance, boxes, byId, true);
  return plots.reasons.get(key) || (plots.shown.has(key) ? null : 'spare');
}

// A bridge planter's walkway-end inlets moved onto their bed's end wall: port index to its local spot
function bridgeInlets(instance, entry) {
  const moved = new Map();
  const walk = entry.bp - 1;
  const across = 1 - walk;
  const type = basicPlotOf(instance).plot;
  const seed = lookOf(instance) ?? instance.seed;
  for (const port of variantMounts(instance)) {
    if (port.type !== 'water-in' || (port.side & 1) !== walk) continue;
    const offset = port.position[across] - CELL_MM / 2;
    if (Math.abs(offset) < BRIDGE_WALK_HALF_MM + PLOT_FITTING_HALF[0] - 1e-6) continue;
    const spot = bridgeInletSpot(type, seed, entry.bj || 0, entry.bw, entry.bq, port.position[walk] < CELL_MM / 2 ? 0 : 1, Math.sign(offset));
    if (!spot) continue;
    const local = [...port.position];
    local[across] = CELL_MM / 2 + spot.across;
    local[2] = spot.z;
    moved.set(port.index, local);
  }
  return moved;
}

// Every string port of a structure, with active false when a neighbour covers it; spots never move
// except a bridge planter's inlets, which sit on their bed's end wall
// strict: the Arcology's rule, on wherever its Core stands, so the Daily and the Sandbox keep theirs
// only: ids whose ports to list, judged against every module
export function structureMounts(modules, boxes = worldColliders(modules), { strict = modules.some((instance) => instance.hub), only = null } = {}) {
  const byId = new Map(modules.map((instance) => [instance.id, instance]));
  const plots = strict ? plotCover(modules, boxes, byId) : null;
  const rows = modules.some((instance) => instance.family === ARCH_FAMILY) ? bridgeBeds(modules) : new Map();
  const ports = [];
  // Ports a main join hides: the pump's inlet and the main outlet it meets (Run M13)
  const joinedOutlets = new Set(mainJoins(modules).map((join) => `${join.main}:${(join.side + 2) & 3}`));
  for (const instance of modules) {
    if (only && !only.has(instance.id)) continue;
    const moved = rows.has(instance.id) ? bridgeInlets(instance, rows.get(instance.id)) : null;
    const pose = moved && moved.size > 0 ? instancePose(instance) : null;
    const hydro = bridgeHydroMoves(instance, rows.get(instance.id));
    for (const plain of instanceMounts(instance)) {
      const port = (hydro && hydro.get(plain.index)) || plain;
      const reason = strict ? strictReason(port, instance, boxes, byId, plots) : coverOf(port, instance, boxes, byId, false);
      const local = pose && moved.get(port.index);
      const grouped = reason === GROUPED;
      if (port.joined || (port.type === 'water-out' && joinedOutlets.has(`${instance.id}:${port.side}`))) {
        ports.push({ ...port, joined: true, active: false, reason: JOINED });
        continue;
      }
      ports.push({ ...port, ...(local ? { position: poseApply(pose, ...local) } : {}), active: !reason || grouped, reason, ...(grouped ? { grouped: true } : {}) });
    }
  }
  return ports;
}

// A PVC hydroponic off the bridges, which draws a small tank or box at each port it shows
const carrierLook = (instance) => instance.bp === undefined && ['hydro', 'hydrofull'].includes((basicPlotOf(instance) || {}).plot) && lookOf(instance) !== null && isPvcLook(lookOf(instance), lookEraOf(instance));
// Every story cell of a module, as x,y,z
const storyCells = (instance) => instanceCells(instance).flatMap(([cellX, cellY]) => Array.from({ length: Math.max(1, instance.h | 0) }, (unused, story) => [cellX, cellY, instance.z + story]));
// Modules within a cell of the named ones, and the Core: all a port's cover depends on
function carrierNeighbours(modules, ids) {
  const spots = new Set();
  for (const instance of modules) {
    if (!ids.has(instance.id)) continue;
    for (const [cellX, cellY, cellZ] of storyCells(instance)) {
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) spots.add(`${cellX + dx},${cellY + dy},${cellZ + dz}`);
    }
  }
  return modules.filter((instance) => ids.has(instance.id) || instance.hub || storyCells(instance).some((cell) => spots.has(cell.join(','))));
}
// Port spots each PVC hydroponic shows, as bits by spot (hq), render only (Run M10); placed: the game's modules the ports come from
export function withPortCarriers(modules, placed = modules) {
  const ids = new Set(modules.filter(carrierLook).map((instance) => instance.id));
  if (ids.size === 0) return modules;
  const shown = new Map();
  const near = carrierNeighbours(placed, ids);
  for (const port of structureMounts(near, undefined, { strict: placed.some((instance) => instance.hub), only: ids })) {
    if (ids.has(port.module) && port.active && !port.reason) shown.set(port.module, (shown.get(port.module) || 0) | (1 << port.index));
  }
  return modules.map((instance) => (ids.has(instance.id) ? { ...instance, hq: shown.get(instance.id) || 0 } : instance));
}

// Ports of the named modules covered now, as module:index keys (the Arcology's rule)
export function coveredEnds(modules, ids) {
  const byId = new Map(modules.map((instance) => [instance.id, instance]));
  const covered = new Set();
  const listed = modules.filter((instance) => ids.has(instance.id));
  if (listed.length === 0) return covered;
  const boxes = worldColliders(modules);
  const plots = plotCover(modules, boxes, byId);
  for (const instance of listed) {
    for (const port of instanceMounts(instance)) {
      const reason = strictReason(port, instance, boxes, byId, plots);
      if (reason && reason !== GROUPED) covered.add(`${instance.id}:${port.index}`);
    }
  }
  return covered;
}
