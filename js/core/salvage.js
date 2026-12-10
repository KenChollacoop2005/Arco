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

export const SALVAGE_RECIPES = { scrapsolar, scrapwater, waterworks };
