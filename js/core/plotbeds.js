import { CELL_MM, PIPE_RADIUS_MM, BRIDGE_WALK_HALF_MM, BRIDGE_BED_STYLES, BRIDGE_RIM_MM, BRIDGE_RIM_STEPS, BRIDGE_BED_WALL_MM, BRIDGE_SPLIT, SLOT_RING_REACH, PLOT_FITTING, PLOT_FITTING_HALF, PLOT_LOOK, PLOT_BED, PLOT_TYPES, PLOT_TONES, PLOT_SOIL_GAP_MM, PLOT_MOUND_GAP_MM, PLOT_CORNER_SHARE } from '../config.js';
import { box, prismX, prismY, prismZ, prism } from './kit.js';
import { plotLook, plotPortSpots, bridgeBedSpan, bridgeSoilSpan, bridgeSides, bridgeSoilTop } from './plots.js';
import { makeRng, mixSeed } from './rng.js';
import { PVC_FACE_MM } from './hydroplan.js';
import { asRole, isPvcLook, pvcSetup, linkStubs, portSpotsOf, portEnds, vesselEntry, SCRAPPY_PORT_FACE_MM } from './hydrolooks.js';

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
const GROUND_MM = 0; // hydroponic vessels stand on the surface, no paving (Run M9B)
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
    const floor = GROUND_MM + BRICK_MM[2];
    asRole(kit, 'support', () => { for (const [signX, signY] of corners) brick(kit, centerX + signX * (SCRAPPY_FACE_MM - BRICK_MM[0] / 2), centerY + signY * (SCRAPPY_FACE_MM - BRICK_MM[1]), GROUND_MM, tilt()); });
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
    const pallet = GROUND_MM + VESSEL_LIFT_MM;
    const runner = GROUND_MM + VESSEL_LIFT_MM / 2;
    const was = kit.role;
    kit.role = 'support';
    for (const offset of [-0.66, 0, 0.66]) kit.add('woodDark', box(centerX - SCRAPPY_FACE_MM, centerY + offset * SCRAPPY_FACE_MM - 0.6, GROUND_MM, centerX + SCRAPPY_FACE_MM, centerY + offset * SCRAPPY_FACE_MM + 0.6, runner));
    for (let slat = 0; slat < 5; slat++) {
      const x = centerX - SCRAPPY_FACE_MM + ((slat + 0.5) * (SCRAPPY_FACE_MM * 2)) / 5;
      kit.add('woodPale', box(x - SCRAPPY_FACE_MM / 6, centerY - SCRAPPY_FACE_MM, runner, x + SCRAPPY_FACE_MM / 6, centerY + SCRAPPY_FACE_MM, pallet));
    }
    kit.role = was;
    const colours = rng.chance(0.5) ? ['paintTeal', 'tinBlue'] : ['tinBlue', 'paintRose'];
    const tube = (top - pallet) / 3;
    kit.add(colours[1], prismZ(round(centerX, centerY, SCRAPPY_FACE_MM - 0.2, SCRAPPY_FACE_MM - 0.2), pallet, pallet + 0.4));
    for (let ring = 0; ring < 3; ring++) {
      const swell = ring === 1 ? 0 : 0.25;
      kit.add(colours[ring % 2], prismZ(round(centerX, centerY, SCRAPPY_FACE_MM - swell, SCRAPPY_FACE_MM - swell), pallet + tube * ring, pallet + tube * (ring + 1)));
    }
    for (const colour of colours) kit.cut(prismZ(round(centerX, centerY, half - wall - 0.4, half - wall - 0.4), pallet + 0.4, top + 1), colour);
    kit.add('water', prismZ(round(centerX, centerY, half - wall - 0.4, half - wall - 0.4), pallet + 0.4, soil));
    return;
  }
  if (kind === 'twin') {
    // Two bathtubs side by side, one per column of slots, joined by two small pipes
    const enamel = TUBS[rng.int(0, TUBS.length - 1)];
    const feet = GROUND_MM + VESSEL_LIFT_MM;
    const column = (half - wall) / 2;
    for (const sign of [-1, 1]) {
      const [near, far] = [centerX + sign * TWIN_GAP_MM, centerX + sign * SCRAPPY_FACE_MM];
      const [lowX, highX] = [Math.min(near, far), Math.max(near, far)];
      const middleX = (lowX + highX) / 2;
      for (const [x, signY] of [[lowX + 0.9, 1], [lowX + 0.9, -1], [highX - 0.9, 1], [highX - 0.9, -1]]) asRole(kit, 'support', () => kit.add('steel', box(x - 0.4, centerY + signY * (SCRAPPY_FACE_MM - 1.4) - 0.4, GROUND_MM, x + 0.4, centerY + signY * (SCRAPPY_FACE_MM - 1.4) + 0.4, feet + 0.3)));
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
    const feet = GROUND_MM + VESSEL_LIFT_MM;
    for (const [signX, signY] of corners) asRole(kit, 'support', () => kit.add('steel', box(centerX + signX * (SCRAPPY_FACE_MM - 2) - 0.5, centerY + signY * (SCRAPPY_FACE_MM - 1.6) - 0.5, GROUND_MM, centerX + signX * (SCRAPPY_FACE_MM - 2) + 0.5, centerY + signY * (SCRAPPY_FACE_MM - 1.6) + 0.5, feet + 0.3)));
    kit.add(enamel, prismZ(rounded(centerX, centerY, SCRAPPY_FACE_MM, SCRAPPY_FACE_MM, TUB_BEND_MM), feet, top));
    kit.cut(prismZ(rounded(centerX, centerY, halfX - wall, halfY - wall, 1.8), feet + wall, top + 1), enamel);
    kit.add('water', prismZ(rounded(centerX, centerY, halfX - wall, halfY - wall, 1.8), feet + wall, soil));
    // An old tap at one end
    const end = rng.chance(0.5) ? 1 : -1;
    const tap = (halfX - wall + SCRAPPY_FACE_MM) / 2;
    kit.add('steel', box(centerX + end * tap - 0.35, centerY - 0.35, top - 0.2, centerX + end * tap + 0.35, centerY + 0.35, top + 1.4));
    kit.add('steel', box(centerX + end * (tap - 1.0) - 0.25, centerY - 0.25, top + 1.0, centerX + end * (tap + 0.2) + 0.25, centerY + 0.25, top + 1.4));
    return;
  }
  const paint = BARRELS[rng.int(0, BARRELS.length - 1)];
  const radius = half * 0.96;
  const floor = GROUND_MM + BRICK_MM[2];
  asRole(kit, 'support', () => { for (const offset of [-0.5, 0, 0.5]) brick(kit, centerX + offset * SCRAPPY_FACE_MM, centerY, GROUND_MM, 90 + tilt()); });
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
  for (let corner = 0; corner < 4; corner++) {
    const reach = frame.far - LEG_MM[1] - (plans[corner] ? plans[corner].size / 2 : 0);
    const [x, y] = pair(cell, corner, reach, corner + 1, reach);
    asRole(kit, 'support', () => kit.add('steel', box(x - LEG_MM[0], y - LEG_MM[0], GROUND_MM, x + LEG_MM[0], y + LEG_MM[0], legTop + 0.2)));
  }
  const inside = ring(cell, frame.near, plans, frame);
  kit.add('steel', prismZ(ring(cell, frame.far, plans, frame), legTop, frame.top));
  // Inside corners fill with a steel wedge on the tank's outside
  for (const entry of insideCorners(cell, frame)) insidePart(kit, cell, entry, frame, look.inside, legTop, frame.top, 'steel', null);
  kit.cut(prismZ(inside, floor, frame.top + 1), 'steel');
  kit.add('water', prismZ(inside, floor, top));
}

const BRIDGE_POST_MM = [0.45, 0.3]; // bridge bed corner post half width and most rise over its rim
const BRIDGE_CAP_MM = [0.3, 0.2]; // bridge bed cap board thickness and overhang
const BRIDGE_TOP_MM = 5.9; // nothing on a bridge bed rises past this, under the 6 mm railing top
const BRIDGE_SALT = 0xb41d; // keeps the bridge bed style roll apart
const BRIDGE_SLANT_SALT = 0x5a17; // keeps each bed's slant roll apart
const BRIDGE_SLANT_DEG = 3; // most a bed's rim slants along its length
const BRIDGE_SLANT_DROP_MM = 0.6; // most a slanted rim drops below its rim height
const BRIDGE_BOARD_MM = PLOT_BED.planter.board; // bridge bed plank length range, the planter box's boards
const BRIDGE_COURSES = [2, 3]; // planks stacked up a bed side
const BRIDGE_COURSE_SPREAD = [0.7, 1.3]; // relative heights of the stacked planks
const BRIDGE_COURSE_OUT_MM = [0, 0.18]; // a plank course stands this far proud toward the walkway
const BRIDGE_COURSE_LAP_MM = 0.04; // a course overlaps the one under it
const BRIDGE_WAVER_MM = 0.14; // the top plank's ends waver this much off the rim
const BRIDGE_END_STAGGER_MM = 0.3; // plank ends at a cut end stop unevenly by up to this
const BRIDGE_ASKEW = [0.45, 0.35]; // chance a bed has one plank knocked askew, and most it lifts at one end
const BRIDGE_ASKEW_OUT_MM = 0.06; // an askew plank stands this much prouder
const BRIDGE_ODD_TONE = 0.3; // chance a plank is another wood tone
const BRIDGE_WALL_SALT = 0x3a11; // keeps each bed wall's layout roll apart
const BRIDGE_WALL_LAYOUTS = ['h', 'mixed', 'v', 'hv', 'vh']; // horizontal only, horizontal and upright sections, upright only, uprights outside horizontals, horizontals outside uprights
const BRIDGE_WALL_SECTIONS = [1, 3]; // sections per bed wall, each turned on its own
const BRIDGE_WALL_TURN_DEG = 7; // most a wall section turns from above
const BRIDGE_BOARD_TURN_DEG = 1.5; // most an upright board turns off its section
const BRIDGE_VBOARD_MM = PLOT_BED.planter.board; // upright board width range, the planter box's boards
const BRIDGE_LAYER_MM = 0.18; // outer layer board thickness
const BRIDGE_SLAT = 0.18; // chance a plank is a reused pallet slat or crate side
const BRIDGE_CRATE_TONES = ['paintTeal', 'paintRose', 'paintOchre']; // old crate side paints
const BRIDGE_NAILS = 0.3; // chance a plain plank shows its nail heads
const BRIDGE_NAIL_MM = 0.09; // nail head half size
const BRIDGE_NAIL_IN_MM = 0.35; // nail heads sit this far in from a plank end
const BRIDGE_BATTEN = [0.5, 8, 0.55, 0.9]; // chance of a batten on a long bed, shortest bed length, width, most lean along
const BRIDGE_STRAP = 0.3; // chance of a steel strap over a bed's planks
const BRIDGE_STRAP_MM = 0.14; // strap half width
const BRIDGE_PROUD_MM = 0.16; // battens and straps stand this far proud of the planks
const BRIDGE_END_SPLIT = 0.5; // chance an end wall is two planks, else three
const BRIDGE_SOIL_UNDER_MM = 0.4; // soil top under a bed's lowest rim
const BRIDGE_MOUND_FROM_MM = 0.15; // a side's soil this far under its crops gets a mound under each slot
const BRIDGE_PIPE_LIFT_MM = 0.05; // the walkway pipe sits this far off the deck
const BRIDGE_CROSS_IN_MM = 1.2; // the walkway pipe sits this far inside an open end wall
const BRIDGE_LINK_Z_MM = 1.6; // pipe between two beds on one side, centre height
const BRIDGE_PIPE_SIDES = 12; // facets round a bed pipe
const BRIDGE_CLUTTER = { walk: 0.55, end: 0.5, tuft: 0.35, lump: 2, tries: 6 }; // chances per bed side of walkway clutter, clutter before an open end, a soil tuft; soil lumps per bed; spots tried
const BRIDGE_SMALL_BAND = 0.3; // small clutter keeps to this outer share of each half of the walkway
const BRIDGE_BIG = { chance: 0.45, reach: 0.7, along: [2.2, 3.4] }; // chance of one big piece, most share of half the walkway it takes (small clutter takes the rest of a half), length range
const BRIDGE_PORT_KEEP_MM = 0.6; // clutter stays this far past a port spot's ring
const CAN_MM = [0.6, 1.3]; // tin can radius and height
const CAN_BIG_MM = [0.85, 1.6, 0.7]; // watering can radius, height, spout reach past the body
const SACK_MM = [3.2, 1.6]; // fertiliser sack height and foot depth
const SACK_TONES = ['clothTeal', 'paintRose', 'tarpMustard', 'woodPale']; // sack colours
const SEEDBOX_MM = [1.8, 1.3, 0.14]; // seed box depth, height, side thickness
const PACKET_TONES = ['paintRose', 'paintTeal', 'paintOchre', 'signGreen']; // seed packet colours
const DIRT_MM = 1.1; // dirt pile height
const DIRT_REACH = 2.3; // a dirt pile reaches this many radii across, its lumpy edge included
const BRIDGE_TUFT_OVER_MM = 0.3; // weed tufts stop this far over the rim, under the railing top
const CAN_TONES = ['rust', 'tinGrey', 'tinBlue']; // tin can paints
const LINE_PIPE = 'linePipe'; // group of bed pipes, drawn like water lines

// Round section for a bed pipe
const pipeSection = (centerA, centerZ) => Array.from({ length: BRIDGE_PIPE_SIDES }, (unused, side) => [centerA + PIPE_RADIUS_MM * Math.cos((side / BRIDGE_PIPE_SIDES) * Math.PI * 2), centerZ + PIPE_RADIUS_MM * Math.sin((side / BRIDGE_PIPE_SIDES) * Math.PI * 2)]);

// Rim top of a bridge bed from its seeded step
const bridgeRim = (step) => BRIDGE_RIM_MM[0] + (step * (BRIDGE_RIM_MM[1] - BRIDGE_RIM_MM[0])) / (BRIDGE_RIM_STEPS - 1);

// Shown inlet spots on one end of a bridge planter's walkway: across offsets, mm
function endInlets(type, axis, endSign) {
  return plotPortSpots(type).flatMap(([kind, side, spotShare]) => {
    if (kind !== 'water-in' || (side & 1) !== axis) return [];
    const [normalX, normalY] = SIDES[side];
    const along = (spotShare - 0.5) * CELL_MM;
    const point = [normalX * EDGE_MM - normalY * along, normalY * EDGE_MM + normalX * along];
    const [end, across] = axis === 0 ? point : [point[1], point[0]];
    return Math.sign(end) === endSign && Math.abs(across) >= BRIDGE_WALK_HALF_MM + PLOT_FITTING_HALF[0] - 1e-6 ? [across] : [];
  });
}

// Beds on one side of the walkway in this cell: from, to, rim, and what closes each end (open, cut or nothing)
function sideBeds(side, ends, joined, gap) {
  const close = (bit) => (joined & bit ? null : 'open');
  const { cut, rims } = side;
  if (cut === null) return [{ from: ends[0], to: ends[1], rim: bridgeRim(rims[0]), low: close(1), high: close(2) }];
  const beds = [];
  if (cut > ends[0] + gap) beds.push({ from: ends[0], to: cut - gap, rim: bridgeRim(rims[0]), low: close(1), high: 'cut' });
  if (cut < ends[1] - gap) beds.push({ from: cut + gap, to: ends[1], rim: bridgeRim(rims[1]), low: 'cut', high: close(2) });
  return beds;
}

// A bed's seeded slant: its rim drops away from its high end, never more than BRIDGE_SLANT_DROP_MM
function slanted(bed, seed, sideIndex, bedIndex) {
  const rng = makeRng(mixSeed(seed >>> 0, BRIDGE_SLANT_SALT + sideIndex * 4 + bedIndex));
  const tilt = Math.tan((BRIDGE_SLANT_DEG * Math.PI) / 180) * rng.range(-1, 1);
  const high = tilt > 0 ? bed.from : bed.to;
  return { ...bed, rimAt: (along) => bed.rim - Math.min(BRIDGE_SLANT_DROP_MM, Math.abs(tilt) * Math.abs(along - high)) };
}

// Every bed of a bridge planter, both sides, with its slant; ends: joined ends run to the cell edge, open ends stop at the frame
function bridgePlan(type, seed, joined, code) {
  const frame = frameOf(type);
  const ends = [joined & 1 ? -EDGE_MM : -frame.far, joined & 2 ? EDGE_MM : frame.far];
  const sides = bridgeSides(code) || [0, 1].map(() => ({ cut: null, rims: [0, 0] }));
  return { ends, beds: sides.map((side, sideIndex) => sideBeds(side, ends, joined, BRIDGE_SPLIT[1] / 2).map((bed, bedIndex) => slanted(bed, seed, sideIndex, bedIndex))) };
}

// Across offset of a bridge bed's middle, inner wall face to railing face, mm off the walkway's middle
function bedMiddle(share) {
  const [inEdge, railFace] = bridgeBedSpan(share);
  const [, bow, patch] = BRIDGE_BED_WALL_MM;
  return (inEdge + patch + bow + railFace) / 2;
}

// A bridge inlet's spot: centred on its own bed's outer end face, at the middle of that end's wall height
// endIndex: 0 the low end, 1 the high end; sign: the side of the walkway; across and z in mm, null when no bed ends there
export function bridgeInletSpot(type, seed, joined, share, code, endIndex, sign) {
  if (joined & (1 << endIndex)) return null;
  const { ends, beds } = bridgePlan(type, seed, joined, code);
  const side = beds[sign < 0 ? 0 : 1];
  const bed = endIndex === 0 ? side[0] : side[side.length - 1];
  if (!bed || (endIndex === 0 ? bed.low : bed.high) !== 'open') return null;
  return { across: sign * bedMiddle(share), z: bed.rimAt(ends[endIndex]) / 2 };
}

// A planter on a bridge arch: a bed of scrappy planks along each railing, the railing its fourth side, a walkway between
// axis: 0 the walkway runs along local x, 1 along local y; joined: end bits joined to the next planter; share: width in hundredths; code: the row's bed code
export function bridgeBed(kit, type, seed, axis, joined = 0, share = 38, code = 0) {
  const own = plotLook(type, seed);
  const frame = frameOf(type);
  const rng = makeRng(mixSeed(own.wearSeed >>> 0, BRIDGE_SALT));
  const style = rng.int(0, BRIDGE_BED_STYLES - 1);
  const other = () => PLOT_TONES[(PLOT_TONES.indexOf(own.tone) + 1 + rng.int(0, PLOT_TONES.length - 2)) % PLOT_TONES.length];
  const [wall, bow, patch] = BRIDGE_BED_WALL_MM;
  const [inEdge, railFace] = bridgeBedSpan(share);
  const [soilNear] = bridgeSoilSpan(share);
  const face0 = inEdge + patch + bow;
  const line = face0 + wall / 2;
  const pitch = own.half - own.wall;
  const [[centerX, centerY]] = kit.cellCenters();
  const at = (along, across) => (axis === 0 ? [centerX + along, centerY + across] : [centerX + across, centerY + along]);
  const part = (group, alongLow, alongHigh, acrossLow, acrossHigh, low, high) => {
    const [first, second] = [at(alongLow, acrossLow), at(alongHigh, acrossHigh)];
    kit.add(group, box(Math.min(first[0], second[0]), Math.min(first[1], second[1]), low, Math.max(first[0], second[0]), Math.max(first[1], second[1]), high));
  };
  // A profile in (along, z) swept across, and one in (across, z) swept along; both counter-clockwise
  const sweepAcross = (group, poly, acrossLow, acrossHigh) => kit.add(group, axis === 0 ? prismY(poly.map(([a, z]) => [centerX + a, z]), centerY + Math.min(acrossLow, acrossHigh), centerY + Math.max(acrossLow, acrossHigh)) : prismX(poly.map(([a, z]) => [centerY + a, z]), centerX + Math.min(acrossLow, acrossHigh), centerX + Math.max(acrossLow, acrossHigh)));
  const sweepAlong = (group, poly, alongLow, alongHigh) => kit.add(group, axis === 0 ? prismX(poly.map(([c, z]) => [centerY + c, z]), centerX + alongLow, centerX + alongHigh) : prismY(poly.map(([c, z]) => [centerX + c, z]), centerY + alongLow, centerY + alongHigh));
  // A profile in (along, z) swept across, turned from above about a pivot
  const sweepTurned = (group, poly, acrossLow, acrossHigh, turn, pivotAlong, pivotAcross) => {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const [alongX, alongY, acrossX, acrossY] = axis === 0 ? [1, 0, 0, 1] : [0, 1, 1, 0];
    const [originX, originY] = at(pivotAlong, pivotAcross);
    const turnedAlong = [cos * alongX + sin * acrossX, cos * alongY + sin * acrossY, 0];
    const turnedAcross = [-sin * alongX + cos * acrossX, -sin * alongY + cos * acrossY, 0];
    kit.add(group, prism([originX, originY, 0], turnedAlong, [0, 0, 1], turnedAcross, poly.map(([along, z]) => [along - pivotAlong, z]), Math.min(acrossLow, acrossHigh) - pivotAcross, Math.max(acrossLow, acrossHigh) - pivotAcross));
  };
  // One bed wall from its own roll: horizontal, mixed sections, vertical, or two layers; each section turned a little from above
  const bridgeWall = (boards, { from, to, rimAt, sideIndex, bedIndex, inner, face0, wall }) => {
    const wallRng = makeRng(mixSeed(seed >>> 0, BRIDGE_WALL_SALT + sideIndex * 4 + bedIndex));
    const layout = BRIDGE_WALL_LAYOUTS[wallRng.int(0, BRIDGE_WALL_LAYOUTS.length - 1)];
    const count = layout === 'mixed' ? wallRng.int(2, BRIDGE_WALL_SECTIONS[1]) : wallRng.int(...BRIDGE_WALL_SECTIONS);
    const cuts = [from, ...Array.from({ length: count - 1 }, (unused, index) => from + ((to - from) * (index + 1 + wallRng.range(-0.25, 0.25))) / count), to];
    const startsLevel = wallRng.chance(0.5);
    const toneOf = () => (wallRng.chance(BRIDGE_ODD_TONE) ? PLOT_TONES[(PLOT_TONES.indexOf(own.tone) + 1 + wallRng.int(0, PLOT_TONES.length - 2)) % PLOT_TONES.length] : own.tone);
    const proudest = Math.max(0, ...boards.map((board) => board.stand));
    for (let index = 0; index < count; index++) {
      const [low, high] = [cuts[index], cuts[index + 1]];
      const kind = layout === 'mixed' ? ((index % 2 === 0) === startsLevel ? 'h' : 'v') : layout;
      const turn = (wallRng.range(-1, 1) * BRIDGE_WALL_TURN_DEG * Math.PI) / 180;
      const [pivotAlong, pivotAcross] = [(low + high) / 2, inner(face0 + wall / 2)];
      // Main layer on the wall line; an outer layer stands on its walkway face
      const outerLevel = kind === 'vh';
      if (kind !== 'v') {
        for (const board of boards) {
          const [boardLow, boardHigh] = [Math.max(board.from, low), Math.min(board.to, high)];
          if (boardHigh - boardLow < 0.05) continue;
          const stand = outerLevel ? 0 : board.stand;
          const across = outerLevel ? [inner(face0 - BRIDGE_LAYER_MM), inner(face0)] : [inner(face0 - stand), inner(face0 - stand + wall)];
          sweepTurned(board.tone, board.profile(boardLow, boardHigh), ...across, turn, pivotAlong, pivotAcross);
          // Nail heads near the board's ends, on the walkway face
          if (!board.nailed || boardHigh - boardLow < BRIDGE_NAIL_IN_MM * 3) continue;
          const face = outerLevel ? face0 - BRIDGE_LAYER_MM : face0 - stand;
          for (const nail of [boardLow + BRIDGE_NAIL_IN_MM, boardHigh - BRIDGE_NAIL_IN_MM]) {
            const [bottom, top] = [board.profile(nail, nail)[0][1], board.profile(nail, nail)[2][1]];
            const middleZ = (bottom + top) / 2;
            sweepTurned('steel', [[nail - BRIDGE_NAIL_MM, middleZ - BRIDGE_NAIL_MM], [nail + BRIDGE_NAIL_MM, middleZ - BRIDGE_NAIL_MM], [nail + BRIDGE_NAIL_MM, middleZ + BRIDGE_NAIL_MM], [nail - BRIDGE_NAIL_MM, middleZ + BRIDGE_NAIL_MM]], inner(face - BRIDGE_NAIL_MM / 2), inner(face + 0.02), turn, pivotAlong, pivotAcross);
          }
        }
      }
      if (kind === 'h') continue;
      // Upright boards side by side, each a touch off the section's line
      const across = kind === 'hv' ? [inner(face0 - proudest - BRIDGE_LAYER_MM), inner(face0 - proudest)] : [inner(face0), inner(face0 + wall)];
      for (let left = low; high - left > 0.05;) {
        const right = Math.min(high, left + wallRng.range(...BRIDGE_VBOARD_MM));
        const middle = (left + right) / 2;
        // The board's middle on the turned section, then its own small turn about it
        const along = pivotAlong + (middle - pivotAlong) * Math.cos(turn);
        const shift = (middle - pivotAlong) * Math.sin(turn);
        const top = Math.min(rimAt(middle) + wallRng.range(-BRIDGE_WAVER_MM, BRIDGE_WAVER_MM / 2), BRIDGE_TOP_MM);
        const half = (right - left) / 2;
        const boardTurn = turn + (wallRng.range(-1, 1) * BRIDGE_BOARD_TURN_DEG * Math.PI) / 180;
        sweepTurned(toneOf(), [[along - half, -BOARD_SINK_MM], [along + half, -BOARD_SINK_MM], [along + half, top], [along - half, top]], across[0] + shift, across[1] + shift, boardTurn, along, pivotAcross + shift);
        left = right;
      }
    }
  };
  // Round pipes along the walkway or across it, the water line's own size
  const pipeAlong = (from, to, across, z) => kit.add(LINE_PIPE, axis === 0 ? prismX(pipeSection(centerY + across, z), centerX + from, centerX + to) : prismY(pipeSection(centerX + across, z), centerY + from, centerY + to));
  const pipeAcross = (from, to, along, z) => kit.add(LINE_PIPE, axis === 0 ? prismY(pipeSection(centerX + along, z), centerY + from, centerY + to) : prismX(pipeSection(centerY + along, z), centerX + from, centerX + to));
  // A slot ring's reach along the walkway, so soil props keep off every crop
  const offSlots = (along, radius) => [-pitch / 2, pitch / 2].every((middle) => Math.abs(along - middle) >= SLOT_RING_REACH * pitch + radius);
  const { ends, beds } = bridgePlan(type, seed, joined, code);
  const inlets = [-1, 1].map((endSign, index) => (joined & (1 << index) ? [] : endInlets(type, axis, endSign)));
  // Inlets sit on the middle of their bed's end wall; clutter keeps off these spots
  const inletSpots = inlets.map((list) => list.map((across) => Math.sign(across) * bedMiddle(share)));
  // The walkway pipe: low across the deck inside the first open end with an inlet, out of both inner walls
  const crossEnd = [0, 1].find((index) => inlets[index].length > 0);
  const crossAt = crossEnd === undefined ? null : ends[crossEnd] - Math.sign(ends[crossEnd]) * (wall + BRIDGE_CROSS_IN_MM);
  if (crossAt !== null) pipeAcross(-line, line, crossAt, PIPE_RADIUS_MM + BRIDGE_PIPE_LIFT_MM);
  const [postHalf, postRise] = BRIDGE_POST_MM;
  const taken = [[], []];
  [-1, 1].forEach((sign, sideIndex) => {
    const soilTop = bridgeSoilTop(seed, sideIndex);
    for (const bed of beds[sideIndex]) {
      const { from, to, rimAt } = bed;
      const crops = own.soil - PLOT_SOIL_GAP_MM;
      const soil = Math.min(soilTop, crops, Math.min(rimAt(from), rimAt(to)) - BRIDGE_SOIL_UNDER_MM);
      const inner = (across) => sign * across;
      // Courses: two or three planks stacked along the side, each its own height, stand-off and joints; drawn below by the wall's layout
      const count = rng.int(...BRIDGE_COURSES);
      const weights = Array.from({ length: count }, () => rng.range(...BRIDGE_COURSE_SPREAD));
      const total = weights.reduce((sum, value) => sum + value, 0);
      const splits = weights.reduce((list, value) => [...list, list[list.length - 1] + value / total], [0]);
      const askew = rng.chance(BRIDGE_ASKEW[0]) ? rng.int(0, count - 1) : -1;
      let proud = 0;
      const boards = [];
      for (let course = 0; course < count; course++) {
        const out = rng.range(...BRIDGE_COURSE_OUT_MM);
        proud = Math.max(proud, out);
        const stagger = () => rng.range(-BRIDGE_END_STAGGER_MM / 3, BRIDGE_END_STAGGER_MM);
        const start = from - (bed.low === 'open' ? 0 : bed.low ? stagger() * 0.5 : 0);
        const end = to + (bed.high === 'open' ? 0 : bed.high ? stagger() * 0.5 : 0);
        const parts = pieces(start, end, [], rng, BRIDGE_BOARD_MM);
        const tilted = askew === course ? rng.int(0, parts.length - 1) : -1;
        parts.forEach(([boardFrom, boardTo], index) => {
          if (boardFrom > start) boardFrom -= BOARD_OVERLAP_MM;
          if (boardTo < end) boardTo += BOARD_OVERLAP_MM;
          const lowAt = (along) => (course === 0 ? -BOARD_SINK_MM : rimAt(along) * splits[course] - BRIDGE_COURSE_LAP_MM);
          const waver = course === count - 1 ? [rng.range(-BRIDGE_WAVER_MM, BRIDGE_WAVER_MM / 2), rng.range(-BRIDGE_WAVER_MM, BRIDGE_WAVER_MM / 2)] : [0, 0];
          // A board knocked askew lifts one end and stands a little proud
          const lift = index === tilted ? rng.range(0.4, 1) * BRIDGE_ASKEW[1] : 0;
          const [liftFrom, liftTo] = rng.chance(0.5) ? [lift, 0] : [0, lift];
          const stand = out + (lift > 0 ? BRIDGE_ASKEW_OUT_MM : 0);
          const slat = rng.chance(BRIDGE_SLAT);
          const tone = slat ? (rng.chance(0.5) ? BRIDGE_CRATE_TONES[rng.int(0, BRIDGE_CRATE_TONES.length - 1)] : 'woodPale') : rng.chance(BRIDGE_ODD_TONE) ? other() : own.tone;
          const nailed = slat || rng.chance(BRIDGE_NAILS);
          // Lift and waver run straight from one end to the other, so a cut piece keeps the board's line
          const share = (along) => (boardTo > boardFrom ? (along - boardFrom) / (boardTo - boardFrom) : 0);
          const raise = (along) => liftFrom + (liftTo - liftFrom) * share(along);
          const topAt = (along) => Math.min(rimAt(along) * splits[course + 1] + waver[0] + (waver[1] - waver[0]) * share(along) + raise(along), BRIDGE_TOP_MM);
          boards.push({ from: boardFrom, to: boardTo, stand, tone, nailed, profile: (low, high) => [[low, lowAt(low) + raise(low)], [high, lowAt(high) + raise(high)], [high, topAt(high)], [low, topAt(low)]] });
        });
      }
      bridgeWall(boards, { from, to, rimAt, sideIndex, bedIndex: beds[sideIndex].indexOf(bed), inner, face0, wall });
      // Corner posts inside each closed end, the boards nailed to them
      const postTop = (along) => Math.min(rimAt(along) + (style === 1 ? postRise : rng.range(-0.1, postRise / 2)), BRIDGE_TOP_MM);
      for (const [edge, closed] of [[from, bed.low], [to, bed.high]]) {
        if (!closed) continue;
        const back = edge === from ? 1 : -1;
        const near = edge + back * (closed === 'open' ? wall : 0);
        part(rng.chance(0.5) ? 'woodDark' : own.tone, Math.min(near, near + back * postHalf * 2), Math.max(near, near + back * postHalf * 2), inner(face0 + wall), inner(face0 + wall + postHalf * 2), -BOARD_SINK_MM, postTop(edge));
      }
      // End walls: planks across from the inner wall to the railing; an open end's face stays flat round its inlet
      for (const [edge, closed] of [[from, bed.low], [to, bed.high]]) {
        if (!closed) continue;
        const out = edge === from ? -1 : 1;
        const [alongLow, alongHigh] = [Math.min(edge, edge - out * wall), Math.max(edge, edge - out * wall)];
        const rimHere = rimAt(edge);
        const across = (rng.chance(BRIDGE_END_SPLIT) ? [0, rng.range(0.42, 0.58), 1] : [0, rng.range(0.3, 0.4), rng.range(0.62, 0.72), 1]);
        for (let course = 0; course < across.length - 1; course++) {
          const low = course === 0 ? -BOARD_SINK_MM : rimHere * across[course] - BRIDGE_COURSE_LAP_MM;
          const top = course === across.length - 2 ? Math.min(rimHere + rng.range(-BRIDGE_WAVER_MM, BRIDGE_WAVER_MM / 2), BRIDGE_TOP_MM) : rimHere * across[course + 1];
          const short = course === across.length - 2 && closed !== 'open' ? rng.range(0, BRIDGE_END_STAGGER_MM) : 0;
          const tone = rng.chance(BRIDGE_ODD_TONE) ? other() : own.tone;
          const [acrossLow, acrossHigh] = [inner(face0), inner(railFace + SOIL_UNDER_MM - short)];
          part(tone, alongLow, alongHigh, Math.min(acrossLow, acrossHigh), Math.max(acrossLow, acrossHigh), low, top);
        }
        // Two beds on one side share water through a short pipe straight out of both end walls
        if (closed === 'cut') pipeAlong(Math.min(edge - (out * wall) / 2, edge + (out * BRIDGE_SPLIT[1]) / 2), Math.max(edge - (out * wall) / 2, edge + (out * BRIDGE_SPLIT[1]) / 2), sign * (soilNear + railFace) / 2, BRIDGE_LINK_Z_MM);
      }
      // A cross batten or a strap over the courses on longer beds, or a cap board
      const length = to - from;
      const fixAt = (keep) => freeSpot(rng, from + keep, to - keep, () => true);
      const face = face0 - proud;
      if (length > BRIDGE_BATTEN[1] && rng.chance(BRIDGE_BATTEN[0])) {
        const spot = fixAt(1.2);
        if (spot !== null) {
          const lean = rng.chance(0.5) ? rng.range(-1, 1) * BRIDGE_BATTEN[3] : 0;
          const [low, high] = [0.35, rimAt(spot) - 0.25];
          const half = BRIDGE_BATTEN[2] / 2;
          sweepAcross(other(), [[spot - half - lean, low], [spot + half - lean, low], [spot + half + lean, high], [spot - half + lean, high]], inner(face - BRIDGE_PROUD_MM), inner(face + 0.02));
        }
      }
      if (rng.chance(BRIDGE_STRAP)) {
        const spot = fixAt(0.8);
        if (spot !== null) part('steel', spot - BRIDGE_STRAP_MM, spot + BRIDGE_STRAP_MM, inner(face - BRIDGE_PROUD_MM / 2), inner(face0 + wall + 0.02), 0.2, rimAt(spot) - 0.1);
      }
      if (style === 2) {
        const [thick, over] = BRIDGE_CAP_MM;
        const capFrom = from + rng.range(0, 0.6);
        const capTo = to - rng.range(0, 0.6);
        sweepAcross(other(), [[capFrom, rimAt(capFrom)], [capTo, rimAt(capTo)], [capTo, Math.min(rimAt(capTo) + thick, BRIDGE_TOP_MM)], [capFrom, Math.min(rimAt(capFrom) + thick, BRIDGE_TOP_MM)]], inner(face0 - over), inner(face0 + wall + over));
      }
      // Soil inside, under the rim, its height this side's own, a few lumps on it
      const soilEnds = [from + (bed.low ? wall : 0), to - (bed.high ? wall : 0)];
      const [soilLow, soilHigh] = sign > 0 ? [soilNear, railFace + SOIL_UNDER_MM] : [-railFace - SOIL_UNDER_MM, -soilNear];
      part('soil', soilEnds[0], soilEnds[1], soilLow, soilHigh, 0, soil);
      const middle = (sign * (soilNear + railFace)) / 2;
      const room = (railFace - soilNear) / 2;
      // Where this side's soil sits low, a mound under each slot holds its crop
      if (crops - soil > BRIDGE_MOUND_FROM_MM) {
        for (const slotAlong of [-pitch / 2, pitch / 2]) {
          if (slotAlong < soilEnds[0] || slotAlong > soilEnds[1]) continue;
          dome(kit, ...at(slotAlong, middle), Math.min(room * 0.8, pitch * MOUND_SHARE), soil - 0.05, crops, rng);
        }
      }
      for (let lump = 0; lump < BRIDGE_CLUTTER.lump && soilEnds[1] - soilEnds[0] > 3; lump++) {
        const radius = Math.min(room * 0.6, rng.range(LUMP_MM[0], LUMP_MM[1]));
        dome(kit, ...at(rng.range(soilEnds[0] + radius, soilEnds[1] - radius), middle + rng.range(-0.3, 0.3)), radius, soil - 0.1, soil + LUMP_MM[2], rng);
      }
      // A weed tuft against the railing, off every slot ring
      if (rng.chance(BRIDGE_CLUTTER.tuft)) {
        const spot = freeSpot(rng, soilEnds[0] + 0.5, soilEnds[1] - 0.5, (along) => offSlots(along, 0.6));
        if (spot !== null) {
          const [x, y] = at(spot, sign * (railFace - 0.4));
          for (let blade = rng.int(...TUFT_BLADES); blade > 0; blade--) kit.add(rng.chance(0.5) ? 'plant' : 'plantLight', box(x + rng.range(-0.4, 0.4) - TUFT_MM[2], y + rng.range(-0.3, 0.3) - TUFT_MM[2], soil - 0.1, x + TUFT_MM[2], y + TUFT_MM[2], Math.min(soil + rng.range(TUFT_MM[0], TUFT_MM[1]), Math.min(rimAt(spot), BRIDGE_RIM_MM[1]) + BRIDGE_TUFT_OVER_MM)));
        }
      }
    }
  });
  // Walkway clutter: sometimes one big piece leaning on a bed, reaching at most BRIDGE_BIG_REACH of the half walkway
  const walkFrom = ends[0] + (joined & 1 ? 0.5 : wall + 0.3);
  const walkTo = ends[1] - (joined & 2 ? 0.5 : wall + 0.3);
  const clearOfPipe = (along, halfAlong) => crossAt === null || Math.abs(along - crossAt) >= PIPE_RADIUS_MM + halfAlong + 0.3;
  const clearOf = (list, along, halfAlong) => list.every(([low, high]) => along + halfAlong + 0.2 <= low || along - halfAlong - 0.2 >= high);
  if (rng.chance(BRIDGE_BIG.chance)) {
    const sideIndex = rng.int(0, 1);
    const sign = sideIndex === 0 ? -1 : 1;
    const kind = rng.int(0, BIG_KINDS - 1);
    const depth = inEdge * BRIDGE_BIG.reach * rng.range(0.75, 1);
    const halfAlong = rng.range(...BRIDGE_BIG.along) / 2;
    const spot = freeSpot(rng, walkFrom + halfAlong, walkTo - halfAlong, (along) => clearOfPipe(along, halfAlong));
    if (spot !== null) {
      bigProp(kit, rng, kind, { along: spot, halfAlong, wallFace: sign * face0, sign, depth, rim: BRIDGE_RIM_MM[0] }, { part, sweepAlong, sweepAcross, at });
      taken[sideIndex].push([spot - halfAlong, spot + halfAlong]);
    }
  }
  // Small clutter beside each bed, in the walkway's outer band, clear of the big piece, the walkway pipe and the end boards
  [-1, 1].forEach((sign, sideIndex) => {
    if (!rng.chance(BRIDGE_CLUTTER.walk)) return;
    const band = inEdge * BRIDGE_SMALL_BAND;
    const [kind, halfAlong, halfAcross] = propSize(rng, band / 2 - 0.02);
    const spot = freeSpot(rng, walkFrom + halfAlong, walkTo - halfAlong, (along) => clearOfPipe(along, halfAlong) && clearOf(taken[sideIndex], along, halfAlong) && clearOf(taken[1 - sideIndex], along, halfAlong));
    if (spot !== null) deckProp(kit, at(spot, sign * (inEdge - band / 2)), rng, kind, [halfAlong, halfAcross], axis === 0);
  });
  // Clutter on the deck before an open end, in front of a bed and clear of its inlet spots
  [-1, 1].forEach((endSign, index) => {
    if (joined & (1 << index) || !rng.chance(BRIDGE_CLUTTER.end)) return;
    const [kind, halfAlong, halfAcross] = propSize(rng, CAN_MM[0]);
    const reach = EDGE_MM - ROOM_MM - frame.far - 2 * halfAlong - 0.4;
    if (reach < 0) return;
    const sign = rng.chance(0.5) ? -1 : 1;
    const keep = (across) => inletSpots[index].every((spot) => Math.abs(across - spot) >= PLOT_FITTING_HALF[0] + halfAcross + BRIDGE_PORT_KEEP_MM);
    const across = freeSpot(rng, sign > 0 ? face0 + halfAcross : -railFace + halfAcross, sign > 0 ? railFace - halfAcross : -face0 - halfAcross, keep);
    if (across === null) return;
    deckProp(kit, at(endSign * (frame.far + 0.2 + halfAlong + rng.range(0, reach)), across), rng, kind, [halfAlong, halfAcross], axis === 0);
  });
}

const BIG_KINDS = 5; // a fertiliser sack, a seed box, a dirt pile, a plank stack, a watering can

// One big piece on the walkway against a bed's inner wall: wallFace and depth across (signed side), along its middle
function bigProp(kit, rng, kind, { along, halfAlong, wallFace, sign, depth, rim }, { part, sweepAlong, sweepAcross, at }) {
  const toward = (offset) => wallFace - sign * offset;
  const span = (near, far) => [Math.min(toward(near), toward(far)), Math.max(toward(near), toward(far))];
  if (kind === 0) {
    // Fertiliser sack leaning on the bed: wide at the foot, its top against the wall
    const height = Math.min(rim * 0.62, SACK_MM[0]);
    const foot = Math.min(depth, SACK_MM[1]);
    const poly = [[toward(foot), 0], [toward(0.05), 0], [toward(0.05), height], [toward(foot * 0.45), height + 0.15]];
    sweepAlong(SACK_TONES[rng.int(0, SACK_TONES.length - 1)], poly, along - halfAlong, along + halfAlong);
    // A printed band round the sack's middle, standing just proud
    const outer = (z) => foot + (foot * 0.45 - foot) * (z / (height + 0.15)) + 0.03;
    const [bandLow, bandHigh] = [height * 0.38, height * 0.62];
    const band = [[toward(outer(bandLow)), bandLow], [toward(0.05), bandLow], [toward(0.05), bandHigh], [toward(outer(bandHigh)), bandHigh]];
    sweepAlong('clothOchre', band, along - halfAlong * 0.7, along + halfAlong * 0.7);
  } else if (kind === 1) {
    // Wooden seed box: four thin sides, seed packets inside
    const [near, far] = [0.05, Math.min(depth, SEEDBOX_MM[0])];
    const [low, high] = span(near, far);
    const top = SEEDBOX_MM[1];
    const side = SEEDBOX_MM[2];
    part('woodPale', along - halfAlong, along + halfAlong, low, high, 0, side);
    part('wood', along - halfAlong, along - halfAlong + side, low, high, 0, top);
    part('wood', along + halfAlong - side, along + halfAlong, low, high, 0, top);
    part('woodPale', along - halfAlong, along + halfAlong, low, low + side, 0, top);
    part('woodPale', along - halfAlong, along + halfAlong, high - side, high, 0, top);
    for (let packet = 0; packet < 3; packet++) {
      const spot = along - halfAlong + side + ((packet + 0.5) * (halfAlong * 2 - side * 2)) / 3;
      part(PACKET_TONES[rng.int(0, PACKET_TONES.length - 1)], spot - 0.25, spot + 0.15, low + side + 0.1, high - side - 0.1, side, top + rng.range(0.1, 0.35));
    }
  } else if (kind === 2) {
    // A pile of dirt heaped against the bed
    const radius = Math.min(depth / DIRT_REACH, halfAlong * 0.9);
    const [x, y] = at(along, toward((radius * DIRT_REACH) / 2));
    dome(kit, x, y, radius, 0, DIRT_MM, rng);
  } else if (kind === 3) {
    // A stack of planks, each a little off the last
    const width = Math.min(depth - 0.25, PLANK_MM[2] * 2);
    for (let layer = 0; layer < 3; layer++) {
      const shift = rng.range(-0.3, 0.3);
      const [low, high] = span(0.1 + rng.range(0, 0.1), 0.1 + width);
      part(layer === 1 ? 'woodGrey' : 'woodPale', along - halfAlong + shift, along + halfAlong + shift, low, high, layer * PLANK_MM[3], (layer + 1) * PLANK_MM[3] - 0.02);
    }
  } else {
    // A watering can: round body, a spout across toward the walkway, a handle on top
    const radius = Math.min(CAN_BIG_MM[0], depth / 2 - 0.1);
    const [x, y] = at(along, toward(radius + 0.1));
    kit.add('tinGrey', prismZ(round(x, y, radius, radius, 12), 0, CAN_BIG_MM[1]));
    // The spout starts inside the body so it is held by it
    const spoutTo = Math.min(depth, radius * 2 + 0.1 + CAN_BIG_MM[2]);
    sweepAcross('tinGrey', [[along - 0.12, CAN_BIG_MM[1] * 0.35], [along + 0.12, CAN_BIG_MM[1] * 0.35], [along + 0.12, CAN_BIG_MM[1] * 0.55], [along - 0.12, CAN_BIG_MM[1] * 0.55]], toward(radius * 1.6), toward(spoutTo));
    part('tinGrey', along - 0.06, along + 0.06, ...span(radius * 0.6, radius * 1.4), CAN_BIG_MM[1], CAN_BIG_MM[1] + 0.5);
  }
}

// A seeded prop and its half size along the walkway and across it, held to a half width: 0 a tin can, 1 a brick, 2 a loose plank, 3 a weed tuft
function propSize(rng, widest) {
  const kind = rng.int(0, 3);
  if (kind === 0) return [kind, Math.min(CAN_MM[0], widest), Math.min(CAN_MM[0], widest)];
  if (kind === 1) return [kind, BRICK_MM[0] / 2, Math.min(BRICK_MM[1] / 2, widest)];
  if (kind === 2) return [kind, rng.range(PLANK_MM[0], PLANK_MM[1]) / 2, Math.min(PLANK_MM[2] / 2, widest)];
  return [kind, Math.min(0.5, widest), Math.min(0.5, widest)];
}

// A seeded spot between two limits that passes a test, or null
function freeSpot(rng, low, high, fits) {
  if (high < low) return null;
  for (let tries = 0; tries < BRIDGE_CLUTTER.tries; tries++) {
    const spot = rng.range(low, high);
    if (fits(spot)) return spot;
  }
  return null;
}

// One prop standing on the deck from its kind and half size; alongX: the walkway runs along local x
function deckProp(kit, [x, y], rng, kind, [halfAlong, halfAcross], alongX) {
  if (kind === 0) {
    kit.add(CAN_TONES[rng.int(0, CAN_TONES.length - 1)], prismZ(round(x, y, halfAlong, halfAlong, 10), 0, CAN_MM[1]));
  } else if (kind === 1) {
    kit.add('rust', board(x, y, halfAlong * 2, halfAcross * 2, 0, alongX, 0, BRICK_MM[2]));
  } else if (kind === 2) {
    kit.add('woodGrey', board(x, y, halfAlong * 2, halfAcross * 2, 0, alongX, 0, PLANK_MM[3]));
  } else {
    const reach = Math.min(TUFT_MM[2], halfAcross / 2);
    for (let blade = rng.int(...TUFT_BLADES); blade > 0; blade--) {
      const [bladeX, bladeY] = [x + rng.range(-1, 1) * (halfAlong - reach), y + rng.range(-1, 1) * (halfAcross - reach)];
      kit.add(rng.chance(0.5) ? 'plant' : 'plantLight', box(bladeX - reach, bladeY - reach, 0, bladeX + reach, bladeY + reach, rng.range(TUFT_MM[0], TUFT_MM[1])));
    }
  }
}

// A basic plot body from its look seed; bed (render only): neighbour mask, cell and group seeds, the group's lowest slot height
export function plotBed(kit, type, seed, bed = {}) {
  const own = plotLook(type, seed);
  if (type === 'hydro') {
    const rng = makeRng(own.wearSeed);
    const pvc = isPvcLook(seed, kit.lookEra);
    const ports = { face: SCRAPPY_PORT_FACE_MM, z: PLOT_FITTING.hydro.z };
    for (const center of kit.cellCenters()) {
      const twin = !pvc && SCRAPPY_KINDS[makeRng(own.wearSeed).int(0, SCRAPPY_KINDS.length - 1)] === 'twin';
      let entry;
      if (pvc) entry = pvcSetup(kit, type, own, center, rng, PVC_FACE_MM.hydro, ports);
      else {
        asRole(kit, 'container', () => scrappyBed(kit, own, center[0], center[1], rng));
        entry = vesselEntry(kit, center, twin);
      }
      // Ports on pipe and wire ends (Run M9B); linked neighbours get a pipe and a wire into the base instead (Run M8)
      const linked = kit.variant.hl || 0;
      portEnds(kit, center, portSpotsOf(type), { ...ports, entry, skip: linked });
      if (linked) linkStubs(kit, linked, center, entry);
    }
    return;
  }
  // A lone full hydroponic may be the neat PVC table setup (Run M8); a lone bed has no joined neighbours
  if (type === 'hydrofull' && !bed.mask && isPvcLook(seed, kit.lookEra)) {
    const rng = makeRng(own.wearSeed);
    const ports = { face: frameOf(type).far, z: PLOT_FITTING.hydrofull.z };
    for (const center of kit.cellCenters()) {
      const entry = pvcSetup(kit, type, own, center, rng, PVC_FACE_MM.hydrofull, ports);
      portEnds(kit, center, portSpotsOf(type), { ...ports, entry });
    }
    return;
  }
  const mask = bed.mask || 0;
  const frame = frameOf(type);
  const groupRng = makeRng(mixSeed((bed.group ?? seed) >>> 0, SALT.group));
  const look = { frame, tone: PLOT_TONES[groupRng.int(0, PLOT_TONES.length - 1)], stoneEdge: groupRng.chance(frame.stoneEdge || 0), inside: insideSize(type, bed.group ?? seed) };
  const top = (Number.isFinite(bed.soil) ? Math.min(bed.soil, own.soil) : own.soil) - PLOT_SOIL_GAP_MM;
  for (const [x, y] of kit.cellCenters()) {
    const cell = { x, y, mask, type, seed: mixSeed((bed.cell ?? seed) >>> 0, SALT.cell) >>> 0, shaped: bed.cell !== undefined };
    if (type === 'hydrofull') asRole(kit, 'container', () => tankCell(kit, cell, look, top));
    else boxCell(kit, cell, look, own, top);
  }
}
