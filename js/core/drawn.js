import {
  CELL_MM, STORY_MM, HEAD_PER_CELL, HEAD_PER_STORY_UP, GRAVITY_HEAD, PUMP_KINDS, SOURCE_FAMILIES, POWER_RELAYS,
  WIRE_BUDGET_CELLS, WIRE_BENDS, LINE_BUDGET_CELLS, LINE_BENDS, PIPE_LENGTH_CELLS, PIPE_BENDS, WIRE_CUT_MM, PIPE_CUT_MM, PIPE_SURFACE_MM,
  PIPE_CROSS_MAX_MM, DRAW_SAMPLE_MM, AXIS_TOL_MM, TILT_SLOPE, PIVOT_OFF_MM, CORNER_SNAP_MM, CORNER_PROBE_MM, CORNER_STEP_MM, CORNER_NORMAL_MIN, CORNER_STUB_MM, SURFACE_STEP_MM, DRAWABLE_MM,
  PASS_LOW_MM, PASS_SLAB_MM, PASS_SLAB_SPAN_MM, BODY_TALL_MM, PASS_PROTRUDE_MM, PORT_TIP_NEAR_MM, ARCOLOGY_CORE_SUPPLY,
} from '../config.js';
import { plinthReachMm } from './grid.js';
import { hasPump, PT_POWER, PT_WATER } from './catalog.js';
import { segmentHitsBox, toLocal } from './strings.js';
import { groupAt, instanceMounts } from './mounts.js';
import { mainJoins } from './mainjoin.js';
import { shapeBounds } from './wires.js';
import { fxOf, arcOf, isBasicTank, pumpHead, wireBudget, gravityHead, builtInLift } from './fx.js';

// Budgets per string type: length in cells, pivots, how deep a graze may go
export const DRAW_RULES = {
  power: { budget: WIRE_BUDGET_CELLS, bends: WIRE_BENDS, cut: WIRE_CUT_MM },
  line: { budget: LINE_BUDGET_CELLS, bends: LINE_BENDS, cut: WIRE_CUT_MM },
  water: { length: PIPE_LENGTH_CELLS, bends: PIPE_BENDS, cut: PIPE_CUT_MM },
};
const EPS_MM = 1e-6; // lengths below this count as zero
const ROUND = 10; // readout values to a tenth
const PANE_GROUPS = new Set(['glass', 'pane']); // window panes always block, whatever their size

const distance = (first, second) => Math.hypot(first[0] - second[0], first[1] - second[1], first[2] - second[2]);
const lerp = (from, to, share) => [0, 1, 2].map((axis) => from[axis] + (to[axis] - from[axis]) * share);
const round = (value) => Math.round(value * ROUND) / ROUND;

// Gap from a point to a box, zero inside
function boxGap(point, box) {
  const parts = [0, 1, 2].map((axis) => Math.max(box.min[axis] - point[axis], 0, point[axis] - box.max[axis]));
  return Math.hypot(...parts);
}

const boxesAlong = (context, from, to) => (context.boxesNear ? context.boxesNear(from, to) : context.boxes.map((unused, index) => index)).map((index) => context.boxes[index]);

// Ray directions toward a nearby wall: faces, edges and corners of a cube
const SEEK_DIRECTIONS = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => [x, y, z])))
  .filter((direction) => direction.some(Boolean))
  .map((direction) => direction.map((value) => value / Math.hypot(...direction)));

// True near a module's collider or the plinth
export function nearSurface(context, point, reach = PIPE_SURFACE_MM) {
  if (point[2] >= -EPS_MM && point[2] <= reach && Math.hypot(point[0], point[1]) <= plinthReachMm()) return true;
  return boxesAlong(context, point, point).some((box) => boxGap(point, box) <= reach);
}

// Answers per structure context, since lines are checked again and again
const wallAnswers = new WeakMap();

// True when a point is close to a real module wall or the plinth top
export function nearWall(context, point, reach = DRAWABLE_MM) {
  if (!wallAnswers.has(context)) wallAnswers.set(context, new Map());
  const answers = wallAnswers.get(context);
  const key = `${point.join(',')}@${reach}`;
  if (!answers.has(key)) answers.set(key, seekWall(context, point, reach));
  return answers.get(key);
}

function seekWall(context, point, reach) {
  if (point[2] >= -EPS_MM && point[2] <= reach && Math.hypot(point[0], point[1]) <= plinthReachMm()) return true;
  const boxes = boxesAlong(context, point, point).filter((box) => boxGap(point, box) <= reach);
  if (boxes.length === 0) return false;
  // Collider boxes are whole cells; insets, profiles and balconies need the solid
  const solid = (spot) => boxes.some((box) => segmentHitsBox(spot, spot, box, 0) && (!context.opsOf || groupAt(context.opsOf(context.byId.get(box.module)), toLocal(context.byId.get(box.module), spot))));
  if (solid(point)) return true;
  for (let gap = Math.min(SURFACE_STEP_MM, reach); gap <= reach + EPS_MM; gap += SURFACE_STEP_MM) {
    if (SEEK_DIRECTIONS.some((direction) => solid(point.map((value, axis) => value + direction[axis] * gap)))) return true;
  }
  return false;
}

// Modules (and the plinth) a point sits on or close to
export function surfaceOwners(context, point, reach = PIPE_SURFACE_MM) {
  const owners = new Set();
  if (point[2] >= -EPS_MM && point[2] <= reach && Math.hypot(point[0], point[1]) <= plinthReachMm()) owners.add('plinth');
  for (const box of boxesAlong(context, point, point)) if (boxGap(point, box) <= reach) owners.add(box.module);
  return owners;
}

// Low parts, thin slabs, small protrusions and balconies outside the main body never block a line
const passAnswers = new WeakMap();
function blockingOps(ops) {
  if (!passAnswers.has(ops)) {
    const kept = [];
    // Balcony trays and parapets are flagged by their recipe
    const solid = ops.filter((op) => !op.pass || op.cut);
    let body = null;
    for (const op of solid) {
      const bounds = shapeBounds(op.shape);
      if (!op.cut && bounds.max[2] - bounds.min[2] >= BODY_TALL_MM) body = body ? { min: body.min.map((value, axis) => Math.min(value, bounds.min[axis])), max: body.max.map((value, axis) => Math.max(value, bounds.max[axis])) } : bounds;
    }
    const inner = [];
    for (const op of solid) {
      const bounds = shapeBounds(op.shape);
      const size = [0, 1, 2].map((axis) => bounds.max[axis] - bounds.min[axis]);
      const slab = size[2] <= PASS_SLAB_MM && size[0] >= PASS_SLAB_SPAN_MM && size[1] >= PASS_SLAB_SPAN_MM;
      // Parts sticking out just past the body, and short shallow strips anywhere
      const past = body ? Math.max(...[0, 1, 2].map((axis) => Math.max(body.min[axis] - bounds.min[axis], bounds.max[axis] - body.max[axis]))) : 0;
      const strip = size[2] < PASS_PROTRUDE_MM && Math.min(size[0], size[1]) < PASS_PROTRUDE_MM && !PANE_GROUPS.has(op.group);
      const lip = !op.cut && ((past > 0 && past < PASS_PROTRUDE_MM) || strip);
      if (!lip) inner.push(op);
      if (!op.cut && (size[2] <= PASS_LOW_MM || slab)) continue;
      if (lip) continue;
      kept.push(op);
    }
    passAnswers.set(ops, { kept, body, solid: inner });
  }
  return passAnswers.get(ops);
}

// Group of the solid a line may not pass at a local point, or null
export function blockingAt(ops, local) {
  const { kept, body, solid } = blockingOps(ops);
  const group = groupAt(kept, local);
  if (group || !body) return group;
  const inBody = [0, 1, 2].every((axis) => local[axis] > body.min[axis] && local[axis] < body.max[axis]);
  return inBody ? groupAt(solid, local) : null;
}

// Longest stretch of a segment inside a real module solid, and which module
export function insideDepth(context, from, to) {
  const length = distance(from, to);
  const shapes = boxesAlong(context, from, to).filter((box) => segmentHitsBox(from, to, box, 0));
  if (shapes.length === 0 || length < EPS_MM) return { mm: 0, module: null };
  const steps = Math.max(1, Math.ceil(length / DRAW_SAMPLE_MM));
  const piece = length / steps;
  let run = 0;
  let longest = 0;
  let module = null;
  for (let step = 0; step <= steps; step++) {
    const point = lerp(from, to, step / steps);
    const hit = shapes.find((box) => segmentHitsBox(point, point, box, 0) && blockingAt(context.opsOf(context.byId.get(box.module)), toLocal(context.byId.get(box.module), point)));
    run = hit ? run + piece : 0;
    if (hit && run > longest) {
      longest = run;
      module = hit.module;
    }
  }
  return { mm: longest, module };
}

// True inside a real module solid
export function solidAt(context, point) {
  return boxesAlong(context, point, point).some((box) => segmentHitsBox(point, point, box, 0) && groupAt(context.opsOf(context.byId.get(box.module)), toLocal(context.byId.get(box.module), point)));
}

// Corner bend: a pivot near a wall edge moves just past it, hugging both faces
// The pivot and the way the line turns, or null
export function cornerPivot(context, surfacePoint, normal, reach = CORNER_SNAP_MM) {
  const axis = [0, 1, 2].reduce((best, index) => (Math.abs(normal[index]) > Math.abs(normal[best]) ? index : best), 0);
  if (Math.abs(normal[axis]) < CORNER_NORMAL_MIN) return null;
  const out = [0, 0, 0];
  out[axis] = Math.sign(normal[axis]);
  const probe = surfacePoint.map((value, index) => value - out[index] * CORNER_PROBE_MM);
  if (!solidAt(context, probe)) return null;
  const round = out.map((value) => (value === 0 ? 0 : -value));
  // Open space behind the edge, so window jambs do not count
  const clearBehind = (point) => {
    for (let gap = 0; gap <= CORNER_STUB_MM + EPS_MM; gap += CORNER_STEP_MM) {
      if (solidAt(context, point.map((value, index) => value + round[index] * gap))) return false;
    }
    return true;
  };
  const lifted = surfacePoint.map((value, index) => value + out[index] * PIVOT_OFF_MM);
  const past = (point, along, sign, gap) => point.map((value, index) => (index === along ? surfacePoint[along] + sign * (gap - CORNER_STEP_MM / 2 + PIVOT_OFF_MM) : value));
  // Nearest real edge on each face axis
  const edges = [];
  for (const along of [0, 1, 2].filter((index) => index !== axis)) {
    const found = [];
    for (const sign of [1, -1]) {
      for (let gap = CORNER_STEP_MM; gap <= reach + EPS_MM; gap += CORNER_STEP_MM) {
        if (solidAt(context, probe.map((value, index) => (index === along ? value + sign * gap : value)))) continue;
        found.push({ along, sign, gap });
        break;
      }
    }
    const edge = found.sort((first, second) => first.gap - second.gap).find((entry) => clearBehind(past(lifted, entry.along, entry.sign, entry.gap)));
    if (edge) edges.push(edge);
  }
  if (edges.length === 0) return null;
  // Both edges make a box corner when that spot is clear too
  const both = edges.reduce((point, edge) => past(point, edge.along, edge.sign, edge.gap), lifted);
  const nearest = edges.sort((first, second) => first.gap - second.gap)[0];
  const point = edges.length > 1 && clearBehind(both) ? both : past(lifted, nearest.along, nearest.sign, nearest.gap);
  return { point, round };
}

// Pipe runs: the three straight runs from a point toward a target, nearest first
export function pipeRuns(from, target) {
  return [0, 1, 2]
    .map((axis) => from.map((value, index) => (index === axis ? target[axis] : value)))
    .filter((point) => distance(point, from) > EPS_MM)
    .sort((first, second) => distance(first, target) - distance(second, target));
}

// A port's stem as a segment, wall to tip
export function stemLine(port) {
  const length = port.stemMm || 0;
  const size = Math.hypot(...port.normal) || 1;
  return { from: port.position, to: port.position.map((value, axis) => value + (port.normal[axis] / size) * length) };
}

// Gap from a point to a segment
function segmentGap(point, from, to) {
  const span = to.map((value, axis) => value - from[axis]);
  const square = span.reduce((sum, value) => sum + value * value, 0);
  const share = square < EPS_MM ? 0 : Math.max(0, Math.min(1, span.reduce((sum, value, axis) => sum + value * (point[axis] - from[axis]), 0) / square));
  return distance(point, lerp(from, to, share));
}

// Port stems a point sits close to
const stemsNear = (point, stems) => stems.filter((stem) => segmentGap(point, stem.from, stem.to) <= PORT_TIP_NEAR_MM);
const nearStem = (point, stems) => stemsNear(point, stems).length > 0;

// A pivot sits on a real wall, the plinth, or by a port stem
export const pivotOnWall = (context, point, stems = []) => nearStem(point, stems) || nearWall(context, point);

// Shape of a pipe segment, or why not
// stems: may leave the wall by their length
function pipeShape(context, from, to, stems = []) {
  const steps = Math.max(2, Math.ceil(distance(from, to) / DRAW_SAMPLE_MM));
  const samples = Array.from({ length: steps + 1 }, (unused, step) => lerp(from, to, step / steps));
  const onSurface = samples.map((point) => nearStem(point, stems) || nearSurface(context, point));
  if (onSurface.every(Boolean)) return { ok: true, kind: 'run' };
  // Into a port the run may stand off the wall by the stem's length
  const reach = stems.length > 0 ? PIPE_SURFACE_MM + Math.max(...stems.map((stem) => distance(stem.from, stem.to))) + PORT_TIP_NEAR_MM : 0;
  if (reach > 0 && samples.every((point, step) => onSurface[step] || nearSurface(context, point, reach))) return { ok: true, kind: 'run' };
  if (onSurface[Math.floor(steps / 2)]) return { ok: false, reason: 'not-straight' };
  if (!onSurface[0] || !onSurface[steps]) return { ok: false, reason: 'off-surface' };
  if (distance(from, to) > PIPE_CROSS_MAX_MM + EPS_MM) return { ok: false, reason: 'hop-too-long' };
  // Only a gap between separate masses is hopped; one module's recess is run round
  const start = surfaceOwners(context, from);
  if ([...surfaceOwners(context, to)].some((owner) => start.has(owner))) return { ok: false, reason: 'not-straight' };
  return { ok: true, kind: 'hop' };
}

// One drawn segment: whether it may be placed and how it hangs
// stems: stems of the segment's ports (stemLine)
export function checkSegment(context, type, from, to, stems = []) {
  if (distance(from, to) < EPS_MM) return { ok: false, reason: 'too-short', blocker: null };
  if (from[2] < -EPS_MM || to[2] < -EPS_MM) return { ok: false, reason: 'plinth', blocker: null };
  const rule = DRAW_RULES[type];
  const depth = insideDepth(context, from, to);
  if (depth.mm > rule.cut) return { ok: false, reason: 'blocked', blocker: depth.module };
  if (type === 'water') {
    const shape = pipeShape(context, from, to, stems);
    return shape.ok ? { ok: true, kind: shape.kind } : { ...shape, blocker: null };
  }
  // A wire lies flat along a wall, and sags across a gap
  return { ok: true, kind: nearSurface(context, lerp(from, to, 0.5), rule.cut + PIPE_SURFACE_MM) ? 'flat' : 'span' };
}

// Head a pipe segment spends: sideways per cell, up per story, down free
export function segmentHead(from, to) {
  const flat = Math.hypot(to[0] - from[0], to[1] - from[1]) / CELL_MM;
  return flat * HEAD_PER_CELL + (Math.max(0, to[2] - from[2]) / STORY_MM) * HEAD_PER_STORY_UP;
}

// Cost tint of a pipe segment: up, down or sideways
export function segmentTilt(from, to) {
  const rise = to[2] - from[2];
  if (Math.abs(rise) <= Math.max(AXIS_TOL_MM, TILT_SLOPE * Math.hypot(to[0] - from[0], to[1] - from[1]))) return 'side';
  return rise > 0 ? 'up' : 'down';
}

// Length, bends, head and rise of a drawn polyline
export function measureLine(points) {
  let length = 0;
  let head = 0;
  let up = 0;
  for (let index = 1; index < points.length; index++) {
    length += distance(points[index - 1], points[index]);
    head += segmentHead(points[index - 1], points[index]);
    up += Math.max(0, points[index][2] - points[index - 1][2]);
  }
  return { length, cells: length / CELL_MM, bends: Math.max(0, points.length - 2), head, up };
}

const CLIMB_TOL = AXIS_TOL_MM / STORY_MM; // stories below this are no climb

// Head a water line takes from its start: gravity water climbs only on a built-in lift, or into a pump that pays the rest
// start: {head, gravity, lift, pull}; head: the line's full head; up: its rise in stories
export function waterPaid(start, head, up) {
  const lift = start.lift || 0;
  // Pumped water from a pump joined to a Water main climbs the main's lift free (Run M13)
  if (!start.gravity && lift > 0 && up > CLIMB_TOL) return { ok: true, head: head - Math.min(up, lift) * HEAD_PER_STORY_UP, lift: 0, charge: 0 };
  if (!start.gravity || up <= CLIMB_TOL) return { ok: true, head, lift: start.gravity ? lift : 0, charge: 0 };
  const climb = Math.max(0, up - lift);
  const charge = climb > CLIMB_TOL ? climb * HEAD_PER_STORY_UP : 0;
  if (charge > (start.pull || 0) + EPS_MM) return { ok: false, head, lift: 0, charge: 0 };
  return { ok: true, head: head - up * HEAD_PER_STORY_UP, lift: Math.max(0, lift - up), charge };
}

// Head a pump spends pulling water up into its inlet, from the lines that feed it
function inletCharge(modules, lines, instance, pull, seen) {
  let charge = 0;
  for (const line of lines) {
    if (line.b.module !== instance.id || seen.has(line.a.module) || line.a.module === instance.id) continue;
    const above = headAt(modules, lines, line.a, new Set([...seen, instance.id]));
    const spent = lineSpend(line);
    const paid = waterPaid({ ...above, pull }, spent.head, spent.up);
    if (paid.ok) charge = Math.max(charge, paid.charge);
  }
  return charge;
}

// Pump head a port's line may pull against: a pump's inlet, else 0
export function pullAt(modules, port) {
  const instance = port && port.type === 'water-in' ? modules.find((entry) => entry.id === port.module) : null;
  const pump = instance && hasPump(instance) ? PUMP_KINDS[instance.family] : null;
  return pump ? pumpHead(instance, pump) : 0;
}

// The main's lift a joined pump adds to its own head, else 0 (Run M13)
const joinedLiftOf = (modules, instance) => (Array.isArray(instance.mj) ? (mainJoins(modules).find((join) => join.pump === instance.id) || { lift: 0 }).lift : 0);

// Lift field, only when there is one
const liftOf = (lift) => (lift > 0 ? { lift } : {});

// Head and rise in stories of a water line {points, head?, up?}
function lineSpend(line) {
  if (line.head !== undefined) return { head: line.head, up: line.up || 0 };
  const measured = measureLine(line.points);
  return { head: measured.head, up: measured.up / STORY_MM };
}

// Totals against limits: start is head available (water) or cells already used upstream (power, line)
export function lineTotals(type, points, start = {}) {
  const totals = measureLine(points);
  const rule = DRAW_RULES[type];
  if (!start.nolimit && totals.bends > rule.bends + (start.bends || 0)) return { ok: false, reason: 'too-many-bends', totals };
  if (type === 'water') {
    if (totals.cells > rule.length + EPS_MM) return { ok: false, reason: 'too-long', totals };
    const paid = waterPaid(start, totals.head, totals.up / STORY_MM);
    if (!paid.ok) return { ok: false, reason: 'gravity-climb', totals };
    if (paid.head > (start.head === undefined ? Infinity : start.head) + EPS_MM) return { ok: false, reason: 'out-of-head', totals };
    return { ok: true, totals };
  }
  if (totals.cells + (start.used || 0) > (type === 'power' && start.budget !== undefined ? start.budget : rule.budget) + EPS_MM) return { ok: false, reason: 'over-budget', totals };
  return { ok: true, totals };
}

// A whole drawn line: pivots, segments, budgets
// stems: [first, last] port stems (stemLine), or none
export function checkLine(context, type, points, start = {}, stems = []) {
  const kinds = [];
  const floating = points.slice(1, -1).findIndex((point) => !pivotOnWall(context, point, stems));
  if (floating >= 0) return { ok: false, reason: 'off-surface', blocker: null, at: floating, kinds };
  for (let index = 1; index < points.length; index++) {
    // Into a port: from or to the port itself, or a pivot by its stem
    const ends = [index === 1 ? stems[0] : null, index === points.length - 1 ? stems[1] : null, ...stemsNear(points[index - 1], stems), ...stemsNear(points[index], stems)].filter(Boolean);
    const segment = checkSegment(context, type, points[index - 1], points[index], ends);
    if (!segment.ok) return { ...segment, at: index - 1, kinds };
    kinds.push(segment.kind);
  }
  const result = lineTotals(type, points, start);
  return { ...result, blocker: null, at: result.ok ? null : points.length - 2, kinds };
}

// Readout numbers: used and limit for length or head, and bends
export function readout(type, points, start = {}) {
  const totals = measureLine(points);
  const rule = DRAW_RULES[type];
  const bendLimit = start.nolimit ? null : rule.bends + (start.bends || 0);
  if (type === 'water') return { kind: 'head', used: round(waterPaid(start, totals.head, totals.up / STORY_MM).head), limit: start.head === undefined ? null : round(start.head), bends: totals.bends, bendLimit };
  return { kind: 'length', used: round(totals.cells + (start.used || 0)), limit: type === 'power' && start.budget !== undefined ? start.budget : rule.budget, bends: totals.bends, bendLimit };
}

const sameEnd = (first, second) => first.module === second.module && first.index === second.index;

// Head of water leaving a module
// lines: water lines {a, b, points, head?}; seen guards loops
export function headAt(modules, lines, port, seen = new Set()) {
  const instance = modules.find((entry) => entry.id === port.module);
  if (!instance || port.roof) return { head: GRAVITY_HEAD, gravity: true };
  const pump = hasPump(instance) ? PUMP_KINDS[instance.family] : null;
  // A pump's head, less what it spends pulling water up its inlet
  if (pump) return { head: pumpHead(instance, pump) - inletCharge(modules, lines, instance, pumpHead(instance, pump), seen), gravity: false, ...liftOf(joinedLiftOf(modules, instance)) };
  if (instance.hub) return { head: ARCOLOGY_CORE_SUPPLY.head + fxOf(instance).head, gravity: false };
  if (SOURCE_FAMILIES[instance.family] || (arcOf(instance) && isBasicTank(instance))) return { head: gravityHead(instance), gravity: !fxOf(instance).lift, ...liftOf(builtInLift(instance)) };
  let best = null;
  const next = new Set([...seen, instance.id]);
  const inner = passInner(instance);
  for (const line of lines) {
    if (line.b.module !== instance.id || seen.has(line.a.module) || line.a.module === instance.id) continue;
    const above = headAt(modules, lines, line.a, next);
    const spent = lineSpend(line);
    const paid = waterPaid(above, spent.head, spent.up);
    const climbs = !paid.ok || (above.gravity && inner.up > AXIS_TOL_MM);
    const left = { head: climbs ? -1 : above.head - paid.head - inner.head, gravity: above.gravity, ...liftOf(paid.lift) };
    if (!best || left.head > best.head) best = left;
  }
  return best || { head: GRAVITY_HEAD, gravity: true };
}

// Water pass-through: head spent from its inlet to its outlet, no bends
export function passInner(instance) {
  if (!instance || instance.pt !== PT_WATER) return { head: 0, up: 0 };
  const ports = instanceMounts(instance).filter((port) => port.pass);
  const inlet = ports.find((port) => port.type === 'water-in');
  const outlet = ports.find((port) => port.type === 'water-out');
  if (!inlet || !outlet) return { head: 0, up: 0 };
  return { head: segmentHead(inlet.position, outlet.position), up: Math.max(0, outlet.position[2] - inlet.position[2]) };
}

// True for a module that starts a fresh wire budget
export function freshPower(instance, role) {
  if (!instance) return false;
  if (instance.jb || instance.pt === PT_POWER || POWER_RELAYS[instance.family]) return true;
  return !!role && (role.kind === 'source' || role.kind === 'relay');
}

// Wire cells already spent between a module and the nearest source or relay over drawn wires
// lines: drawn power lines {a, b, points}; roleOf(instance) gives its power role
export const wireUsedAt = (modules, lines, moduleId, roleOf) => wireStartAt(modules, lines, moduleId, roleOf).used;

// Wire spent upstream and the budget of the source or relay it counts from
export function wireStartAt(modules, lines, moduleId, roleOf) {
  const byId = new Map(modules.map((instance) => [instance.id, instance]));
  if (freshPower(byId.get(moduleId), roleOf(byId.get(moduleId)))) return { used: 0, budget: wireBudget(byId.get(moduleId)) };
  const best = new Map([[moduleId, 0]]);
  const queue = [moduleId];
  let found = Infinity;
  let budget = wireBudget(null);
  while (queue.length > 0) {
    queue.sort((first, second) => best.get(first) - best.get(second));
    const id = queue.shift();
    const spent = best.get(id);
    if (spent >= found) break;
    for (const line of lines) {
      const other = line.a.module === id ? line.b.module : line.b.module === id ? line.a.module : null;
      if (other === null || other === id) continue;
      const total = spent + measureLine(line.points).cells;
      if (best.has(other) && best.get(other) <= total) continue;
      best.set(other, total);
      if (freshPower(byId.get(other), roleOf(byId.get(other)))) {
        if (total < found) budget = wireBudget(byId.get(other));
        found = Math.min(found, total);
      } else queue.push(other);
    }
  }
  return { used: found === Infinity ? 0 : found, budget: found === Infinity ? wireBudget(byId.get(moduleId)) : budget };
}

// Full point list of a drawn connection from its two ports and pivots
export function linePoints(first, second, pivots = []) {
  return [first.position, ...pivots.map((point) => [...point]), second.position];
}

export { sameEnd };
