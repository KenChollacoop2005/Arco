import { box, cyl, pyramid } from './kit.js';
import { makeRng, mixSeed } from './rng.js';

// Seeded looks for owned utility pieces with one body, and marks for visible traits; mesh builds only, prints and ports keep the plain body
const LOOK_SALT = 0x4c6b; // keeps the look roll apart from shape rolls
const SINK_MM = 0.25; // parts sunk into what holds them
const SIDES = 8; // facets on round parts
const LOOK_COUNTS = { floodlight: 4, smallpump: 3, powerroom: 3, generator: 3, raincatcher: 3, well: 3 }; // looks per family, look 0 is the plain body
const FLOOD_TOP_MM = 4.5; // floodlight head drop below the top, as its recipe
const FLOOD_ARM_MM = [5.5, 0.45]; // floodlight crossbar half length, half thickness
const FLOOD_TWIN_MM = [1.6, 1.1, 2.2]; // twin heads half width, half depth, height
const BALLAST_MM = [3.2, 1.6, 2.2]; // ballast block half length, half width, height
const LADDER_MM = [0.25, 1.2, 1.6]; // ladder rail half width, rail gap, rung pitch
const VISOR_MM = [4.6, 1.2, 0.35]; // head visor half length, reach, thickness
const VALVE_MM = [1.4, 0.3, 3]; // valve wheel radius, rim, stem height
const CAGE_MM = [0.3, 5.5, 7]; // cage bar half width, half span, height
const FENCE_MM = [0.3, 4.5, 0.6]; // fence post half width, height, rail thickness
const SIGN_MM = [2, 0.2, 2.4]; // warning sign half width, thickness, height
const STACK_RING_MM = [3.9, 0.6, 7, 4.5]; // generator stack ring radius, height, drops below the top
const DRUM_HOOP_MM = [5.35, 0.5, 3, 7]; // rain catcher hoop radius, height, two heights
const BUCKET_MM = [1.2, 2, 9, 16]; // well bucket radius, height, bottom, beam height
const LID_MM = [3, 6.4, 0.5, 6.5]; // well lid half width, half length, thickness, curb top
const TRAY_MM = [5, 2.2, 1.2, 0.3]; // Self-cleaning tray half length, half width, height, wall
const SUN_PANEL_MM = [2.4, 1.6, 0.4, 1.2]; // Solar lamp panel half length, half width, thickness, stand
const SPOUT_MM = [0.7, 3, 0.5, 4.5, 8]; // Overflow spout half size, reach past the drum, stream radius, drum radius inside, height

// Which look a piece wears, from its own seed; 0 for families with one look
export function utilityLookOf(variant) {
  const count = LOOK_COUNTS[variant.family];
  return count ? makeRng(mixSeed(variant.seed >>> 0, LOOK_SALT)).int(0, count - 1) : 0;
}

// Floodlight looks: twin heads on a crossbar, ballast base, ladder and visor
function floodlight(kit, look, at) {
  const [x, y] = at;
  const top = kit.H - FLOOD_TOP_MM;
  if (look === 1) {
    const [arm, thick] = FLOOD_ARM_MM;
    const [hx, hy, tall] = FLOOD_TWIN_MM;
    const bar = top - 3;
    kit.add('steelStub', box(x - arm, y - thick, bar, x + arm, y + thick, bar + thick * 2));
    for (const end of [-1, 1]) {
      kit.add('steelStub', box(x + end * arm - thick, y - thick, bar + thick * 2 - SINK_MM, x + end * arm + thick, y + thick, bar + thick * 2 + 1));
      kit.add('lamp', box(x + end * arm - hx, y - hy, bar + thick * 2 + 1, x + end * arm + hx, y + hy, bar + thick * 2 + 1 + tall));
    }
  }
  if (look === 2) {
    const [half, wide, tall] = BALLAST_MM;
    for (const end of [-1, 1]) kit.add('concreteStub', box(x + end * (half + 1.5) - half, y - wide, 4 - SINK_MM, x + end * (half + 1.5) + half, y + wide, 4 + tall));
  }
  if (look === 3) {
    const [rail, gap, pitch] = LADDER_MM;
    const side = x + 2.6;
    for (const end of [-1, 1]) kit.add('steelStub', box(side - rail, y + end * gap - rail, 4, side + rail, y + end * gap + rail, top - 1));
    for (let level = 6; level < top - 1; level += pitch) kit.add('steelStub', box(side - rail, y - gap, level, side + rail, y + gap, level + rail * 2));
    const [half, reach, thick] = VISOR_MM;
    kit.add('darkStub', box(x - half, y - reach - 2.5, kit.H - FLOOD_TOP_MM + 2.6, x + half, y - 1.3, kit.H - FLOOD_TOP_MM + 2.6 + thick));
  }
}

// Small pump looks: a valve wheel, a guard cage
function smallpump(kit, look, at) {
  const [x, y] = at;
  if (look === 1) {
    const [radius, rim, stem] = VALVE_MM;
    kit.add('steelStub', cyl(x - 4, y + 4, 1, 1 + stem, rim, rim, SIDES));
    kit.add('hazardStub', cyl(x - 4, y + 4, 1 + stem, 1 + stem + rim * 2, radius, radius, SIDES * 2));
  }
  if (look === 2) {
    const [bar, span, tall] = CAGE_MM;
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) kit.add('steelStub', box(x + dx * span - bar, y + dy * span - bar, 1 - SINK_MM, x + dx * span + bar, y + dy * span + bar, 1 + tall));
    for (const dy of [-1, 1]) kit.add('steelStub', box(x - span, y + dy * span - bar, 1 + tall - bar * 2, x + span, y + dy * span + bar, 1 + tall));
  }
}

// Power room looks: a low fence, a warning sign
function powerroom(kit, look, at) {
  const [x, y] = at;
  const edge = kit.D / 2 - kit.clear - 1;
  if (look === 1) {
    const [post, tall, rail] = FENCE_MM;
    for (const along of [-8, -2.7, 2.7, 8]) kit.add('steelStub', box(x + along - post, y + edge - post, 1 - SINK_MM, x + along + post, y + edge + post, 1 + tall));
    kit.add('steelStub', box(x - 8, y + edge - rail / 2, 1 + tall - rail, x + 8, y + edge + rail / 2, 1 + tall));
  }
  if (look === 2) {
    const [half, thick, tall] = SIGN_MM;
    kit.add('steelStub', box(x - 0.25, y - edge - 0.25, 1 - SINK_MM, x + 0.25, y - edge + 0.25, 7));
    kit.add('hazardStub', box(x - half, y - edge - thick - 0.25, 7 - tall, x + half, y - edge - 0.25, 7));
  }
}

// Generator room looks: rings on the stack, a hazard sign
function generator(kit, look, at) {
  const [x, y] = at;
  if (look === 1) {
    const [radius, tall, ...drops] = STACK_RING_MM;
    for (const drop of drops) kit.add('steelStub', cyl(x, y, kit.H - drop, kit.H - drop + tall, radius, radius, SIDES * 2));
  }
  if (look === 2) {
    const [half, thick, tall] = SIGN_MM;
    kit.add('hazardStub', box(x - half, kit.clear - thick, 4, x + half, kit.clear + SINK_MM, 4 + tall));
  }
}

// Rain catcher looks: hoops round the drum, a gauge post
function raincatcher(kit, look) {
  const [radius, tall, ...heights] = DRUM_HOOP_MM;
  for (const [x, y] of kit.cellCenters()) {
    if (look === 1) for (const z of heights) kit.add('darkStub', cyl(x, y, z, z + tall, radius, radius, SIDES * 2));
    if (look === 2) kit.add('steelStub', box(x + 7 - 0.3, y + 7 - 0.3, 0.5, x + 7 + 0.3, y + 7 + 0.3, 8));
  }
}

// Well looks: a bucket on the beam, a stone ring
function well(kit, look, at) {
  const [x, y] = at;
  if (look === 1) {
    const [radius, tall, low, beam] = BUCKET_MM;
    kit.add('woodStub', cyl(x, y, low, low + tall, radius, radius * 1.15, SIDES));
    kit.add('darkStub', box(x - 0.1, y - 0.1, low + tall, x + 0.1, y + 0.1, beam));
  }
  if (look === 2) {
    const [half, length, thick, curb] = LID_MM;
    kit.add('woodStub', box(x - length, y - half - 3, curb - SINK_MM, x + length, y - 3 + half, curb + thick));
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

// Adds the seeded look and the trait mark of an owned utility piece; mesh builds only
export function dressUtility(kit) {
  const paint = LOOKS[kit.variant.family];
  const at = [kit.W / 2, kit.D / 2];
  const look = utilityLookOf({ ...kit.variant, seed: kit.baseSeed });
  if (paint && look > 0) paint(kit, look, at);
  if (kit.variant.tr) traitMark(kit, at);
}
