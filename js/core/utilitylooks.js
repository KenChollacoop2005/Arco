import { box, cyl, pyramid } from './kit.js';
import { makeRng, mixSeed } from './rng.js';
import { CELL_MM, SIGNATURE_PLANTERS } from '../config.js';
import { FOOTPRINTS } from './grid.js';
import { planterBoxOf } from './plots.js';
import { isBasicRelay } from './fx.js';
import { relayLookOf } from './slabskins.js';

// Seeded looks for owned utility pieces with one body, and marks for visible traits; mesh builds only, prints and ports keep the plain body
const LOOK_SALT = 0x4c6b; // keeps the look roll apart from shape rolls
const SINK_MM = 0.25; // parts sunk into what holds them
const SIDES = 8; // facets on round parts
const LOOK_COUNTS = { floodlight: 4, smallpump: 3, powerroom: 3, generator: 3, raincatcher: 3, well: 3 }; // looks per family, look 0 is the plain body
const FLOOD_TOP_MM = 4.5; // floodlight head drop below the top, as its recipe
const PAD_MM = 4; // concrete pad under a floodlight, as its recipe
const TWIN_POLE_MM = [7.5, 5, 0.62, 1.6, 1, 2.6, 2]; // second pole offset x, offset y, height share, half base, half top, head half length, head height
const CLUSTER_MM = [0.8, 0, 5.2, 1.3, 2.2, 0.4]; // cluster pole radius, rise above the top, arm reach, lamp radius, lamp height, arm half thickness
const BRACKET_MM = [9.5, 0.6, 2, 2.4, 1.6, 6, 4.5]; // bracket arm reach, half thickness, below the top, head half size, head height, lower arm drop, lower arm reach
const RISER_MM = [4, 5, 0.8, 20]; // pump riser loop x, half spread, pipe radius, top height
const HOOD_MM = [0.3, 5.5, 17, 6.4, 0.8]; // pump hood post half width, half span, height, roof half size, roof thickness
const GANTRY_MM = [9, 0.45, 23, 10, 0.5, 0.6, 1.6]; // power gantry pole offset, half width, height, arm half length, arm half thickness, insulator radius, insulator height
const CANOPY_MM = [0.35, 21, 0.7, 1]; // power canopy post half width, roof height, roof thickness, inset from the edge
const TWIN_STACK_MM = [6, 1.6, 2, 1]; // second stack offset, radius, below the top, soot cap
const RADIATOR_MM = [3, 3, 4, 2.4, 0.6]; // roof radiator half size, offset, height, fan radius, fan height
const STANDPIPE_MM = [8, 1.5, 22, 2.2, 0.8]; // rain standpipe corner offset, radius, height, cap radius, cap height
const FRAME_MM = [10.5, 0.35, 21, 0.5]; // rain catch frame half span, post half width, height, rail half thickness
const ROOF_STEPS_MM = [[9.5, 7, 18], [9, 4.6, 19.2], [8.5, 2.2, 20.4]]; // well roof steps: half length, half depth, bottom
const ROOF_STEP_MM = 1.3; // well roof step thickness
const HAND_PUMP_MM = [9.5, 0.6, 12, 6, 0.4]; // hand pump corner offset, post half width, height, handle reach, handle half thickness
const TRAY_MM = [5, 2.2, 1.2, 0.3]; // Self-cleaning tray half length, half width, height, wall
const SUN_PANEL_MM = [2.4, 1.6, 0.4, 1.2]; // Solar lamp panel half length, half width, thickness, stand
const SPOUT_MM = [0.7, 3, 0.5, 4.5, 8]; // Overflow spout half size, reach past the drum, stream radius, drum radius inside, height

// Which look a piece wears, from its own seed; 0 for families with one look
export function utilityLookOf(variant) {
  const count = LOOK_COUNTS[variant.family];
  return count ? makeRng(mixSeed(variant.seed >>> 0, LOOK_SALT)).int(0, count - 1) : 0;
}

// Floodlight looks: twin poles, a tall pole with a lamp cluster, a wall bracket arm
function floodlight(kit, look, at) {
  const [x, y] = at;
  if (look === 1) {
    const [dx, dy, share, baseHalf, topHalf, headHalf, headTall] = TWIN_POLE_MM;
    const top = kit.H * share;
    kit.add('steelStub', pyramid(x + dx, y + dy, PAD_MM - SINK_MM, top, baseHalf, topHalf));
    kit.add('lamp', box(x + dx - headHalf, y + dy - topHalf - 1.6, top - headTall, x + dx + headHalf, y + dy - topHalf + SINK_MM, top));
  }
  if (look === 2) {
    const [radius, rise, reach, lampRadius, lampTall, armHalf] = CLUSTER_MM;
    const top = kit.H + rise;
    kit.add('steelStub', cyl(x, y, kit.H - SINK_MM, top, radius, radius, SIDES));
    kit.add('steelStub', box(x - reach, y - armHalf, top - 1, x + reach, y + armHalf, top - 1 + armHalf * 2));
    kit.add('steelStub', box(x - armHalf, y - reach, top - 1, x + armHalf, y + reach, top - 1 + armHalf * 2));
    for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) kit.add('lamp', cyl(x + ux * reach, y + uy * reach, top - 1 - lampTall, top - 1 + SINK_MM, lampRadius, lampRadius * 0.7, SIDES));
  }
  if (look === 3) {
    const [reach, half, below, headHalf, headTall, lowDrop, lowReach] = BRACKET_MM;
    const arm = kit.H - below;
    kit.add('steelStub', box(x, y - half, arm, x + reach, y + half, arm + half * 2));
    kit.add('steelStub', box(x, y - half, arm - lowDrop, x + lowReach, y + half, arm - lowDrop + half * 2));
    kit.add('steelStub', box(x + lowReach - half, y - half, arm - lowDrop, x + lowReach + half, y + half, arm + SINK_MM));
    kit.add('lamp', box(x + reach - headHalf, y - headHalf, arm - headTall, x + reach + headHalf * 0.4, y + headHalf, arm + SINK_MM));
  }
}

// Small pump looks: a pipe riser loop over the pump, a roofed guard hood
function smallpump(kit, look, at) {
  const [x, y] = at;
  if (look === 1) {
    const [loopX, spread, radius, top] = RISER_MM;
    for (const side of [-1, 1]) kit.add('steelStub', cyl(loopX, y + side * spread, 1 - SINK_MM, top, radius, radius, SIDES));
    kit.add('steelStub', box(loopX - radius, y - spread - radius, top - radius * 2, loopX + radius, y + spread + radius, top));
  }
  if (look === 2) {
    const [post, span, tall, roof, thick] = HOOD_MM;
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) kit.add('steelStub', box(x + dx * span - post, y + dy * span - post, 1 - SINK_MM, x + dx * span + post, y + dy * span + post, tall));
    kit.add('darkStub', box(x - roof, y - roof, tall - SINK_MM, x + roof, y + roof, tall + thick));
  }
}

// Power room looks: an insulator gantry over the room, a canopy roof on posts
function powerroom(kit, look, at) {
  const [x, y] = at;
  if (look === 1) {
    const [offset, half, tall, arm, armHalf, radius, insulator] = GANTRY_MM;
    const back = kit.D - kit.clear - 1.5;
    for (const side of [-1, 1]) kit.add('steelStub', box(x + side * offset - half, back - half, 1 - SINK_MM, x + side * offset + half, back + half, tall));
    kit.add('steelStub', box(x - arm, back - armHalf, tall - armHalf * 2, x + arm, back + armHalf, tall));
    for (const along of [-arm * 0.6, 0, arm * 0.6]) kit.add('concreteStub', cyl(x + along, back, tall - SINK_MM, tall + insulator, radius, radius * 0.75, SIDES));
  }
  if (look === 2) {
    const [post, roof, thick, inset] = CANOPY_MM;
    const low = kit.clear + inset;
    const posts = [[low, low], [kit.W - low, low], [kit.W - low, kit.D - low], [low, kit.D - low]];
    for (const [px, py] of posts) kit.add('steelStub', box(px - post, py - post, 1 - SINK_MM, px + post, py + post, roof));
    kit.add('darkStub', box(low - post, low - post, roof - SINK_MM, kit.W - low + post, kit.D - low + post, roof + thick));
  }
}

// Generator room looks: a second, thinner stack, a roof radiator with a fan
function generator(kit, look) {
  const [x, y] = kit.cellCenters()[0];
  if (look === 1) {
    const [offset, radius, below, cap] = TWIN_STACK_MM;
    const roomTop = kit.H - 9;
    kit.add('steelStub', cyl(x - offset, y - offset, roomTop - SINK_MM, kit.H - below - cap, radius, radius, SIDES));
    kit.add('darkStub', cyl(x - offset, y - offset, kit.H - below - cap, kit.H - below, radius, radius, SIDES));
  }
  if (look === 2) {
    const [half, offset, tall, fan, fanTall] = RADIATOR_MM;
    const roomTop = kit.H - 9;
    const [cx, cy] = [x - offset - half, y + offset + half];
    kit.add('steelStub', box(cx - half, cy - half, roomTop - SINK_MM, cx + half, cy + half, roomTop + tall));
    kit.add('darkStub', cyl(cx, cy, roomTop + tall - SINK_MM, roomTop + tall + fanTall, fan, fan, SIDES * 2));
  }
}

// Rain catcher looks: a tall standpipe at a corner, an open catch frame round the dish
function raincatcher(kit, look) {
  for (const [x, y] of kit.cellCenters()) {
    if (look === 1) {
      const [offset, radius, tall, cap, capTall] = STANDPIPE_MM;
      kit.add('steelStub', cyl(x + offset, y + offset, 1, tall, radius, radius, SIDES));
      kit.add('darkStub', cyl(x + offset, y + offset, tall - SINK_MM, tall + capTall, cap, cap, SIDES));
    }
    if (look === 2) {
      const [span, post, tall, rail] = FRAME_MM;
      for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) kit.add('steelStub', box(x + dx * span - post, y + dy * span - post, 1, x + dx * span + post, y + dy * span + post, tall));
      for (const side of [-1, 1]) {
        kit.add('steelStub', box(x - span, y + side * span - rail, tall - rail * 2, x + span, y + side * span + rail, tall));
        kit.add('steelStub', box(x + side * span - rail, y - span, tall - rail * 2, x + side * span + rail, y + span, tall));
      }
    }
  }
}

// Well looks: a stepped roof over the beam, a hand pump at a corner
function well(kit, look, at) {
  const [x, y] = at;
  if (look === 1) for (const [half, depth, low] of ROOF_STEPS_MM) kit.add('woodStub', box(x - half, y - depth, low - SINK_MM, x + half, y + depth, low + ROOF_STEP_MM));
  if (look === 2) {
    const [offset, half, tall, reach, thick] = HAND_PUMP_MM;
    const [px, py] = [x - offset, y + offset];
    kit.add('steelStub', box(px - half, py - half, 0, px + half, py + half, tall));
    kit.add('steelStub', box(px, py - thick, tall - 1, px + reach, py + thick, tall - 1 + thick * 2));
    kit.add('steelStub', box(px - half, py - reach * 0.4, tall * 0.55, px + half, py + half, tall * 0.55 + thick * 2));
  }
}

const LOOKS = { floodlight, smallpump, powerroom, generator, raincatcher, well }; // look painters by family

// Visible trait marks: a water tray, a small panel, a spout
function traitMark(kit, at) {
  const [x, y] = at;
  const trait = kit.variant.tr;
  if (trait === 'selfcleaning') {
    const [half, wide, tall, wall] = TRAY_MM;
    const low = y - kit.D / 2 + kit.clear + wide + 0.5;
    kit.add('steelStub', box(x - half, low - wide, 1 - SINK_MM, x + half, low + wide, 1 + tall));
    kit.add('waterStub', box(x - half + wall, low - wide + wall, 1 + tall - 0.4, x + half - wall, low + wide - wall, 1 + tall + 0.05));
  }
  if (trait === 'solarlamp') {
    const [half, wide, thick, stand] = SUN_PANEL_MM;
    kit.add('steelStub', box(x - 0.25, y - 0.25, kit.H - SINK_MM, x + 0.25, y + 0.25, kit.H + stand));
    kit.add('solarStub', pyramid(x, y, kit.H + stand, kit.H + stand + thick, Math.max(half, wide), Math.max(half, wide)));
  }
  if (trait === 'overflow') {
    const [half, reach, stream, inside, high] = SPOUT_MM;
    const [cx, cy] = kit.cellCenters()[0];
    kit.add('steelStub', box(cx + inside, cy - half, high - half, cx + inside + reach, cy + half, high + half));
    kit.add('waterStub', cyl(cx + inside + reach - half, cy, 1, high - half, stream, stream, SIDES));
  }
}

// Built-in planter box: four board walls round a soil fill, in the first footprint cell
function planterBox(kit) {
  const box0 = planterBoxOf(kit.variant);
  const [cellX, cellY] = (FOOTPRINTS[kit.variant.fp] || [[0, 0]])[0];
  const [x, y] = [cellX * CELL_MM + box0.x, cellY * CELL_MM + box0.y];
  const { half, wall, floor, top, soil } = box0;
  kit.add('woodStub', box(x - half, y - half, floor - SINK_MM, x + half, y - half + wall, top));
  kit.add('woodStub', box(x - half, y + half - wall, floor - SINK_MM, x + half, y + half, top));
  kit.add('woodStub', box(x - half, y - half + wall, floor - SINK_MM, x - half + wall, y + half - wall, top));
  kit.add('woodStub', box(x + half - wall, y - half + wall, floor - SINK_MM, x + half, y + half - wall, top));
  kit.add('darkStub', box(x - half + wall, y - half + wall, floor - SINK_MM, x + half - wall, y + half - wall, soil));
}

// Adds the seeded look and the trait mark of an owned utility piece; mesh builds only
export function dressUtility(kit) {
  if (SIGNATURE_PLANTERS.includes(kit.variant.tr)) planterBox(kit);
  const paint = LOOKS[kit.variant.family];
  const at = [kit.W / 2, kit.D / 2];
  const own = { ...kit.variant, seed: kit.baseSeed };
  // The basic relay's built-in skin picks its look (Run M13)
  const picked = isBasicRelay(own) ? relayLookOf(own) : null;
  const look = picked === null ? utilityLookOf(own) : picked;
  if (paint && look > 0) paint(kit, look, at);
  if (kit.variant.tr) traitMark(kit, at);
}
