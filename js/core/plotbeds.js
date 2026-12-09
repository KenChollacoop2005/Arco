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

// One cell's bed of a plot type, centred on the cell
function bed(kit, type, look, centerX, centerY, rng) {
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

// A basic plot body from its look seed: paving, then one bed per footprint cell
export function plotBed(kit, type, seed) {
  const look = plotLook(type, seed);
  const rng = makeRng(look.wearSeed);
  if (type !== 'farmplot') kit.slab('concrete', kit.clear, 0, PAVE_MM);
  for (const [centerX, centerY] of kit.cellCenters()) bed(kit, type, look, centerX, centerY, rng);
  // Farm plots and trays take their lines at a tap post on the low x end
  if (type === 'planter') return;
  const [depth, height, from, to] = TAP_MM;
  kit.add('concrete', box(kit.clear, kit.D * from, 0, kit.clear + depth, kit.D * to, height));
}
