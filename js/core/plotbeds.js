import { CELL_MM, PLOT_JOIN } from '../config.js';
import { box, prismZ } from './kit.js';
import { plotLook } from './plots.js';
import { makeRng } from './rng.js';

// Basic plot bodies: planter, farm plot and hydroponic tray, from the seeded bed look
const PAVE_MM = 2.5; // planter paving under the box
const PLOT_PAVE_MM = 0.6; // farm plot ground skim
const POST_MM = 1.1; // corner post half width
const POST_RISE_MM = 0.5; // corner posts stand this far over the rim
const NOTCH_MM = [1.2, 2.6, 0.7]; // worn notch length range and depth
const SOIL_DOME_MM = 0.5; // farm plot soil heaps this much in the middle
const TRAY_LIP_MM = 0.4; // hydroponic rim over its water
const FRAME_MM = [0.5, 4.2]; // hydroponic leg half width and leg height
const TAP_MM = [2.2, 11, 0.3, 0.7]; // tap post depth, height, and its span along the low x side as shares
const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // local sides east, north, west, south
const SEAM_IN_MM = 0.6; // seam details sit this far inside the cell edge
const STONE_MM = [0.7, 1.3]; // stray stone size range
const TUFT_MM = [1.2, 2.3, 0.22]; // tuft blade height range and half width
const TUFT_BLADES = [3, 5]; // blades in a tuft
const SPILL_MM = [1.4, 2.1, 0.25, 0.6]; // spill reach across and along, rise over the rim, outer lump height
const DIAGONAL_MM = [2.4, 3.4]; // short diagonal board length range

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

// One cell's bed of a plot type, centred on the cell; join: joined and seam-owning sides and the seam seed
function bed(kit, type, look, centerX, centerY, rng, join) {
  if (join.mask > 0 && type !== 'hydro') {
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
  if (type === 'hydro') {
    const legTop = Math.min(FRAME_MM[1], look.top - 1.5);
    for (const [signX, signY] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
      const [legX, legY] = [centerX + signX * (look.half - FRAME_MM[0] * 2), centerY + signY * (look.half - FRAME_MM[0] * 2)];
      kit.add('steel', box(legX - FRAME_MM[0], legY - FRAME_MM[0], PAVE_MM, legX + FRAME_MM[0], legY + FRAME_MM[0], legTop + 0.2));
    }
    kit.add('steel', box(centerX - look.half, centerY - look.half, legTop, centerX + look.half, centerY + look.half, look.top));
    kit.cut(box(centerX - inner, centerY - inner, look.soil - 0.6, centerX + inner, centerY + inner, look.top + 1));
    kit.add('water', box(centerX - inner, centerY - inner, look.soil - 0.6, centerX + inner, centerY + inner, look.top - TRAY_LIP_MM));
    return;
  }
  rim(kit, look, centerX, centerY, PAVE_MM, look.tone, rng);
  kit.add('soil', box(centerX - inner, centerY - inner, PAVE_MM, centerX + inner, centerY + inner, look.soil));
}

// A joined planter or farm plot: soil runs to the joined cell edges, rims only on open sides, seam details on the seams it owns
function joinedBed(kit, type, look, centerX, centerY, rng, join) {
  const edge = CELL_MM / 2 - kit.clear;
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

// A basic plot body from its look seed: paving, then one bed per footprint cell; join (render only) opens sides onto neighbours
export function plotBed(kit, type, seed, join = { mask: 0, seed: 0 }) {
  const look = plotLook(type, seed);
  const rng = makeRng(look.wearSeed);
  if (type !== 'farmplot') kit.slab('concrete', kit.clear, 0, PAVE_MM);
  for (const [centerX, centerY] of kit.cellCenters()) bed(kit, type, look, centerX, centerY, rng, join);
  // Farm plots and trays take their lines at a tap post on the low x end
  if (type === 'planter') return;
  const [depth, height, from, to] = TAP_MM;
  kit.add('concrete', box(kit.clear, kit.D * from, 0, kit.clear + depth, kit.D * to, height));
}
