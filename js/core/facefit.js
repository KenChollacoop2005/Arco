import { groupAt, inShape } from './kit.js';
import { GROUPS } from './palette.js';
import { clearOfPorts } from './amenityforms.js';

const PROBE_IN_MM = 0.15; // wall probe depth behind the face, half a detail's sink
const PROBE_STEP_MM = 0.1; // wall probe step along the face
const FLAT_SNAP_MM = 0.15; // a face end this close counts as square
const TOUCH_MM = 0.05; // parts this close belong to one detail
const CLASH_MM = 0.05; // overlap past this is a clash
const KEEP_GAP_MM = 0.3; // gap kept between details after a move
const SHIFT_STEP_MM = 0.5; // detail move search step along the face
const LIFT_MAX_MM = 4; // a detail that cannot slide may move this far up or down
const SETTLE_PASSES = 3; // settle again while a pass still changes something
const RECESS_MAX_MM = 9; // cuts up to this deep are face recesses
const PROUD_MIN_MM = 0.01; // an outside part stands out at least this far
const BODY_IN_MM = 2.5; // a wall-mounted part reaches no deeper than this
const OPEN_CELL_MM = 1; // recess probe spacing, to find what stays open
const OPEN_PROBES_MAX = 24; // most probes per axis over one recess
const OPEN_IN_MM = 0.3; // recess probe depth behind the face
const FRAME_MM = 1.5; // a ring this close round a recess frames it

const PHASES = new WeakMap(); // build layer each op came from
const SPANS = new WeakMap(); // flat face span per wall run

// Tags every untagged op with the build layer it came from
export function markPhase(kit, name) {
  for (const op of kit.ops) if (!PHASES.has(op)) PHASES.set(op, name);
}

export const phaseOf = (op) => PHASES.get(op) || 'body';

const BOUNDS = new WeakMap(); // world bounds per shape

// World bounds of a box, cylinder or prism
export function boundsOf(shape) {
  if (!BOUNDS.has(shape)) BOUNDS.set(shape, shapeBounds(shape));
  return BOUNDS.get(shape);
}

// Ops whose bounds reach a box, in build order
const opsNear = (ops, bounds) => ops.filter((op) => {
  const other = boundsOf(op.shape);
  return [0, 1, 2].every((axis) => other.min[axis] <= bounds.max[axis] && bounds.min[axis] <= other.max[axis]);
});

function shapeBounds(shape) {
  if (shape.kind === 'box') return { min: shape.min, max: shape.max };
  if (shape.kind === 'cyl') {
    const reach = Math.max(shape.radiusLow, shape.radiusHigh);
    return { min: [shape.center[0] - reach, shape.center[1] - reach, shape.from], max: [shape.center[0] + reach, shape.center[1] + reach, shape.to] };
  }
  const [axisA, axisB, axisC] = shape.axes;
  const points = shape.poly.flatMap(([a, b]) => [shape.from, shape.to].map((t) => [0, 1, 2].map((axis) => shape.origin[axis] + axisA[axis] * a + axisB[axis] * b + axisC[axis] * t)));
  return { min: [0, 1, 2].map((axis) => Math.min(...points.map((point) => point[axis]))), max: [0, 1, 2].map((axis) => Math.max(...points.map((point) => point[axis]))) };
}

// Bounds in face terms: along, up, into the wall
// Wall runs are square to the axes, so each face coordinate reads one world axis
function faceBox(run, bounds) {
  const across = run.normal[0] !== 0 ? 0 : 1;
  const along = 1 - across;
  const into = [(bounds.min[across] - run.origin[across]) * -run.normal[across], (bounds.max[across] - run.origin[across]) * -run.normal[across]];
  const reach = [(bounds.min[along] - run.origin[along]) * run.tangent[along], (bounds.max[along] - run.origin[along]) * run.tangent[along]];
  return { u: [Math.min(...reach), Math.max(...reach)], v: [bounds.min[2], bounds.max[2]], w: [Math.min(...into), Math.max(...into)] };
}

const overlap = (first, second) => Math.min(first[1], second[1]) - Math.max(first[0], second[0]);

// Where a face's wall stands flat: shaped corners (round, bevelled) make it shorter than the run
// Read once per run: corners are shaped by the forms, before any dressing
export function flatSpan(kit, run) {
  if (SPANS.has(run)) return SPANS.get(run);
  // Full-height cuts shape corners; window and detail recesses do not, and parts standing out are details
  const body = kit.ops.filter((op) => {
    const box = faceBox(run, boundsOf(op.shape));
    return op.cut ? box.v[0] <= 0 && box.v[1] >= kit.H : !(box.w[0] <= -PROUD_MIN_MM && box.w[1] <= BODY_IN_MM);
  });
  // Only ops near each half of the face are probed
  const ends = [];
  const nearEnd = (along) => (along < run.length / 2 ? ends[0] : ends[1]);
  for (const [index, quarter] of [run.length / 4, (run.length * 3) / 4].entries()) {
    const [first, second] = [run.point(index === 0 ? -1 : quarter, -1, -1), run.point(index === 0 ? quarter : run.length + 1, kit.H + 1, PROBE_IN_MM * 2)];
    ends[index] = opsNear(body, { min: [0, 1, 2].map((axis) => Math.min(first[axis], second[axis])), max: [0, 1, 2].map((axis) => Math.max(first[axis], second[axis])) });
  }
  const solid = (along, up) => groupAt(nearEnd(along), run.point(along, up, PROBE_IN_MM)) !== null;
  let from = 0;
  let to = run.length;
  for (const up of [1, kit.H / 2, kit.H - 1]) {
    let first = PROBE_STEP_MM / 2;
    while (first < run.length && !solid(first, up)) first += PROBE_STEP_MM;
    let last = run.length - PROBE_STEP_MM / 2;
    while (last > first && !solid(last, up)) last -= PROBE_STEP_MM;
    if (first >= run.length) continue;
    from = Math.max(from, first <= FLAT_SNAP_MM ? 0 : first);
    to = Math.min(to, run.length - last <= FLAT_SNAP_MM ? run.length : last);
  }
  const span = [from, to];
  SPANS.set(run, span);
  return span;
}

// The part of a recess still open in the finished body; later fills close the rest
function openPart(kit, run, op, box) {
  const depth = Math.min(OPEN_IN_MM, box.w[1] / 2);
  const empty = [];
  const near = opsNear(kit.ops, boundsOf(op.shape));
  const count = (size) => Math.min(OPEN_PROBES_MAX, Math.max(2, Math.ceil(size / OPEN_CELL_MM)));
  const [countU, countV] = [count(box.u[1] - box.u[0]), count(box.v[1] - box.v[0])];
  for (let along = 0; along < countU; along++) {
    for (let up = 0; up < countV; up++) {
      const u = box.u[0] + ((along + 0.5) / countU) * (box.u[1] - box.u[0]);
      const v = box.v[0] + ((up + 0.5) / countV) * (box.v[1] - box.v[0]);
      const point = run.point(u, v, depth);
      if (!inShape(op.shape, point)) continue;
      const group = groupAt(near, point);
      if (group === null || group === 'glass') empty.push([u, v]);
    }
  }
  if (empty.length === 0) return null;
  const stepU = (box.u[1] - box.u[0]) / countU / 2;
  const stepV = (box.v[1] - box.v[0]) / countV / 2;
  // The open probe cells, so a recess closed in the middle does not read as open there
  const cells = empty.map(([u, v]) => ({ u: [u - stepU, u + stepU], v: [v - stepV, v + stepV] }));
  return { ...box, u: [Math.min(...empty.map(([u]) => u)) - stepU, Math.max(...empty.map(([u]) => u)) + stepU], v: [Math.min(...empty.map(([, v]) => v)) - stepV, Math.max(...empty.map(([, v]) => v)) + stepV], cells, half: [stepU, stepV] };
}

// One face part: an inset cut opening the face, or a wall-mounted part standing out of it
function facePart(kit, run, op) {
  const box = faceBox(run, boundsOf(op.shape));
  if (overlap(box.u, [0, run.length]) <= CLASH_MM) return null;
  if (op.cut) {
    if (box.w[0] > TOUCH_MM || box.w[1] > RECESS_MAX_MM || box.w[1] <= 0) return null;
    // Full-height cuts shape the body, not a detail
    if (box.v[0] <= 0 && box.v[1] >= kit.H) return null;
    const open = openPart(kit, run, op, box);
    return open ? { op, box: open, inset: true } : null;
  }
  if (box.w[0] > -PROUD_MIN_MM || box.w[1] < -TOUCH_MM || box.w[1] > BODY_IN_MM) return null;
  return { op, box, inset: false };
}

const touching = (first, second) => ['u', 'v', 'w'].every((axis) => overlap(first.box[axis], second.box[axis]) >= -TOUCH_MM);
// One part closely round the other, like a ring round a porthole
const within = (inner, outer) => ['u', 'v'].every((axis) => inner.box[axis][0] >= outer.box[axis][0] - CLASH_MM && inner.box[axis][1] <= outer.box[axis][1] + CLASH_MM && inner.box[axis][0] - outer.box[axis][0] <= FRAME_MM && outer.box[axis][1] - inner.box[axis][1] <= FRAME_MM);
const framing = (first, second) => first.inset !== second.inset && touching(first, second) && (within(first, second) || within(second, first));
const printedOp = (op) => {
  const look = GROUPS[op.group] || GROUPS[String(op.group).replace(/\d+$/, '')];
  return !!(look && look[2]);
};

// Details on a face: parts of one build layer that touch form one detail
export function faceDetails(kit, run) {
  const parts = kit.ops.map((op) => facePart(kit, run, op)).filter(Boolean);
  const owner = parts.map((_, index) => index);
  const root = (index) => (owner[index] === index ? index : (owner[index] = root(owner[index])));
  for (let first = 0; first < parts.length; first++) {
    for (let second = first + 1; second < parts.length; second++) {
      const same = phaseOf(parts[first].op) === phaseOf(parts[second].op) && touching(parts[first], parts[second]);
      if (same || framing(parts[first], parts[second])) owner[root(second)] = root(first);
    }
  }
  const details = new Map();
  for (const [index, part] of parts.entries()) {
    const key = root(index);
    // A detail's layer is its first part's
    if (!details.has(key)) details.set(key, { run, phase: phaseOf(part.op), parts: [] });
    details.get(key).parts.push(part);
  }
  return [...details.values()].map((detail) => ({
    ...detail,
    u: [Math.min(...detail.parts.map((part) => part.box.u[0])), Math.max(...detail.parts.map((part) => part.box.u[1]))],
    v: [Math.min(...detail.parts.map((part) => part.box.v[0])), Math.max(...detail.parts.map((part) => part.box.v[1]))],
    printed: detail.parts.some((part) => printedOp(part.op)),
    sign: detail.parts.some((part) => /^signSocial\d*$/.test(String(part.op.group))),
  }));
}

// Patches of face a part covers: a recess its open cells, anything else its outline
const patchesOf = (part) => part.box.cells || [part.box];
const patchesClash = (one, other, gap) => overlap(one.u, other.u) > CLASH_MM - gap && overlap(one.v, other.v) > CLASH_MM - gap;
const partClash = (one, other, gap) => patchesClash(one.box, other.box, gap) && patchesOf(one).some((patch) => patchesOf(other).some((each) => patchesClash(patch, each, gap)));

// True when two details cover the same patch of face; their outlines first, then part by part
const partsClash = (first, second, gap = 0) => (!first.u || !second.u || (overlap(first.u, second.u) > CLASH_MM - gap && overlap(first.v, second.v) > CLASH_MM - gap)) && first.parts.some((one) => second.parts.some((other) => partClash(one, other, gap)));

// Parts of a detail standing out past the flat wall
const offWall = (detail, [from, to], shift = 0) => detail.parts.some((part) => !part.inset && (part.box.u[0] + shift < from - CLASH_MM || part.box.u[1] + shift > to + CLASH_MM));

// Every clash on every face: details overlapping, or standing off the flat wall
export function faceClashes(kit) {
  const clashes = [];
  for (const run of kit.walls) {
    const span = flatSpan(kit, run);
    const details = faceDetails(kit, run);
    for (const detail of details) if (offWall(detail, span)) clashes.push({ side: run.side, kind: 'off', groups: detail.parts.map((part) => part.op.group), phase: detail.phase, u: detail.u, span });
    for (let first = 0; first < details.length; first++) {
      for (let second = first + 1; second < details.length; second++) {
        if (partsClash(details[first], details[second])) clashes.push({ side: run.side, kind: 'overlap', groups: [details[first].parts[0].op.group, details[second].parts[0].op.group], phases: [details[first].phase, details[second].phase], printed: [details[first].printed, details[second].printed], u: [details[first].u, details[second].u], v: [details[first].v, details[second].v] });
      }
    }
  }
  return clashes;
}

// Moves a shape along a face and up
function shifted(shape, [dx, dy, dz]) {
  if (shape.kind === 'box') return { ...shape, min: [shape.min[0] + dx, shape.min[1] + dy, shape.min[2] + dz], max: [shape.max[0] + dx, shape.max[1] + dy, shape.max[2] + dz] };
  if (shape.kind === 'cyl') return { ...shape, center: [shape.center[0] + dx, shape.center[1] + dy], from: shape.from + dz, to: shape.to + dz };
  return { ...shape, origin: [shape.origin[0] + dx, shape.origin[1] + dy, shape.origin[2] + dz] };
}

const plus = (range, by) => [range[0] + by, range[1] + by];
const movedBox = (box, [along, up]) => ({ ...box, u: plus(box.u, along), v: plus(box.v, up), ...(box.cells ? { cells: box.cells.map((cell) => ({ u: plus(cell.u, along), v: plus(cell.v, up) })) } : {}) });
const movedParts = (detail, shift) => ({ ...detail, u: plus(detail.u, shift[0]), v: plus(detail.v, shift[1]), parts: detail.parts.map((part) => ({ ...part, box: movedBox(part.box, shift) })) });

// Moves to try, nearest first: along the face, then up or down a little
function shiftsFor(run) {
  const shifts = [];
  for (let step = SHIFT_STEP_MM; step <= run.length / 2; step += SHIFT_STEP_MM) shifts.push([-step, 0], [step, 0]);
  for (let step = SHIFT_STEP_MM; step <= LIFT_MAX_MM; step += SHIFT_STEP_MM) shifts.push([0, -step], [0, step]);
  return shifts;
}

// Plain build: printed recesses behind the entrance get a drawn wall patch, so the door stands on wall; the print keeps them
function patchBehind(kit, run, entrance, fixed, patches) {
  for (const other of fixed) {
    for (const part of other.parts) {
      if (!part.inset) continue;
      const [marginU, marginV] = (part.box.half || [0, 0]).map((half) => half + KEEP_GAP_MM);
      for (const each of entrance.parts.filter((one) => partClash(one, part, KEEP_GAP_MM))) {
        const u = [Math.max(part.box.u[0], each.box.u[0] - marginU), Math.min(part.box.u[1], each.box.u[1] + marginU)];
        const v = [Math.max(part.box.v[0], each.box.v[0] - marginV), Math.min(part.box.v[1], each.box.v[1] + marginV)];
        if (u[1] <= u[0] || v[1] <= v[0]) continue;
        // Deep enough to sit in the wall, not on its face; one patch per spot
        const shape = run.box(u[0], u[1], v[0], v[1], 0, Math.max(part.box.w[1], BODY_IN_MM) + TOUCH_MM);
        const key = JSON.stringify(shape);
        if (!patches.some((other) => other.key === key)) patches.push({ key, op: { group: 'concreteStub', cut: false, shape } });
      }
    }
  }
}

// Settle order: the entrance, the kind's own forms and recesses, facade windows, the life layer, then signs
const PHASE_ORDER = ['entrance', 'body', 'forms', 'detail', 'facade', 'life', 'sign', 'moved'];
const rank = (detail) => {
  const at = PHASE_ORDER.indexOf(detail.phase);
  return at < 0 ? PHASE_ORDER.length : at;
};
const SPREAD_PHASES = ['facade']; // window rows lose only the windows in the way
const FIXED_PHASES = ['body', 'forms']; // printed layers of a plain build that never move

// Moves or drops face details so none overlap and none stand off the wall; prints keep their body
// Returns how many details moved, the ops dropped, and the sides a sign was dropped from
export function settleFaces(kit) {
  const total = { moved: 0, dropped: 0, signSides: [] };
  // A change on one face can open or close a recess another face reads
  for (let pass = 0; pass < SETTLE_PASSES; pass++) {
    const settled = settleOnce(kit);
    total.moved += settled.moved;
    total.dropped += settled.dropped;
    total.signSides.push(...settled.signSides.filter((side) => !total.signSides.includes(side)));
    if (settled.moved === 0 && settled.dropped === 0) break;
  }
  return total;
}

// Printed details only, dressed or not, so dressing never changes the print (Run M5)
export function settlePrinted(kit) {
  if (kit.display) return;
  markPhase(kit, 'forms');
  for (let pass = 0; pass < SETTLE_PASSES; pass++) {
    const settled = settleOnce(kit, true);
    if (settled.moved === 0 && settled.dropped === 0) break;
  }
}

function settleOnce(kit, printedOnly = false) {
  const dropped = new Set();
  const signSides = new Set();
  const patches = [];
  let moved = 0;
  for (const run of kit.walls) {
    const span = flatSpan(kit, run);
    const details = faceDetails(kit, run);
    // A plain build's printed body and forms never move; its printed windows and recesses settle first, so drawn parts never change a print (Run M5)
    const printedFirst = (detail) => (detail.printed && !kit.display ? 0 : 1);
    const fixed = details.filter((detail) => detail.printed && !kit.display && FIXED_PHASES.includes(detail.phase));
    const order = details.filter((detail) => !fixed.includes(detail) && (!printedOnly || (detail.printed && !kit.display))).sort((first, second) => printedFirst(first) - printedFirst(second) || rank(first) - rank(second));
    const kept = [...fixed];
    const clashesKept = (detail, gap) => kept.some((other) => partsClash(detail, other, gap));
    for (const detail of order) {
      const fits = ([along, up]) => {
        if (offWall(detail, span, along)) return false;
        // A printed opening may start below the floor where it stands; it only counts when moved
        const inPlace = along === 0 && up === 0 && detail.printed && !kit.display;
        if (!inPlace && (detail.v[0] + up < 0 || detail.v[1] + up > kit.H)) return false;
        if (clashesKept(movedParts(detail, [along, up]), KEEP_GAP_MM)) return false;
        return (along === 0 && up === 0) || clearOfPorts(kit, run, detail.u[0] + along, detail.u[1] + along, detail.v[0] + up, detail.v[1] + up);
      };
      if (fits([0, 0])) {
        kept.push(detail);
        continue;
      }
      if (SPREAD_PHASES.includes(detail.phase)) {
        const left = detail.parts.filter((part) => {
          const alone = { parts: [part] };
          const off = !part.inset && offWall(alone, span);
          if (off || clashesKept(alone, KEEP_GAP_MM)) {
            dropped.add(part.op);
            return false;
          }
          return true;
        });
        if (left.length > 0) kept.push({ ...detail, parts: left, u: null });
        continue;
      }
      const shift = shiftsFor(run).find(fits) || null;
      // An entrance over a plain build's printed windows stays, on a drawn wall patch
      // Its own parts over printed parts standing out of the wall go
      if (shift === null && detail.phase === 'entrance' && !kit.display && !offWall(detail, span)) {
        const printedKept = kept.filter((other) => other.printed);
        const standing = printedKept.flatMap((other) => other.parts.filter((part) => !part.inset));
        const left = detail.parts.filter((part) => {
          if (!standing.some((other) => partClash(part, other, KEEP_GAP_MM))) return true;
          dropped.add(part.op);
          return false;
        });
        const rest = { ...detail, parts: left, u: null };
        patchBehind(kit, run, rest, printedKept, patches);
        if (left.length > 0) kept.push(rest);
        continue;
      }
      if (shift === null) {
        for (const part of detail.parts) dropped.add(part.op);
        if (detail.sign) signSides.add(run.side);
        continue;
      }
      const offset = [run.tangent[0] * shift[0], run.tangent[1] * shift[0], shift[1]];
      for (const part of detail.parts) part.op.shape = shifted(part.op.shape, offset);
      moved += 1;
      kept.push(movedParts(detail, shift));
    }
  }
  // Patches go just before the entrance, as wall it stands on
  if (patches.length > 0 && kit.entrance) {
    kit.ops.splice(kit.entrance.from, 0, ...patches.map((patch) => patch.op));
    kit.entrance.from += patches.length;
  }
  if (dropped.size > 0) {
    // The entrance keeps pointing at its first part
    if (kit.entrance) kit.entrance.from -= kit.ops.slice(0, kit.entrance.from).filter((op) => dropped.has(op)).length;
    kit.ops.splice(0, kit.ops.length, ...kit.ops.filter((op) => !dropped.has(op)));
  }
  return { moved, dropped: dropped.size, signSides: [...signSides] };
}
