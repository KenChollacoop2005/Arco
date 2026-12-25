import { box, prismX, prismY, cyl, octagon } from './kit.js';
import { pickGrown, makeRng, mixSeed } from './rng.js';

const SINK_MM = 0.25; // parts sunk into what holds them
const BLOCK_MM = [3.2, 2.2, 2]; // cinder block length, width, height
const PALLET_MM = [1, 2.6, 0.9]; // pallet board thickness, width, gap between boards
const PALLET_TOP_MM = BLOCK_MM[2] + PALLET_MM[0]; // pallet top over the plinth
const BOX_MM = [3.6, 7, 6.2]; // battery box depth, width, height, on the east edge
const PANEL_COUNT = [1, 3]; // salvaged panels on a pallet, by look
const PANEL_SIZE_MM = [[6, 10], [5, 8]]; // panel depth and width ranges, mismatched
const PANEL_RISE_MM = [3, 7.5]; // high edge lift over the pallet, by panel
const PANEL_SKIN_MM = 0.8; // panel thickness
const PANEL_FRAME_MM = 0.6; // frame rim past the cells
const STICK_MM = 0.5; // prop stick half width
const DRUM_MM = [4.6, 12.5]; // water drum radius and top, on the east edge
const DRUM_LIP_MM = 0.7; // drum wall left round the open top
const TARP_MM = [0.5, 13, 18]; // tarp sheet thickness, lowest high edge, highest high edge
const POLE_MM = 0.55; // tarp pole half width
const HOSE_MM = 0.45; // hose half width
const BARREL_MM = [2.4, 7]; // spare barrel radius and height
const BUCKET_MM = [1.4, 2.6]; // bucket radius and height
const TYRE_MM = [2.6, 1.2]; // tyre radius and height
const JUNK_GAP_MM = 0.3; // junk stays this far under a panel
const JUNK_CHANCE = { drum: 0.5, tarp: 0.4, tyre: 0.35, barrel: 0.55, bucket: 0.5 }; // odds of each odd extra, by look
const PANEL_GROUPS = ['solar', 'solar', 'solarFaded']; // cells, one in three a faded old panel
const FRAME_GROUPS = ['tinGrey', 'steel', 'rust']; // mismatched panel frames
const PALLET_GROUPS = ['wood', 'wood', 'rust', 'tinGrey']; // boards, some swapped for scrap sheet
const DRUM_GROUPS = ['tinBlue', 'rust', 'paintTeal', 'steel']; // drum paint
const TARP_GROUPS = ['tarpTeal', 'tarpTerracotta', 'tarpMustard']; // tarp colours
const MAIN_COLLAR_TOP_MM = 3.2; // collar top over the surface, where the main line goes into the ground
const MAIN_TANK_MM = [5.8, 17, 3]; // tank radius, top of its wall, dome rise
const MAIN_PIPE_MM = [1.4, 2.8, 1, 5.5]; // outlet pipe radius, flange plate half size, flange depth, pipe height
const MAIN_FITTING_MM = [2.2, 1]; // drawn outlet fitting apothem and depth, ending on the port spot
const MAIN_DROP_MM = [1.7, 11, 2.4]; // main line radius, its height off the tank, out from the tank wall
const MAIN_COLLAR_MM = [2.6]; // collar radius where the main line goes into the ground
const MAIN_VALVE_MM = [1.8, 0.35, 1.6]; // valve wheel radius, rim, stem height
const MAIN_BANDS = [0.35, 0.7]; // painted bands, shares of the tank wall
const MAIN_BAND_MM = 0.9; // band height
const MAIN_SIDES = 14; // tank facets
const MAIN_GROUPS = ['steel', 'paintTeal', 'tinGrey']; // tank paint by look
const ARRAY_BASE_MM = 2.4; // solar array concrete base height
const ARRAY_PANEL_COUNTS = [2, 3, 3, 4]; // panels side by side in the rack, by look
const ARRAY_GAP_MM = 0.6; // gap between rack panels
const ARRAY_DEPTH_MM = 15; // panel depth, high edge to low edge
const ARRAY_LOW_MM = 1.6; // low edge over the base
const ARRAY_RISE_MM = [5, 9]; // high edge over the low edge, by look
const ARRAY_LEG_MM = 0.45; // rack leg half width
const ARRAY_BOX_MM = [2.6, 5, 3.4]; // concrete port block depth, width, height, one per port
const ARRAY_OLD_BOX_MM = [2.6, 5, 8.2]; // port era 0: steel junction box east, tall enough for two stacked ports
const ARRAY_BLOCK_GAP_MM = 0.6; // panels keep this clear of a side port block
const ARRAY_SIDE_SALT = 0x5a1d; // keeps the second block's side apart from other seed rolls
export const ARRAY_SECOND_SIDES = [1, 2, 3]; // local sides north, west, south for the second port block
const ARRAY_FRAME_GROUPS = ['steel', 'steel', 'tinGrey', 'soot']; // rack frame finish, by look
const ARRAY_BARS = [0, 1, 2]; // frame bars across each panel, by look
const ARRAY_BAR_MM = 0.35; // frame bar width
const ARRAY_KERB_CHANCE = 0.5; // odds of a raised kerb round the base
const ARRAY_KERB_MM = [0.7, 0.6]; // kerb width and rise
const CISTERN_PAD_MM = 1.2; // cistern pad height
const CISTERN_TANK_MM = [8.2, [9.5, 12.5]]; // tank radius and wall top range, by look
const CISTERN_LIP_MM = [10.8, 2.2, 0.8]; // funnel lip outer radius, rise over the wall, rim thickness
const CISTERN_BOARD_MM = [1.5, 0.14, 0.06]; // board pour height, seam height, seam depth
const CISTERN_SPOUT_MM = [0.9, 7]; // overflow spout radius and height, on the east side
const CISTERN_SIDES = 18; // tank facets
const CISTERN_LOOKS = ['funnel', 'funnel', 'flat', 'cone', 'twin', 'basin', 'square', 'flat', 'cone']; // top styles; append only, never reorder
const CISTERN_LOOK_SIZES = [4, 9, 9, 9, 9]; // tops a look picks from, by its look era (eras 2 to 4 added none)
const CISTERN_FLAT_MM = [0.4, 0.9]; // flat lid overhang and thickness
const CISTERN_HATCH_MM = [2.4, 0.5]; // hatch half size and rise on a flat lid
const CISTERN_CONE_MM = [0.4, 2.6, 0.3]; // cone cap overhang, rise, top radius share
const CISTERN_VENT_MM = [0.45, 1.6]; // vent pipe radius and height over a lid
const CISTERN_BANDS = [0, 1, 2]; // raised bands round the tank, by look
const CISTERN_BAND_MM = [0.35, 0.6]; // band stand-out and height
const CISTERN_LADDER_CHANCE = 0.5; // odds of a ladder on the west wall
const CISTERN_LADDER_MM = [1.1, 0.22, 1.6, 0.9]; // rail half spread, rail and rung half width, rung step, stand-off
const CISTERN_STREAKS = [0, 4]; // rain streaks under the top, by look
const CISTERN_STREAK_MM = [0.35, 0.05, [2, 4.5]]; // streak half width, stand-out, length range
const CISTERN_DAMP_CHANCE = 0.5; // odds of a damp line round the tank foot
const CISTERN_DAMP_MM = 1.4; // damp line height over the pad
const CISTERN_OPEN_TOPS = ['funnel', 'twin', 'basin', 'square']; // the open tops
const CISTERN_TRAY_TOP = 'funnel'; // the plain tray body always shows the open funnel
const CISTERN_EAST_MM = 20.7; // nothing but the spout reaches past this east of the cell origin
const TWIN_MM = [4, 4.75, 4.2]; // twin tank radius, centre offset west and east of the middle
const TWIN_SLAB_MM = [0.8, 0.6]; // shared slab rise and margin past the tanks
const TWIN_PIPE_MM = [0.7, 3.2]; // joining pipe radius and height
const TWIN_RIM_MM = 0.8; // twin tank wall left round the open top
const TWIN_SIDES = 14; // twin tank facets
const BASIN_SHIFT_MM = 1; // basin centre west of the middle, keeping the east side clear
const BASIN_STEPS_MM = [[8.5, 2.2], [7.9, 4.2]]; // stepped outside: radius and top of each step
const BASIN_BOWL_MM = [7.3, 8.4, 8.4]; // bowl outside radius low, radius at the rim, rim height
const BASIN_HOLLOW_MM = [5.4, 6.4, 7.6]; // hollow floor height, radius at the floor, radius at the rim
const BASIN_WATER_MM = 1; // water depth over the hollow floor
const BASIN_LIP_MM = [1.1, 0.9, 0.7]; // overflow notch half width, depth, lip stand-out
const BASIN_STAIN_MM = [0.55, 0.06]; // stain half width under the lip, stand-out
const SQUARE_HALF_MM = 7.4; // square tank half size
const SQUARE_RIM_MM = [1.1, 1.8]; // square wall thickness, open drop to the water
const PLANK_MM = [1.1, 0.25, 0.5, 3]; // walkway plank width, gap, thickness, plank count
const PLANK_SHIFT_MM = 1.6; // walkway west of the middle, so water shows east of it
const LAMP_BOX_MM = [4, 6.6, 5.8]; // generator box depth, width, height, on the east edge
const LAMP_EXHAUST_MM = [0.55, 2.2]; // exhaust stub radius and height over the box
const LAMP_HANDLE_MM = [1.6, 0.5, 0.9]; // pull handle length, half width, height over the box
const LAMP_VENTS = [2, 4]; // vent slots on the box's west face, by look
const LAMP_VENT_MM = [0.35, 0.12]; // vent slot half height and stand-out
const LAMP_FOOT_MM = [3.4, 3.4, 2.2]; // cinder block the pole stands in: length, width, height
const LAMP_POLE_MM = [0.95, 20.5]; // pole half width and top
const LAMP_SPLICE_MM = [9, 13]; // height range where an upper length is spliced on
const LAMP_SPLICE_SHIFT_MM = 0.3; // most the upper length sits off the lower
const LAMP_STRAP_MM = [0.18, 0.7]; // strap stand-out and height
const LAMP_ARM_MM = [3.6, 0.5]; // bracket arm reach and half thickness
const LAMP_BULB_MM = [1.05, 2]; // bulb radius and height on the arm end
const LAMP_HOOD_MM = [1.45, 0.6, 1.3]; // tin hood radius low, high, height over the bulb
const LAMP_CABLE_MM = 0.32; // cable half width
const LAMP_TIES = [1, 3]; // ties holding the cable to the pole, by look
const LAMP_CAN_CHANCE = 0.5; // odds of a fuel can beside the box
const LAMP_CAN_MM = [1.3, 1, 2.6]; // fuel can half length, half width, height
const LAMP_ARM_SIDES = [[-1, 0], [0, 1], [0, -1]]; // arm directions: west, north, south, never over the box
const LAMP_BOX_GROUPS = ['rust', 'paintOchre', 'paintTeal', 'tinGrey']; // generator box paint, by look
const LAMP_POLE_GROUPS = ['wood', 'wood', 'steel', 'rust']; // pole stock, by look
const LAMP_HOOD_GROUPS = ['tinGrey', 'rust', 'paintTeal']; // lamp hood tin, by look

// Cinder blocks and a pallet; some boards are scrap sheet, the gaps uneven
function pallet(kit) {
  const [length, width, height] = BLOCK_MM;
  const low = kit.clear + 0.5;
  const high = kit.W - kit.clear - BOX_MM[0] - 0.5;
  for (const at of [low, (low + high) / 2 - length / 2, high - length]) {
    const y = kit.rng.range(kit.clear + 1, kit.D - kit.clear - width - 1);
    kit.add(kit.rng.pick(['concrete', 'dark']), box(at, y, 0, at + length, y + width, height));
  }
  const [thick, board, gap] = PALLET_MM;
  for (let y = kit.clear + 0.5; y + board <= kit.D - kit.clear - 0.5; y += board + gap * kit.rng.range(0.6, 1.6)) {
    const lift = kit.rng.range(-0.15, 0.2);
    kit.add(kit.rng.pick(PALLET_GROUPS), box(low - kit.rng.range(0, 0.8), y, height - SINK_MM, high + kit.rng.range(0, 0.6), y + board, height + thick + lift));
  }
}

// Battery box on the east edge, taped shut; it carries the power port
function batteryBox(kit) {
  const [depth, width, height] = BOX_MM;
  const east = kit.W - kit.clear;
  const middle = kit.D / 2;
  kit.add('steel', box(east - depth, middle - width / 2, 0, east, middle + width / 2, height));
  kit.add('paintOchre', box(east - depth - 0.2, middle - 0.5, height - 2.2, east + 0.05, middle + 0.5, height + 0.2));
  kit.add('soot', box(east - depth + 0.6, middle + width / 2 - 2, height - SINK_MM, east - depth + 1.6, middle + width / 2 - 1, height + 0.8));
}

// Odd salvage round the edges: a drum, a tarp heap, a tyre; fits(x, y, radius, top) says whether a spot is clear
function junk(kit, spots, fits = () => true) {
  const free = kit.rng.shuffle([...spots]);
  const spotFor = (radius, top) => {
    const index = free.findLastIndex(([x, y]) => fits(x, y, radius, top));
    return index < 0 ? null : free.splice(index, 1)[0];
  };
  if (kit.rng.chance(JUNK_CHANCE.drum) && free.length) {
    const spot = spotFor(BARREL_MM[0], BARREL_MM[1] + 0.3);
    if (spot) {
      const [x, y] = spot;
      kit.add('rust', cyl(x, y, 0, BARREL_MM[1], BARREL_MM[0], BARREL_MM[0], 10));
      kit.add('soot', cyl(x, y, BARREL_MM[1] - SINK_MM, BARREL_MM[1] + 0.3, BARREL_MM[0] * 0.9, BARREL_MM[0] * 0.9, 10));
    }
  }
  if (kit.rng.chance(JUNK_CHANCE.tyre) && free.length) {
    const spot = spotFor(TYRE_MM[0], TYRE_MM[1]);
    if (spot) kit.add('soot', cyl(spot[0], spot[1], 0, TYRE_MM[1], TYRE_MM[0], TYRE_MM[0] * 0.95, 12));
  }
  if (kit.rng.chance(JUNK_CHANCE.tarp) && free.length) {
    const spot = spotFor(2.6, 1.6);
    if (spot) kit.add('tarpTerracotta', cyl(spot[0], spot[1], 0, 1.6, 2.6, 1.2, 7, kit.rng.range(0, 40)));
  }
}

// Scrappy solar panel: mismatched salvaged panels propped on sticks over a pallet, a taped battery box
function scrapsolar(kit) {
  pallet(kit);
  batteryBox(kit);
  const west = kit.clear + 0.5;
  const east = kit.W - kit.clear - BOX_MM[0] - 0.8;
  const count = kit.rng.int(...PANEL_COUNT);
  let y = kit.clear + 0.6;
  const room = kit.D - kit.clear - 0.6;
  const panels = [];
  for (let index = 0; index < count && y < room - 3; index++) {
    const width = Math.min(room - y, kit.rng.range(...PANEL_SIZE_MM[1]) * (count === 1 ? 1.8 : 1));
    const depth = Math.min(east - west, kit.rng.range(...PANEL_SIZE_MM[0]) * (count === 1 ? 1.4 : 1));
    const from = kit.rng.range(west, east - depth);
    const to = from + depth;
    const rise = kit.rng.range(...PANEL_RISE_MM);
    const base = PALLET_TOP_MM - SINK_MM;
    const tilt = (z) => [[from, base + rise + z], [to, base + z], [to, base + z + PANEL_SKIN_MM], [from, base + rise + z + PANEL_SKIN_MM]];
    kit.add(kit.rng.pick(FRAME_GROUPS), prismY(tilt(-PANEL_FRAME_MM / 2), y, y + width));
    kit.add(kit.rng.pick(PANEL_GROUPS), prismY(tilt(PANEL_FRAME_MM / 2), y + PANEL_FRAME_MM, y + width - PANEL_FRAME_MM));
    // A stick or a brick stack holds the high edge
    // Each prop stops at the panel's underside over its far edge, so it never pokes through
    const propY = y + width * kit.rng.range(0.3, 0.7);
    const under = (x) => base - PANEL_FRAME_MM / 2 + (rise * (to - x)) / depth + SINK_MM;
    panels.push({ from, to, south: y, north: y + width, under });
    if (kit.rng.chance(0.5)) kit.add('wood', box(from + 0.4, propY - STICK_MM, base, from + 0.4 + STICK_MM * 2, propY + STICK_MM, under(from + 0.4 + STICK_MM * 2)));
    else kit.add('concrete', box(from + 0.2, propY - 1.2, base, from + 2.2, propY + 1.2, under(from + 2.2)));
    y += width + kit.rng.range(0.4, 1.6);
  }
  // Cable to the box, laid over the pallet
  kit.add('soot', box(east - 2, kit.D / 2 - 0.3, PALLET_TOP_MM - SINK_MM, kit.W - kit.clear - BOX_MM[0] + SINK_MM, kit.D / 2 + 0.3, PALLET_TOP_MM + 0.4));
  // Junk never pokes through a panel: a spot is clear when nothing reaches the panel's underside over it
  const fits = (x, y, radius, top) => panels.every((panel) => {
    if (x + radius < panel.from || x - radius > panel.to || y + radius < panel.south || y - radius > panel.north) return true;
    return top + JUNK_GAP_MM <= panel.under(Math.min(panel.to, x + radius)) - SINK_MM;
  });
  junk(kit, [[kit.clear + 2.6, kit.clear + 2.6], [kit.clear + 2.6, kit.D - kit.clear - 2.6]], fits);
}

// Scrappy water catcher: a tarp on poles funnels rain into an open drum; a hose and spare barrel
function scrapwater(kit) {
  pallet(kit);
  const [radius, top] = DRUM_MM;
  const drumX = kit.W - kit.clear - radius;
  const drumY = kit.D / 2;
  const paint = kit.rng.pick(DRUM_GROUPS);
  kit.add(paint, cyl(drumX, drumY, 0, top, radius, radius, 12));
  kit.cut(cyl(drumX, drumY, top - 3, top + 1, radius - DRUM_LIP_MM, radius - DRUM_LIP_MM, 12), paint);
  kit.add('water', cyl(drumX, drumY, top - 3.2, top - 1.2, radius - DRUM_LIP_MM + SINK_MM, radius - DRUM_LIP_MM + SINK_MM, 12));
  kit.add('soot', cyl(drumX, drumY, 4, 5.2, radius + 0.2, radius + 0.2, 12));
  // Tarp sheet sloping from two west poles down to the drum lip
  const [thick, low, highRange] = TARP_MM;
  const high = kit.rng.range(low, highRange);
  const west = kit.clear + 0.8;
  const reach = drumX - radius * 0.4;
  const sag = kit.rng.range(0.3, 1.2);
  const sheetFrom = kit.clear + kit.rng.range(1, 3);
  const sheetTo = kit.D - kit.clear - kit.rng.range(1, 3);
  const edge = top;
  kit.add(kit.rng.pick(TARP_GROUPS), prismY([[west, high], [(west + reach) / 2, (high + edge) / 2 - sag], [reach, edge], [reach, edge + thick], [(west + reach) / 2, (high + edge) / 2 - sag + thick], [west, high + thick]], sheetFrom, sheetTo));
  for (const y of [sheetFrom + 0.4, sheetTo - 0.4 - POLE_MM * 2]) {
    const lean = kit.rng.range(-0.4, 0.4);
    kit.add('wood', box(west - POLE_MM + lean, y, PALLET_TOP_MM - SINK_MM, west + POLE_MM + lean, y + POLE_MM * 2, high + thick + 0.6));
  }
  // Hose from the drum foot round the pallet
  const hoseY = kit.rng.pick([kit.clear + 1, kit.D - kit.clear - 1 - HOSE_MM * 2]);
  kit.add('soot', box(drumX - radius - 2.5, hoseY, PALLET_TOP_MM - SINK_MM, drumX, hoseY + HOSE_MM * 2, PALLET_TOP_MM + HOSE_MM * 2));
  if (kit.rng.chance(JUNK_CHANCE.bucket)) {
    const x = kit.rng.range(west + 3, reach - 4);
    kit.add('rust', cyl(x, kit.D / 2 + kit.rng.range(-3, 3), PALLET_TOP_MM - SINK_MM, PALLET_TOP_MM + BUCKET_MM[1], BUCKET_MM[0] * 0.8, BUCKET_MM[0], 8));
  }
  if (kit.rng.chance(JUNK_CHANCE.barrel)) kit.add(kit.rng.pick(DRUM_GROUPS), cyl(kit.clear + 3, kit.D - kit.clear - 3, PALLET_TOP_MM - SINK_MM, PALLET_TOP_MM + BARREL_MM[1], BARREL_MM[0], BARREL_MM[0], 10));
}

// Water main: a banded tank, outlets on three sides, the main line bending into the ground on the fourth
// It stands on the surface at every look era (Run M10A); flange plates stay only in the plain body ports and prints read
function waterworks(kit) {
  const [centerX, centerY] = [kit.W / 2, kit.D / 2];
  const [radius, wall, dome] = MAIN_TANK_MM;
  const paint = kit.rng.pick(MAIN_GROUPS);
  kit.add(paint, cyl(centerX, centerY, 0, wall, radius, radius, MAIN_SIDES));
  kit.add(paint, cyl(centerX, centerY, wall - SINK_MM, wall + dome, radius, radius * 0.45, MAIN_SIDES));
  kit.add('soot', cyl(centerX, centerY, wall + dome - SINK_MM, wall + dome + 0.8, radius * 0.3, radius * 0.3, 8));
  for (const share of MAIN_BANDS) {
    const level = wall * share;
    kit.add('hazard', cyl(centerX, centerY, level, level + MAIN_BAND_MM, radius + 0.3, radius + 0.3, MAIN_SIDES));
  }
  // Outlets east, north and west: a pipe to the port spot, ending in a fitting where drawn
  const [pipe, flange, flangeDepth, pipeZ] = MAIN_PIPE_MM;
  const [fitting, fitDepth] = MAIN_FITTING_MM;
  const edge = kit.clear;
  const stop = kit.dress ? 0 : flangeDepth - SINK_MM;
  kit.add('steel', prismX(octagon(centerY, pipeZ, pipe), centerX, kit.W - edge - stop));
  kit.add('steel', prismY(octagon(centerX, pipeZ, pipe), centerY, kit.D - edge - stop));
  kit.add('steel', prismX(octagon(centerY, pipeZ, pipe), edge + stop, centerX));
  if (kit.dress) {
    kit.add('soot', prismX(octagon(centerY, pipeZ, fitting), kit.W - edge - fitDepth, kit.W - edge));
    kit.add('soot', prismY(octagon(centerX, pipeZ, fitting), kit.D - edge - fitDepth, kit.D - edge));
    kit.add('soot', prismX(octagon(centerY, pipeZ, fitting), edge, edge + fitDepth));
  } else {
    kit.add('rust', box(kit.W - edge - flangeDepth, centerY - flange, pipeZ - flange, kit.W - edge, centerY + flange, pipeZ + flange));
    kit.add('rust', box(centerX - flange, kit.D - edge - flangeDepth, pipeZ - flange, centerX + flange, kit.D - edge, pipeZ + flange));
    kit.add('rust', box(edge, centerY - flange, pipeZ - flange, edge + flangeDepth, centerY + flange, pipeZ + flange));
  }
  // Main line: out of the tank's south wall, over, and down into the ground through a collar
  const [main, mainZ, out] = MAIN_DROP_MM;
  const downY = centerY - radius - out;
  kit.add('steel', prismY(octagon(centerX, mainZ, main), downY - main, centerY - radius + SINK_MM));
  kit.add('steel', cyl(centerX, downY, 0, mainZ + main, main, main, 10));
  kit.add('soot', cyl(centerX, downY, 0, MAIN_COLLAR_TOP_MM, MAIN_COLLAR_MM[0], MAIN_COLLAR_MM[0], 10));
  // Valve wheel on the main line
  const [wheel, rim, stem] = MAIN_VALVE_MM;
  const valveY = (downY + centerY - radius) / 2;
  kit.add('steel', cyl(centerX, valveY, mainZ, mainZ + main + stem, 0.35, 0.35, 6));
  kit.add('hazard', cyl(centerX, valveY, mainZ + main + stem, mainZ + main + stem + rim * 2, wheel, wheel, 10));
  // Gauge and ladder
  kit.add('soot', box(centerX + radius * 0.5, centerY - radius - 0.5, wall - 4, centerX + radius * 0.5 + 1.4, centerY - radius + SINK_MM, wall - 2.6));
  kit.add('rust', box(centerX - radius * 0.7 - 0.4, centerY + radius * 0.55, 0, centerX - radius * 0.7 + 0.4, centerY + radius * 0.55 + 1.2, wall + 0.6));
}

// Side of a solar array's second port block, from its look seed (each array its own), else its seed
export const arraySideOf = (seed) => makeRng(mixSeed(seed >>> 0, ARRAY_SIDE_SALT)).pick(ARRAY_SECOND_SIDES);

// Solar array: a tidy rack of matched panels on steel legs over a clean concrete base, a port block centre front (east)
// and a second at centre north, west or south by look; look: panel count, tilt, frame finish and bars, and a kerb
function solararray(kit) {
  kit.slab('concrete', kit.clear, 0, ARRAY_BASE_MM);
  const [boxDepth, boxWidth, boxHeight] = ARRAY_BOX_MM;
  const east = kit.W - kit.clear;
  // Port era 0: one tall junction box east, panels full width
  const second = kit.oldPorts ? null : arraySideOf(kit.variant.seed);
  const [low0, top0] = [ARRAY_BASE_MM - SINK_MM, ARRAY_BASE_MM + boxHeight];
  const [midX, midY] = [kit.W / 2, kit.D / 2];
  const blocks = {
    0: box(east - boxDepth, midY - boxWidth / 2, low0, east, midY + boxWidth / 2, top0),
    1: box(midX - boxWidth / 2, kit.D - kit.clear - boxDepth, low0, midX + boxWidth / 2, kit.D - kit.clear, top0),
    2: box(kit.clear, midY - boxWidth / 2, low0, kit.clear + boxDepth, midY + boxWidth / 2, top0),
    3: box(midX - boxWidth / 2, kit.clear, low0, midX + boxWidth / 2, kit.clear + boxDepth, top0),
  };
  if (kit.oldPorts) kit.add('steel', box(east - ARRAY_OLD_BOX_MM[0], midY - ARRAY_OLD_BOX_MM[1] / 2, low0, east, midY + ARRAY_OLD_BOX_MM[1] / 2, ARRAY_BASE_MM + ARRAY_OLD_BOX_MM[2]));
  else {
    kit.add('concrete', blocks[0]);
    kit.add('concrete', blocks[second]);
  }
  const to = east - boxDepth - 0.8;
  const from = to - ARRAY_DEPTH_MM;
  const rise = kit.rng.range(...ARRAY_RISE_MM);
  const panels = kit.rng.pick(ARRAY_PANEL_COUNTS);
  const frame = kit.rng.pick(ARRAY_FRAME_GROUPS);
  const bars = kit.rng.pick(ARRAY_BARS);
  const low = ARRAY_BASE_MM + ARRAY_LOW_MM;
  // Panels stop short of a north or south port block
  const south = kit.clear + 0.6 + (second === 3 ? boxDepth + ARRAY_BLOCK_GAP_MM : 0);
  const north = kit.D - kit.clear - 0.6 - (second === 1 ? boxDepth + ARRAY_BLOCK_GAP_MM : 0);
  const width = (north - south - ARRAY_GAP_MM * (panels - 1)) / panels;
  const tilt = (z, a = from, b = to) => [[a, low + (rise * (to - a)) / ARRAY_DEPTH_MM + z], [b, low + (rise * (to - b)) / ARRAY_DEPTH_MM + z], [b, low + (rise * (to - b)) / ARRAY_DEPTH_MM + z + PANEL_SKIN_MM], [a, low + (rise * (to - a)) / ARRAY_DEPTH_MM + z + PANEL_SKIN_MM]];
  for (let index = 0; index < panels; index++) {
    const y = south + index * (width + ARRAY_GAP_MM);
    kit.add(frame, prismY(tilt(-PANEL_FRAME_MM / 2), y, y + width));
    kit.add('solar', prismY(tilt(PANEL_FRAME_MM / 2), y + PANEL_FRAME_MM, y + width - PANEL_FRAME_MM));
    // Frame bars across the cells, evenly down the slope
    for (let bar = 1; bar <= bars; bar++) {
      const at = from + (ARRAY_DEPTH_MM * bar) / (bars + 1);
      kit.add(frame, prismY(tilt(PANEL_FRAME_MM / 2 + 0.1, at - ARRAY_BAR_MM / 2, at + ARRAY_BAR_MM / 2), y + PANEL_FRAME_MM - SINK_MM, y + width - PANEL_FRAME_MM + SINK_MM));
    }
  }
  // Legs under both edges at each panel joint
  const under = (x) => low - PANEL_FRAME_MM / 2 + (rise * (to - x)) / ARRAY_DEPTH_MM + SINK_MM;
  for (const y of [south + 0.4, ...Array.from({ length: panels - 1 }, (unused, index) => south + (index + 1) * (width + ARRAY_GAP_MM) - ARRAY_GAP_MM / 2), north - 0.4]) {
    for (const x of [from + 1, to - 1]) kit.add('steel', box(x - ARRAY_LEG_MM, y - ARRAY_LEG_MM, ARRAY_BASE_MM - SINK_MM, x + ARRAY_LEG_MM, y + ARRAY_LEG_MM, under(x + ARRAY_LEG_MM)));
  }
  // Cable from the rack's low edge into the box
  kit.add('soot', box(to - 1.2, kit.D / 2 - 0.3, ARRAY_BASE_MM - SINK_MM, east - boxDepth + SINK_MM, kit.D / 2 + 0.3, ARRAY_BASE_MM + 0.5));
  // Kerb on the west, north and south edges of the base, clear of the east side
  if (kit.rng.chance(ARRAY_KERB_CHANCE)) {
    const [kerb, kerbRise] = ARRAY_KERB_MM;
    const [west, southEdge, northEdge] = [kit.clear, kit.clear, kit.D - kit.clear];
    const top = ARRAY_BASE_MM + kerbRise;
    kit.add('concrete', box(west, southEdge, ARRAY_BASE_MM - SINK_MM, west + kerb, northEdge, top));
    kit.add('concrete', box(west, southEdge, ARRAY_BASE_MM - SINK_MM, from - 0.4, southEdge + kerb, top));
    kit.add('concrete', box(west, northEdge - kerb, ARRAY_BASE_MM - SINK_MM, from - 0.4, northEdge, top));
  }
}

// Top style of a cistern look, from the tops its look era knew; the tray body is the funnel
function cisternTop(kit) {
  const rolled = pickGrown(kit.rng, CISTERN_LOOKS, CISTERN_LOOK_SIZES, kit.lookEra);
  return kit.looked ? rolled : CISTERN_TRAY_TOP;
}
export const CISTERN_TOPS = CISTERN_LOOKS;
export const CISTERN_TOP_SIZES = CISTERN_LOOK_SIZES;
export const CISTERN_OPEN = CISTERN_OPEN_TOPS;

// Rain cistern: a squat board-formed concrete tank under a catch top, an overflow spout east
// Look: tank height, top style, bands, a west ladder and weathering; the pad and spout never move (the port sits there)
function cistern(kit) {
  const [centerX, centerY] = [kit.W / 2, kit.D / 2];
  kit.slab('concrete', kit.clear, 0, CISTERN_PAD_MM);
  const [radius, wallRange] = CISTERN_TANK_MM;
  const wall = kit.rng.range(...wallRange);
  const lid = cisternTop(kit);
  kit.cisternTop = lid;
  if (lid === 'twin') twinTanks(kit, wall);
  else if (lid === 'basin') settlingBasin(kit);
  else if (lid === 'square') squareTank(kit, wall);
  else roundTank(kit, wall, lid);
  // Overflow spout through the east wall to the cell edge
  const [spout, spoutZ] = CISTERN_SPOUT_MM;
  kit.add('concrete', prismX(octagon(centerY, spoutZ, spout), Math.min(centerX + radius, CISTERN_EAST_MM) - 1, kit.W - kit.clear));
  kit.add('soot', prismX(octagon(centerY, spoutZ, spout * 0.55), kit.W - kit.clear - 0.4, kit.W - kit.clear + 0.05));
}

// The round tank: lid, bands, ladder and weathering, in the rolls the cistern always had
function roundTank(kit, wall, lid) {
  const [centerX, centerY] = [kit.W / 2, kit.D / 2];
  const [radius] = CISTERN_TANK_MM;
  kit.add('concrete', cyl(centerX, centerY, CISTERN_PAD_MM - SINK_MM, wall, radius, radius, CISTERN_SIDES));
  // Board marks: a thin dark seam at every pour
  const [pour, seam, depth] = CISTERN_BOARD_MM;
  for (let z = CISTERN_PAD_MM + pour; z < wall - pour / 2; z += pour) kit.add('dark', cyl(centerX, centerY, z, z + seam, radius + depth, radius + depth, CISTERN_SIDES));
  // Top: an open catch funnel, a flat lid with a hatch, or a low cone, each lid with a vent
  const [lip, lipRise, rim] = CISTERN_LIP_MM;
  if (lid === 'funnel') {
    kit.add('concrete', cyl(centerX, centerY, wall - SINK_MM, wall + lipRise, radius, lip, CISTERN_SIDES));
    kit.cut(cyl(centerX, centerY, wall - 1, wall + lipRise + 0.5, radius - rim - 1.4, lip - rim, CISTERN_SIDES), 'concrete');
    kit.add('water', cyl(centerX, centerY, wall - 1.2, wall - 0.6, radius - rim - 1.2, radius - rim - 1.2, CISTERN_SIDES));
  } else {
    const [vent, ventHeight] = CISTERN_VENT_MM;
    let top = wall;
    if (lid === 'flat') {
      const [over, thick] = CISTERN_FLAT_MM;
      top = wall + thick;
      kit.add('concrete', cyl(centerX, centerY, wall - SINK_MM, top, radius + over, radius + over, CISTERN_SIDES));
      const [hatch, hatchRise] = CISTERN_HATCH_MM;
      kit.add('steel', box(centerX - hatch - 1.5, centerY - hatch, top - SINK_MM, centerX + hatch - 1.5, centerY + hatch, top + hatchRise));
    } else {
      const [over, coneRise, share] = CISTERN_CONE_MM;
      kit.add('concrete', cyl(centerX, centerY, wall - SINK_MM, wall + coneRise, radius + over, radius * share, CISTERN_SIDES));
      top = wall + coneRise;
    }
    kit.add('steel', cyl(centerX + (lid === 'flat' ? 3 : 0), centerY, top - SINK_MM, top + ventHeight, vent, vent, 8));
    kit.add('soot', cyl(centerX + (lid === 'flat' ? 3 : 0), centerY, top + ventHeight - 0.1, top + ventHeight + 0.3, vent * 1.5, vent * 1.5, 8));
  }
  // Raised bands round the tank, clear of the spout
  const [standOut, bandHeight] = CISTERN_BAND_MM;
  const bands = kit.rng.pick(CISTERN_BANDS);
  for (let band = 1; band <= bands; band++) {
    const level = wall - ((wall - CISTERN_PAD_MM) * band) / (bands + 1.2);
    const clear = Math.abs(level - CISTERN_SPOUT_MM[1]) < CISTERN_SPOUT_MM[0] + bandHeight + 0.4;
    if (!clear) kit.add('concrete', cyl(centerX, centerY, level, level + bandHeight, radius + standOut, radius + standOut, CISTERN_SIDES));
  }
  // Ladder up the west wall
  if (kit.rng.chance(CISTERN_LADDER_CHANCE)) {
    const [spread, half, step, off] = CISTERN_LADDER_MM;
    const face = centerX - radius - off;
    for (const y of [centerY - spread, centerY + spread]) kit.add('steel', box(face - half, y - half, CISTERN_PAD_MM - SINK_MM, face + half, y + half, wall + 1));
    for (let z = CISTERN_PAD_MM + step; z < wall; z += step) kit.add('steel', box(face - half, centerY - spread, z, centerX - radius + SINK_MM * 2, centerY + spread, z + half * 2));
    // Ladder footprint, kept clear of ports
    kit.keepOut = [...(kit.keepOut || []), { min: [face - half, centerY - spread - half, 0], max: [centerX - radius + SINK_MM * 2, centerY + spread + half, wall + 1] }];
  }
  // Weathering: rain streaks down the north, west and south walls, and a damp line at the foot
  const [streakHalf, streakOut, streakLength] = CISTERN_STREAK_MM;
  const streaks = kit.rng.int(...CISTERN_STREAKS);
  for (let index = 0; index < streaks; index++) {
    const side = kit.rng.pick(['north', 'south', 'west']);
    const along = kit.rng.range(-radius * 0.35, radius * 0.35);
    const length = kit.rng.range(...streakLength);
    const face = radius + streakOut;
    const [x0, y0, x1, y1] = side === 'west'
      ? [centerX - face, centerY + along - streakHalf, centerX - radius + SINK_MM, centerY + along + streakHalf]
      : side === 'north' ? [centerX + along - streakHalf, centerY + radius - SINK_MM, centerX + along + streakHalf, centerY + face] : [centerX + along - streakHalf, centerY - face, centerX + along + streakHalf, centerY - radius + SINK_MM];
    kit.add('soot', box(x0, y0, wall - length, x1, y1, wall - 0.3));
  }
  if (kit.rng.chance(CISTERN_DAMP_CHANCE)) kit.add('dark', cyl(centerX, centerY, CISTERN_PAD_MM - SINK_MM, CISTERN_PAD_MM + CISTERN_DAMP_MM, radius + depth * 1.5, radius + depth * 1.5, CISTERN_SIDES));
}

// Board seams round a round wall
function roundSeams(kit, centerX, centerY, radius, from, to, sides) {
  const [pour, seam, depth] = CISTERN_BOARD_MM;
  for (let z = from + pour; z < to - pour / 2; z += pour) kit.add('dark', cyl(centerX, centerY, z, z + seam, radius + depth, radius + depth, sides));
}

// Twin tanks: two narrow open tanks on one shared slab, joined by a short pipe
function twinTanks(kit, wall) {
  const centerY = kit.D / 2;
  const [radius, west, east] = TWIN_MM;
  const centers = [kit.W / 2 - west, kit.W / 2 + east];
  const [rise, margin] = TWIN_SLAB_MM;
  const base = CISTERN_PAD_MM + rise;
  kit.add('concrete', box(centers[0] - radius - margin, centerY - radius - margin, CISTERN_PAD_MM - SINK_MM, centers[1] + radius, centerY + radius + margin, base));
  for (const centerX of centers) {
    kit.add('concrete', cyl(centerX, centerY, base - SINK_MM, wall, radius, radius, TWIN_SIDES));
    roundSeams(kit, centerX, centerY, radius, base, wall, TWIN_SIDES);
    kit.cut(cyl(centerX, centerY, wall - SQUARE_RIM_MM[1], wall + 0.5, radius - TWIN_RIM_MM, radius - TWIN_RIM_MM, TWIN_SIDES), 'concrete');
    kit.add('water', cyl(centerX, centerY, wall - SQUARE_RIM_MM[1] - 0.2, wall - SQUARE_RIM_MM[1] + 0.6, radius - TWIN_RIM_MM + 0.1, radius - TWIN_RIM_MM + 0.1, TWIN_SIDES));
  }
  const [pipe, pipeZ] = TWIN_PIPE_MM;
  kit.add('steel', prismX(octagon(centerY, base + pipeZ, pipe), centers[0] + radius - 1, centers[1] - radius + 1));
  for (const x of [centers[0] + radius + 0.2, centers[1] - radius - 0.2]) kit.add('rust', prismX(octagon(centerY, base + pipeZ, pipe * 1.5), x - 0.2, x + 0.2));
}

// Settling basin: a wide shallow bowl on stepped rings, an overflow lip south with a stain down from it
function settlingBasin(kit) {
  const [centerX, centerY] = [kit.W / 2 - BASIN_SHIFT_MM, kit.D / 2];
  let from = CISTERN_PAD_MM;
  for (const [radius, top] of BASIN_STEPS_MM) {
    kit.add('concrete', cyl(centerX, centerY, from - SINK_MM, top, radius, radius, CISTERN_SIDES));
    from = top;
  }
  const [low, high, rim] = BASIN_BOWL_MM;
  kit.add('concrete', cyl(centerX, centerY, from - SINK_MM, rim, low, high, CISTERN_SIDES));
  const [floor, hollowLow, hollowHigh] = BASIN_HOLLOW_MM;
  const hollowAt = (z) => hollowLow + ((hollowHigh - hollowLow) * (z - floor)) / (rim - floor);
  kit.cut(cyl(centerX, centerY, floor, rim + 0.5, hollowLow, hollowAt(rim + 0.5), CISTERN_SIDES), 'concrete');
  const waterTop = floor + BASIN_WATER_MM;
  kit.add('water', cyl(centerX, centerY, floor - 0.2, waterTop, hollowLow + 0.1, hollowAt(waterTop) + 0.1, CISTERN_SIDES));
  // Overflow notch and lip on the south rim
  const [half, notch, standOut] = BASIN_LIP_MM;
  const face = (radius) => centerY - radius * Math.cos(Math.PI / CISTERN_SIDES);
  kit.cut(box(centerX - half, face(high) - 1, rim - notch, centerX + half, face(hollowHigh) + 0.4, rim + 0.5), 'concrete');
  const lipZ = rim - notch;
  kit.add('concrete', box(centerX - half, face(high) - standOut, lipZ - 0.5, centerX + half, face(high) + 0.4, lipZ));
  // Stain down the bowl and both steps under the lip
  const [stain, out] = BASIN_STAIN_MM;
  const slope = [[face(low) - out, from], [face(high) - out, lipZ - 0.5], [face(high) + 0.3, lipZ - 0.5], [face(low) + 0.3, from]];
  kit.add('dark', prismX(slope, centerX - stain, centerX + stain));
  BASIN_STEPS_MM.forEach(([radius, top], step) => {
    const bottom = step === 0 ? CISTERN_PAD_MM : BASIN_STEPS_MM[step - 1][1];
    const inner = step + 1 < BASIN_STEPS_MM.length ? BASIN_STEPS_MM[step + 1][0] : low;
    kit.add('dark', box(centerX - stain * (1.2 + 0.2 * (1 - step)), face(radius) - out, bottom, centerX + stain * (1.2 + 0.2 * (1 - step)), face(inner) + 0.3, top + out));
  });
}

// Square open tank: squared board-formed walls, water inside, a plank walkway across north to south
function squareTank(kit, wall) {
  const [centerX, centerY] = [kit.W / 2, kit.D / 2];
  const half = SQUARE_HALF_MM;
  const [thick, drop] = SQUARE_RIM_MM;
  kit.add('concrete', box(centerX - half, centerY - half, CISTERN_PAD_MM - SINK_MM, centerX + half, centerY + half, wall));
  const [pour, seam, depth] = CISTERN_BOARD_MM;
  for (let z = CISTERN_PAD_MM + pour; z < wall - pour / 2; z += pour) kit.add('dark', box(centerX - half - depth, centerY - half - depth, z, centerX + half + depth, centerY + half + depth, z + seam));
  const inner = half - thick;
  kit.cut(box(centerX - inner, centerY - inner, wall - drop, centerX + inner, centerY + inner, wall + 0.5), 'concrete');
  kit.add('water', box(centerX - inner - 0.1, centerY - inner - 0.1, wall - drop - 0.2, centerX + inner + 0.1, centerY + inner + 0.1, wall - drop + 0.6));
  // Walkway planks resting on the north and south walls
  const [plank, gap, plankThick, count] = PLANK_MM;
  const start = centerX - PLANK_SHIFT_MM - (count * plank + (count - 1) * gap) / 2;
  for (let index = 0; index < count; index++) {
    const x = start + index * (plank + gap);
    kit.add('wood', box(x, centerY - half + thick / 3, wall - SINK_MM, x + plank, centerY + half - thick / 3, wall + plankThick));
  }
}

// Scrappy lamp: a small generator box carries the power in; a cable runs up a spliced pole to a hooded bulb
function scraplamp(kit) {
  const [depth, width, height] = LAMP_BOX_MM;
  const east = kit.W - kit.clear;
  const middle = kit.D / 2;
  const west = east - depth;
  kit.add(kit.rng.pick(LAMP_BOX_GROUPS), box(west, middle - width / 2, 0, east, middle + width / 2, height));
  // Exhaust stub and pull handle on the lid, vents on the west face
  const exhaustY = middle + width / 2 - 1.3;
  kit.add('soot', cyl(west + depth / 2, exhaustY, height - SINK_MM, height + LAMP_EXHAUST_MM[1], LAMP_EXHAUST_MM[0], LAMP_EXHAUST_MM[0], 8));
  const [handle, handleHalf, handleRise] = LAMP_HANDLE_MM;
  kit.add('dark', box(west + depth / 2 - handleHalf, middle - width / 2 + 0.8, height - SINK_MM, west + depth / 2 + handleHalf, middle - width / 2 + 0.8 + handle, height + handleRise));
  const vents = kit.rng.int(...LAMP_VENTS);
  for (let index = 0; index < vents; index++) {
    const z = 1.2 + index * ((height - 2.4) / Math.max(1, vents - 1));
    kit.add('soot', box(west - LAMP_VENT_MM[1], middle - width / 2 + 1, z - LAMP_VENT_MM[0], west + SINK_MM, middle + width / 2 - 1, z + LAMP_VENT_MM[0]));
  }
  // The pole stands in a cinder block in the middle of the cell
  const [footLength, footWidth, footHeight] = LAMP_FOOT_MM;
  const poleX = kit.W / 2 - 1;
  kit.add(kit.rng.pick(['concrete', 'dark']), box(poleX - footLength / 2, middle - footWidth / 2, 0, poleX + footLength / 2, middle + footWidth / 2, footHeight));
  const [half, top] = LAMP_POLE_MM;
  const poleGroup = kit.rng.pick(LAMP_POLE_GROUPS);
  const splice = kit.rng.range(...LAMP_SPLICE_MM);
  const [shiftX, shiftY] = [kit.rng.range(-1, 1) * LAMP_SPLICE_SHIFT_MM, kit.rng.range(-1, 1) * LAMP_SPLICE_SHIFT_MM];
  kit.add(poleGroup, box(poleX - half, middle - half, footHeight - SINK_MM - 1, poleX + half, middle + half, splice + 1));
  kit.add(poleGroup, box(poleX - half + shiftX, middle - half + shiftY, splice - 1, poleX + half + shiftX, middle + half + shiftY, top));
  // A steel strap over the splice keeps the two lengths together
  const reach = half + Math.max(Math.abs(shiftX), Math.abs(shiftY)) + LAMP_STRAP_MM[0];
  kit.add('steel', box(poleX - reach, middle - reach, splice - LAMP_STRAP_MM[1], poleX + reach, middle + reach, splice + LAMP_STRAP_MM[1]));
  // Bracket arm off the top, away from the box, with the hooded bulb on its end
  const [armX, armY] = kit.rng.pick(LAMP_ARM_SIDES);
  const [armReach, armHalf] = LAMP_ARM_MM;
  const topX = poleX + shiftX;
  const topY = middle + shiftY;
  const endX = topX + armX * armReach;
  const endY = topY + armY * armReach;
  const armLow = top - 2 * armHalf;
  kit.add('steel', box(Math.min(topX, endX) - armHalf, Math.min(topY, endY) - armHalf, armLow, Math.max(topX, endX) + armHalf, Math.max(topY, endY) + armHalf, top));
  const [bulb, bulbHeight] = LAMP_BULB_MM;
  kit.add('lamp', cyl(endX, endY, top - SINK_MM, top + bulbHeight, bulb, bulb, 8));
  const [hoodLow, hoodHigh, hoodHeight] = LAMP_HOOD_MM;
  kit.add(kit.rng.pick(LAMP_HOOD_GROUPS), cyl(endX, endY, top + bulbHeight - SINK_MM, top + bulbHeight + hoodHeight, hoodLow, hoodHigh, 8));
  kit.anchors.lamps.push([endX, endY, top + bulbHeight / 2]);
  // Cable: out of the box low on its west face, over the ground, up the pole's east side, along the arm
  const cable = LAMP_CABLE_MM;
  const cableY = middle - half + cable + 0.1;
  kit.add('soot', box(poleX + half - SINK_MM, cableY - cable, 0, west + SINK_MM, cableY + cable, cable * 2));
  kit.add('soot', box(poleX + half - SINK_MM, cableY - cable, 0, poleX + half + cable * 2, cableY + cable, splice - LAMP_STRAP_MM[1]));
  kit.add('soot', box(topX + half - SINK_MM, cableY + shiftY - cable, splice + LAMP_STRAP_MM[1], topX + half + cable * 2, cableY + shiftY + cable, armLow + SINK_MM));
  const ties = kit.rng.int(...LAMP_TIES);
  for (let index = 0; index < ties; index++) {
    const z = footHeight + 1.5 + index * ((splice - footHeight - 3) / Math.max(1, ties));
    kit.add('dark', box(poleX - half - 0.12, middle - half - 0.12, z, poleX + half + cable * 2 + 0.12, middle + half + 0.12, z + 0.45));
  }
  // A fuel can beside the box, now and then
  if (kit.rng.chance(LAMP_CAN_CHANCE)) {
    const [canLength, canWidth, canHeight] = LAMP_CAN_MM;
    const canX = west - canLength - 0.6;
    const canY = middle + width / 2 - canWidth;
    kit.add('paintRose', box(canX - canLength, canY - canWidth, 0, canX + canLength, canY + canWidth, canHeight));
  }
}

export const SALVAGE_RECIPES = { scrapsolar, scrapwater, waterworks, solararray, cistern, scraplamp };
