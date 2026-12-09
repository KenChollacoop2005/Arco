import { CELL_MM, PLOT_FITTING, PLOT_FITTING_HALF, PLOT_LOOK, PLOT_BED, PLOT_TYPES, PLOT_TONES, PLOT_SOIL_GAP_MM, PLOT_MOUND_GAP_MM } from '../config.js';
import { box, prismZ } from './kit.js';
import { plotLook, plotPortSpots } from './plots.js';
import { makeRng, mixSeed } from './rng.js';

// Basic plot bodies: one bed shape across a joined group, drawn cell by cell; the Scrappy hydroponic is a seeded vessel
const PAVE_MM = 2.5; // paving under planters and tanks
const EDGE_MM = CELL_MM / 2; // cell edge from its centre
const ROOM_MM = 0.15; // a rough frame stays this far inside the cell
const FIT_KEEP_MM = 0.3; // frame boards stay straight this far round a fitting
const SOIL_UNDER_MM = 0.1; // soil edge sits this far inside the frame's outer face
const POST_RISE_MM = 0.5; // corner posts stand this far over the rim
const POST_GROW_MM = 0.2; // corner posts are this much wider than the wall
const KNOT_MM = 6; // spacing of the bulge and tuck knots along a side
const TOP_JITTER_MM = [-0.25, 0.15]; // board tops vary this much
const JOINT_MM = [0.25, 0.35]; // a joint gap and an overlap
const JOINT_MIN_MM = 1.5; // shorter boards keep a plain joint
const SLIVER_MM = 0.4; // shorter board ends join their neighbour
const BOARD_OVERLAP_MM = 0.06; // boards run this far into the next one
const ODD_TONE = 0.15; // chance a board is another wood tone
const STONE_MM = [1.5, 2.2, 0.8]; // edging stone length range and height share of the rim
const STONE_FILL = 0.9; // a stone fills this share of its stretch, so rows stay in the cell
const STONE_TONES = ['concrete', 'dark']; // edging stone colours
const MOUND_SHARE = 0.4; // a slot's soil mound radius, share of the pitch
const DOME_TIERS = [1, 0.72, 0.42]; // soil heap rings, radius share from the bottom up
const DOME_POINTS = 9; // points round a soil heap ring
const LUMP_MM = [0.6, 1.2, 0.15]; // soil lump radius range and rise
const SPILL_MM = [1.4, 2.1, 0.25, 0.6, 1.6]; // spill reach along range, rise over the rim, low spill height, widest across
const TUFT_MM = [1.2, 2.3, 0.22]; // tuft blade height range and half width
const TUFT_BLADES = [3, 5]; // blades in a tuft
const TUFT_ROOT_MM = 0.2; // tufts grow from the frame this far inside its face
const CORNER_THIN = 0.94; // corner boards are a little thinner than the runs
const CORNER_REACH = [0.37, 0.2]; // cut and rounded corner boards run on past their ends, share of the wall
const PLANK_MM = [3.2, 5.2, 0.9, 0.35]; // loose plank length range, width, thickness
const LEG_MM = [0.5, 0.8]; // tank leg half width and inset from the tank face
const TANK_MM = [0.8, 0.5]; // tank water depth and floor thickness
const SALT = { side: 0x51de, corner: 0xc0e7, cell: 0x0ce1, group: 0x6e0b }; // keeps bed rolls apart
const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // local sides east, north, west, south
const SCRAPPY_KINDS = ['crate', 'pool', 'tub', 'barrel']; // what a Scrappy hydroponic was made from
const TARPS = ['tinBlue', 'paintTeal', 'paintRose']; // tarp lining colours
const TUBS = ['paintRose', 'concrete', 'tinGrey', 'paintTeal']; // old bathtub enamels
const BARRELS = ['rust', 'tinBlue', 'paintOchre']; // cut-down barrel paints
const BRICK_MM = [2.2, 1.1, 0.8]; // brick length, width, height
const ROPE_MM = 0.3; // rope half thickness
const LINER_MM = 0.3; // tarp lining thickness
const RIM_POINTS = 18; // points round a round vessel

// Board along one side, turned about its own middle
function board(centerX, centerY, along, thick, turnDeg, axisX, low, high) {
  const angle = (turnDeg * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const halfA = along / 2;
  const halfT = thick / 2;
  const corners = [[-halfA, -halfT], [halfA, -halfT], [halfA, halfT], [-halfA, halfT]].map(([a, t]) => {
    const [localX, localY] = axisX ? [a, t] : [-t, a];
    return [centerX + localX * cos - localY * sin, centerY + localX * sin + localY * cos];
  });
  return prismZ(corners, low, high);
}

// Board between two points, thick wide, standing low to high
function strip(fromX, fromY, toX, toY, thick, low, high) {
  const length = Math.hypot(toX - fromX, toY - fromY) || 1;
  const [normalX, normalY] = [(-(toY - fromY) / length) * (thick / 2), ((toX - fromX) / length) * (thick / 2)];
  return prismZ([[fromX - normalX, fromY - normalY], [toX - normalX, toY - normalY], [toX + normalX, toY + normalY], [fromX + normalX, fromY + normalY]], low, high);
}

// Loose ring of points round a centre, for stones and spilled dirt
function blob(centerX, centerY, radiusA, radiusB, axis, rng, points = 6) {
  const ring = [];
  for (let step = 0; step < points; step++) {
    const angle = (step / points) * Math.PI * 2;
    const wobble = 0.75 + rng.next() * 0.35;
    const [a, b] = [Math.cos(angle) * radiusA * wobble, Math.sin(angle) * radiusB * wobble];
    ring.push([centerX + a * axis[0] - b * axis[1], centerY + a * axis[1] + b * axis[0]]);
  }
  return ring;
}

// Round or squashed outline round a centre
function round(centerX, centerY, radiusX, radiusY, points = RIM_POINTS) {
  return Array.from({ length: points }, (unused, step) => {
    const angle = (step / points) * Math.PI * 2;
    return [centerX + Math.cos(angle) * radiusX, centerY + Math.sin(angle) * radiusY];
  });
}

// Rounded rectangle outline, corner radius bend
function rounded(centerX, centerY, halfX, halfY, bend) {
  const ring = [];
  for (const [signX, signY, start] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) {
    for (let step = 0; step <= 4; step++) {
      const angle = ((start + step / 4) * Math.PI) / 2;
      ring.push([centerX + signX * (halfX - bend) + Math.cos(angle) * bend, centerY + signY * (halfY - bend) + Math.sin(angle) * bend]);
    }
  }
  return ring;
}

// A brick lying at a spot, turned
function brick(kit, x, y, low, turnDeg) {
  kit.add('rust', board(x, y, BRICK_MM[0], BRICK_MM[1], turnDeg, true, low, low + BRICK_MM[2]));
}

// A rope round a square vessel at one height
function ropeRound(kit, centerX, centerY, half, z) {
  for (const [signX, signY] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const [x, y] = [centerX + signX * (half + ROPE_MM), centerY + signY * (half + ROPE_MM)];
    const [spanX, spanY] = signX !== 0 ? [ROPE_MM, half + ROPE_MM * 2] : [half + ROPE_MM * 2, ROPE_MM];
    kit.add('paintOchre', box(x - spanX, y - spanY, z - ROPE_MM, x + spanX, y + spanY, z + ROPE_MM));
  }
}

// Scrappy hydroponic: a seeded vessel (tarp-lined crate, paddling pool, old bathtub, cut-down barrel) on bricks, water showing
function scrappyBed(kit, look, centerX, centerY, rng) {
  const { half, wall, top, soil } = look;
  const kind = SCRAPPY_KINDS[rng.int(0, SCRAPPY_KINDS.length - 1)];
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const tilt = () => (rng.next() * 2 - 1) * 12;
  if (kind === 'crate') {
    const floor = PAVE_MM + BRICK_MM[2];
    for (const [signX, signY] of corners) brick(kit, centerX + signX * (half - BRICK_MM[0] / 2), centerY + signY * (half - BRICK_MM[1]), PAVE_MM, tilt());
    kit.add(look.tone, box(centerX - half, centerY - half, floor, centerX + half, centerY + half, top));
    kit.cut(box(centerX - half + wall, centerY - half + wall, floor + wall, centerX + half - wall, centerY + half - wall, top + 1), look.tone);
    const tarp = TARPS[rng.int(0, TARPS.length - 1)];
    const lining = half - wall;
    for (const [signX, signY] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [x, y] = [centerX + signX * (lining - LINER_MM / 2), centerY + signY * (lining - LINER_MM / 2)];
      const [spanX, spanY] = signX !== 0 ? [LINER_MM / 2, lining] : [lining, LINER_MM / 2];
      kit.add(tarp, box(x - spanX, y - spanY, floor + wall, x + spanX, y + spanY, top + 0.2));
    }
    // The tarp folds over two rims, held down by bricks
    for (const side of [rng.int(0, 1), 2 + rng.int(0, 1)]) {
      const [signX, signY] = [[1, 0], [-1, 0], [0, 1], [0, -1]][side];
      const [x, y] = [centerX + signX * (half - wall / 2), centerY + signY * (half - wall / 2)];
      const [spanX, spanY] = signX !== 0 ? [wall / 2 + 0.25, half * 0.8] : [half * 0.8, wall / 2 + 0.25];
      kit.add(tarp, box(x - spanX, y - spanY, top - 0.1, x + spanX, y + spanY, top + 0.25));
      brick(kit, x + signY * half * 0.4, y + signX * half * 0.4, top + 0.25, signX !== 0 ? 90 + tilt() : tilt());
    }
    kit.add('water', box(centerX - lining + LINER_MM, centerY - lining + LINER_MM, floor + wall, centerX + lining - LINER_MM, centerY + lining - LINER_MM, soil));
    if (rng.chance(0.5)) ropeRound(kit, centerX, centerY, half, (floor + top) / 2);
    return;
  }
  if (kind === 'pool') {
    const pallet = PAVE_MM + 1.4;
    for (const offset of [-0.66, 0, 0.66]) kit.add('woodDark', box(centerX - half, centerY + offset * half - 0.6, PAVE_MM, centerX + half, centerY + offset * half + 0.6, PAVE_MM + 0.7));
    for (let slat = 0; slat < 5; slat++) {
      const x = centerX - half + ((slat + 0.5) * (half * 2)) / 5;
      kit.add('woodPale', box(x - half / 6, centerY - half, PAVE_MM + 0.7, x + half / 6, centerY + half, pallet));
    }
    const colours = rng.chance(0.5) ? ['paintTeal', 'tinBlue'] : ['tinBlue', 'paintRose'];
    const tube = (top - pallet) / 3;
    kit.add(colours[1], prismZ(round(centerX, centerY, half - 0.2, half - 0.2), pallet, pallet + 0.4));
    for (let ring = 0; ring < 3; ring++) {
      const swell = ring === 1 ? 0 : 0.25;
      kit.add(colours[ring % 2], prismZ(round(centerX, centerY, half - swell, half - swell), pallet + tube * ring, pallet + tube * (ring + 1)));
    }
    for (const colour of colours) kit.cut(prismZ(round(centerX, centerY, half - wall - 0.4, half - wall - 0.4), pallet + 0.4, top + 1), colour);
    kit.add('water', prismZ(round(centerX, centerY, half - wall - 0.4, half - wall - 0.4), pallet + 0.4, soil));
    const [signX, signY] = corners[rng.int(0, 3)];
    brick(kit, centerX + signX * (half - 1.2), centerY + signY * (half - 1.2), pallet, 45 + tilt());
    return;
  }
  if (kind === 'tub') {
    const enamel = TUBS[rng.int(0, TUBS.length - 1)];
    const [halfX, halfY] = [half, half * 0.8];
    const feet = PAVE_MM + 1.5;
    for (const [signX, signY] of corners) kit.add('steel', box(centerX + signX * (halfX - 2) - 0.5, centerY + signY * (halfY - 1.6) - 0.5, PAVE_MM, centerX + signX * (halfX - 2) + 0.5, centerY + signY * (halfY - 1.6) + 0.5, feet + 0.3));
    kit.add(enamel, prismZ(rounded(centerX, centerY, halfX, halfY, 2.4), feet, top));
    kit.cut(prismZ(rounded(centerX, centerY, halfX - wall, halfY - wall, 1.8), feet + wall, top + 1), enamel);
    kit.add('water', prismZ(rounded(centerX, centerY, halfX - wall, halfY - wall, 1.8), feet + wall, soil));
    // An old tap at one end, and a brick under a short foot
    const end = rng.chance(0.5) ? 1 : -1;
    kit.add('steel', box(centerX + end * (halfX - 1.2) - 0.35, centerY - 0.35, top - 0.2, centerX + end * (halfX - 1.2) + 0.35, centerY + 0.35, top + 1.4));
    kit.add('steel', box(centerX + end * (halfX - 2.2) - 0.25, centerY - 0.25, top + 1.0, centerX + end * (halfX - 1.0) + 0.25, centerY + 0.25, top + 1.4));
    if (rng.chance(0.6)) brick(kit, centerX - end * (halfX - 2), centerY + (halfY + 0.4), PAVE_MM, tilt());
    return;
  }
  const paint = BARRELS[rng.int(0, BARRELS.length - 1)];
  const radius = half * 0.96;
  const floor = PAVE_MM + BRICK_MM[2] * 2;
  for (const [offset, level] of [[-0.45, 0], [0.45, 0], [0, 1]]) brick(kit, centerX + offset * radius, centerY, PAVE_MM + level * BRICK_MM[2], 90 + tilt());
  kit.add(paint, prismZ(round(centerX, centerY, radius, radius), floor, top));
  kit.cut(prismZ(round(centerX, centerY, radius - wall, radius - wall), floor + wall, top + 1), paint);
  for (const share of [0.3, 0.8]) {
    const z = floor + (top - floor) * share;
    kit.add('steel', prismZ(round(centerX, centerY, radius + 0.25, radius + 0.25), z - 0.25, z + 0.25));
  }
  kit.cut(prismZ(round(centerX, centerY, radius, radius), floor - 1, top + 1), 'steel');
  kit.add('water', prismZ(round(centerX, centerY, radius - wall, radius - wall), floor + wall, soil));
  if (rng.chance(0.5)) ropeRound(kit, centerX, centerY, radius, floor + (top - floor) * 0.55);
}

const isOpen = (mask, side) => (mask & (1 << (side & 3))) === 0;
const hasDiagonal = (mask, corner) => (mask & (1 << (4 + (corner & 3)))) !== 0;

// Frame of a plot type: inner face kept off the widest slot area, outer face, room outside it, largest corner cut
export function frameOf(type) {
  const spec = PLOT_BED[type];
  const look = PLOT_LOOK[type];
  const inner = look.half[1] - look.wall[0];
  const near = inner + spec.keep;
  const far = near + spec.wall;
  const middle = (near + far) / 2;
  const across = PLOT_TYPES[type].slots;
  // A corner cut keeps clear of the round area of the corner slot
  const disc = inner * (Math.SQRT2 * (1 - 1 / across) + 1 / across);
  const cutMax = middle + far - Math.SQRT2 * (disc + spec.keep + spec.wall / 2);
  return { ...spec, inner, near, far, middle, room: EDGE_MM - ROOM_MM - far, cutMax };
}

// Stretches along a local side the frame keeps straight, round its port fittings
function fitZones(type, side) {
  const half = PLOT_FITTING_HALF[0] + FIT_KEEP_MM;
  return plotPortSpots(type)
    .filter(([, spotSide]) => spotSide === side)
    .map(([, , share]) => [(share - 0.5) * CELL_MM - half, (share - 0.5) * CELL_MM + half]);
}

// A point in a cell, across from its centre toward a side and along that side
function spot(cell, side, across, along) {
  const [normalX, normalY] = SIDES[side];
  return [cell.x + normalX * across - normalY * along, cell.y + normalY * across + normalX * along];
}

// A point in a cell by its reach toward two sides
function pair(cell, sideA, reachA, sideB, reachB) {
  const [a, b] = [SIDES[sideA & 3], SIDES[sideB & 3]];
  return [cell.x + a[0] * reachA + b[0] * reachB, cell.y + a[1] * reachA + b[1] * reachB];
}

// A board across and along a side, turned about its middle
function plank(cell, side, across, along, length, thick, turn, low, high) {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const corners = [[-thick / 2, -length / 2], [thick / 2, -length / 2], [thick / 2, length / 2], [-thick / 2, length / 2]];
  return prismZ(corners.map(([a, b]) => spot(cell, side, across + a * cos - b * sin, along + a * sin + b * cos)), low, high);
}

// Board lengths along a run, split where fittings need straight boards; each [from, to, pinned]
function pieces(from, to, zones, rng, [shortest, longest]) {
  const fixed = [];
  const clipped = zones.map(([low, high]) => [Math.max(low, from), Math.min(high, to)]).filter(([low, high]) => high - low > 0.2);
  for (const [low, high] of clipped.sort((first, second) => first[0] - second[0])) {
    const last = fixed[fixed.length - 1];
    if (last && low <= last[1]) last[1] = Math.max(last[1], high);
    else fixed.push([low, high]);
  }
  const parts = [];
  let at = from;
  const fill = (end) => {
    while (end - at > 0.05) {
      let length = Math.min(rng.range(shortest, longest), end - at);
      if (end - at - length < shortest / 2) length = end - at;
      parts.push([at, at + length, false]);
      at += length;
    }
    at = end;
  };
  for (const [low, high] of fixed) {
    if (low > at) fill(low);
    parts.push([Math.max(at, low), high, true]);
    at = high;
  }
  fill(to);
  // Slivers join the board before them
  return parts.reduce((kept, part) => {
    const last = kept[kept.length - 1];
    if (part[1] - part[0] < SLIVER_MM && last && !part[2] && !last[2]) last[1] = part[1];
    else if (part[1] - part[0] >= SLIVER_MM || part[2]) kept.push(part);
    return kept;
  }, []);
}

// A free spot along a side, clear of its fittings, or null
function freeAlong(rng, zones, reach, margin) {
  for (let tries = 0; tries < 6; tries++) {
    const along = rng.range(-reach, reach);
    if (zones.every(([low, high]) => along < low - margin || along > high + margin)) return along;
  }
  return null;
}

// What each outside corner of a cell gets: a diagonal cut, a rounded corner, a post, or plain boards
function cornerPlans(cell, frame) {
  return [0, 1, 2, 3].map((corner) => {
    if (!isOpen(cell.mask, corner) || !isOpen(cell.mask, corner + 1)) return null;
    const rng = makeRng(mixSeed(cell.seed, SALT.corner + corner));
    const roll = rng.next();
    const post = rng.next() < (frame.post || 0);
    if (!frame.cutMm) return { kind: post ? 'post' : 'plain', size: 0 };
    const reachA = Math.max(0, ...fitZones(cell.type, corner).map(([, high]) => high));
    const reachB = Math.max(0, ...fitZones(cell.type, corner + 1).map(([low]) => -low));
    const size = Math.min(rng.range(...frame.cutMm), frame.cutMax, frame.far - reachA, frame.far - reachB);
    if (roll < frame.cut + frame.round && size >= frame.cutMm[0] * 0.7) return { kind: roll < frame.cut ? 'cut' : 'round', size };
    return { kind: post ? 'post' : 'plain', size: 0 };
  });
}

// Outline of a cell's part of the bed: open sides at reach, joined sides at the cell edge, notches at inside corners
function ring(cell, reach, plans, frame) {
  const points = [];
  for (let corner = 0; corner < 4; corner++) {
    const put = (reachA, reachB) => points.push(pair(cell, corner, reachA, corner + 1, reachB));
    const [openA, openB] = [isOpen(cell.mask, corner), isOpen(cell.mask, corner + 1)];
    if (!openA && !openB) {
      if (hasDiagonal(cell.mask, corner)) put(EDGE_MM, EDGE_MM);
      else {
        put(EDGE_MM, reach);
        put(reach, reach);
        put(reach, EDGE_MM);
      }
      continue;
    }
    const plan = openA && openB && plans ? plans[corner] : null;
    if (plan && plan.kind === 'cut') {
      const line = frame.middle + frame.far - plan.size;
      put(reach, line - reach);
      put(line - reach, reach);
    } else if (plan && plan.kind === 'round') {
      const middle = frame.far - plan.size;
      for (let step = 0; step <= 3; step++) put(middle + (reach - middle) * Math.cos((step * Math.PI) / 6), middle + (reach - middle) * Math.sin((step * Math.PI) / 6));
    } else put(openA ? reach : EDGE_MM, openB ? reach : EDGE_MM);
  }
  return points;
}

// A row of edging stones over a stretch of a side
function stones(kit, cell, side, from, to, across, frame, low, rng) {
  const count = Math.max(1, Math.round((to - from) / rng.range(STONE_MM[0], STONE_MM[1])));
  const step = (to - from) / count;
  const axis = [-SIDES[side][1], SIDES[side][0]];
  for (let index = 0; index < count; index++) {
    const [x, y] = spot(cell, side, across, from + step * (index + 0.5));
    const high = low + frame.top * STONE_MM[2] * rng.range(0.85, 1.1);
    kit.add(STONE_TONES[rng.int(0, STONE_TONES.length - 1)], prismZ(blob(x, y, (step / 2) * STONE_FILL, frame.wall / 2, axis, rng, 7), low, high));
  }
}

// Frame boards along one open side, from one end to the other, with bulges, tucks, turns and joints
function frameRun(kit, cell, side, [from, to], frame, look, low) {
  const rng = makeRng(mixSeed(cell.seed, SALT.side + side));
  const zones = fitZones(cell.type, side);
  const knots = Array.from({ length: Math.ceil(CELL_MM / KNOT_MM) + 2 }, () => rng.next());
  const rough = (along) => {
    const at = Math.max(0, (along + EDGE_MM) / KNOT_MM);
    const index = Math.min(knots.length - 2, Math.floor(at));
    const weight = (1 - Math.cos((at - index) * Math.PI)) / 2;
    return knots[index] * (1 - weight) + knots[index + 1] * weight;
  };
  const parts = pieces(from, to, zones, rng, frame.board);
  parts.forEach(([start, end, pinned], index) => {
    if (index > 0 && !pinned && !parts[index - 1][2] && end - start > JOINT_MIN_MM) {
      const roll = rng.next();
      if (roll < frame.joint) start += JOINT_MM[0];
      else if (roll < frame.joint * 1.7) start -= JOINT_MM[1];
    }
    const atEdge = Math.abs(start) >= EDGE_MM - 1e-6 || Math.abs(end) >= EDGE_MM - 1e-6;
    // Boards overlap a touch so none meet face to face
    if (Math.abs(start) < EDGE_MM - 1e-6) start -= BOARD_OVERLAP_MM;
    if (Math.abs(end) < EDGE_MM - 1e-6) end += BOARD_OVERLAP_MM;
    const length = end - start;
    const along = (start + end) / 2;
    let turn = pinned || atEdge ? 0 : ((rng.next() * 2 - 1) * frame.turn * Math.PI) / 180;
    let lean = (length / 2) * Math.abs(Math.sin(turn)) + (frame.wall / 2) * (1 - Math.cos(turn));
    if (lean * 2 > frame.room) [turn, lean] = [0, 0];
    const push = pinned ? 0 : Math.max(0, Math.min(frame.room - lean * 2, frame.bulge * rough(along) + frame.jitter * rng.next()));
    const top = frame.top + rng.range(...TOP_JITTER_MM);
    if (look.stoneEdge || (!pinned && rng.chance(frame.stone))) {
      stones(kit, cell, side, start, end, frame.middle + 0.06 + Math.min(push, Math.max(0, frame.room - 0.11)), frame, low, rng);
      return;
    }
    const tone = rng.chance(ODD_TONE) ? PLOT_TONES[rng.int(0, PLOT_TONES.length - 1)] : look.tone;
    kit.add(tone, plank(cell, side, frame.middle + lean + push, along, length, frame.wall, turn, low, top));
  });
}

// A diagonal or rounded board, or a post, at an outside corner
function cornerPiece(kit, cell, corner, plan, frame, look, low) {
  if (!plan || plan.kind === 'plain') return;
  const top = frame.top - 0.1;
  const tone = look.stoneEdge ? 'concrete' : look.tone;
  if (plan.kind === 'post') {
    const [half, middle] = [frame.wall / 2 + POST_GROW_MM, frame.middle + POST_GROW_MM];
    const [x, y] = pair(cell, corner, middle, corner + 1, middle);
    kit.add(tone, box(x - half, y - half, low, x + half, y + half, look.stoneEdge ? frame.top * STONE_MM[2] : frame.top + POST_RISE_MM));
    return;
  }
  const from = frame.far - plan.size;
  const points = plan.kind === 'cut' ? [[frame.middle, from], [from, frame.middle]] : [0, 1, 2, 3].map((step) => [from + (frame.middle - from) * Math.cos((step * Math.PI) / 6), from + (frame.middle - from) * Math.sin((step * Math.PI) / 6)]);
  const extra = frame.wall * (plan.kind === 'cut' ? CORNER_REACH[0] : CORNER_REACH[1]);
  for (let index = 0; index + 1 < points.length; index++) {
    const [startX, startY] = pair(cell, corner, points[index][0], corner + 1, points[index][1]);
    const [endX, endY] = pair(cell, corner, points[index + 1][0], corner + 1, points[index + 1][1]);
    const length = Math.hypot(endX - startX, endY - startY) || 1;
    const [stepX, stepY] = [((endX - startX) / length) * extra, ((endY - startY) / length) * extra];
    kit.add(tone, strip(startX - stepX, startY - stepY, endX + stepX, endY + stepY, frame.wall * CORNER_THIN, low, look.stoneEdge ? frame.top * STONE_MM[2] : top));
  }
}

// Frame round an inside corner, where the bed turns round an empty cell
function insideCorner(kit, cell, corner, frame, look, low) {
  const tone = look.stoneEdge ? 'concrete' : look.tone;
  const high = look.stoneEdge ? frame.top * STONE_MM[2] : frame.top;
  for (const [fromA, toA, fromB, toB] of [[frame.near, EDGE_MM, frame.near, frame.far], [frame.near, frame.far, frame.near, EDGE_MM]]) {
    const [firstX, firstY] = pair(cell, corner, fromA, corner + 1, fromB);
    const [secondX, secondY] = pair(cell, corner, toA, corner + 1, toB);
    kit.add(tone, box(Math.min(firstX, secondX), Math.min(firstY, secondY), low, Math.max(firstX, secondX), Math.max(firstY, secondY), high));
  }
}

// Seeded odds and ends on an open side: dirt over the frame, a weed tuft, a loose plank, a brick
function sideDetails(kit, cell, side, run, frame, low, rng) {
  const zones = fitZones(cell.type, side);
  const reach = Math.max(0, Math.min(-run[0], run[1]) - SPILL_MM[1]);
  if (rng.chance(frame.spill)) {
    const along = freeAlong(rng, zones, reach, SPILL_MM[1]);
    const [inside, outside] = [frame.inner + 0.05, EDGE_MM - ROOM_MM];
    const spread = Math.min(SPILL_MM[4], (outside - inside) / 2 / 1.1);
    if (along !== null) {
      const [x, y] = spot(cell, side, (inside + outside) / 2, along);
      kit.add('soil', prismZ(blob(x, y, spread, rng.range(SPILL_MM[0], SPILL_MM[1]), SIDES[side], rng), low, frame.top + SPILL_MM[2]));
      if (frame.room > 2) {
        const [lowX, lowY] = spot(cell, side, frame.far + 1.2, along + rng.range(-0.6, 0.6));
        kit.add('soil', prismZ(blob(lowX, lowY, 0.9, SPILL_MM[0], SIDES[side], rng), low, low + SPILL_MM[3]));
      }
    }
  }
  if (rng.chance(frame.tuft)) {
    const along = freeAlong(rng, zones, reach, 1);
    if (along !== null) {
      const across = frame.far - TUFT_ROOT_MM;
      const blades = rng.int(...TUFT_BLADES);
      for (let blade = 0; blade < blades; blade++) {
        const [bladeX, bladeY] = spot(cell, side, across + rng.range(-0.25, 0.25), along + rng.range(-0.6, 0.6));
        kit.add(rng.chance(0.5) ? 'plant' : 'plantLight', box(bladeX - TUFT_MM[2], bladeY - TUFT_MM[2], low, bladeX + TUFT_MM[2], bladeY + TUFT_MM[2], low + rng.range(TUFT_MM[0], TUFT_MM[1])));
      }
    }
  }
  if (frame.room > 2 && rng.chance(frame.plank)) {
    const length = rng.range(PLANK_MM[0], PLANK_MM[1]);
    const along = freeAlong(rng, zones, Math.max(0, reach - length / 2), length / 2);
    if (along !== null) kit.add('woodGrey', plank(cell, side, frame.far + 1.1, along, length, PLANK_MM[2], rng.range(-0.15, 0.15), low, low + PLANK_MM[3]));
  }
  if (frame.room > 2 && rng.chance(frame.brick)) {
    const along = freeAlong(rng, zones, reach, BRICK_MM[0]);
    if (along !== null) brick(kit, ...spot(cell, side, frame.far + 1.0, along), low, rng.range(-30, 30) + (SIDES[side][0] !== 0 ? 90 : 0));
  }
}

// A soft heap of soil in stacked rings, narrowing to the top
function dome(kit, x, y, radius, low, high, rng) {
  DOME_TIERS.forEach((share, tier) => {
    const from = low + ((high - low) * tier) / DOME_TIERS.length;
    kit.add('soil', prismZ(blob(x + rng.range(-0.1, 0.1), y + rng.range(-0.1, 0.1), radius * share, radius * share, [1, 0], rng, DOME_POINTS), from - 0.02, low + ((high - low) * (tier + 1)) / DOME_TIERS.length));
  });
}

// Soil mounds under this plot's own slots, and a few low lumps, all under the slots
function soilTop(kit, cell, look, own, top) {
  const across = PLOT_TYPES[cell.type].slots;
  const inner = own.half - own.wall;
  const pitch = (inner * 2) / across;
  const rng = makeRng(mixSeed(cell.seed, SALT.cell));
  const peak = own.soil - PLOT_MOUND_GAP_MM;
  if (peak > top + 0.05) {
    for (let row = 0; row < across; row++) {
      for (let column = 0; column < across; column++) {
        const [x, y] = [cell.x - inner + (column + 0.5) * pitch, cell.y - inner + (row + 0.5) * pitch];
        dome(kit, x, y, pitch * MOUND_SHARE, top - 0.1, peak, rng);
      }
    }
  }
  const reachOf = (side, radius) => (isOpen(cell.mask, side) ? look.frame.near : EDGE_MM) - radius * 1.1;
  for (let lump = 0; lump < look.frame.lumps; lump++) {
    const radius = rng.range(LUMP_MM[0], LUMP_MM[1]);
    const [x, y] = [cell.x + rng.range(-reachOf(2, radius), reachOf(0, radius)), cell.y + rng.range(-reachOf(3, radius), reachOf(1, radius))];
    dome(kit, x, y, radius, top - 0.1, Math.min(top + LUMP_MM[2], peak), rng);
  }
}

// Paving under a cell, run to the cell edge where the bed joins
function pave(kit, cell, clear) {
  const reach = (side) => (isOpen(cell.mask, side) ? EDGE_MM - clear : EDGE_MM);
  kit.add('concrete', box(cell.x - reach(2), cell.y - reach(3), 0, cell.x + reach(0), cell.y + reach(1), PAVE_MM));
}

// A planter box or farm plot bed in one cell: frame on open sides, soil to the joined edges
function boxCell(kit, cell, look, own, top) {
  const frame = look.frame;
  const low = cell.type === 'farmplot' ? 0 : PAVE_MM;
  const plans = cornerPlans(cell, frame);
  kit.add('soil', prismZ(ring(cell, frame.far - SOIL_UNDER_MM, plans, frame), low, top));
  for (let side = 0; side < 4; side++) {
    if (!isOpen(cell.mask, side)) continue;
    const ends = [side - 1, side].map((corner, end) => {
      const sign = end === 0 ? -1 : 1;
      const other = end === 0 ? side - 1 : side + 1;
      return isOpen(cell.mask, other) ? sign * (frame.far - plans[corner & 3].size) : sign * EDGE_MM;
    });
    frameRun(kit, cell, side, ends, frame, look, low);
    sideDetails(kit, cell, side, ends, frame, low, makeRng(mixSeed(cell.seed, SALT.side + side + 8)));
  }
  for (let corner = 0; corner < 4; corner++) {
    if (plans[corner]) cornerPiece(kit, cell, corner, plans[corner], frame, look, low);
    else if (!isOpen(cell.mask, corner) && !isOpen(cell.mask, corner + 1) && !hasDiagonal(cell.mask, corner)) insideCorner(kit, cell, corner, frame, look, low);
  }
  soilTop(kit, cell, look, own, top);
}

// A full hydroponic tank in one cell on steel legs; joined cells run on as one long tank
function tankCell(kit, cell, look, top) {
  const frame = look.frame;
  const floor = top - TANK_MM[0];
  const legTop = floor - TANK_MM[1];
  for (let corner = 0; corner < 4; corner++) {
    const [x, y] = pair(cell, corner, frame.far - LEG_MM[1], corner + 1, frame.far - LEG_MM[1]);
    kit.add('steel', box(x - LEG_MM[0], y - LEG_MM[0], PAVE_MM, x + LEG_MM[0], y + LEG_MM[0], legTop + 0.2));
  }
  const inside = ring(cell, frame.near, null, frame);
  kit.add('steel', prismZ(ring(cell, frame.far, null, frame), legTop, frame.top));
  kit.cut(prismZ(inside, floor, frame.top + 1), 'steel');
  kit.add('water', prismZ(inside, floor, top));
}

// Small fittings holding a plot's ports, on each open side at one height
function fittings(kit, type, mask) {
  const { face, depth, z } = PLOT_FITTING[type];
  const [halfWide, halfHigh] = PLOT_FITTING_HALF;
  const middle = EDGE_MM - face - depth / 2;
  for (const [x, y] of kit.cellCenters()) {
    for (const [, side, share] of plotPortSpots(type)) {
      if (!isOpen(mask, side)) continue;
      const [centerX, centerY] = spot({ x, y }, side, middle, (share - 0.5) * CELL_MM);
      const [spanX, spanY] = SIDES[side][0] !== 0 ? [depth / 2, halfWide] : [halfWide, depth / 2];
      kit.add('steel', box(centerX - spanX, centerY - spanY, z - halfHigh, centerX + spanX, centerY + spanY, z + halfHigh));
    }
  }
}

// A basic plot body from its look seed; bed (render only): neighbour mask, cell and group seeds, the group's lowest slot height
export function plotBed(kit, type, seed, bed = {}) {
  const own = plotLook(type, seed);
  if (type === 'hydro') {
    const rng = makeRng(own.wearSeed);
    kit.slab('concrete', kit.clear, 0, PAVE_MM);
    for (const [centerX, centerY] of kit.cellCenters()) scrappyBed(kit, own, centerX, centerY, rng);
    fittings(kit, type, 0);
    return;
  }
  const mask = bed.mask || 0;
  const frame = frameOf(type);
  const groupRng = makeRng(mixSeed((bed.group ?? seed) >>> 0, SALT.group));
  const look = { frame, tone: PLOT_TONES[groupRng.int(0, PLOT_TONES.length - 1)], stoneEdge: groupRng.chance(frame.stoneEdge || 0) };
  const top = (Number.isFinite(bed.soil) ? Math.min(bed.soil, own.soil) : own.soil) - PLOT_SOIL_GAP_MM;
  for (const [x, y] of kit.cellCenters()) {
    const cell = { x, y, mask, type, seed: mixSeed((bed.cell ?? seed) >>> 0, SALT.cell) >>> 0 };
    if (type !== 'farmplot') pave(kit, cell, kit.clear);
    if (type === 'hydrofull') tankCell(kit, cell, look, top);
    else boxCell(kit, cell, look, own, top);
  }
  fittings(kit, type, mask);
}
