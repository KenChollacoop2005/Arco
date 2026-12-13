import { box, prismX, prismY, cyl, octagon } from './kit.js';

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
const MAIN_PAD_MM = 2; // water main concrete pad
const MAIN_TANK_MM = [5.8, 17, 3]; // tank radius, top of its wall, dome rise
const MAIN_PIPE_MM = [1.4, 2.8, 1, 5.5]; // outlet pipe radius, flange plate half size, flange depth, pipe height
const MAIN_DROP_MM = [1.7, 11, 2.4]; // main line radius, its height off the tank, out from the tank wall
const MAIN_COLLAR_MM = [2.6, 1.2]; // collar where the main line goes into the ground, radius and height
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
const ARRAY_BOX_MM = [2.6, 5, 3.4]; // junction box depth, width, height, on the east edge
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
const CISTERN_LIDS = ['funnel', 'funnel', 'flat', 'cone']; // top styles, by look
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

// Water main: a banded tank on a pad, flanged outlets on three sides, the main line bending into the ground on the fourth
function waterworks(kit) {
  const [centerX, centerY] = [kit.W / 2, kit.D / 2];
  kit.slab('concrete', kit.clear, 0, MAIN_PAD_MM);
  const [radius, wall, dome] = MAIN_TANK_MM;
  const paint = kit.rng.pick(MAIN_GROUPS);
  kit.add(paint, cyl(centerX, centerY, MAIN_PAD_MM - SINK_MM, wall, radius, radius, MAIN_SIDES));
  kit.add(paint, cyl(centerX, centerY, wall - SINK_MM, wall + dome, radius, radius * 0.45, MAIN_SIDES));
  kit.add('soot', cyl(centerX, centerY, wall + dome - SINK_MM, wall + dome + 0.8, radius * 0.3, radius * 0.3, 8));
  for (const share of MAIN_BANDS) {
    const level = MAIN_PAD_MM + (wall - MAIN_PAD_MM) * share;
    kit.add('hazard', cyl(centerX, centerY, level, level + MAIN_BAND_MM, radius + 0.3, radius + 0.3, MAIN_SIDES));
  }
  // Outlets east, north and west, each a pipe to a flange near the cell edge
  const [pipe, flange, flangeDepth, pipeZ] = MAIN_PIPE_MM;
  const edge = kit.clear;
  kit.add('steel', prismX(octagon(centerY, pipeZ, pipe), centerX, kit.W - edge - flangeDepth + SINK_MM));
  kit.add('rust', box(kit.W - edge - flangeDepth, centerY - flange, pipeZ - flange, kit.W - edge, centerY + flange, pipeZ + flange));
  kit.add('steel', prismY(octagon(centerX, pipeZ, pipe), centerY, kit.D - edge - flangeDepth + SINK_MM));
  kit.add('rust', box(centerX - flange, kit.D - edge - flangeDepth, pipeZ - flange, centerX + flange, kit.D - edge, pipeZ + flange));
  kit.add('steel', prismX(octagon(centerY, pipeZ, pipe), edge + flangeDepth - SINK_MM, centerX));
  kit.add('rust', box(edge, centerY - flange, pipeZ - flange, edge + flangeDepth, centerY + flange, pipeZ + flange));
  // Main line: out of the tank's south wall, over, and down into the ground through a collar
  const [main, mainZ, out] = MAIN_DROP_MM;
  const downY = centerY - radius - out;
  kit.add('steel', prismY(octagon(centerX, mainZ, main), downY - main, centerY - radius + SINK_MM));
  kit.add('steel', cyl(centerX, downY, 0, mainZ + main, main, main, 10));
  kit.add('soot', cyl(centerX, downY, 0, MAIN_COLLAR_MM[1] + MAIN_PAD_MM, MAIN_COLLAR_MM[0], MAIN_COLLAR_MM[0], 10));
  // Valve wheel on the main line
  const [wheel, rim, stem] = MAIN_VALVE_MM;
  const valveY = (downY + centerY - radius) / 2;
  kit.add('steel', cyl(centerX, valveY, mainZ, mainZ + main + stem, 0.35, 0.35, 6));
  kit.add('hazard', cyl(centerX, valveY, mainZ + main + stem, mainZ + main + stem + rim * 2, wheel, wheel, 10));
  // Gauge and ladder
  kit.add('soot', box(centerX + radius * 0.5, centerY - radius - 0.5, wall - 4, centerX + radius * 0.5 + 1.4, centerY - radius + SINK_MM, wall - 2.6));
  kit.add('rust', box(centerX - radius * 0.7 - 0.4, centerY + radius * 0.55, MAIN_PAD_MM - SINK_MM, centerX - radius * 0.7 + 0.4, centerY + radius * 0.55 + 1.2, wall + 0.6));
}

// Solar array: a tidy rack of matched panels on steel legs over a clean concrete base, a junction box east
// Look: panel count, tilt, frame finish and bars, and a kerb; the junction box and base never move (the port sits there)
function solararray(kit) {
  kit.slab('concrete', kit.clear, 0, ARRAY_BASE_MM);
  const [boxDepth, boxWidth, boxHeight] = ARRAY_BOX_MM;
  const east = kit.W - kit.clear;
  kit.add('steel', box(east - boxDepth, kit.D / 2 - boxWidth / 2, ARRAY_BASE_MM - SINK_MM, east, kit.D / 2 + boxWidth / 2, ARRAY_BASE_MM + boxHeight));
  const to = east - boxDepth - 0.8;
  const from = to - ARRAY_DEPTH_MM;
  const rise = kit.rng.range(...ARRAY_RISE_MM);
  const panels = kit.rng.pick(ARRAY_PANEL_COUNTS);
  const frame = kit.rng.pick(ARRAY_FRAME_GROUPS);
  const bars = kit.rng.pick(ARRAY_BARS);
  const low = ARRAY_BASE_MM + ARRAY_LOW_MM;
  const south = kit.clear + 0.6;
  const north = kit.D - kit.clear - 0.6;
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

// Rain cistern: a squat board-formed concrete tank under a catch top, an overflow spout east
// Look: tank height, top style, bands, a west ladder and weathering; the pad and spout never move (the port sits there)
function cistern(kit) {
  const [centerX, centerY] = [kit.W / 2, kit.D / 2];
  kit.slab('concrete', kit.clear, 0, CISTERN_PAD_MM);
  const [radius, wallRange] = CISTERN_TANK_MM;
  const wall = kit.rng.range(...wallRange);
  kit.add('concrete', cyl(centerX, centerY, CISTERN_PAD_MM - SINK_MM, wall, radius, radius, CISTERN_SIDES));
  // Board marks: a thin dark seam at every pour
  const [pour, seam, depth] = CISTERN_BOARD_MM;
  for (let z = CISTERN_PAD_MM + pour; z < wall - pour / 2; z += pour) kit.add('dark', cyl(centerX, centerY, z, z + seam, radius + depth, radius + depth, CISTERN_SIDES));
  // Top: an open catch funnel, a flat lid with a hatch, or a low cone, each lid with a vent
  const lid = kit.rng.pick(CISTERN_LIDS);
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
  // Overflow spout through the east wall to the cell edge
  const [spout, spoutZ] = CISTERN_SPOUT_MM;
  kit.add('concrete', prismX(octagon(centerY, spoutZ, spout), centerX + radius - 1, kit.W - kit.clear));
  kit.add('soot', prismX(octagon(centerY, spoutZ, spout * 0.55), kit.W - kit.clear - 0.4, kit.W - kit.clear + 0.05));
}

export const SALVAGE_RECIPES = { scrapsolar, scrapwater, waterworks, solararray, cistern };
