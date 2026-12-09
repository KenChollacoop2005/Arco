import { CELL_MM, PLOT_JOIN, PLOT_FITTING, PLOT_FITTING_HALF } from '../config.js';
import { box, prismZ } from './kit.js';
import { plotLook, plotPortSpots } from './plots.js';
import { makeRng } from './rng.js';

// Basic plot bodies: planter, farm plot, Scrappy hydroponic and hydroponic tray, from the seeded bed look
const PAVE_MM = 2.5; // planter paving under the box
const PLOT_PAVE_MM = 0.6; // farm plot ground skim
const POST_MM = 1.1; // corner post half width
const POST_RISE_MM = 0.5; // corner posts stand this far over the rim
const NOTCH_MM = [1.2, 2.6, 0.7]; // worn notch length range and depth
const SOIL_DOME_MM = 0.5; // farm plot soil heaps this much in the middle
const TRAY_LIP_MM = 0.4; // hydroponic rim over its water
const FRAME_MM = [0.5, 4.2]; // hydroponic leg half width and leg height
const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // local sides east, north, west, south
const JOIN_EDGE_MM = CELL_MM / 2; // joined sides run to the cell edge (render only)
const SEAM_IN_MM = 0.6; // seam details sit this far inside the cell edge
const STONE_MM = [0.7, 1.3]; // stray stone size range
const TUFT_MM = [1.2, 2.3, 0.22]; // tuft blade height range and half width
const TUFT_BLADES = [3, 5]; // blades in a tuft
const SPILL_MM = [1.4, 2.1, 0.25, 0.6]; // spill reach across and along, rise over the rim, outer lump height
const DIAGONAL_MM = [2.4, 3.4]; // short diagonal board length range
const SCRAPPY_KINDS = ['crate', 'pool', 'tub', 'barrel']; // what a Scrappy hydroponic was made from
const TARPS = ['tinBlue', 'paintTeal', 'paintRose']; // tarp lining colours
const TUBS = ['paintRose', 'concrete', 'tinGrey', 'paintTeal']; // old bathtub enamels
const BARRELS = ['rust', 'tinBlue', 'paintOchre']; // cut-down barrel paints
const BRICK_MM = [2.2, 1.1, 0.8]; // brick length, width, height
const ROPE_MM = 0.3; // rope half thickness
const LINER_MM = 0.3; // tarp lining thickness
const RIM_POINTS = 18; // points round a round vessel
const STRAP_MM = [1.6, 0.6, 0.3]; // clamp strap length along the seam, depth in, thickness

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

// Four rim boards, corner posts and worn notches round a square bed
function rim(kit, look, centerX, centerY, low, tone, rng) {
  const { half, wall, top } = look;
  const sides = [[0, -1, true], [0, 1, true], [-1, 0, false], [1, 0, false]];
  for (const [signX, signY, axisX] of sides) {
    const turn = look.turn * (rng.next() < 0.5 ? -1 : 1) * rng.next();
    kit.add(tone, board(centerX + signX * (half - wall / 2), centerY + signY * (half - wall / 2), half * 2 - wall, wall, turn, axisX, low, top));
  }
  for (const [signX, signY] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const [postX, postY] = [centerX + signX * (half - POST_MM), centerY + signY * (half - POST_MM)];
    kit.add(tone, box(postX - POST_MM, postY - POST_MM, low, postX + POST_MM, postY + POST_MM, top + POST_RISE_MM));
  }
  for (let notch = 0; notch < look.wear; notch++) {
    const length = NOTCH_MM[0] + (NOTCH_MM[1] - NOTCH_MM[0]) * rng.next();
    const along = (rng.next() * 2 - 1) * (half - POST_MM * 2 - length);
    const side = sides[rng.int(0, 3)];
    const [notchX, notchY] = side[2] ? [centerX + along, centerY + side[1] * (half - wall / 2)] : [centerX + side[0] * (half - wall / 2), centerY + along];
    const [spanX, spanY] = side[2] ? [length / 2, wall] : [wall, length / 2];
    kit.cut(box(notchX - spanX, notchY - spanY, top - NOTCH_MM[2], notchX + spanX, notchY + spanY, top + 1));
  }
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

const joinedOn = (join, side) => (join.mask & (1 << side)) !== 0;
const ownsSeam = (join, side) => (join.mask & (1 << (side + 4))) !== 0;

// How far a bed reaches on each local side: to the cell edge where it joins, else its own edge less inset
// Joined sides close the side setback: paving runs to the cell edge to meet the neighbour's
function padSeams(kit, centerX, centerY, join) {
  const inside = CELL_MM / 2 - kit.clear;
  for (let side = 0; side < 4; side++) {
    if (!joinedOn(join, side)) continue;
    const [normalX, normalY] = SIDES[side];
    const [fromX, toX] = normalX === 0 ? [-inside, inside] : normalX > 0 ? [inside, JOIN_EDGE_MM] : [-JOIN_EDGE_MM, -inside];
    const [fromY, toY] = normalY === 0 ? [-inside, inside] : normalY > 0 ? [inside, JOIN_EDGE_MM] : [-JOIN_EDGE_MM, -inside];
    kit.add('concrete', box(centerX + fromX, centerY + fromY, 0, centerX + toX, centerY + toY, PAVE_MM));
  }
}

const reachOf = (join, edge, own) => SIDES.map((unused, side) => (joinedOn(join, side) ? edge : own));

// Rim of a joined bed: no boards on joined sides, long boards run on to the seam and stop a little short or long, posts only at open corners
function joinedRim(kit, look, centerX, centerY, low, tone, rng, join, edge, seamRng) {
  const { half, wall, top } = look;
  for (let side = 0; side < 4; side++) {
    const turn = look.turn * (rng.next() < 0.5 ? -1 : 1) * rng.next();
    if (joinedOn(join, side)) continue;
    const [normalX, normalY] = SIDES[side];
    const [alongX, alongY] = [-normalY, normalX];
    const ends = [1, -1].map((sign) => {
      const end = SIDES.findIndex(([stepX, stepY]) => stepX === alongX * sign && stepY === alongY * sign);
      return joinedOn(join, end) ? edge - seamRng.range(...PLOT_JOIN.overhang) : half - wall / 2;
    });
    const offset = half - wall / 2 + (seamRng.next() * 2 - 1) * PLOT_JOIN.jog[1];
    const mid = (ends[0] - ends[1]) / 2;
    kit.add(tone, board(centerX + normalX * offset + alongX * mid, centerY + normalY * offset + alongY * mid, ends[0] + ends[1], wall, turn, normalY !== 0, low, top));
  }
  for (const [signX, signY] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const touching = [signX > 0 ? 0 : 2, signY > 0 ? 1 : 3];
    if (touching.some((side) => joinedOn(join, side))) continue;
    const [postX, postY] = [centerX + signX * (half - POST_MM), centerY + signY * (half - POST_MM)];
    kit.add(tone, box(postX - POST_MM, postY - POST_MM, low, postX + POST_MM, postY + POST_MM, top + POST_RISE_MM));
  }
  const open = [0, 1, 2, 3].filter((side) => !joinedOn(join, side));
  for (let notch = 0; notch < look.wear && open.length > 0; notch++) {
    const length = NOTCH_MM[0] + (NOTCH_MM[1] - NOTCH_MM[0]) * rng.next();
    const along = (rng.next() * 2 - 1) * (half - POST_MM * 2 - length);
    const [normalX, normalY] = SIDES[open[rng.int(0, open.length - 1)]];
    const [notchX, notchY] = [centerX + normalX * (half - wall / 2) - normalY * along, centerY + normalY * (half - wall / 2) + normalX * along];
    const [spanX, spanY] = normalY !== 0 ? [length / 2, wall] : [wall, length / 2];
    kit.cut(box(notchX - spanX, notchY - spanY, top - NOTCH_MM[2], notchX + spanX, notchY + spanY, top + 1));
  }
}

// Seeded odds and ends where two beds meet: dirt over the rim, a stone, a tuft, a short diagonal board
function seamDetails(kit, look, centerX, centerY, side, edge, low, tone, seamRng) {
  const { half, wall, top, soil } = look;
  const [normalX, normalY] = SIDES[side];
  const [alongX, alongY] = [-normalY, normalX];
  const at = (across, along) => [centerX + normalX * across + alongX * along, centerY + normalY * across + alongY * along];
  const seam = edge - SEAM_IN_MM;
  const inner = half - wall;
  if (seamRng.chance(PLOT_JOIN.stone)) {
    const size = seamRng.range(...STONE_MM);
    const [stoneX, stoneY] = at(seam - size, seamRng.range(-inner, inner) * 0.7);
    kit.add('dark', prismZ(blob(stoneX, stoneY, size, size * 0.8, [Math.cos(seamRng.next() * 3), Math.sin(seamRng.next() * 3)], seamRng, 5), soil - 0.2, soil + size * 0.6));
  }
  if (seamRng.chance(PLOT_JOIN.tuft)) {
    const [tuftX, tuftY] = at(seam - 1.4, seamRng.range(-inner, inner) * 0.8);
    const blades = seamRng.int(...TUFT_BLADES);
    for (let blade = 0; blade < blades; blade++) {
      const [bladeX, bladeY] = [tuftX + seamRng.range(-0.6, 0.6), tuftY + seamRng.range(-0.6, 0.6)];
      const halfWidth = TUFT_MM[2];
      kit.add(seamRng.chance(0.5) ? 'plant' : 'plantLight', box(bladeX - halfWidth, bladeY - halfWidth, soil - 0.1, bladeX + halfWidth, bladeY + halfWidth, soil + seamRng.range(TUFT_MM[0], TUFT_MM[1])));
    }
  }
  const end = seamRng.chance(0.5) ? 1 : -1;
  if (seamRng.chance(PLOT_JOIN.spill)) {
    const [reach, spread, rise, lump] = SPILL_MM;
    const [overX, overY] = at(seam - spread, end * (half - wall / 2));
    kit.add('soil', prismZ(blob(overX, overY, spread, reach, [normalX, normalY], seamRng), low, top + rise));
    const outside = Math.min(half + reach * 0.6, edge - reach * 0.7);
    const [lumpX, lumpY] = at(seam - spread * 1.2, end * outside);
    kit.add('soil', prismZ(blob(lumpX, lumpY, spread * 0.9, reach * 0.6, [normalX, normalY], seamRng), low, low + lump));
  }
  if (seamRng.chance(PLOT_JOIN.diagonal)) {
    const length = seamRng.range(...DIAGONAL_MM);
    const [fromX, fromY] = at(seam - length * 0.7, -end * (half - wall / 2));
    const [toX, toY] = at(seam, -end * (half - wall / 2 + length * 0.55));
    kit.add(tone, strip(fromX, fromY, toX, toY, wall * 0.9, low, top - 0.3));
  }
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

// Full hydroponic tray on legs; joined sides run on to the cell edge with no lip, and the seam it owns gets a clamp strap
function trayBed(kit, look, centerX, centerY, join, edge) {
  const outer = reachOf(join, edge, look.half);
  const inner = reachOf(join, edge, look.half - look.wall);
  const span = (reach, from, to) => box(centerX - reach[2], centerY - reach[3], from, centerX + reach[0], centerY + reach[1], to);
  const legTop = Math.min(FRAME_MM[1], look.top - 1.5);
  for (const [signX, signY] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const [legX, legY] = [centerX + signX * (look.half - FRAME_MM[0] * 2), centerY + signY * (look.half - FRAME_MM[0] * 2)];
    kit.add('steel', box(legX - FRAME_MM[0], legY - FRAME_MM[0], PAVE_MM, legX + FRAME_MM[0], legY + FRAME_MM[0], legTop + 0.2));
  }
  kit.add('steel', span(outer, legTop, look.top));
  kit.cut(span(inner, look.soil - 0.6, look.top + 1), 'steel');
  kit.add('water', span(inner, look.soil - 0.6, look.top - TRAY_LIP_MM));
  for (let side = 0; side < 4; side++) {
    if (!ownsSeam(join, side)) continue;
    const [normalX, normalY] = SIDES[side];
    for (const along of [-0.5, 0.5]) {
      const [x, y] = [centerX + normalX * (edge - STRAP_MM[1] / 2) - normalY * along * look.half, centerY + normalY * (edge - STRAP_MM[1] / 2) + normalX * along * look.half];
      const [spanX, spanY] = normalX !== 0 ? [STRAP_MM[1] / 2, STRAP_MM[0] / 2] : [STRAP_MM[0] / 2, STRAP_MM[1] / 2];
      kit.add('steel', box(x - spanX, y - spanY, look.top - TRAY_LIP_MM, x + spanX, y + spanY, look.top + STRAP_MM[2]));
    }
  }
}

// One cell's bed of a plot type, centred on the cell; join: joined and seam-owning sides and the seam seed
function bed(kit, type, look, centerX, centerY, rng, join) {
  if (type === 'hydro') {
    scrappyBed(kit, look, centerX, centerY, rng);
    return;
  }
  if (type === 'hydrofull') {
    padSeams(kit, centerX, centerY, join);
    trayBed(kit, look, centerX, centerY, join, JOIN_EDGE_MM);
    return;
  }
  if (join.mask > 0) {
    if (type !== 'farmplot') padSeams(kit, centerX, centerY, join);
    joinedBed(kit, type, look, centerX, centerY, rng, join);
    return;
  }
  const inner = look.half - look.wall;
  if (type === 'farmplot') {
    kit.add('soil', box(centerX - look.half, centerY - look.half, 0, centerX + look.half, centerY + look.half, PLOT_PAVE_MM));
    rim(kit, { ...look }, centerX, centerY, 0, look.tone, rng);
    kit.add('soil', box(centerX - inner, centerY - inner, PLOT_PAVE_MM, centerX + inner, centerY + inner, look.soil));
    kit.add('soil', box(centerX - inner * 0.6, centerY - inner * 0.6, look.soil - 0.1, centerX + inner * 0.6, centerY + inner * 0.6, look.soil + SOIL_DOME_MM));
    return;
  }
  rim(kit, look, centerX, centerY, PAVE_MM, look.tone, rng);
  kit.add('soil', box(centerX - inner, centerY - inner, PAVE_MM, centerX + inner, centerY + inner, look.soil));
}

// A joined planter or farm plot: soil runs to the joined cell edges, rims only on open sides, seam details on the seams it owns
function joinedBed(kit, type, look, centerX, centerY, rng, join) {
  const edge = JOIN_EDGE_MM;
  const seamRng = makeRng(join.seed);
  const low = type === 'farmplot' ? 0 : PAVE_MM;
  const outer = reachOf(join, edge, look.half);
  const inner = reachOf(join, edge, look.half - look.wall);
  const span = (reach, from, to) => box(centerX - reach[2], centerY - reach[3], from, centerX + reach[0], centerY + reach[1], to);
  if (type === 'farmplot') kit.add('soil', span(outer, 0, PLOT_PAVE_MM));
  joinedRim(kit, look, centerX, centerY, low, look.tone, rng, join, edge, seamRng);
  kit.add('soil', span(inner, type === 'farmplot' ? PLOT_PAVE_MM : PAVE_MM, look.soil));
  if (type === 'farmplot') kit.add('soil', span(reachOf(join, edge * 0.9, (look.half - look.wall) * 0.6), look.soil - 0.1, look.soil + SOIL_DOME_MM));
  for (let side = 0; side < 4; side++) if (ownsSeam(join, side)) seamDetails(kit, look, centerX, centerY, side, edge, low, look.tone, seamRng);
}

// Small fittings holding a plot's ports, on each open side at one height
function fittings(kit, type, open) {
  const { face, depth, z } = PLOT_FITTING[type];
  const [halfWide, halfHigh] = PLOT_FITTING_HALF;
  const outer = CELL_MM / 2 - face;
  const middle = outer - depth / 2;
  for (const [centerX, centerY] of kit.cellCenters()) {
    for (const [, side, share] of plotPortSpots(type)) {
      if (!open.includes(side)) continue;
      const [normalX, normalY] = SIDES[side];
      {
        const along = (share - 0.5) * CELL_MM;
        const [x, y] = [centerX + normalX * middle - normalY * along, centerY + normalY * middle + normalX * along];
        const [spanX, spanY] = normalX !== 0 ? [depth / 2, halfWide] : [halfWide, depth / 2];
        kit.add('steel', box(x - spanX, y - spanY, z - halfHigh, x + spanX, y + spanY, z + halfHigh));
      }
    }
  }
}

// A basic plot body from its look seed: paving, then one bed per footprint cell; join (render only) opens sides onto neighbours
export function plotBed(kit, type, seed, join = { mask: 0, seed: 0 }) {
  const look = plotLook(type, seed);
  const rng = makeRng(look.wearSeed);
  if (type !== 'farmplot') kit.slab('concrete', kit.clear, 0, PAVE_MM);
  for (const [centerX, centerY] of kit.cellCenters()) bed(kit, type, look, centerX, centerY, rng, join);
  // Ports sit on fittings on every side a neighbour does not join
  fittings(kit, type, [0, 1, 2, 3].filter((side) => !joinedOn(join, side)));
}
