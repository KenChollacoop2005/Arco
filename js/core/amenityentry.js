import { HUMAN_MM, HUMAN_SHARES } from '../config.js';
import { box, cyl, octagon } from './kit.js';
import { openFaces, clearOfPorts } from './amenityforms.js';
import { GROUPS } from './palette.js';
import { flatSpan } from './facefit.js';

// Entrance layer: a door on the main face, an opening that suits the use, props out front; drawn only
const SINK_MM = 0.25; // parts sunk into what holds them
const PROUD_MM = 0.15; // drawn panels stand this far off the wall
const DOOR_TALL_MM = HUMAN_MM * HUMAN_SHARES.door; // door height
const DOOR_HALF_MM = (HUMAN_MM * HUMAN_SHARES.doorWide) / 2; // single door half width
const DOUBLE_HALF_MM = DOOR_HALF_MM * 1.6; // double or wide door half width
const FRAME_MM = 0.5; // door frame bar
const END_MM = 1.5; // doors and openings keep off the wall ends
const STEP_MM = [1.2, 0.8]; // front step reach and height
const CANOPY_MM = [3.2, 0.5, 1.2]; // door canopy reach, thickness, past the frame
const COUNTER_MM = [4.5, 9.5, 1.6, 0.5]; // serving opening bottom, top, ledge reach, ledge thickness
const BENCH_MM = [2.6, 0.9, 2.2, 0.5]; // bench half length, half depth, seat height, seat thickness
const TABLE_MM = [1.8, 1.2, 3.6, 0.5]; // table half length, half depth, height, top thickness
const BOARD_MM = [1.4, 4.2, 1.4]; // menu board half width, height, board bottom
const POT_MM = [0.9, 1.4, 1.5]; // plant pot radius, height, leaves radius
const WINDOW_MM = [2.4, 4, 9.5]; // plain window half width, bottom, top
const TALL_WINDOW_MM = [1.6, 3, 16]; // school window half width, bottom, top
const SLIT_MM = [1.6, 15, 18.5]; // bathhouse high window half width, bottom, top
const PORT_HOLE_MM = [1.8, 6.5]; // laundromat door porthole radius, centre height
const POLE_MM = [0.7, 8.5, 1.1]; // barber pole radius, height, band
const CHAIR_MM = [1.2, 2.6, 4.2]; // barber chair half width, seat, back top
const MACHINE_MM = [1.4, 1.2, 5.5]; // arcade machine half width, half depth, height
const SHUTTER_MM = [0.9, 0.35]; // roller shutter rib pitch, rib height
const PARCEL_MM = [1.3, 1.2]; // parcel half size, height
const POST_MM = [0.45, 4.5, 0.9]; // hazard post half, height, band
const YARD_MM = [0.25, 4.6]; // school yard line width, reach
const GATE_MM = [0.4, 6, 3.4]; // playground gate post half, height, half opening
const SCREEN_MM = [4.2, 0.4, 1.6, 8.5, 3]; // teahouse screen depth in from the edge, thickness, bottom, top, end margin
const LOOKOUT_POST_MM = 4; // lookout column half width, the step sits at its foot
const DETAIL_OUT_MM = 7; // older face details reach this far out from the wall (Run M2)
const DETAIL_IN_MM = 2.5; // and this far into it; the body goes deeper and is never dropped
const CLEAR_GAP_MM = 0.3; // gap kept between the entrance and what stays

// The entrance face: the stored one, else the longest open face
function entryRun(kit) {
  const open = openFaces(kit);
  const wanted = Number.isInteger(kit.variant.ent) ? kit.walls.filter((run) => run.side === kit.variant.ent).sort((a, b) => b.length - a.length)[0] : null;
  return wanted || open.sort((a, b) => b.length - a.length)[0] || null;
}

// A spot along a run with a clear stretch, middle first, then toward the ends
function spot(kit, run, half, low, high, prefer = run.length / 2) {
  const tries = [prefer];
  for (let shift = 1; shift < run.length; shift += 1) tries.push(prefer + shift, prefer - shift);
  // Shaped corners leave less flat wall than the run
  const [from, to] = flatSpan(kit, run);
  return tries.find((at) => at - half >= from + END_MM && at + half <= to - END_MM && clearOfPorts(kit, run, at - half, at + half, low, high)) ?? null;
}

// A drawn panel flat on the wall
const panel = (kit, run, from, to, low, high, group, out = PROUD_MM) => kit.add(group, run.box(from, to, low, high, -out, SINK_MM));

// Door: frame and leaf, a glazed leaf when glass
function door(kit, run, middle, half, { group = 'darkStub', frame = 'steelStub', tall = DOOR_TALL_MM, split = false } = {}) {
  panel(kit, run, middle - half, middle + half, 0, tall, group);
  panel(kit, run, middle - half - FRAME_MM, middle - half, 0, tall + FRAME_MM, frame, PROUD_MM * 2);
  panel(kit, run, middle + half, middle + half + FRAME_MM, 0, tall + FRAME_MM, frame, PROUD_MM * 2);
  panel(kit, run, middle - half - FRAME_MM, middle + half + FRAME_MM, tall, tall + FRAME_MM, frame, PROUD_MM * 2);
  if (split) panel(kit, run, middle - FRAME_MM / 4, middle + FRAME_MM / 4, 0, tall, frame, PROUD_MM * 2);
}

// Flat canopy over a door
function canopy(kit, run, middle, half, group, tall = DOOR_TALL_MM) {
  const [reach, thick, past] = CANOPY_MM;
  kit.add(group, run.box(middle - half - past, middle + half + past, tall + 1.2, tall + 1.2 + thick, -reach, SINK_MM));
}

// Step out from a door, on the floor
function step(kit, run, middle, half, group = 'concreteStub') {
  const [reach, high] = STEP_MM;
  kit.add(group, run.box(middle - half - 0.6, middle + half + 0.6, 0, high, -reach, SINK_MM));
}

// Window drawn on the wall: glass with a sill
function windowPane(kit, run, middle, [half, low, high], sill = 'steelStub') {
  panel(kit, run, middle - half, middle + half, low, high, 'glass');
  panel(kit, run, middle - half - 0.3, middle + half + 0.3, low - 0.5, low, sill, PROUD_MM * 3);
}

// Bench along the face, out from it, seat facing the wall
function bench(kit, run, along, out, group = 'woodStub') {
  const [half, deep, seat, thick] = BENCH_MM;
  const [x, y] = run.point(along, 0, -out);
  const alongX = Math.abs(run.tangent[0]) > 0.5;
  const [hx, hy] = alongX ? [half, deep] : [deep, half];
  kit.add(group, box(x - hx, y - hy, seat - thick, x + hx, y + hy, seat));
  for (const end of [-1, 1]) {
    const [lx, ly] = run.point(along + end * (half - 0.4), 0, -out);
    kit.add('darkStub', box(lx - 0.2, ly - 0.2, 0, lx + 0.2, ly + 0.2, seat - thick));
  }
}

// Table with a bench on its street side, the sitter facing the wall
function tableSet(kit, run, along, out, top, seats) {
  const [half, deep, tall, thick] = TABLE_MM;
  const [x, y] = run.point(along, 0, -out);
  const alongX = Math.abs(run.tangent[0]) > 0.5;
  const [hx, hy] = alongX ? [half, deep] : [deep, half];
  kit.add(top, box(x - hx, y - hy, tall - thick, x + hx, y + hy, tall));
  kit.add('darkStub', box(x - 0.25, y - 0.25, 0, x + 0.25, y + 0.25, tall - thick));
  const [bx, by] = run.point(along, 0, -out - deep - 0.7);
  const [sx, sy] = alongX ? [half, 0.45] : [0.45, half];
  kit.add(seats, box(bx - sx, by - sy, BENCH_MM[2] - BENCH_MM[3], bx + sx, by + sy, BENCH_MM[2]));
  kit.add('darkStub', box(bx - 0.2, by - 0.2, 0, bx + 0.2, by + 0.2, BENCH_MM[2] - BENCH_MM[3]));
}

// Potted plant on the floor
function plant(kit, [x, y]) {
  const [radius, tall, leaves] = POT_MM;
  kit.add('woodStub', cyl(x, y, 0, tall, radius * 0.8, radius, 8));
  kit.add('mossDeep', cyl(x, y, tall - SINK_MM, tall + leaves * 1.4, leaves * 0.6, leaves, 8));
}

// Standing menu board on two legs, chalk lines on its street face
function standBoard(kit, run, along, out, face, ink) {
  const [half, tall, leg] = BOARD_MM;
  for (const end of [-1, 1]) kit.add('darkStub', run.box(along + end * (half - 0.3) - 0.2, along + end * (half - 0.3) + 0.2, 0, tall - 1.6, -out - 0.2, -out + 0.2));
  kit.add(face, run.box(along - half, along + half, leg, tall, -out - 0.25, -out + 0.25));
  for (const up of [tall - 1, tall - 1.8, tall - 2.6]) kit.add(ink, run.box(along - half + 0.3, along + half - 0.3, up, up + 0.2, -out - 0.35, -out));
}

// Ribbed roller shutter on a wall opening
function shutter(kit, run, middle, half, tall) {
  const [pitch, rib] = SHUTTER_MM;
  panel(kit, run, middle - half, middle + half, 0, tall, 'steelStub');
  for (let at = pitch; at < tall - rib; at += pitch) panel(kit, run, middle - half, middle + half, at, at + rib, 'darkStub', PROUD_MM * 2);
  panel(kit, run, middle - half - FRAME_MM, middle + half + FRAME_MM, tall, tall + FRAME_MM * 2, 'darkStub', PROUD_MM * 3);
}

// Hazard post on the floor
function hazardPost(kit, [x, y], stripe) {
  const [half, tall, band] = POST_MM;
  kit.add(stripe, box(x - half, y - half, 0, x + half, y + half, tall));
  for (let level = band; level < tall; level += band * 2) kit.add('darkStub', box(x - half - 0.05, y - half - 0.05, level, x + half + 0.05, y + half + 0.05, level + band));
}

// Door and opening fitted side by side on the ground story; null when ports leave no room
function doorBeside(kit, run, openHalf, doorHalf, low, high) {
  const open = spot(kit, run, openHalf, low, high, run.length / 2 - doorHalf - 0.6);
  if (open === null) return null;
  const doorAt = spot(kit, run, doorHalf, 0, DOOR_TALL_MM + 1, open + openHalf + doorHalf + 1.2);
  return doorAt !== null && Math.abs(doorAt - open) >= openHalf + doorHalf + 0.6 ? { open, door: doorAt } : { open, door: null };
}

const ENTRY = {
  canteen(kit, run) {
    const [low, high, reach, thick] = COUNTER_MM;
    const half = Math.min(9, run.length / 2 - DOOR_HALF_MM - 4);
    const fit = doorBeside(kit, run, half, DOOR_HALF_MM, low, high);
    if (!fit) return;
    // Wide serving hatch with a counter ledge
    panel(kit, run, fit.open - half, fit.open + half, low, high, 'darkStub');
    kit.add('concreteStub', run.box(fit.open - half - 0.5, fit.open + half + 0.5, low - thick, low, -reach, SINK_MM));
    panel(kit, run, fit.open - half, fit.open + half, high, high + 0.9, 'foodRed', PROUD_MM * 2);
    if (fit.door !== null) door(kit, run, fit.door, DOOR_HALF_MM);
    // Tables facing the hatch, a menu board by the door
    if (!(kit.formRuns || []).some((other) => other.side === run.side)) tableSet(kit, run, fit.open, 2.4, 'foodOchre', 'foodRed');
    standBoard(kit, run, fit.door !== null ? fit.door - DOOR_HALF_MM - 2 : fit.open + half + 2, 1.5, 'darkStub', 'careWhite');
  },
  foodstall(kit, run) {
    const [low, high] = COUNTER_MM;
    const half = Math.min(7, run.length / 2 - DOOR_HALF_MM - 3);
    // The counter form already opens the face; a small door goes on the side
    const counter = (kit.formRuns || []).some((other) => other.side === run.side);
    const fit = doorBeside(kit, run, half, DOOR_HALF_MM * 0.8, low, high + 2);
    if (!fit) return;
    if (!counter) {
      panel(kit, run, fit.open - half, fit.open + half, low, high, 'darkStub');
      kit.add('concreteStub', run.box(fit.open - half - 0.5, fit.open + half + 0.5, low - 0.5, low, -2, SINK_MM));
      for (const along of [fit.open - half + 1.5, fit.open + half - 1.5]) {
        const [x, y] = run.point(along, 0, -2.6);
        kit.add('darkStub', box(x - 0.2, y - 0.2, 0, x + 0.2, y + 0.2, 4));
        kit.add('foodRed', cyl(x, y, 4, 4.6, 0.8, 0.8, 8));
      }
    }
    // Short curtain over the counter
    for (let piece = 0; piece < 5; piece++) {
      const from = fit.open - half + (piece * 2 * half) / 5;
      panel(kit, run, from + 0.1, from + (2 * half) / 5 - 0.1, high - 2.2, high + 0.4, piece % 2 ? 'foodOchre' : 'foodRed', PROUD_MM * 3);
    }
    if (fit.door !== null) door(kit, run, fit.door, DOOR_HALF_MM * 0.8, { tall: DOOR_TALL_MM * 0.95 });
  },
  clinic(kit, run) {
    const middle = spot(kit, run, DOUBLE_HALF_MM + 1, 0, DOOR_TALL_MM + 4);
    if (middle === null) return;
    // Glazed double door under a canopy with the cross over it
    door(kit, run, middle, DOUBLE_HALF_MM, { group: 'glass', frame: 'careWhite', split: true });
    canopy(kit, run, middle, DOUBLE_HALF_MM, 'careTeal');
    const level = DOOR_TALL_MM + 3.4;
    panel(kit, run, middle - 1.8, middle + 1.8, level - 0.5, level + 0.5, 'careWhite', PROUD_MM * 4);
    panel(kit, run, middle - 0.5, middle + 0.5, level - 1.8, level + 1.8, 'careWhite', PROUD_MM * 4);
    // A ramp up to the door, two windows either side
    for (const [reach, high] of [[3.4, 0.25], [2.3, 0.5], [1.2, 0.75]]) kit.add('concreteStub', run.box(middle - DOUBLE_HALF_MM - 0.5, middle + DOUBLE_HALF_MM + 0.5, 0, high, -reach, SINK_MM));
    for (const side of [-1, 1]) {
      const at = middle + side * (DOUBLE_HALF_MM + WINDOW_MM[0] + 2);
      if (at - WINDOW_MM[0] > END_MM && at + WINDOW_MM[0] < run.length - END_MM && clearOfPorts(kit, run, at - WINDOW_MM[0], at + WINDOW_MM[0], WINDOW_MM[1], WINDOW_MM[2])) windowPane(kit, run, at, WINDOW_MM, 'careWhite');
    }
  },
  pharmacy(kit, run) {
    const doorAt = spot(kit, run, DOOR_HALF_MM * 0.8, 0, DOOR_TALL_MM + 6, run.length - DOOR_HALF_MM - END_MM - 1);
    if (doorAt === null) return;
    // Narrow door, a green cross sign over it, a shopfront window with boxes
    door(kit, run, doorAt, DOOR_HALF_MM * 0.8, { group: 'glass', frame: 'careWhite' });
    const level = DOOR_TALL_MM + 3;
    panel(kit, run, doorAt - 1.6, doorAt + 1.6, level - 0.5, level + 0.5, 'careCross', PROUD_MM * 4);
    panel(kit, run, doorAt - 0.5, doorAt + 0.5, level - 1.6, level + 1.6, 'careCross', PROUD_MM * 4);
    const bay = (kit.formRuns || []).some((other) => other.side === run.side);
    const shop = spot(kit, run, 4, 3, 10, doorAt - DOOR_HALF_MM - 6);
    if (!bay && shop !== null && Math.abs(shop - doorAt) > DOOR_HALF_MM + 5) {
      windowPane(kit, run, shop, [4, 3, 10], 'careWhite');
      for (const [along, high, group] of [[-2.2, 1.6, 'careWhite'], [0, 2.4, 'careTeal'], [2.2, 1.2, 'careCross']]) panel(kit, run, shop + along - 0.9, shop + along + 0.9, 3, 3 + high, group, PROUD_MM * 2);
    }
  },
  bathhouse(kit, run) {
    // The arched door form already leads; add a curtained doorway if this face has none
    const arched = kit.facades[0] && kit.facades[0].side === run.side;
    const middle = arched ? run.length / 2 : spot(kit, run, DOOR_HALF_MM, 0, DOOR_TALL_MM);
    if (middle === null) return;
    if (!arched) door(kit, run, middle, DOOR_HALF_MM, { group: 'darkStub', frame: 'careWhite' });
    for (const side of [-1, 1]) panel(kit, run, middle + side * 0.2, middle + side * DOOR_HALF_MM, DOOR_TALL_MM - 5, DOOR_TALL_MM - 0.4, 'careTeal', PROUD_MM * 3);
    // Small high windows, a bench by the door
    if (kit.H >= SLIT_MM[2] + 1) {
      for (const at of [middle - 9, middle + 9]) {
        if (at - SLIT_MM[0] > END_MM && at + SLIT_MM[0] < run.length - END_MM && clearOfPorts(kit, run, at - SLIT_MM[0], at + SLIT_MM[0], SLIT_MM[1], SLIT_MM[2])) panel(kit, run, at - SLIT_MM[0], at + SLIT_MM[0], SLIT_MM[1], SLIT_MM[2], 'glass');
      }
    }
    bench(kit, run, Math.min(run.length - BENCH_MM[0] - 1, middle + DOOR_HALF_MM + BENCH_MM[0] + 1.5), 1.6);
  },
  school(kit, run) {
    const middle = spot(kit, run, DOOR_HALF_MM + 1, 0, DOOR_TALL_MM + 3);
    if (middle === null) return;
    door(kit, run, middle, DOOR_HALF_MM, { split: true });
    canopy(kit, run, middle, DOOR_HALF_MM, 'learnBlue');
    // A row of tall windows either side of the door
    const [half, low, high] = TALL_WINDOW_MM;
    for (let at = middle + DOOR_HALF_MM + 3; at + half < run.length - END_MM; at += half * 2 + 1.6) if (clearOfPorts(kit, run, at - half, at + half, low, high)) windowPane(kit, run, at, TALL_WINDOW_MM, 'learnPale');
    for (let at = middle - DOOR_HALF_MM - 3; at - half > END_MM; at -= half * 2 + 1.6) if (clearOfPorts(kit, run, at - half, at + half, low, high)) windowPane(kit, run, at, TALL_WINDOW_MM, 'learnPale');
    // Yard lines on the ground in front, dropped where there is none
    const [line, reach] = YARD_MM;
    kit.add('careWhite', run.box(END_MM, run.length - END_MM, 0, 0.05, -reach, -reach + line));
    kit.add('careWhite', run.box(middle - line / 2, middle + line / 2, 0, 0.05, -reach, -STEP_MM[0]));
  },
  library(kit, run) {
    const middle = spot(kit, run, DOOR_HALF_MM + 2, 0, DOOR_TALL_MM * 1.25 + 1);
    if (middle === null) return;
    // Tall door between two columns, steps, a bench
    door(kit, run, middle, DOOR_HALF_MM, { tall: DOOR_TALL_MM * 1.25, split: true });
    for (const side of [-1, 1]) {
      const [x, y] = run.point(middle + side * (DOOR_HALF_MM + 1.6), 0, -1);
      kit.add('learnPale', cyl(x, y, 0, DOOR_TALL_MM * 1.25 + 1.5, 0.8, 0.8, 10));
    }
    panel(kit, run, middle - DOOR_HALF_MM - 2.6, middle + DOOR_HALF_MM + 2.6, DOOR_TALL_MM * 1.25 + 1.5, DOOR_TALL_MM * 1.25 + 2.3, 'learnPale', 1.8);
    step(kit, run, middle, DOOR_HALF_MM + 2);
    bench(kit, run, middle + DOOR_HALF_MM + BENCH_MM[0] + 3.5, 1.6, 'learnBlue');
  },
  arcade(kit, run) {
    // The cavern form is the wide dark entrance; without one, a wide dark door with a lit frame
    const cavern = (kit.caverns || []).find((each) => each.run.side === run.side);
    if (cavern) {
      const [half, deep, tall] = MACHINE_MM;
      for (const [along, group] of [[cavern.from + half + 0.6, 'leisurePink'], [cavern.to - half - 0.6, 'leisureCyan']]) {
        const [x, y] = run.point(along, 0, cavern.depth - deep - 0.6);
        kit.add(group, box(x - half, y - half, 0, x + half, y + half, tall));
      }
      return;
    }
    const middle = spot(kit, run, DOUBLE_HALF_MM + 1, 0, DOOR_TALL_MM + 4);
    if (middle === null) return;
    door(kit, run, middle, DOUBLE_HALF_MM, { frame: 'leisureNeon' });
    panel(kit, run, middle - DOUBLE_HALF_MM - 1, middle + DOUBLE_HALF_MM + 1, DOOR_TALL_MM + 1, DOOR_TALL_MM + 3.4, 'leisurePink', PROUD_MM * 3);
  },
  gym(kit, run) {
    const middle = spot(kit, run, DOUBLE_HALF_MM + 1, 0, DOOR_TALL_MM + 1);
    if (middle === null) return;
    // Roller door, glazed slot beside it
    shutter(kit, run, middle, DOUBLE_HALF_MM, DOOR_TALL_MM);
    const slot = spot(kit, run, 5, 5, 8, middle + DOUBLE_HALF_MM + 7);
    if (slot !== null && Math.abs(slot - middle) > DOUBLE_HALF_MM + 6) panel(kit, run, slot - 5, slot + 5, 5, 8, 'glass');
  },
  laundromat(kit, run) {
    const middle = spot(kit, run, DOOR_HALF_MM, 0, DOOR_TALL_MM);
    if (middle === null) return;
    // Glass door, round windows showing machines
    door(kit, run, middle, DOOR_HALF_MM, { group: 'glass', frame: 'serviceYellow' });
    const [radius, level] = PORT_HOLE_MM;
    for (const at of [middle + DOOR_HALF_MM + 4, middle + DOOR_HALF_MM + 9, middle - DOOR_HALF_MM - 4, middle - DOOR_HALF_MM - 9]) {
      if (at - radius < END_MM || at + radius > run.length - END_MM || !clearOfPorts(kit, run, at - radius, at + radius, level - radius, level + radius)) continue;
      kit.add('serviceGrey', run.prismW(octagon(at, level, radius + 0.4), -PROUD_MM * 2, SINK_MM));
      kit.add('glass', run.prismW(octagon(at, level, radius), -PROUD_MM * 3, SINK_MM));
    }
    // Drying line along the side when there is no roof line
    if (!kit.crown) {
      const [x0, y0] = run.point(END_MM, 0, -2.5);
      const [x1, y1] = run.point(run.length - END_MM, 0, -2.5);
      kit.add('darkStub', box(Math.min(x0, x1) - 0.06, Math.min(y0, y1) - 0.06, DOOR_TALL_MM + 3, Math.max(x0, x1) + 0.06, Math.max(y0, y1) + 0.06, DOOR_TALL_MM + 3.15));
      for (let at = END_MM + 2, turn = 0; at < run.length - END_MM - 2; at += 3.2, turn++) panel(kit, run, at, at + 2, DOOR_TALL_MM + 0.8 - (turn % 2), DOOR_TALL_MM + 3, ['careWhite', 'serviceYellow', 'leisureCyan'][turn % 3], 2.6);
    }
  },
  courier(kit, run) {
    const middle = spot(kit, run, DOUBLE_HALF_MM + 1, 0, DOOR_TALL_MM + 1);
    if (middle === null) return;
    // Loading bay shutter, side door, parcels
    shutter(kit, run, middle, DOUBLE_HALF_MM + 0.6, DOOR_TALL_MM * 0.95);
    const side = spot(kit, run, DOOR_HALF_MM * 0.8, 0, DOOR_TALL_MM, middle + DOUBLE_HALF_MM + DOOR_HALF_MM + 3);
    if (side !== null && Math.abs(side - middle) > DOUBLE_HALF_MM + DOOR_HALF_MM + 1.5) door(kit, run, side, DOOR_HALF_MM * 0.8, { frame: 'serviceYellow' });
    const [half, high] = PARCEL_MM;
    for (const [along, level, group] of [[middle - DOUBLE_HALF_MM + 1.5, 0, 'foodOchre'], [middle - DOUBLE_HALF_MM + 1.5, 1, 'serviceYellow'], [middle - DOUBLE_HALF_MM + 4.4, 0, 'foodOchre']]) {
      const [x, y] = run.point(along, 0, -2);
      kit.add(group, box(x - half, y - half, level * high, x + half, y + half, (level + 1) * high));
    }
  },
  workshop(kit, run) {
    const middle = spot(kit, run, DOUBLE_HALF_MM + 1.5, 0, DOOR_TALL_MM + 1.5);
    if (middle === null) return;
    // Big roller door, a side door, hazard posts
    shutter(kit, run, middle, DOUBLE_HALF_MM + 1.5, DOOR_TALL_MM * 1.1);
    const side = spot(kit, run, DOOR_HALF_MM * 0.8, 0, DOOR_TALL_MM, middle + DOUBLE_HALF_MM + DOOR_HALF_MM + 4);
    if (side !== null && Math.abs(side - middle) > DOUBLE_HALF_MM + DOOR_HALF_MM + 2.5) door(kit, run, side, DOOR_HALF_MM * 0.8, { frame: 'serviceYellow' });
    for (const along of [middle - DOUBLE_HALF_MM - 2.4, middle + DOUBLE_HALF_MM + 2.4]) hazardPost(kit, run.point(along, 0, -2), 'serviceYellow');
  },
  barber(kit, run) {
    const middle = spot(kit, run, DOOR_HALF_MM, 0, DOOR_TALL_MM, run.length / 2 - 3);
    if (middle === null) return;
    // Glass door, striped pole beside it, one window with a chair inside
    door(kit, run, middle, DOOR_HALF_MM, { group: 'glass', frame: 'serviceGrey' });
    const [radius, tall, band] = POLE_MM;
    const [x, y] = run.point(middle - DOOR_HALF_MM - 1.6, 0, -radius - 0.2);
    for (let level = 2; level + band <= 2 + tall; level += band * 2) {
      kit.add('spiritRed', cyl(x, y, level, level + band, radius, radius, 8));
      kit.add('careWhite', cyl(x, y, level + band, level + band * 2, radius, radius, 8));
    }
    const pane = spot(kit, run, 3.5, 3, 10, middle + DOOR_HALF_MM + 5);
    if (pane === null || Math.abs(pane - middle) < DOOR_HALF_MM + 4) return;
    windowPane(kit, run, pane, [3.5, 3, 10], 'serviceGrey');
    const [half, seat, back] = CHAIR_MM;
    panel(kit, run, pane - half, pane + half, seat - 0.6, seat, 'spiritRed', PROUD_MM * 2);
    panel(kit, run, pane - half, pane + half, seat, back, 'darkStub', PROUD_MM * 2);
  },
  teahouse(kit, run) {
    // Sliding screens close the other sides; the entrance stays open with a low step
    const [depth, thick, low, high, margin] = SCREEN_MM;
    for (const other of kit.walls.filter((each) => each.side !== run.side)) kit.add('careWhite', other.box(margin, other.length - margin, low, high, depth, depth + thick));
    kit.add('woodStub', run.box(4, run.length - 4, 0, 0.8, -1.8, -kit.clear + 0.5));
    bench(kit, run, 4, 2.6);
    plant(kit, run.point(run.length - 3, 0, -2.4));
  },
  playground(kit, run) {
    // A small gate on the entrance edge
    const [half, tall, opening] = GATE_MM;
    const middle = run.length / 2;
    for (const side of [-1, 1]) {
      const [x, y] = run.point(middle + side * opening, 0, 0.6);
      kit.add('leisureLime', box(x - half, y - half, 1.4 - SINK_MM, x + half, y + half, tall));
    }
    panel(kit, run, middle - opening - half, middle + opening + half, tall - 0.8, tall, 'leisurePink', 0.6);
  },
  lookout(kit, run) {
    // A step at the column foot, on the ground
    const foot = Math.min(kit.W, kit.D) / 2 - kit.clear - LOOKOUT_POST_MM;
    kit.add('concreteStub', run.box(run.length / 2 - 2.4, run.length / 2 + 2.4, 0, STEP_MM[1], foot - STEP_MM[0], foot + SINK_MM));
  },
  shrine(kit, run) {
    // A stone step up to the gate
    step(kit, run, run.length / 2, 4, 'concreteStub');
  },
};

// World bounds of a shape: box, cylinder or prism
export function shapeBounds(shape) {
  if (shape.kind === 'box') return { min: shape.min, max: shape.max };
  if (shape.kind === 'cyl') {
    const reach = Math.max(shape.radiusLow, shape.radiusHigh);
    return { min: [shape.center[0] - reach, shape.center[1] - reach, shape.from], max: [shape.center[0] + reach, shape.center[1] + reach, shape.to] };
  }
  const [axisA, axisB, axisC] = shape.axes;
  const points = shape.poly.flatMap(([a, b]) => [shape.from, shape.to].map((t) => [0, 1, 2].map((axis) => shape.origin[axis] + axisA[axis] * a + axisB[axis] * b + axisC[axis] * t)));
  return { min: [0, 1, 2].map((axis) => Math.min(...points.map((point) => point[axis]))), max: [0, 1, 2].map((axis) => Math.max(...points.map((point) => point[axis]))) };
}

const overlaps = (first, second, gap = 0) => [0, 1, 2].every((axis) => first.min[axis] < second.max[axis] + gap && second.min[axis] < first.max[axis] + gap);

// A detail sitting on the face: within the thin band at the wall, outside or just inside it
function onFace(run, bounds) {
  const axis = run.normal[0] !== 0 ? 0 : 1;
  const plane = shapeBounds(run.box(0, 1, 0, 1, 0, 0)).min[axis];
  const out = run.normal[axis];
  const [near, far] = [bounds.min[axis], bounds.max[axis]].map((value) => (value - plane) * out);
  return Math.min(near, far) >= -DETAIL_IN_MM && Math.max(near, far) <= DETAIL_OUT_MM;
}

// Older face details the entrance overlaps are dropped, so nothing shows through a door; other faces keep theirs
// Prints keep their body: outside a display build only drawn details go (Run M2)
// Sign groups an entrance moves to another face instead of dropping; a toned group adds a step number
const SIGN_GROUPS = ['signSocial'];
const isSign = (group) => SIGN_GROUPS.some((sign) => group === sign || (String(group).startsWith(sign) && /^\d+$/.test(String(group).slice(sign.length))));

export function clearEntrance(kit, run, before) {
  const entrance = kit.ops.slice(before).filter((op) => !op.cut).map((op) => shapeBounds(op.shape));
  if (entrance.length === 0) return 0;
  const older = kit.ops.slice(0, before);
  // An earlier entrance layer on the kit stays; only other details make way
  const earlier = kit.entrance ? kit.entrance.from : Infinity;
  const kept = older.filter((op, index) => {
    if (index >= earlier) return true;
    if (!kit.display && GROUPS[op.group] && GROUPS[op.group][2]) return true;
    const bounds = shapeBounds(op.shape);
    return !onFace(run, bounds) || !entrance.some((part) => overlaps(part, bounds, CLEAR_GAP_MM));
  });
  const dropped = older.length - kept.length;
  const keptSet = new Set(kept);
  const signs = older.filter((op, index) => !keptSet.has(op) && index < earlier && isSign(op.group)).length;
  if (dropped > 0) kit.ops.splice(0, before, ...kept);
  // Where the first entrance's parts start, and its face, for checks
  kit.entrance = { from: earlier === Infinity ? kept.length : earlier - dropped, side: run.side, dropped: (kit.entrance ? kit.entrance.dropped : 0) + dropped, signs: (kit.entrance ? kit.entrance.signs || 0 : 0) + signs };
  return dropped;
}

// The entrance on one face: the kind's own, else a single door where the ports leave room; true when drawn
function entranceOn(kit, run) {
  const kind = kit.variant.family;
  if (run.length < 2 * (DOOR_HALF_MM + END_MM)) return false;
  const before = kit.ops.length;
  ENTRY[kind](kit, run);
  if (kit.ops.length > before) {
    clearEntrance(kit, run, before);
    return true;
  }
  // Ports fill the face: a single door where they leave room, so the open face still reads as the way in
  const at = spot(kit, run, DOOR_HALF_MM, 0, DOOR_TALL_MM + 1, DOOR_HALF_MM + END_MM);
  if (at === null) return false;
  door(kit, run, at, DOOR_HALF_MM, { group: 'glass' });
  step(kit, run, at, DOOR_HALF_MM);
  clearEntrance(kit, run, before);
  return true;
}

// Adds the entrance layer of a kind on its main face, drawn only; older details in its way are dropped
// No room on the flat wall of that face: the next open face, neighbours first (Run M4)
export function entranceAmenity(kit) {
  if (!ENTRY[kit.variant.family]) return;
  const run = entryRun(kit);
  if (!run) return;
  const turns = [1, 3, 2].map((turn) => (run.side + turn) % 4);
  const others = turns.map((side) => openFaces(kit).filter((each) => each.side === side && each !== run).sort((a, b) => b.length - a.length)[0]).filter(Boolean);
  for (const face of [run, ...others]) if (entranceOn(kit, face)) return;
}

export const ENTRY_KINDS = Object.keys(ENTRY);
export { onFace as onEntranceFace, overlaps as boundsOverlap, entryRun };
