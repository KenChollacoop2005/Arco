import { CELL_MM, BRIDGE_WALK_HALF_MM, BRIDGE_BED_STYLES, BRIDGE_BED_TOP_MM, BRIDGE_INLET_TOP_MM, PLOT_FITTING_HALF, PLOT_LOOK, PLOT_BED, PLOT_TYPES, PLOT_TONES, PLOT_SOIL_GAP_MM, PLOT_MOUND_GAP_MM, PLOT_CORNER_SHARE } from '../config.js';
import { box, prismZ } from './kit.js';
import { plotLook, plotPortSpots, bridgeBedSpan } from './plots.js';
import { makeRng, mixSeed } from './rng.js';

// Basic plot bodies: one bed shape across a joined group, drawn cell by cell; the Scrappy hydroponic is a seeded vessel
const PAVE_MM = 2.5; // paving under planters and tanks
const PAVE_LIP_MM = 0.9; // paving reaches at most this far past the frame, short of a port's front
const EDGE_MM = CELL_MM / 2; // cell edge from its centre
const ROOM_MM = 0.15; // a rough frame stays this far inside the cell
const FIT_KEEP_MM = 0.3; // frame boards stay straight this far round a port
const SOIL_UNDER_MM = 0.1; // soil edge sits this far inside the frame's outer face
const BOARD_SINK_MM = 0.1; // planter boards sink this far into the paving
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
const INSIDE_KEEP_MM = 0.3; // an inside corner's diagonal stays this far off the empty cell
const FILL_INTO_MM = 0.2; // inside corner soil runs this far back into the bed
const DOME_KEEP_MM = 0.05; // a slot's soil mound stays this far inside the frame
const TANK_MM = [0.8, 0.5]; // tank water depth and floor thickness
const SALT = { side: 0x51de, corner: 0xc0e7, cell: 0x0ce1, group: 0x6e0b, inside: 0x1d5e }; // keeps bed rolls apart
const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // local sides east, north, west, south
const SCRAPPY_KINDS = ['crate', 'pool', 'tub', 'barrel', 'twin']; // what a Scrappy hydroponic was made from; twin: two bathtubs side by side
const TWIN_GAP_MM = 0.2; // half the gap between twin bathtubs
const TWIN_END_MM = 0.5; // thinnest twin bathtub end wall
const TWIN_BEND_MM = 0.8; // twin bathtub corner radius, small so ports at the gap still sit on both tubs
const TWIN_PIPE_MM = [0.3, 0.45]; // twin bathtub joining pipe half thickness and spread, share of the slot pitch
const TARPS = ['tinBlue', 'paintTeal', 'paintRose']; // tarp lining colours
const TUBS = ['paintRose', 'concrete', 'tinGrey', 'paintTeal']; // old bathtub enamels
const BARRELS = ['rust', 'tinBlue', 'paintOchre']; // cut-down barrel paints
const BRICK_MM = [2.2, 1.1, 0.8]; // brick length, width, height
const ROPE_MM = 0.3; // rope half thickness
const LINER_MM = 0.3; // tarp lining thickness
const RIM_POINTS = 20; // points round a round vessel, one at each side's middle
const SCRAPPY_FACE_MM = 8.0; // every Scrappy vessel's outer face at each side's middle, where its ports sit
const TUB_NARROW = 0.8; // a bathtub's inside is this share as wide across as long
const TUB_BEND_MM = 3.2; // a bathtub's outer corner radius
const WRAP_GAP_MM = 2.8; // rope and hoops leave this half gap at each side's middle, for a port
const HOOP_MM = 0.25; // barrel hoop half thickness and stand-off
const HOOP_POINTS = 6; // points along each quarter of a hoop
const VESSEL_LIFT_MM = 0.7; // pool pallet and bathtub feet height over the paving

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

// A rope round a square vessel at one height, open at each side's middle where a port may sit
function ropeRound(kit, centerX, centerY, half, z) {
  const reach = half + ROPE_MM * 2;
  for (const [signX, signY] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const [x, y] = [centerX + signX * (half + ROPE_MM), centerY + signY * (half + ROPE_MM)];
    for (const [from, to] of [[-reach, -WRAP_GAP_MM], [WRAP_GAP_MM, reach]]) {
      const [lowX, lowY, highX, highY] = signX !== 0 ? [x - ROPE_MM, y + from, x + ROPE_MM, y + to] : [x + from, y - ROPE_MM, x + to, y + ROPE_MM];
      kit.add('paintOchre', box(lowX, lowY, z - ROPE_MM, highX, highY, z + ROPE_MM));
    }
  }
}

// A steel hoop round a barrel, open at each side's middle where a port may sit
function hoop(kit, centerX, centerY, radius, z) {
  const gap = Math.asin(Math.min(1, WRAP_GAP_MM / radius));
  for (let quarter = 0; quarter < 4; quarter++) {
    const [from, to] = [(quarter * Math.PI) / 2 + gap, ((quarter + 1) * Math.PI) / 2 - gap];
    const angles = Array.from({ length: HOOP_POINTS + 1 }, (unused, step) => from + ((to - from) * step) / HOOP_POINTS);
    const outer = angles.map((angle) => [centerX + Math.cos(angle) * (radius + HOOP_MM), centerY + Math.sin(angle) * (radius + HOOP_MM)]);
    const inner = angles.reverse().map((angle) => [centerX + Math.cos(angle) * (radius - HOOP_MM), centerY + Math.sin(angle) * (radius - HOOP_MM)]);
    kit.add('steel', prismZ([...outer, ...inner], z - HOOP_MM, z + HOOP_MM));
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
    for (const [signX, signY] of corners) brick(kit, centerX + signX * (SCRAPPY_FACE_MM - BRICK_MM[0] / 2), centerY + signY * (SCRAPPY_FACE_MM - BRICK_MM[1]), PAVE_MM, tilt());
    kit.add(look.tone, box(centerX - SCRAPPY_FACE_MM, centerY - SCRAPPY_FACE_MM, floor, centerX + SCRAPPY_FACE_MM, centerY + SCRAPPY_FACE_MM, top));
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
      const rim = (SCRAPPY_FACE_MM - lining) / 2;
      const [x, y] = [centerX + signX * (lining + rim), centerY + signY * (lining + rim)];
      const [spanX, spanY] = signX !== 0 ? [rim + 0.25, half * 0.8] : [half * 0.8, rim + 0.25];
      kit.add(tarp, box(x - spanX, y - spanY, top - 0.1, x + spanX, y + spanY, top + 0.25));
      brick(kit, x + signY * half * 0.4, y + signX * half * 0.4, top + 0.25, signX !== 0 ? 90 + tilt() : tilt());
    }
    kit.add('water', box(centerX - lining + LINER_MM, centerY - lining + LINER_MM, floor + wall, centerX + lining - LINER_MM, centerY + lining - LINER_MM, soil));
    if (rng.chance(0.5)) ropeRound(kit, centerX, centerY, SCRAPPY_FACE_MM, (floor + top) / 2);
    return;
  }
  if (kind === 'pool') {
    const pallet = PAVE_MM + VESSEL_LIFT_MM;
    const runner = PAVE_MM + VESSEL_LIFT_MM / 2;
    for (const offset of [-0.66, 0, 0.66]) kit.add('woodDark', box(centerX - SCRAPPY_FACE_MM, centerY + offset * SCRAPPY_FACE_MM - 0.6, PAVE_MM, centerX + SCRAPPY_FACE_MM, centerY + offset * SCRAPPY_FACE_MM + 0.6, runner));
    for (let slat = 0; slat < 5; slat++) {
      const x = centerX - SCRAPPY_FACE_MM + ((slat + 0.5) * (SCRAPPY_FACE_MM * 2)) / 5;
      kit.add('woodPale', box(x - SCRAPPY_FACE_MM / 6, centerY - SCRAPPY_FACE_MM, runner, x + SCRAPPY_FACE_MM / 6, centerY + SCRAPPY_FACE_MM, pallet));
    }
    const colours = rng.chance(0.5) ? ['paintTeal', 'tinBlue'] : ['tinBlue', 'paintRose'];
    const tube = (top - pallet) / 3;
    kit.add(colours[1], prismZ(round(centerX, centerY, SCRAPPY_FACE_MM - 0.2, SCRAPPY_FACE_MM - 0.2), pallet, pallet + 0.4));
    for (let ring = 0; ring < 3; ring++) {
      const swell = ring === 1 ? 0 : 0.25;
      kit.add(colours[ring % 2], prismZ(round(centerX, centerY, SCRAPPY_FACE_MM - swell, SCRAPPY_FACE_MM - swell), pallet + tube * ring, pallet + tube * (ring + 1)));
    }
    for (const colour of colours) kit.cut(prismZ(round(centerX, centerY, half - wall - 0.4, half - wall - 0.4), pallet + 0.4, top + 1), colour);
    kit.add('water', prismZ(round(centerX, centerY, half - wall - 0.4, half - wall - 0.4), pallet + 0.4, soil));
    const [signX, signY] = corners[rng.int(0, 3)];
    brick(kit, centerX + signX * (SCRAPPY_FACE_MM - 1.2), centerY + signY * (SCRAPPY_FACE_MM - 1.2), pallet, 45 + tilt());
    return;
  }
  if (kind === 'twin') {
    // Two bathtubs side by side, one per column of slots, joined by two small pipes
    const enamel = TUBS[rng.int(0, TUBS.length - 1)];
    const feet = PAVE_MM + VESSEL_LIFT_MM;
    const column = (half - wall) / 2;
    for (const sign of [-1, 1]) {
      const [near, far] = [centerX + sign * TWIN_GAP_MM, centerX + sign * SCRAPPY_FACE_MM];
      const [lowX, highX] = [Math.min(near, far), Math.max(near, far)];
      const middleX = (lowX + highX) / 2;
      for (const [x, signY] of [[lowX + 0.9, 1], [lowX + 0.9, -1], [highX - 0.9, 1], [highX - 0.9, -1]]) kit.add('steel', box(x - 0.4, centerY + signY * (SCRAPPY_FACE_MM - 1.4) - 0.4, PAVE_MM, x + 0.4, centerY + signY * (SCRAPPY_FACE_MM - 1.4) + 0.4, feet + 0.3));
      kit.add(enamel, prismZ(rounded(middleX, centerY, (highX - lowX) / 2, SCRAPPY_FACE_MM, TWIN_BEND_MM), feet, top));
      const well = rounded(centerX + sign * column, centerY, column - TWIN_GAP_MM - wall, Math.min(half - wall, SCRAPPY_FACE_MM - TWIN_END_MM), TWIN_BEND_MM);
      kit.cut(prismZ(well, feet + wall, top + 1), enamel);
      kit.add('water', prismZ(well, feet + wall, soil));
    }
    const reach = TWIN_GAP_MM + wall + 0.3;
    for (const signY of [-1, 1]) {
      const [y, z] = [centerY + signY * column * TWIN_PIPE_MM[1] * 2, (feet + top) / 2];
      kit.add('steel', box(centerX - reach, y - TWIN_PIPE_MM[0], z - TWIN_PIPE_MM[0], centerX + reach, y + TWIN_PIPE_MM[0], z + TWIN_PIPE_MM[0]));
    }
    // An old tap at one end
    const end = rng.chance(0.5) ? 1 : -1;
    const tapX = centerX + end * (SCRAPPY_FACE_MM - 0.6);
    kit.add('steel', box(tapX - 0.3, centerY - 0.3, top - 0.2, tapX + 0.3, centerY + 0.3, top + 1.2));
    kit.add('steel', box(tapX - end * 1.0 - 0.22, centerY - 0.22, top + 0.85, tapX + 0.22, centerY + 0.22, top + 1.2));
    return;
  }
  if (kind === 'tub') {
    const enamel = TUBS[rng.int(0, TUBS.length - 1)];
    const [halfX, halfY] = [half, half * TUB_NARROW];
    const feet = PAVE_MM + VESSEL_LIFT_MM;
    for (const [signX, signY] of corners) kit.add('steel', box(centerX + signX * (SCRAPPY_FACE_MM - 2) - 0.5, centerY + signY * (SCRAPPY_FACE_MM - 1.6) - 0.5, PAVE_MM, centerX + signX * (SCRAPPY_FACE_MM - 2) + 0.5, centerY + signY * (SCRAPPY_FACE_MM - 1.6) + 0.5, feet + 0.3));
    kit.add(enamel, prismZ(rounded(centerX, centerY, SCRAPPY_FACE_MM, SCRAPPY_FACE_MM, TUB_BEND_MM), feet, top));
    kit.cut(prismZ(rounded(centerX, centerY, halfX - wall, halfY - wall, 1.8), feet + wall, top + 1), enamel);
    kit.add('water', prismZ(rounded(centerX, centerY, halfX - wall, halfY - wall, 1.8), feet + wall, soil));
    // An old tap at one end, and a brick under a short foot
    const end = rng.chance(0.5) ? 1 : -1;
    const tap = (halfX - wall + SCRAPPY_FACE_MM) / 2;
    kit.add('steel', box(centerX + end * tap - 0.35, centerY - 0.35, top - 0.2, centerX + end * tap + 0.35, centerY + 0.35, top + 1.4));
    kit.add('steel', box(centerX + end * (tap - 1.0) - 0.25, centerY - 0.25, top + 1.0, centerX + end * (tap + 0.2) + 0.25, centerY + 0.25, top + 1.4));
    if (rng.chance(0.6)) brick(kit, centerX - end * (SCRAPPY_FACE_MM - 2), centerY + (SCRAPPY_FACE_MM + 0.6), PAVE_MM, tilt());
    return;
  }
  const paint = BARRELS[rng.int(0, BARRELS.length - 1)];
  const radius = half * 0.96;
  const floor = PAVE_MM + BRICK_MM[2];
  for (const offset of [-0.5, 0, 0.5]) brick(kit, centerX + offset * SCRAPPY_FACE_MM, centerY, PAVE_MM, 90 + tilt());
  kit.add(paint, prismZ(round(centerX, centerY, SCRAPPY_FACE_MM, SCRAPPY_FACE_MM), floor, top));
  kit.cut(prismZ(round(centerX, centerY, radius - wall, radius - wall), floor + wall, top + 1), paint);
  for (const share of [0.3, 0.8]) {
    const z = floor + (top - floor) * share;
    hoop(kit, centerX, centerY, SCRAPPY_FACE_MM, z);
  }
  kit.cut(prismZ(round(centerX, centerY, SCRAPPY_FACE_MM, SCRAPPY_FACE_MM), floor - 1, top + 1), 'steel');
  kit.add('water', prismZ(round(centerX, centerY, radius - wall, radius - wall), floor + wall, soil));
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

// Stretches along a local side the frame keeps straight, round its port spots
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

// Board lengths along a run, split where ports need straight boards; each [from, to, pinned]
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

// A free spot along a side, clear of its port spots, or null
function freeAlong(rng, zones, reach, margin) {
  for (let tries = 0; tries < 6; tries++) {
    const along = rng.range(-reach, reach);
    if (zones.every(([low, high]) => along < low - margin || along > high + margin)) return along;
  }
  return null;
}

// What each outside corner of a shaped cell gets: a diagonal cut or a rounded corner; the plain body keeps square corners
function cornerPlans(cell, frame) {
  return [0, 1, 2, 3].map((corner) => {
    if (!isOpen(cell.mask, corner) || !isOpen(cell.mask, corner + 1)) return null;
    if (!cell.shaped) return { kind: 'plain', size: 0 };
    const rng = makeRng(mixSeed(cell.seed, SALT.corner + corner));
    const kind = rng.next() < frame.cut ? 'cut' : 'round';
    return { kind, size: Math.min((rng.range(...PLOT_CORNER_SHARE) * CELL_MM) / Math.SQRT2, frame.cutMax) };
  });
}

// Inside corners a cell shares, in its corner frame: both sides joined round an empty diagonal, or one side open beside a diagonal cell
function insideCorners(cell, frame) {
  const far = 2 * EDGE_MM - frame.middle;
  const found = [];
  for (let corner = 0; corner < 4; corner++) {
    const [openA, openB, diagonal] = [isOpen(cell.mask, corner), isOpen(cell.mask, corner + 1), hasDiagonal(cell.mask, corner)];
    if (!openA && !openB && !diagonal) found.push({ corner, at: [frame.middle, frame.middle] });
    else if (openA && !openB && diagonal) found.push({ corner, at: [frame.middle, far] });
    else if (!openA && openB && diagonal) found.push({ corner, at: [far, frame.middle] });
  }
  return found.map((entry) => ({ ...entry, step: entry.at.map((value) => (value === frame.middle ? 1 : -1)) }));
}

// Where a side's frame run stops at each end: a cut corner, an inside corner's diagonal, or the cell edge
function runEnds(cell, side, plans, frame, inside) {
  return [side - 1, side].map((corner, end) => {
    const sign = end === 0 ? -1 : 1;
    const other = end === 0 ? side - 1 : side + 1;
    if (isOpen(cell.mask, other)) return sign * (frame.far - plans[corner & 3].size);
    if (inside && hasDiagonal(cell.mask, corner)) return sign * Math.min(EDGE_MM, 2 * EDGE_MM - frame.middle - inside + BOARD_OVERLAP_MM);
    return sign * EDGE_MM;
  });
}

// A polygon clipped to a cell's square
function clipToCell(points, cell) {
  let kept = points;
  for (const [axis, sign] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
    const limit = (axis === 0 ? cell.x : cell.y) + sign * EDGE_MM;
    const keeps = (point) => sign * (point[axis] - limit) <= 1e-9;
    const next = [];
    kept.forEach((point, index) => {
      const after = kept[(index + 1) % kept.length];
      if (keeps(point)) next.push(point);
      if (keeps(point) !== keeps(after)) {
        const share = (limit - point[axis]) / (after[axis] - point[axis]);
        next.push([point[0] + (after[0] - point[0]) * share, point[1] + (after[1] - point[1]) * share]);
      }
    });
    kept = next;
    if (kept.length < 3) return [];
  }
  return kept;
}

// Signed area of an outline, positive when it runs anticlockwise
const signedArea = (points) => points.reduce((sum, point, index) => {
  const after = points[(index + 1) % points.length];
  return sum + point[0] * after[1] - after[0] * point[1];
}, 0) / 2;

// An outline turned anticlockwise, in world mm from a cell's corner frame
function cornerOutline(cell, corner, points) {
  const world = points.map(([a, b]) => pair(cell, corner, a, corner + 1, b));
  return signedArea(world) < 0 ? world.reverse() : world;
}

// Distance from a point to a closed outline
function outlineDistance(points, x, y) {
  let best = Infinity;
  points.forEach(([fromX, fromY], index) => {
    const [toX, toY] = points[(index + 1) % points.length];
    const [spanX, spanY] = [toX - fromX, toY - fromY];
    const share = Math.max(0, Math.min(1, ((x - fromX) * spanX + (y - fromY) * spanY) / (spanX * spanX + spanY * spanY || 1)));
    best = Math.min(best, Math.hypot(x - fromX - spanX * share, y - fromY - spanY * share));
  });
  return best;
}

// One inside corner's part in this cell: a diagonal board or wall, and the soil behind it
function insidePart(kit, cell, entry, frame, size, low, high, wall, soil) {
  const { corner, at, step } = entry;
  const ends = [[at[0] + step[0] * size, at[1]], [at[0], at[1] + step[1] * size]];
  const along = [ends[1][0] - ends[0][0], ends[1][1] - ends[0][1]].map((value) => value / Math.hypot(ends[1][0] - ends[0][0], ends[1][1] - ends[0][1]));
  const out = [step[0] / Math.SQRT2, step[1] / Math.SQRT2];
  const [first, last] = [ends[0].map((value, axis) => value - along[axis] * BOARD_OVERLAP_MM), ends[1].map((value, axis) => value + along[axis] * BOARD_OVERLAP_MM)];
  const half = frame.wall / 2;
  const band = [first, last].flatMap((point) => [-half, half].map((shift) => point.map((value, axis) => value + out[axis] * shift)));
  const board = clipToCell(cornerOutline(cell, corner, [band[0], band[2], band[3], band[1]]), cell);
  if (wall && board.length >= 3 && Math.abs(signedArea(board)) > 0.01) kit.add(wall, prismZ(board, low, high));
  if (!soil) return;
  const reach = (frame.far - SOIL_UNDER_MM - frame.middle) * Math.SQRT2;
  const back = at.map((value, axis) => value - step[axis] * FILL_INTO_MM);
  const fill = clipToCell(cornerOutline(cell, corner, [back, [ends[0][0] + step[0] * reach, back[1]], [back[0], ends[1][1] + step[1] * reach]]), cell);
  if (fill.length >= 3 && Math.abs(signedArea(fill)) > 0.01) kit.add('soil', prismZ(fill, soil[0], soil[1]));
}

// Which of a plot's port spots a shaped bed's corners leave without a straight frame under them, by spot index
export function hiddenSpots(type, bed) {
  const hidden = new Set();
  if (!PLOT_BED[type] || bed.cell === undefined) return hidden;
  const frame = frameOf(type);
  const cell = { x: 0, y: 0, mask: bed.mask || 0, type, seed: mixSeed(bed.cell >>> 0, SALT.cell) >>> 0, shaped: true };
  const plans = cornerPlans(cell, frame);
  const inside = insideSize(type, bed.group);
  const half = PLOT_FITTING_HALF[0] + FIT_KEEP_MM;
  plotPortSpots(type).forEach(([, side, share], index) => {
    if (!isOpen(cell.mask, side)) return;
    const [from, to] = runEnds(cell, side, plans, frame, inside);
    const along = (share - 0.5) * CELL_MM;
    if (along - half < from || along + half > to) hidden.add(index);
  });
  return hidden;
}

// A joined group's inside corner diagonal, seeded from the group, kept off the empty cell
function insideSize(type, group) {
  const spec = PLOT_BED[type];
  const frame = frameOf(type);
  const rng = makeRng(mixSeed((group ?? 0) >>> 0, SALT.inside));
  return Math.min(rng.range(...spec.inside), 2 * (EDGE_MM - frame.middle) - INSIDE_KEEP_MM);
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
      const line = frame.middle + frame.far - plan.size + (reach - frame.middle) * Math.SQRT2;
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
    if (!pinned && (look.stoneEdge || rng.chance(frame.stone))) {
      stones(kit, cell, side, start, end, frame.middle + 0.06 + Math.min(push, Math.max(0, frame.room - 0.11)), frame, low, rng);
      return;
    }
    const tone = rng.chance(ODD_TONE) ? PLOT_TONES[rng.int(0, PLOT_TONES.length - 1)] : look.tone;
    kit.add(tone, plank(cell, side, frame.middle + lean + push, along, length, frame.wall, turn, low, top));
  });
}

// A diagonal or rounded board at an outside corner
function cornerPiece(kit, cell, corner, plan, frame, look, low) {
  if (!plan || plan.kind === 'plain') return;
  const top = frame.top - 0.1;
  const tone = look.stoneEdge ? 'concrete' : look.tone;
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

// Straight frame round an inside corner, from the diagonal on to the cell edge
function insideCorner(kit, cell, corner, frame, look, low) {
  const tone = look.stoneEdge ? 'concrete' : look.tone;
  const high = look.stoneEdge ? frame.top * STONE_MM[2] : frame.top;
  const start = frame.middle + look.inside - BOARD_OVERLAP_MM;
  if (start >= EDGE_MM) return;
  for (const [fromA, toA, fromB, toB] of [[start, EDGE_MM, frame.near, frame.far], [frame.near, frame.far, start, EDGE_MM]]) {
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
function soilTop(kit, cell, look, own, top, plans) {
  const across = PLOT_TYPES[cell.type].slots;
  const inner = own.half - own.wall;
  const pitch = (inner * 2) / across;
  const rng = makeRng(mixSeed(cell.seed, SALT.cell));
  const peak = own.soil - PLOT_MOUND_GAP_MM;
  // Mounds and lumps keep inside the frame's inner face, cut corners too
  const outline = ring(cell, look.frame.middle, plans, look.frame);
  const room = (x, y) => outlineDistance(outline, x, y) - look.frame.wall / 2 - DOME_KEEP_MM;
  if (peak > top + 0.05) {
    for (let row = 0; row < across; row++) {
      for (let column = 0; column < across; column++) {
        const [x, y] = [cell.x - inner + (column + 0.5) * pitch, cell.y - inner + (row + 0.5) * pitch];
        dome(kit, x, y, Math.min(pitch * MOUND_SHARE, room(x, y)), top - 0.1, peak, rng);
      }
    }
  }
  const reachOf = (side, radius) => (isOpen(cell.mask, side) ? look.frame.near : EDGE_MM) - radius * 1.1;
  for (let lump = 0; lump < look.frame.lumps; lump++) {
    const radius = rng.range(LUMP_MM[0], LUMP_MM[1]);
    const [x, y] = [cell.x + rng.range(-reachOf(2, radius), reachOf(0, radius)), cell.y + rng.range(-reachOf(3, radius), reachOf(1, radius))];
    if (room(x, y) < radius * 1.1) continue;
    dome(kit, x, y, radius, top - 0.1, Math.min(top + LUMP_MM[2], peak), rng);
  }
}

// Paving under a cell, run to the cell edge where the bed joins
function pave(kit, cell, frame, plans) {
  kit.add('concrete', prismZ(ring(cell, paveReach(cell.type), plans, frame), 0, PAVE_MM));
}

// Paving under a bed reaches just past the frame's roughest boards, never out in front of a port
export const paveReach = (type) => {
  const frame = frameOf(type);
  return Math.min(EDGE_MM - ROOM_MM, frame.far + Math.min(PAVE_LIP_MM, (frame.bulge || 0) + (frame.jitter || 0)));
};

// A planter box or farm plot bed in one cell: frame on open sides, soil to the joined edges
function boxCell(kit, cell, look, own, top) {
  const frame = look.frame;
  const low = cell.type === 'farmplot' ? 0 : PAVE_MM;
  const plans = cornerPlans(cell, frame);
  const inside = insideCorners(cell, frame);
  if (cell.type !== 'farmplot') pave(kit, cell, frame, plans);
  for (let side = 0; side < 4; side++) {
    if (!isOpen(cell.mask, side)) continue;
    const ends = runEnds(cell, side, plans, frame, look.inside);
    frameRun(kit, cell, side, ends, frame, look, low > 0 ? low - BOARD_SINK_MM : low);
    sideDetails(kit, cell, side, ends, frame, low, makeRng(mixSeed(cell.seed, SALT.side + side + 8)));
  }
  for (let corner = 0; corner < 4; corner++) if (plans[corner]) cornerPiece(kit, cell, corner, plans[corner], frame, look, low);
  const tone = look.stoneEdge ? 'concrete' : look.tone;
  const rim = look.stoneEdge ? frame.top * STONE_MM[2] : frame.top;
  for (const entry of inside) {
    if (entry.at[0] === frame.middle && entry.at[1] === frame.middle) insideCorner(kit, cell, entry.corner, frame, look, low);
    insidePart(kit, cell, entry, frame, look.inside, low, rim, tone, null);
  }
  // Soil goes in after the frame, so the frame owns their overlap and ports seat on wood
  kit.add('soil', prismZ(ring(cell, frame.far - SOIL_UNDER_MM, plans, frame), low, top));
  for (const entry of inside) insidePart(kit, cell, entry, frame, look.inside, low, rim, null, [low, top]);
  soilTop(kit, cell, look, own, top, plans);
}

// A full hydroponic tank in one cell on steel legs; joined cells run on as one long tank
function tankCell(kit, cell, look, top) {
  const frame = look.frame;
  const floor = top - TANK_MM[0];
  const legTop = floor - TANK_MM[1];
  const plans = cornerPlans(cell, frame);
  pave(kit, cell, frame, plans);
  for (let corner = 0; corner < 4; corner++) {
    const reach = frame.far - LEG_MM[1] - (plans[corner] ? plans[corner].size / 2 : 0);
    const [x, y] = pair(cell, corner, reach, corner + 1, reach);
    kit.add('steel', box(x - LEG_MM[0], y - LEG_MM[0], PAVE_MM, x + LEG_MM[0], y + LEG_MM[0], legTop + 0.2));
  }
  const inside = ring(cell, frame.near, plans, frame);
  kit.add('steel', prismZ(ring(cell, frame.far, plans, frame), legTop, frame.top));
  // Inside corners fill with a steel wedge on the tank's outside
  for (const entry of insideCorners(cell, frame)) insidePart(kit, cell, entry, frame, look.inside, legTop, frame.top, 'steel', null);
  kit.cut(prismZ(inside, floor, frame.top + 1), 'steel');
  kit.add('water', prismZ(inside, floor, top));
}

const BRIDGE_POST_MM = [0.5, 0.35]; // bridge bed post half width and rise over the rim, kept under the railing top
const BRIDGE_CAP_MM = [0.4, 0.2]; // bridge bed cap board thickness and overhang
const BRIDGE_SALT = 0xb41d; // keeps the bridge bed style roll apart
const BRIDGE_BOARD_MM = [2.6, 5.2]; // bridge bed wall board length range
const BRIDGE_TOP_DROP_MM = [-0.35, 0.05]; // a board's top against the rim
const BRIDGE_BOW_MM = 0.12; // most a board sits off its line
const BRIDGE_PATCH = [0.3, 0.3, 1.0, 3.6]; // patch chance, thickness, low and high
const BRIDGE_SPLIT = 0.35; // chance an end wall is two boards of two tones
const BRIDGE_INLET_MM = [1.6, 0.2]; // inlet box depth and room past its fitting
const BRIDGE_PIPE_MM = [0.35, 0.3]; // walkway pipe half thickness and rise off the deck
const BRIDGE_JOINT_MM = [2.4, 0.35]; // joint pipe length from the cell edge and half thickness; it lies on the soil
const BRIDGE_CLUTTER = { tuft: 0.45, brick: 0.3, can: 0.35, lump: 2 }; // chances per bed of a tuft, a brick, a tin can; soil lumps per bed
const CAN_MM = [0.6, 1.3]; // tin can radius and height
const BRIDGE_TUFT_OVER_MM = 0.4; // weed tufts stop this far over the rim, under the railing top
const CAN_TONES = ['rust', 'tinGrey', 'tinBlue']; // tin can paints

// A planter on a bridge arch: two narrow beds of scrappy boards along the railings, the railing their fourth side
// axis: 0 the walkway runs along local x, 1 along local y; joined: end bits joined to the next planter; share: width in hundredths
export function bridgeBed(kit, type, seed, axis, joined = 0, share = 30) {
  const own = plotLook(type, seed);
  const frame = frameOf(type);
  const rng = makeRng(mixSeed(own.wearSeed >>> 0, BRIDGE_SALT));
  const style = rng.int(0, BRIDGE_BED_STYLES - 1);
  const other = () => PLOT_TONES[(PLOT_TONES.indexOf(own.tone) + 1 + rng.int(0, PLOT_TONES.length - 2)) % PLOT_TONES.length];
  const wall = frame.wall;
  const rim = BRIDGE_BED_TOP_MM;
  const soil = Math.min(own.soil - PLOT_SOIL_GAP_MM, rim - 0.5);
  const [inEdge, railFace] = bridgeBedSpan(share);
  const [[centerX, centerY]] = kit.cellCenters();
  const at = (along, across) => (axis === 0 ? [centerX + along, centerY + across] : [centerX + across, centerY + along]);
  const part = (group, alongLow, alongHigh, acrossLow, acrossHigh, low, high) => {
    const [first, second] = [at(alongLow, acrossLow), at(alongHigh, acrossHigh)];
    kit.add(group, box(Math.min(first[0], second[0]), Math.min(first[1], second[1]), low, Math.max(first[0], second[0]), Math.max(first[1], second[1]), high));
  };
  const seg = (group, alongA, acrossA, alongB, acrossB, thick, low, high) => kit.add(group, strip(...at(alongA, acrossA), ...at(alongB, acrossB), thick, low, high));
  // Joined ends run on to the cell edge; open ends stop at the frame
  const ends = [joined & 1 ? -EDGE_MM : -frame.far, joined & 2 ? EDGE_MM : frame.far];
  // The wall's walkway face sits in from the bed's edge by a patch and a bow, so nothing reaches the walkway
  const face0 = inEdge + BRIDGE_PATCH[1] + BRIDGE_BOW_MM;
  for (const sign of [-1, 1]) {
    const line = sign * (face0 + wall / 2);
    // Inner wall: boards of mixed length and tone, a little off true, some patched
    for (const [start, end] of pieces(ends[0], ends[1], [], rng, BRIDGE_BOARD_MM)) {
      const tone = rng.chance(ODD_TONE * 2) ? other() : own.tone;
      const [from, to] = [start - (start > ends[0] ? BOARD_OVERLAP_MM : 0), end + (end < ends[1] ? BOARD_OVERLAP_MM : 0)];
      seg(tone, from, line + rng.range(-BRIDGE_BOW_MM, BRIDGE_BOW_MM), to, line + rng.range(-BRIDGE_BOW_MM, BRIDGE_BOW_MM), wall, -BOARD_SINK_MM, rim + rng.range(...BRIDGE_TOP_DROP_MM));
      if (rng.chance(BRIDGE_PATCH[0])) {
        const [length, middle] = [(end - start) * rng.range(0.4, 0.7), (start + end) / 2 + rng.range(-0.4, 0.4)];
        const face = sign * (face0 - BRIDGE_PATCH[1] / 2 - 0.02);
        seg(other(), middle - length / 2, face, middle + length / 2, face, BRIDGE_PATCH[1], BRIDGE_PATCH[2] + rng.range(0, 0.5), BRIDGE_PATCH[3] - rng.range(0, 0.6));
      }
    }
    // End walls on open ends, sometimes two boards of two tones
    for (const [index, end] of ends.entries()) {
      if (joined & (1 << index)) continue;
      const along = end - Math.sign(end) * wall / 2;
      const [near, far] = sign > 0 ? [face0, railFace + SOIL_UNDER_MM] : [-railFace - SOIL_UNDER_MM, -face0];
      if (rng.chance(BRIDGE_SPLIT)) {
        const split = rim * rng.range(0.45, 0.6);
        part(own.tone, along - wall / 2, along + wall / 2, near, far, -BOARD_SINK_MM, split);
        part(other(), along - wall / 2, along + wall / 2, near, far, split - 0.05, rim + rng.range(...BRIDGE_TOP_DROP_MM));
      } else part(own.tone, along - wall / 2, along + wall / 2, near, far, -BOARD_SINK_MM, rim + rng.range(...BRIDGE_TOP_DROP_MM));
      if (style === 1) {
        const [half, rise] = BRIDGE_POST_MM;
        const post = sign * (face0 + half);
        part('woodDark', along - half, along + half, post - half, post + half, -BOARD_SINK_MM, rim + rise);
      }
    }
    if (style === 2) {
      const [thick, over] = BRIDGE_CAP_MM;
      part(other(), ends[0], ends[1], sign * (face0 + wall / 2) - wall / 2 - over, sign * (face0 + wall / 2) + wall / 2 + over, rim, rim + thick);
    }
    // Soil inside, under the rim, a few lumps on it
    const soilEnds = [ends[0] + (joined & 1 ? 0 : wall), ends[1] - (joined & 2 ? 0 : wall)];
    const [soilNear, soilFar] = sign > 0 ? [face0 + wall, railFace + SOIL_UNDER_MM] : [-railFace - SOIL_UNDER_MM, -face0 - wall];
    part('soil', soilEnds[0], soilEnds[1], soilNear, soilFar, 0, soil);
    const middle = sign * (face0 + wall + railFace) / 2;
    const room = (railFace - face0 - wall) / 2;
    for (let lump = 0; lump < BRIDGE_CLUTTER.lump; lump++) {
      const radius = Math.min(room * 0.6, rng.range(LUMP_MM[0], LUMP_MM[1]));
      dome(kit, ...at(rng.range(soilEnds[0] + radius, soilEnds[1] - radius), middle + rng.range(-0.3, 0.3)), radius, soil - 0.1, soil + LUMP_MM[2], rng);
    }
    // Small clutter near the ends, clear of the crop rows: a weed tuft, a brick, a tin can
    const nearEnd = () => (rng.chance(0.5) ? soilEnds[0] + rng.range(0.8, 1.6) : soilEnds[1] - rng.range(0.8, 1.6));
    if (rng.chance(BRIDGE_CLUTTER.tuft)) {
      const [x, y] = at(nearEnd(), sign * (railFace - 0.4));
      for (let blade = rng.int(...TUFT_BLADES); blade > 0; blade--) kit.add(rng.chance(0.5) ? 'plant' : 'plantLight', box(x + rng.range(-0.4, 0.4) - TUFT_MM[2], y + rng.range(-0.3, 0.3) - TUFT_MM[2], soil - 0.1, x + TUFT_MM[2], y + TUFT_MM[2], Math.min(soil + rng.range(TUFT_MM[0], TUFT_MM[1]), rim + BRIDGE_TUFT_OVER_MM)));
    }
    if (rng.chance(BRIDGE_CLUTTER.brick)) {
      const [x, y] = at(nearEnd(), middle);
      kit.add('rust', board(x, y, Math.min(BRICK_MM[0], room * 2), BRICK_MM[1], rng.range(-25, 25) + (axis === 0 ? 0 : 90), true, soil - 0.1, soil - 0.1 + BRICK_MM[2]));
    }
    if (rng.chance(BRIDGE_CLUTTER.can)) {
      const [x, y] = at(nearEnd(), middle + rng.range(-0.3, 0.3));
      const radius = Math.min(CAN_MM[0], room * 0.8);
      kit.add(CAN_TONES[rng.int(0, CAN_TONES.length - 1)], prismZ(round(x, y, radius, radius, 10), soil - 0.1, soil + CAN_MM[1]));
    }
    // Joined ends: a short pipe along the wall's soil side, met by the next planter's half
    for (const [index, end] of ends.entries()) {
      if (!(joined & (1 << index))) continue;
      const [length, half] = BRIDGE_JOINT_MM;
      const height = soil + half - 0.1;
      const face = sign * (face0 + wall + half);
      part('steel', end - Math.sign(end) * length, end, face - half, face + half, height - half, height + half);
      part('steel', end - Math.sign(end) * (length * 0.6) - 0.2, end - Math.sign(end) * (length * 0.6) + 0.2, face - half - 0.12, face + half + 0.12, height - half - 0.12, height + half + 0.12);
    }
  }
  // Inlets on open ends: a tin box under each end inlet spot, and a low pipe across to the far bed
  plotPortSpots(type).forEach(([kind, side, spotShare]) => {
    if (kind !== 'water-in' || (side & 1) !== axis) return;
    const [normalX, normalY] = SIDES[side];
    const along = (spotShare - 0.5) * CELL_MM;
    const point = [normalX * frame.far - normalY * along, normalY * frame.far + normalX * along];
    const [end, across] = axis === 0 ? point : [point[1], point[0]];
    if (Math.abs(across) < BRIDGE_WALK_HALF_MM + PLOT_FITTING_HALF[0] - 1e-6) return;
    if (joined & (end < 0 ? 1 : 2)) return;
    const [depth, room] = BRIDGE_INLET_MM;
    const sign = Math.sign(across);
    const reach = Math.abs(across) - PLOT_FITTING_HALF[0] - room;
    const inner = Math.min(reach, inEdge);
    part('tinGrey', end - Math.sign(end) * depth, end, sign * inner, sign * (face0 + wall), -BOARD_SINK_MM, BRIDGE_INLET_TOP_MM);
    const [half, rise] = BRIDGE_PIPE_MM;
    const pipe = end - Math.sign(end) * depth / 2;
    part('steel', pipe - half, pipe + half, -face0 - wall / 2, face0 + wall / 2, rise - half, rise + half);
  });
}

// A basic plot body from its look seed; bed (render only): neighbour mask, cell and group seeds, the group's lowest slot height
export function plotBed(kit, type, seed, bed = {}) {
  const own = plotLook(type, seed);
  if (type === 'hydro') {
    const rng = makeRng(own.wearSeed);
    kit.slab('concrete', kit.clear, 0, PAVE_MM);
    for (const [centerX, centerY] of kit.cellCenters()) scrappyBed(kit, own, centerX, centerY, rng);
    return;
  }
  const mask = bed.mask || 0;
  const frame = frameOf(type);
  const groupRng = makeRng(mixSeed((bed.group ?? seed) >>> 0, SALT.group));
  const look = { frame, tone: PLOT_TONES[groupRng.int(0, PLOT_TONES.length - 1)], stoneEdge: groupRng.chance(frame.stoneEdge || 0), inside: insideSize(type, bed.group ?? seed) };
  const top = (Number.isFinite(bed.soil) ? Math.min(bed.soil, own.soil) : own.soil) - PLOT_SOIL_GAP_MM;
  for (const [x, y] of kit.cellCenters()) {
    const cell = { x, y, mask, type, seed: mixSeed((bed.cell ?? seed) >>> 0, SALT.cell) >>> 0, shaped: bed.cell !== undefined };
    if (type === 'hydrofull') tankCell(kit, cell, look, top);
    else boxCell(kit, cell, look, own, top);
  }
}
