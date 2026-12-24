import { CELL_MM } from '../config.js';
import { box, cyl } from './kit.js';
import { recess, glassPane } from './facade.js';
import {
  HOME_HOOKS, STUDIO_HOOKS, SINK_MM, CUT_PAST_MM, DOOR_TALL_MM, DOOR_HALF_MM, FRAME_MM, WINDOW_DEPTH_MM,
  alongRange, runOf, groupedWindow, hookNiche, doorLeaf, homeRoof,
} from './homelooks.js';

// Varied made-over Home and Studio (Run M8): more entrances, floors, windows and roofs
export const VARIED_SHAPE = 2; // mo value of the varied look; 1 keeps the Run M7 look for designs saved then
export const HOME_ENTRANCES = { corner: 0.22, recess: 0.2, canopy: 0.2, stoop: 0.18, side: 0.2 }; // entrance kinds and their weights
export const SUBSTANTIAL_ENTRANCES = ['corner', 'canopy', 'stoop']; // entrances that alone tell a Home from a Studio
const ENTRANCE_FLOORS = { corner: ['two', 'tall'], recess: ['two'], canopy: ['tall'], stoop: ['tall'], side: ['two'] }; // floor readings each entrance fits
export const HOME_ROOFS = { hut: 0.24, rail: 0.18, parapet: 0.18, clutter: 0.26, none: 0.14 }; // roof kinds and their weights
export const HOME_WINDOWS = { grouped: 0.32, band: 0.16, big: 0.2, box: 0.16, pair: 0.16 }; // window kinds and their weights
const CORRUGATED_CHANCE = 0.16; // chance one window slot is a corrugated panel wall instead
export const ROOF_ITEMS = ['tank', 'vents', 'antenna', 'planter', 'condenser']; // roof clutter a Home picks from
const ROOF_ITEMS_RANGE = [1, 3]; // roof clutter items, fewest and most

// Home sizes, mm
const LIP_MM = [12.6, 1.3, 0.8]; // two-floor slab lip: base height, thickness, reach past the wall
const SHADOW_MM = [0.7, 0.7]; // shadow groove under the lip: height, depth
const NOTCH_MM = [16, 18, 12.6]; // corner entrance: starts at x, starts at y, height
const TRAY_MM = [1.6, 1.4]; // sunken roof: parapet thickness, depth
const JITTER_MM = 0.8; // most a window edge moves per look
const PANE_LEAST_MM = 2.4; // narrowest pane in a grouped window
const BAND_TALL_MM = 3.6; // height of a band window
const BIG_WIDE_MM = [8.5, 13]; // one big window, narrowest and widest
const BOX_MM = [3.2, 0.7, 0.7]; // window box: recess depth, frame bar, frame reach past the wall
const BOX_SIZE_MM = [[6.5, 10], [5.5, 8]]; // window box width range, height range
const PAIR_GAP_MM = 2.6; // wall between a pair of windows
const CORRUGATED_MM = [0.6, 0.45, 1.0]; // corrugated panel: recess depth, rib width, rib pitch
const FRONT_DOOR_X = [18.3, 18.9]; // middle of a front door on side 1, world x range (corner pier clears the groove)
const SIDE_DOOR_Y = [19.38, 19.38]; // middle of a side door on side 0, world y range (between the power port and the corner pier)
const STOOP_DOOR_Y = [19.6, 19.85]; // middle of a stoop door on side 0, world y range
const RECESS_DOOR_MM = [2.4, 0.6]; // recessed front door: depth, margin past the frame
const CANOPY_MM = [2.8, 4.3, 1.4, 0.8, 1.2]; // canopy porch: depth, half width, slab thickness, slab reach, slab past each side
const STOOP_MM = [3.0, 3.75, 14.6, 2, 0.75]; // stoop porch: depth, half width, height, steps, step rise
const SIDE_DOOR_MM = [1.6, 3.58]; // side entrance: depth, half width
const COPING_MM = 1.0; // parapet coping height
const RAIL_MM = [3.2, 0.35, 0.5]; // roof rail: height, bar half size, post half size
const RAIL_POSTS = [3, 5]; // rail posts per edge
const ROOF_EDGE_MM = 1.2; // roof clutter keeps this far inside the parapet

// Window slots by floors, entrance and face: [from, to] world along, [sill, head]
const UPPER = [15.4, 21.6]; // upper floor sill and head
const LOWER = [3.4, 10]; // lower floor sill and head
const TALL = [3.4, 21.6]; // one tall floor sill and head
const BACK = [4.4, 20.4]; // back face slot, kept off the corners
const BACK_TWO = { 2: [[BACK, UPPER], [BACK, LOWER]], 3: [[BACK, UPPER], [BACK, LOWER]] };
const BACK_TALL = { 2: [[BACK, TALL]], 3: [[BACK, TALL]] };
const FRONT_SLOTS = {
  two: {
    corner: { 0: [[[10.5, 22.6], UPPER], [[2.4, 10.6], LOWER]], 1: [[[7.4, 15.2], UPPER], [[3.6, 6.9], LOWER]] },
    recess: { 0: [[[10.5, 22.6], UPPER], [[2.4, 10.6], LOWER], [[17.4, 21.2], LOWER]], 1: [[[7.4, 15.2], UPPER], [[3.6, 6.9], LOWER]] },
    side: { 0: [[[10.5, 22.6], UPPER], [[2.4, 10.6], LOWER]], 1: [[[7.4, 15.2], UPPER], [[3.6, 6.9], LOWER], [[13.4, 21.8], LOWER]] },
  },
  tall: {
    corner: { 0: [[[10.2, 16.5], [9, 21]]], 1: [[[7.2, 14.6], [9.2, 21.6]]] },
    canopy: { 0: [[[10.2, 16.5], [9, 21]]], 1: [[[7.2, 12.8], [9.2, 21.6]]] },
    stoop: { 0: [[[10.2, 14.4], [9, 21]]], 1: [[[7.2, 15.6], [9.2, 21.6]]] },
  },
};

// Studio sizes, mm
const STUDIO_TRAY_MM = [1.3, 1.2]; // thin parapet thickness, sunken roof depth
const STUDIO_SIZES = [[5, 5], [4, 7], [7, 4.4], [5.6, 6], [3, 8], [6.5, 3.4]]; // window width and height a look picks from
const STUDIO_DOORS = { 0: [5.6, 19.3], 1: [5.6, 7.4] }; // door middle range along each door face, world mm
const STUDIO_DOOR_SIDE1_CHANCE = 0.3; // chance the door is on side 1 instead of side 0
const STUDIO_DOOR_MM = [1.8, 0.6]; // door recess depth, margin past the frame
const STUDIO_ROWS = { 0: [7, 14.2], 1: [9, 17.5], 2: [8, 18], 3: [8, 18] }; // window sill and head range by face
const STUDIO_ABOVE_DOOR = { 0: [13.8, 14.6], 1: [13.8, 18.4] }; // window band above a door on that face
const STUDIO_SIDE1_FREE = [2.6, 10]; // side 1 window range, world x
const STUDIO_HOOD_CHANCE = 0.5; // chance a window gets a drawn hood
const STUDIO_HOOD_MM = [0.7, 0.6, 0.5]; // window hood thickness, reach, past each side
const STUDIO_PANELS = { panel: 0.4, slot: 0.3, grille: 0.3 }; // wall panel kinds and their weights
const STUDIO_PANEL_CHANCE = 0.65; // chance a Studio gets a wall panel or recess
const STUDIO_PANEL_MM = [0.6, 1.4, 0.4]; // panel recess depth, slot width, grille slat
const STUDIO_ROOF_CHANCE = 0.6; // chance a Studio gets a small roof detail
const STUDIO_ROOF_MM = [0.6, 2.2, 2.6, 1.6, 1.2]; // vent pipe radius, vent height, vent box long, short, tall
const SLOT_EDGE_MM = 1.3; // wall kept between a door recess and a window

const pickWeighted = (rng, weights) => {
  const total = Object.values(weights).reduce((sum, value) => sum + value, 0);
  let roll = rng.range(0, total);
  for (const [name, weight] of Object.entries(weights)) {
    roll -= weight;
    if (roll < 0) return name;
  }
  return Object.keys(weights)[0];
};

// A face's box from world along, up and depth into the wall
const faceBox = (run, [a0, a1], [v0, v1], [w0, w1]) => {
  const [u0, u1] = alongRange(run, [a0, a1]);
  return run.box(u0, u1, v0, v1, w0, w1);
};

// The rolled plan of a varied Home: entrance, floors, roof and each window slot
export function homePlan(rng) {
  const entrance = pickWeighted(rng, HOME_ENTRANCES);
  const fits = ENTRANCE_FLOORS[entrance];
  const floors = fits.length > 1 ? rng.pick(fits) : fits[0];
  const roof = pickWeighted(rng, HOME_ROOFS);
  const slots = [];
  const faces = { ...FRONT_SLOTS[floors][entrance], ...(floors === 'two' ? BACK_TWO : BACK_TALL) };
  for (const [side, list] of Object.entries(faces)) {
    for (const [along, rows] of list) slots.push({ side: Number(side), along, rows, kind: pickWeighted(rng, HOME_WINDOWS) });
  }
  // One slot may be a corrugated wall; the widest window stays glazed
  if (rng.chance(CORRUGATED_CHANCE)) rng.pick(slots).kind = 'corrugated';
  const widest = slots.reduce((best, slot) => (slot.along[1] - slot.along[0] > best.along[1] - best.along[0] ? slot : best), slots[0]);
  if (!['grouped', 'big', 'band'].includes(widest.kind)) widest.kind = rng.pick(['grouped', 'big', 'band']);
  const items = roof === 'clutter' ? rng.shuffle([...ROOF_ITEMS]).slice(0, rng.int(...ROOF_ITEMS_RANGE)) : [];
  return { entrance, floors, roof, slots, items, door: rng.range(0, 1) };
}

// One window slot dressed as its kind
function dressSlot(kit, slot, depth) {
  const { rng } = kit;
  const run = runOf(kit, slot.side);
  if (!run) return;
  const [a0, a1] = slot.along;
  const [v0, v1] = [slot.rows[0] + rng.range(0, JITTER_MM), slot.rows[1] - rng.range(0, JITTER_MM)];
  const wide = a1 - a0;
  const panesFit = (width) => Math.max(1, Math.min(rng.int(2, 4), Math.floor(width / PANE_LEAST_MM)));
  if (slot.kind === 'grouped') {
    const width = Math.max(Math.min(wide, 8), wide * rng.range(0.72, 1));
    const from = a0 + rng.range(0, wide - width);
    groupedWindow(kit, run, alongRange(run, [from, from + width]), [v0, v1], panesFit(width), depth);
  } else if (slot.kind === 'band') {
    const tall = Math.min(BAND_TALL_MM, v1 - v0);
    const sill = v0 + rng.range(0, v1 - v0 - tall);
    groupedWindow(kit, run, alongRange(run, [a0, a1]), [sill, sill + tall], Math.max(1, Math.min(rng.int(3, 5), Math.floor(wide / PANE_LEAST_MM))), depth);
  } else if (slot.kind === 'big') {
    const width = Math.min(wide, rng.range(...BIG_WIDE_MM));
    const from = a0 + rng.range(0, wide - width);
    groupedWindow(kit, run, alongRange(run, [from, from + width]), [v0, v1], 1, depth);
  } else if (slot.kind === 'box') {
    windowBox(kit, run, [a0, a1], [v0, v1]);
  } else if (slot.kind === 'pair') {
    const each = (wide - PAIR_GAP_MM) / 2;
    if (each < PANE_LEAST_MM) return groupedWindow(kit, run, alongRange(run, [a0, a1]), [v0, v1], 1, depth);
    for (const from of [a0, a0 + each + PAIR_GAP_MM]) groupedWindow(kit, run, alongRange(run, [from, from + each]), [v0, v1], 1, depth);
  } else if (slot.kind === 'corrugated') {
    corrugated(kit, run, [a0, a1], [slot.rows[0], slot.rows[1]]);
  }
}

// A deep window box: a deeper opening framed by a drawn concrete surround
function windowBox(kit, run, [a0, a1], [v0, v1]) {
  const { rng } = kit;
  const [depth, bar, reach] = BOX_MM;
  const width = Math.min(a1 - a0 - bar * 2, rng.range(...BOX_SIZE_MM[0]));
  const tall = Math.min(v1 - v0 - bar * 2, rng.range(...BOX_SIZE_MM[1]));
  const from = a0 + bar + rng.range(0, a1 - a0 - bar * 2 - width);
  const sill = v0 + bar + rng.range(0, v1 - v0 - bar * 2 - tall);
  const [u0, u1] = alongRange(run, [from, from + width]);
  kit.cut(recess(run, u0, u1, sill, sill + tall, depth));
  glassPane(kit, run, u0, u1, sill, sill + tall, depth);
  // Surround: head and sill bars across, jambs between them
  kit.add('concreteStub', run.box(u0 - bar, u1 + bar, sill + tall, sill + tall + bar, -reach, SINK_MM));
  kit.add('concreteStub', run.box(u0 - bar, u1 + bar, sill - bar, sill, -reach, SINK_MM));
  kit.add('concreteStub', run.box(u0 - bar, u0, sill, sill + tall, -reach, SINK_MM));
  kit.add('concreteStub', run.box(u1, u1 + bar, sill, sill + tall, -reach, SINK_MM));
}

// A wall of corrugated panel set flush into a shallow printed recess
function corrugated(kit, run, along, [v0, v1]) {
  const [depth, rib, pitch] = CORRUGATED_MM;
  const [u0, u1] = alongRange(run, along);
  kit.cut(run.box(u0, u1, v0, v1, -CUT_PAST_MM, depth));
  kit.add('steelStub', run.box(u0, u1, v0, v1, depth - SINK_MM / 2, depth + SINK_MM));
  for (let at = u0 + pitch / 2; at + rib <= u1; at += pitch) kit.add('steelStub', run.box(at, at + rib, v0, v1, depth / 4, depth - SINK_MM / 2));
}

// The two-floor slab lip with its printed shadow groove; corner blocks turn each corner whole
function slabLip(kit) {
  const [base, tall, out] = LIP_MM;
  const [shadowTall, shadowDepth] = SHADOW_MM;
  for (const run of kit.walls) {
    kit.cut(run.box(-CUT_PAST_MM, run.length + CUT_PAST_MM, base - shadowTall, base, -CUT_PAST_MM, shadowDepth));
    kit.add('concreteStub', run.box(0, run.length, base, base + tall, -out, SINK_MM));
  }
  const [minX, minY, maxX, maxY] = kit.rects(kit.inset)[0];
  for (const [cornerX, outX] of [[minX, -out], [maxX, out]]) {
    for (const [cornerY, outY] of [[minY, -out], [maxY, out]]) {
      kit.add('concreteStub', box(Math.min(cornerX, cornerX + outX), Math.min(cornerY, cornerY + outY), base, Math.max(cornerX, cornerX + outX), Math.max(cornerY, cornerY + outY), base + tall));
    }
  }
}

// The entrance a Home rolled, door facing the opening camera
function homeEntrance(kit, plan) {
  const far = CELL_MM - kit.inset;
  const front = runOf(kit, 1);
  const side = runOf(kit, 0);
  const doorFrame = DOOR_TALL_MM + FRAME_MM;
  if (plan.entrance === 'corner') {
    const [notchX, notchY, notchTall] = NOTCH_MM;
    kit.cut(box(notchX, notchY, -CUT_PAST_MM, far + CUT_PAST_MM, far + CUT_PAST_MM, notchTall));
    const innerRun = { box: (u0, u1, v0, v1, w0, w1) => box(Math.min(u0, u1), notchY - Math.max(w0, w1), v0, Math.max(u0, u1), notchY - Math.min(w0, w1), v1) };
    doorLeaf(kit, innerRun, (notchX + far) / 2);
    return;
  }
  if (plan.entrance === 'recess') {
    const [depth, margin] = RECESS_DOOR_MM;
    const middle = FRONT_DOOR_X[0] + plan.door * (FRONT_DOOR_X[1] - FRONT_DOOR_X[0]);
    const half = DOOR_HALF_MM + FRAME_MM + margin;
    kit.cut(faceBox(front, [middle - half, middle + half], [-CUT_PAST_MM, LIP_MM[0]], [-CUT_PAST_MM, depth]));
    doorOn(kit, front, middle, depth, 0);
    return;
  }
  if (plan.entrance === 'canopy') {
    const [depth, half, thick, reach, past] = CANOPY_MM;
    const middle = FRONT_DOOR_X[0] + plan.door * (FRONT_DOOR_X[1] - FRONT_DOOR_X[0]);
    const top = doorFrame + RECESS_DOOR_MM[1];
    kit.cut(faceBox(front, [middle - half, middle + half], [-CUT_PAST_MM, top], [-CUT_PAST_MM, depth]));
    doorOn(kit, front, middle, depth, 0);
    // Canopy slab over the porch mouth, held by the wall above
    kit.add('concreteStub', faceBox(front, [middle - half - past, middle + half + past], [top, top + thick], [-reach, SINK_MM]));
    return;
  }
  const [depth, half] = plan.entrance === 'stoop' ? STOOP_MM : SIDE_DOOR_MM;
  const range = plan.entrance === 'stoop' ? STOOP_DOOR_Y : SIDE_DOOR_Y;
  const middle = range[0] + plan.door * (range[1] - range[0]);
  if (plan.entrance === 'side') {
    kit.cut(faceBox(side, [middle - half, middle + half], [-CUT_PAST_MM, LIP_MM[0]], [-CUT_PAST_MM, depth]));
    doorOn(kit, side, middle, depth, 0);
    return;
  }
  // Stoop: a raised door up short steps inside a tall porch
  const [, , tall, steps, rise] = STOOP_MM;
  kit.cut(faceBox(side, [middle - half, middle + half], [-CUT_PAST_MM, tall], [-CUT_PAST_MM, depth]));
  const tread = depth / (steps + 1);
  for (let step = 0; step < steps; step++) kit.add('concreteStub', faceBox(side, [middle - half, middle + half], [step * rise, (step + 1) * rise], [tread * (step + 1), depth + SINK_MM]));
  doorOn(kit, side, middle, depth, steps * rise);
}

// A door leaf on a recess back wall, world along middle
function doorOn(kit, run, middle, depth, base) {
  const [u] = alongRange(run, [middle, middle]);
  doorLeaf(kit, { box: (u0, u1, v0, v1, w0, w1) => run.box(u0, u1, v0, v1, w0 + depth, w1 + depth) }, u, base);
}

// The varied made-over Home
export function variedHome(kit) {
  const { H, inset } = kit;
  const plan = homePlan(kit.rng);
  kit.homePlan = plan;
  kit.slab('concrete', inset, 0, H);
  if (plan.roof !== 'none') kit.carve(inset + TRAY_MM[0], H - TRAY_MM[1], H + CUT_PAST_MM);
  homeEntrance(kit, plan);
  if (plan.floors === 'two') slabLip(kit);
  const depth = kit.rng.range(...WINDOW_DEPTH_MM);
  for (const slot of plan.slots) dressSlot(kit, slot, depth);
  for (const hook of HOME_HOOKS) hookNiche(kit, hook);
  if (kit.variant.crown !== 0) homeTop(kit, plan);
}

// Roof features, drawn only, with nothing on top
function homeTop(kit, plan) {
  if (plan.roof === 'hut') return homeRoof(kit);
  if (plan.roof === 'rail') return roofRail(kit);
  if (plan.roof === 'parapet') return coping(kit);
  if (plan.roof === 'clutter') return roofClutter(kit, plan.items);
}

// A plain coping upstand round the parapet
function coping(kit) {
  const { H, inset } = kit;
  const [near, far] = [inset, CELL_MM - inset];
  const wall = TRAY_MM[0];
  const top = H + COPING_MM;
  kit.add('concreteStub', box(near, near, H - SINK_MM, far, near + wall, top));
  kit.add('concreteStub', box(near, far - wall, H - SINK_MM, far, far, top));
  kit.add('concreteStub', box(near, near + wall, H - SINK_MM, near + wall, far - wall, top));
  kit.add('concreteStub', box(far - wall, near + wall, H - SINK_MM, far, far - wall, top));
}

// Rail posts and a top bar round the whole roof edge
function roofRail(kit) {
  const { rng, H, inset } = kit;
  const [railTall, bar, post] = RAIL_MM;
  const posts = rng.int(...RAIL_POSTS);
  const edge = inset + TRAY_MM[0] / 2;
  const [low, high] = [edge, CELL_MM - edge];
  const top = H + railTall;
  for (const fixed of [low, high]) {
    kit.add('steelStub', box(low - bar, fixed - bar, top - bar * 2, high + bar, fixed + bar, top));
    kit.add('steelStub', box(fixed - bar, low + bar, top - bar * 2, fixed + bar, high - bar, top));
  }
  for (let index = 0; index < posts; index++) {
    const along = low + ((high - low) * index) / (posts - 1);
    for (const [px, py] of [[along, low], [along, high], [low, along], [high, along]]) kit.add('steelStub', box(px - post, py - post, H - SINK_MM, px + post, py + post, top - bar * 2 + SINK_MM));
  }
}

// One to three roof items, each in its own quarter of the sunken roof
function roofClutter(kit, items) {
  const { rng, H, inset } = kit;
  const floor = H - TRAY_MM[1];
  const near = inset + TRAY_MM[0] + ROOF_EDGE_MM;
  const half = (CELL_MM - near * 2) / 2;
  const quarters = rng.shuffle([[0, 0], [1, 0], [0, 1], [1, 1]]);
  items.forEach((item, index) => {
    const [qx, qy] = quarters[index];
    const room = [near + qx * half, near + qy * half, half];
    ROOF_BUILDERS[item](kit, room, floor);
  });
}

// Roof items, each inside its quarter [x, y, size], standing on the roof floor
const ROOF_BUILDERS = {
  tank(kit, [x, y, size], floor) {
    const radius = size * 0.32;
    const [cx, cy] = [x + size / 2, y + size / 2];
    const legs = 2.2;
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const [lx, ly] = [cx + dx * radius * 0.6, cy + dy * radius * 0.6];
      kit.add('steelStub', box(lx - 0.3, ly - 0.3, floor - SINK_MM, lx + 0.3, ly + 0.3, floor + legs + SINK_MM));
    }
    kit.add('concreteStub', cyl(cx, cy, floor + legs, floor + legs + size * 0.55, radius));
    kit.add('steelStub', cyl(cx, cy, floor + legs + size * 0.55 - SINK_MM, floor + legs + size * 0.55 + 0.5, radius * 0.4));
  },
  vents(kit, [x, y, size], floor) {
    const count = kit.rng.int(2, 3);
    for (let index = 0; index < count; index++) {
      const [vx, vy] = [x + size * (0.25 + 0.25 * index), y + size * (index % 2 === 0 ? 0.35 : 0.65)];
      const tall = kit.rng.range(2, 3.4);
      kit.add('steelStub', cyl(vx, vy, floor - SINK_MM, floor + tall, 0.45));
      kit.add('darkStub', cyl(vx, vy, floor + tall - SINK_MM, floor + tall + 0.4, 0.8));
    }
  },
  antenna(kit, [x, y, size], floor) {
    const [cx, cy] = [x + size / 2, y + size / 2];
    const tall = kit.rng.range(6, 8.5);
    kit.add('concreteStub', box(cx - 1, cy - 1, floor - SINK_MM, cx + 1, cy + 1, floor + 0.8));
    kit.add('steelStub', cyl(cx, cy, floor + 0.8 - SINK_MM, floor + tall, 0.22));
    for (const at of [0.6, 0.8]) kit.add('steelStub', box(cx - size * 0.3, cy - 0.15, floor + tall * at, cx + size * 0.3, cy + 0.15, floor + tall * at + 0.3));
  },
  planter(kit, [x, y, size], floor) {
    const [x0, y0, x1, y1] = [x + size * 0.15, y + size * 0.25, x + size * 0.85, y + size * 0.75];
    kit.add('woodStub', box(x0, y0, floor - SINK_MM, x1, y1, floor + 1.8));
    kit.add('moss', box(x0 + 0.3, y0 + 0.3, floor + 1.8 - SINK_MM, x1 - 0.3, y1 - 0.3, floor + 2.6));
    kit.add('mossDeep', box(x0 + 0.8, y0 + 0.8, floor + 2.6 - SINK_MM, x1 - 1.6, y1 - 0.8, floor + 3.4));
  },
  condenser(kit, [x, y, size], floor) {
    const [x0, y0, x1, y1] = [x + size * 0.12, y + size * 0.2, x + size * 0.88, y + size * 0.8];
    kit.add('steelStub', box(x0, y0, floor - SINK_MM, x1, y1, floor + 3.2));
    kit.add('darkStub', cyl((x0 + x1) / 2, (y0 + y1) / 2, floor + 3.2 - SINK_MM, floor + 3.4, Math.min(x1 - x0, y1 - y0) * 0.36));
  },
};

// The rolled plan of a varied Studio: door, window size, panel and roof detail
export function studioPlan(rng) {
  const doorSide = rng.chance(STUDIO_DOOR_SIDE1_CHANCE) ? 1 : 0;
  const [low, high] = STUDIO_DOORS[doorSide];
  const door = rng.range(low, high);
  const [width, tall] = rng.pick(STUDIO_SIZES);
  const panel = rng.chance(STUDIO_PANEL_CHANCE) ? { kind: pickWeighted(rng, STUDIO_PANELS), side: rng.pick([2, 3]), first: rng.chance(0.5) } : null;
  const roof = rng.chance(STUDIO_ROOF_CHANCE) ? rng.pick(['pipe', 'box', 'pair']) : null;
  return { doorSide, door, width, tall, panel, roof, hooded: rng.chance(STUDIO_HOOD_CHANCE) };
}

// The varied made-over Studio: one compact block, one modest window a face
export function variedStudio(kit) {
  const { rng, H, inset } = kit;
  const plan = studioPlan(rng);
  kit.studioPlan = plan;
  kit.slab('concrete', inset, 0, H);
  const [trayWall, trayDepth] = STUDIO_TRAY_MM;
  kit.carve(inset + trayWall, H - trayDepth, H + CUT_PAST_MM);
  // Door recess, low on side 0 or side 1
  const front = runOf(kit, plan.doorSide);
  const [doorDepth, doorMargin] = STUDIO_DOOR_MM;
  const half = DOOR_HALF_MM + FRAME_MM + doorMargin;
  const doorTop = DOOR_TALL_MM + FRAME_MM + doorMargin;
  kit.cut(faceBox(front, [plan.door - half, plan.door + half], [-CUT_PAST_MM, doorTop], [-CUT_PAST_MM, doorDepth]));
  doorOn(kit, front, plan.door, doorDepth, 0);
  const depth = rng.range(...WINDOW_DEPTH_MM);
  for (const side of [0, 1, 2, 3]) {
    const run = runOf(kit, side);
    if (!run) continue;
    let along = side === 1 ? STUDIO_SIDE1_FREE : [3, 22];
    let rows = STUDIO_ROWS[side];
    if (side === plan.doorSide) {
      // Beside the door where there is room, else in the band above it
      const left = [side === 0 ? 1.6 : 2.6, plan.door - half - SLOT_EDGE_MM];
      const right = [plan.door + half + SLOT_EDGE_MM, side === 0 ? 23.3 : 10];
      const roomy = [left, right].filter(([from, to]) => to - from >= 3).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
      if (roomy.length) along = roomy[0];
      else {
        along = side === 0 ? [plan.door - half, plan.door + half] : [2.6, 8];
        rows = STUDIO_ABOVE_DOOR[side];
      }
    }
    if (plan.panel && plan.panel.side === side) along = plan.panel.first ? [3, 11.5] : [13.5, 22];
    const [lowAlong, highAlong] = along;
    const [lowV, highV] = rows;
    const across = Math.min(plan.width, highAlong - lowAlong);
    const up = Math.min(plan.tall, highV - lowV);
    const a0 = lowAlong + rng.range(0, highAlong - lowAlong - across);
    const v0 = lowV + rng.range(0, highV - lowV - up);
    const [u0, u1] = alongRange(run, [a0, a0 + across]);
    groupedWindow(kit, run, [u0, u1], [v0, v0 + up], 1, depth);
    if (plan.hooded) {
      const [thick, reach, past] = STUDIO_HOOD_MM;
      kit.add('concreteStub', run.box(u0 - past, u1 + past, v0 + up, v0 + up + thick, -reach, SINK_MM));
    }
  }
  if (plan.panel) studioPanel(kit, plan.panel);
  for (const hook of STUDIO_HOOKS) hookNiche(kit, hook);
  if (kit.variant.crown !== 0 && plan.roof) studioTop(kit, plan.roof);
}

// A recessed wall panel, a vertical slot, or a vent grille, on a back face beside its window
function studioPanel(kit, panel) {
  const run = runOf(kit, panel.side);
  if (!run) return;
  const [depth, slotWide, slat] = STUDIO_PANEL_MM;
  const along = panel.first ? [14, 21.5] : [3.5, 11];
  if (panel.kind === 'slot') {
    const at = (along[0] + along[1]) / 2;
    kit.cut(faceBox(run, [at - slotWide / 2, at + slotWide / 2], [2, 22], [-CUT_PAST_MM, depth * 2]));
    return;
  }
  const rows = panel.kind === 'grille' ? [12, 18] : [4, 18];
  kit.cut(faceBox(run, along, rows, [-CUT_PAST_MM, depth]));
  if (panel.kind === 'panel') return;
  kit.add('darkStub', faceBox(run, along, rows, [depth - SINK_MM / 2, depth + SINK_MM]));
  for (let at = rows[0] + slat; at + slat <= rows[1]; at += slat * 2.5) kit.add('steelStub', faceBox(run, along, [at, at + slat], [depth / 3, depth - SINK_MM / 2]));
}

// A small roof detail on a Studio, kept low
function studioTop(kit, kind) {
  const { rng, H, inset } = kit;
  const floor = H - STUDIO_TRAY_MM[1];
  const [radius, tall, long, short, high] = STUDIO_ROOF_MM;
  const near = inset + STUDIO_TRAY_MM[0] + ROOF_EDGE_MM + long;
  const [cx, cy] = [rng.range(near, CELL_MM - near), rng.range(near, CELL_MM - near)];
  if (kind === 'box') {
    kit.add('steelStub', box(cx - long / 2, cy - short / 2, floor - SINK_MM, cx + long / 2, cy + short / 2, floor + high + STUDIO_TRAY_MM[1]));
    return;
  }
  const pipes = kind === 'pair' ? [[cx - 0.9, cy], [cx + 0.9, cy]] : [[cx, cy]];
  for (const [px, py] of pipes) {
    kit.add('steelStub', cyl(px, py, floor - SINK_MM, floor + tall + STUDIO_TRAY_MM[1], radius));
    kit.add('darkStub', cyl(px, py, floor + tall + STUDIO_TRAY_MM[1] - SINK_MM, floor + tall + STUDIO_TRAY_MM[1] + 0.3, radius * 1.6));
  }
}
