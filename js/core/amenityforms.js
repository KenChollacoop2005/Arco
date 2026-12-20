import { STORY_MM, AMENITY_REACH_MM, RAIL_DEPTH_MM } from '../config.js';
import { SIDES } from './grid.js';
import { box, prismX, prismY, cyl, pyramid, octagon } from './kit.js';

const SINK_MM = 0.25; // parts sunk into what holds them
const PORT_CLEAR_MM = 3.5; // forms keep this far from a port
const FILL_MM = 7; // wall made solid behind a form, past the deepest window recess
const RAIL_KEEP_MM = 1.5; // roof forms kept this far past a rail's depth
const ROUND_MM = 7; // clinic corner radius
const ROUND_SIDES = 24; // clinic corner facets
const BAY_MM = [7, 5, 15, 4.5]; // pharmacy bay half width, bottom, top, reach
const BAY_GLASS_MM = [1.3, 1.5, 1.4]; // pharmacy bay glass margin side, top and bottom, depth
const FLUE_MM = [3.4, 18, 0.8, 1.6]; // bath chimney radius, rise over the roof, cap flare, cap band
const FLUE_EDGE_MM = 5; // bath chimney centre from the wall end
const POOL_MM = [1.6, 2, 1.2]; // pool deck tier height, tier step in, pool depth
const COUNTER_MM = [8, 19, 6, 2.5, 1.4, 4.5]; // noodle recess bottom, top, depth, ledge reach, ledge thickness, side margin
const VENT_MM = [2.2, 9]; // noodle flue radius, rise
const CANOPY_MM = [5, 1.4, 1.6, 14, 3]; // canteen canopy reach, thickness, bracket width, bracket spacing, under the top
const HOOD_MM = [3.5, 3, 2.5]; // canteen extractor half size, box height, hood rise
const TOWER_MM = [4.5, 3, 16, 5, 5, 3]; // school pier half width, reach, rise over the roof, spire rise, depth over the roof, sunk into the wall
const CLOCK_FACE_MM = [2.8, 1]; // school clock apothem, depth
const BALCONY_MM = [5.5, 1.4, 9, 3]; // library balcony reach, slab, top below the roof, side margin
const BALCONY_DOOR_MM = [3, 5.5, 1.5]; // library balcony door half width, height, depth
const SAW_MM = [12.5, 6, 1]; // sawtooth pitch, rise, edge margin
const CAVERN_MM = [7, 13, 8, 7]; // arcade cavern half width, height, depth, kept off corners past a loggia
const SLOT_MM = [4, 9.5, 3, 1.5]; // gym slot bottom, top, depth, end margin
const PORTHOLE_MM = [3.4, 2.2, 9, 11]; // laundromat porthole apothem, depth, pitch, centre height in its story
const DOCK_MM = [11, 4, 5]; // courier dock half width, height, reach
const HOIST_MM = [1, 2, 5, 6]; // workshop wall beam half width, height, reach, below the top
const GANTRY_MM = [1.6, 13, 2.5, 5, 15]; // workshop gantry post half, height, beam height, reach past the wall, post span

// Faces a form may use: outward and not against a neighbour
export const openFaces = (kit) => kit.facades.filter((run) => !((kit.trim >> run.side) & 1));

// A run's opposite open face, if any
const oppositeOf = (kit, run) => openFaces(kit).find((other) => other.side === (run.side + 2) % 4);

// Faces in the order forms try them: the longest, its opposite, then the rest
function faceOrder(kit) {
  const faces = openFaces(kit).sort((first, second) => second.length - first.length);
  if (faces.length === 0) return [];
  const opposite = oppositeOf(kit, faces[0]);
  return [faces[0], ...(opposite ? [opposite] : []), ...faces.slice(1).filter((run) => run !== opposite)];
}

// True when no wall port sits in a stretch
export function clearOfPorts(kit, run, from, to, low, high) {
  return kit.ports.every((port) => {
    if (port.roof || port.side !== run.side) return true;
    const along = (port.position[0] - run.origin[0]) * run.tangent[0] + (port.position[1] - run.origin[1]) * run.tangent[1];
    const level = port.position[2];
    return along < from - PORT_CLEAR_MM || along > to + PORT_CLEAR_MM || level < low - PORT_CLEAR_MM || level > high + PORT_CLEAR_MM;
  });
}

// First face whose stretch is free of ports
function pickFace(kit, stretch) {
  return faceOrder(kit).find((run) => clearOfPorts(kit, run, ...stretch(run))) || null;
}

// That face and its free opposite, one always in view
function pickFaces(kit, stretch) {
  const first = pickFace(kit, stretch);
  if (!first) return [];
  const opposite = oppositeOf(kit, first);
  return opposite && clearOfPorts(kit, opposite, ...stretch(opposite)) ? [first, opposite] : [first];
}

// Wall projection on a 45 degree corbel, or standing
function shelf(kit, run, from, to, low, high, reach, group = 'concrete') {
  if (low <= reach + SINK_MM) {
    kit.add(group, run.box(from, to, 0, high, -reach, SINK_MM));
    return;
  }
  kit.add(group, run.box(from, to, low, high, -reach, SINK_MM));
  kit.add(group, run.prismU([[SINK_MM, low - reach], [-reach, low + SINK_MM], [SINK_MM, low + SINK_MM]], from, to));
}

// Cut into a wall through the body and its windows
function hollow(kit, shape) {
  for (const group of ['concrete', 'glass', 'dark']) kit.cut(shape, group);
}

// Wall made solid over a stretch, windows there closed
function fill(kit, run, from, to, low, high) {
  kit.cut(run.box(from, to, low, high, -1, FILL_MM), 'glass');
  kit.add('concrete', run.box(from, to, low, high, 0, FILL_MM));
}

// Chimney spot: the wall end away from a docked side
function flueAlong(kit, run) {
  const docked = (side) => ((kit.variant.dock || 0) >> side) & 1;
  if (!docked((run.side + 1) % 4)) return run.length - FLUE_EDGE_MM;
  return docked((run.side + 3) % 4) ? run.length / 2 : FLUE_EDGE_MM;
}

// Footprint box allowed: past the cells only on sides without a neighbour
function keepBox(kit) {
  const reach = AMENITY_REACH_MM;
  const cut = (side) => (kit.trim >> side) & 1;
  kit.keep = box(cut(2) ? kit.inset : -reach, cut(3) ? kit.inset : -reach, -1, cut(0) ? kit.W - kit.inset : kit.W + reach, cut(1) ? kit.D - kit.inset : kit.D + reach, kit.H + 2 * STORY_MM);
}

// Free top for roof forms, clear of rails
function roofBox(kit, margin) {
  const railed = new Set(kit.walls.filter((run) => !run.facade).map((run) => run.side));
  const edge = (side) => kit.inset + margin + (railed.has(side) ? RAIL_DEPTH_MM + RAIL_KEEP_MM : 0);
  return [edge(2), edge(3), kit.W - edge(0), kit.D - edge(1)];
}

// Body depth behind a run, wall to the far wall
const depthBehind = (kit, run) => (run.side === 0 || run.side === 2 ? kit.W : kit.D) - 2 * kit.inset;

// Story base of the top story
const topStory = (kit) => kit.H - STORY_MM;

// Printed signature forms per kind, roof forms when crowned
const FORMS = {
  clinic(kit) {
    const faces = new Set(openFaces(kit).map((run) => run.side));
    const radius = ROUND_MM;
    kit.rounded = [];
    for (let side = 0; side < 4; side++) {
      const next = (side + 1) % 4;
      if (!faces.has(side) || !faces.has(next)) continue;
      const out = [SIDES[side][0] + SIDES[next][0], SIDES[side][1] + SIDES[next][1]];
      const cornerX = out[0] > 0 ? kit.W - kit.inset : kit.inset;
      const cornerY = out[1] > 0 ? kit.D - kit.inset : kit.inset;
      const center = [cornerX - out[0] * radius, cornerY - out[1] * radius];
      const near = kit.ports.some((port) => !port.roof && Math.hypot(port.position[0] - cornerX, port.position[1] - cornerY) < radius + PORT_CLEAR_MM);
      if (near) continue;
      hollow(kit, box(Math.min(cornerX, center[0]), Math.min(cornerY, center[1]), -1, Math.max(cornerX, center[0]), Math.max(cornerY, center[1]), kit.H + 1));
      // Half a facet turn puts flat faces on the walls
      kit.add('concrete', cyl(center[0], center[1], 0, kit.H, radius / Math.cos(Math.PI / ROUND_SIDES), undefined, ROUND_SIDES, 180 / ROUND_SIDES));
      kit.rounded.push(side);
    }
  },
  pharmacy(kit) {
    const [half, low, high, reach] = BAY_MM;
    const width = (run) => Math.min(half, run.length / 2 - 2.5);
    kit.formRuns = pickFaces(kit, (each) => [each.length / 2 - width(each), each.length / 2 + width(each), 0, high]);
    for (const run of kit.formRuns) {
      const middle = run.length / 2;
      const wide = width(run);
      shelf(kit, run, middle - wide, middle + wide, low, high, reach);
      const [margin, rim, deep] = BAY_GLASS_MM;
      kit.cut(run.box(middle - wide + margin, middle + wide - margin, low + rim, high - rim, -reach - 1, -reach + deep));
      kit.add('glass', run.box(middle - wide + margin, middle + wide - margin, low + rim, high - rim, -reach + deep - 0.3, -reach + deep));
    }
  },
  bathhouse(kit) {
    const [radius, rise, flare, band] = FLUE_MM;
    const along = (run) => flueAlong(kit, run);
    const run = pickFace(kit, (each) => [along(each) - radius, along(each) + radius, 0, kit.H]);
    if (run) {
      const [x, y] = run.point(along(run), 0, 0);
      const top = kit.crown ? kit.H + rise : kit.H;
      fill(kit, run, along(run) - radius - 1, along(run) + radius + 1, 0, kit.H);
      kit.add('concrete', cyl(x, y, 0, top, radius, radius, 16));
      if (kit.crown) {
        // Cap widens at 45 degrees, then a band
        kit.add('dark', cyl(x, y, top - SINK_MM, top + flare, radius, radius + flare, 16));
        kit.add('dark', cyl(x, y, top + flare - SINK_MM, top + flare + band, radius + flare, radius + flare, 16));
        kit.anchors.steam.push([x, y, top + flare + band]);
      }
      kit.formRun = run;
    }
    if (!kit.crown) return;
    // Stepped pool deck on the roof
    const [tier, step, pool] = POOL_MM;
    const [lowX, lowY, highX, highY] = roofBox(kit, 1.5);
    kit.add('concrete', box(lowX, lowY, kit.H - SINK_MM, highX, highY, kit.H + tier));
    kit.add('concrete', box(lowX + step, lowY + step, kit.H + tier - SINK_MM, highX - step, highY - step, kit.H + tier * 2));
    kit.cut(box(lowX + step * 2, lowY + step * 2, kit.H + tier * 2 - pool, highX - step * 2, highY - step * 2, kit.H + tier * 2 + 1));
    kit.pool = [lowX + step * 2, lowY + step * 2, highX - step * 2, highY - step * 2, kit.H + tier * 2 - pool];
  },
  foodstall(kit) {
    const [low, high, deep, reach, thick, margin] = COUNTER_MM;
    kit.formRuns = pickFaces(kit, (each) => [margin, each.length - margin, 0, high]);
    for (const run of kit.formRuns) {
      fill(kit, run, margin - 2, run.length - margin + 2, 0, STORY_MM);
      hollow(kit, run.box(margin, run.length - margin, low, high, -1, Math.min(deep, depthBehind(kit, run) / 2 - 2)));
      shelf(kit, run, margin, run.length - margin, low - thick, low + SINK_MM, reach);
    }
    if (!kit.crown) return;
    const [radius, rise] = VENT_MM;
    const [x, y] = [kit.W - 5, kit.D - 5];
    kit.add('concrete', cyl(x, y, kit.H - SINK_MM, kit.H + rise, radius, radius, 12));
    kit.anchors.steam.push([x, y, kit.H + rise]);
  },
  canteen(kit) {
    const [reach, thick, bracket, spacing, below] = CANOPY_MM;
    kit.formRuns = pickFaces(kit, (each) => [1, each.length - 1, kit.H - below - reach - 6, kit.H]);
    for (const run of kit.formRuns) {
      const high = kit.H - below;
      kit.add('concrete', run.box(1, run.length - 1, high - thick, high, -reach, SINK_MM));
      const count = Math.max(1, Math.ceil((run.length - 2 - bracket) / spacing));
      for (let at = 0; at <= count; at++) {
        const from = 1 + ((run.length - 2 - bracket) * at) / count;
        kit.add('concrete', run.prismU([[SINK_MM, high - thick - reach], [-reach, high - thick + SINK_MM], [SINK_MM, high - thick + SINK_MM]], from, from + bracket));
      }
    }
    if (!kit.crown) return;
    const [half, tall, rise] = HOOD_MM;
    const [x, y] = kit.cellCenters()[kit.cells.length - 1];
    kit.add('concrete', box(x - half, y - half, kit.H - SINK_MM, x + half, y + half, kit.H + tall));
    kit.add('dark', pyramid(x, y, kit.H + tall - SINK_MM, kit.H + tall + rise, half, half - rise));
  },
  school(kit) {
    const [half, reach, rise, spire, into, sunk] = TOWER_MM;
    kit.formRuns = pickFaces(kit, (each) => [each.length / 2 - half, each.length / 2 + half, 0, kit.H]);
    kit.clocks = [];
    const [apothem, deep] = CLOCK_FACE_MM;
    kit.formRuns.forEach((run, index) => {
      const middle = run.length / 2;
      // Sunk past any window recess so the pier joins the body
      kit.add('concrete', run.box(middle - half, middle + half, 0, kit.H, -reach, sunk));
      if (index > 0 || !kit.crown) {
        const level = kit.H - 2 - apothem;
        kit.cut(run.prismW(octagon(middle, level, apothem), -reach - 1, -reach + deep));
        kit.clocks.push({ run, middle, level, face: -reach + deep });
      }
    });
    const run = kit.formRuns[0];
    if (!run || !kit.crown) return;
    const middle = run.length / 2;
    const top = kit.H + rise;
    kit.add('concrete', run.box(middle - half, middle + half, kit.H - SINK_MM, top, -reach, into));
    const [x, y] = run.point(middle, 0, (into - reach) / 2);
    const halfDeep = (into + reach) / 2;
    kit.add('dark', pyramid(x, y, top - SINK_MM, top + spire, Math.min(half, halfDeep), Math.max(0.4, Math.min(half, halfDeep) - spire)));
    const level = top - 2 - apothem;
    kit.cut(run.prismW(octagon(middle, level, apothem), -reach - 1, -reach + deep));
    kit.clocks.push({ run, middle, level, face: -reach + deep });
  },
  library(kit) {
    const [reach, slab, below, margin] = BALCONY_MM;
    const faces = faceOrder(kit);
    const order = faces.length > 1 ? [faces[1], faces[0], ...faces.slice(2)] : faces;
    const top = kit.H - below;
    const run = order.find((each) => clearOfPorts(kit, each, margin, each.length - margin, top - slab - reach, kit.H));
    if (run) {
      shelf(kit, run, margin, run.length - margin, top - slab, top, reach);
      const [half, tall, deep] = BALCONY_DOOR_MM;
      const middle = run.length / 2;
      hollow(kit, run.box(middle - half, middle + half, top, top + tall, -1, deep));
      kit.add('glass', run.box(middle - half, middle + half, top, top + tall, deep - 0.3, deep));
      kit.formRun = run;
    }
    if (!kit.crown) return;
    // Sawtooth roof lights, vertical glazing facing +x
    const [pitch, rise, edge] = SAW_MM;
    const [lowX, lowY, highX, highY] = roofBox(kit, edge);
    const count = Math.max(1, Math.round((highX - lowX) / pitch));
    const step = (highX - lowX) / count;
    kit.saw = [];
    for (let tooth = 0; tooth < count; tooth++) {
      const from = lowX + tooth * step;
      kit.add('concrete', prismY([[from, kit.H - SINK_MM], [from + step, kit.H - SINK_MM], [from + step, kit.H + rise]], lowY, highY));
      kit.saw.push([from + step, lowY, highY]);
    }
  },
  arcade(kit) {
    const [half, tall, deep, margin] = CAVERN_MM;
    const width = (run) => Math.min(half, run.length / 2 - margin);
    kit.caverns = pickFaces(kit, (each) => [each.length / 2 - width(each), each.length / 2 + width(each), 0, tall]).map((run) => {
      const middle = run.length / 2;
      // Two caverns split the body depth with a wall between
      const depth = Math.min(deep, depthBehind(kit, run) / 2 - 2);
      fill(kit, run, middle - width(run) - 2, middle + width(run) + 2, 0, tall + 2);
      hollow(kit, run.box(middle - width(run), middle + width(run), -1, tall, -1, depth));
      return { run, from: middle - width(run), to: middle + width(run), tall, depth };
    });
  },
  gym(kit) {
    const [low, high, deep, margin] = SLOT_MM;
    const base = topStory(kit);
    kit.slots = [];
    for (const run of openFaces(kit)) {
      // Wraps open corners, stops short of railed ones
      const from = run.lo < 0 ? run.lo : Math.max(margin, run.lo);
      const to = run.hi > run.length ? run.hi : Math.min(run.length - margin, run.hi);
      if (!clearOfPorts(kit, run, from, to, base + low, base + high)) continue;
      hollow(kit, run.box(from, to, base + low, base + high, -1, deep));
      kit.add('glass', run.box(from, to, base + low, base + high, deep - 0.3, deep));
      kit.slots.push(run);
    }
  },
  laundromat(kit) {
    const [apothem, deep, pitch, center] = PORTHOLE_MM;
    kit.holes = [];
    for (const run of faceOrder(kit).slice(0, 2)) {
      const count = Math.max(1, Math.floor((run.length - 4) / pitch));
      const level = topStory(kit) + center;
      const spots = Array.from({ length: count }, (_, index) => run.length / 2 + (index - (count - 1) / 2) * pitch);
      // The porthole story is solid wall, its windows closed
      if (clearOfPorts(kit, run, 0, run.length, topStory(kit), kit.H)) fill(kit, run, Math.max(0, run.lo), Math.min(run.length, run.hi), topStory(kit), kit.H);
      for (const along of spots) {
        if (!clearOfPorts(kit, run, along - apothem, along + apothem, level - apothem, level + apothem)) continue;
        hollow(kit, run.prismW(octagon(along, level, apothem), -1, deep));
        kit.add('glass', run.prismW(octagon(along, level, apothem), deep - 0.3, deep));
        kit.holes.push({ run, along, level });
      }
    }
  },
  courier(kit) {
    const [half, tall, reach] = DOCK_MM;
    const width = (run) => Math.min(half, run.length / 2 - 0.5);
    kit.docks = pickFaces(kit, (each) => [each.length / 2 - width(each), each.length / 2 + width(each), 0, tall]).map((run) => {
      const middle = run.length / 2;
      kit.add('concrete', run.box(middle - width(run), middle + width(run), 0, tall, -reach, SINK_MM));
      return { run, from: middle - width(run), to: middle + width(run), tall, reach };
    });
  },
  workshop(kit) {
    const runs = pickFaces(kit, (each) => [each.length / 2 - 2, each.length / 2 + 2, kit.H - 14, kit.H]);
    const run = runs[0];
    kit.hooks = [];
    if (!run) return;
    const middle = run.length / 2;
    if (!kit.crown) {
      const [half, tall, reach, below] = HOIST_MM;
      for (const each of runs) {
        shelf(kit, each, each.length / 2 - half, each.length / 2 + half, kit.H - below - tall, kit.H - below, reach);
        kit.hooks.push(each.point(each.length / 2, kit.H - below - tall, -reach + 0.8));
      }
      return;
    }
    // Gantry over the roof: two posts, a beam, and an arm past the wall on a corbel
    const [post, tall, beam, reach, span] = GANTRY_MM;
    const back = Math.min(span, depthBehind(kit, run) - 3);
    const front = 1.4;
    for (const at of [front, back]) kit.add('concrete', run.box(middle - post, middle + post, kit.H - SINK_MM, kit.H + tall, at - post, at + post));
    kit.add('concrete', run.box(middle - post, middle + post, kit.H + tall - SINK_MM, kit.H + tall + beam, -reach, back + post));
    kit.add('concrete', run.prismU([[front, kit.H + tall - reach - front], [-reach, kit.H + tall + SINK_MM], [front, kit.H + tall + SINK_MM]], middle - post, middle + post));
    kit.hooks.push(run.point(middle, kit.H + tall, -reach + 0.8));
    kit.gantry = { run, middle, top: kit.H + tall };
  },
};

// Adds the printed forms clear of ports
export function formAmenity(kit, ports = []) {
  const kind = kit.variant.family;
  kit.ports = ports;
  keepBox(kit);
  if (!FORMS[kind]) return;
  // The old small wall sign gives way to the life layer
  for (let index = kit.ops.length - 1; index >= 0; index--) if (kit.ops[index].group === 'signSocial') kit.ops.splice(index, 1);
  FORMS[kind](kit);
}

// Life layer: what the occupants added, render only
const AWNING_MM = [4, 2.4, 0.5, 2.2, 1]; // awning reach, drop, cloth, stripe width, valance
const BAND_MM = [3.2, 0.5]; // painted fascia band height, out
const ROOF_CROSS_MM = [0.75, 0.3, 0.4, 0.6]; // roof cross share of the roof, arm share, pad and cross height
const LANTERN_MM = [1.3, 2.2, 1.6]; // hanging lantern half width, height, string
const STOOL_MM = [0.8, 4, 3.5]; // stool top half, height, out from the wall
const MACHINE_MM = [1.8, 1.6, 6, 4]; // arcade machine half width, half depth, height, out
const FENCE_MM = [0.3, 6, 3]; // court fence post half, height, post spacing
const LINE_POST_MM = [0.35, 7]; // drying line post half, height
const PARCEL_MM = [1.6, 1.4]; // parcel half size, height
const BOLLARD_MM = [0.7, 5, 1.2]; // hazard post half, height, band
const MAST_MM = [0.5, 16, 3]; // antenna mast half, height, dish radius
const SIGN_FRAME_MM = [8, 6, 9, 0.5]; // rooftop sign half width, height, post height, frame bar
const FLAG_MM = [9, 0.3, 4.5, 3]; // flag pole height, half, flag length, flag drop
const HOOP_MM = [2.4, 0.3, 1.2, 7]; // hoop board half, board thickness, ring radius, height
const SIGN_EDGE_MM = 1; // rooftop sign kept this far inside the roof edge

// Seeded life style, or the plain one outside a dressing pass
const PLAIN_STYLE = { face: 0, swap: false, reach: 1, shift: 0, cell: 0, keep: () => true };
const styleOf = (kit) => kit.style || PLAIN_STYLE;

// Face for life details with no form to follow: the seed picks front or back
const lifeFace = (kit) => {
  const faces = faceOrder(kit);
  return faces[styleOf(kit).face] || faces[0];
};

// Roof point over a seeded cell
const seededCell = (kit) => kit.cellCenters()[styleOf(kit).cell % kit.cells.length];

// Sloped cloth awning in stripes of the given groups
export function awning(kit, run, from, to, high, stripes, fullReach = AWNING_MM[0]) {
  const [, drop, cloth, stripe, valance] = AWNING_MM;
  const style = styleOf(kit);
  const groups = style.swap ? [...stripes].reverse() : stripes;
  const reach = fullReach * style.reach;
  const slope = [[SINK_MM, high], [-reach, high - drop], [-reach, high - drop - cloth], [SINK_MM, high - cloth]];
  const count = groups.length > 1 ? Math.max(1, Math.round((to - from) / stripe)) : 1;
  for (let piece = 0; piece < count; piece++) {
    const start = from + (piece * (to - from)) / count;
    const end = from + ((piece + 1) * (to - from)) / count;
    const group = groups[piece % groups.length];
    kit.add(group, run.prismU(slope, start, end));
    kit.add(group, run.box(start, end, high - drop - valance, high - drop, -reach, -reach + cloth));
  }
}

// Painted band on every open face at a height
export function band(kit, low, group, faces = openFaces(kit)) {
  const [tall, out] = BAND_MM;
  for (const run of faces) kit.add(group, run.box(Math.max(0, run.lo), Math.min(run.length, run.hi), low, low + tall, -out, SINK_MM));
}

// Cross in two boxes on a wall, standing out
function wallCross(kit, run, middle, level, long, half, out, group) {
  kit.add(group, run.box(middle - long, middle + long, level - half, level + half, -out, SINK_MM));
  kit.add(group, run.box(middle - half, middle + half, level - long, level + long, -out, SINK_MM));
}

// Lantern hanging from a point, render only
function lantern(kit, [x, y, z], group) {
  const [half, tall, string] = LANTERN_MM;
  kit.add('darkStub', box(x - 0.1, y - 0.1, z - string, x + 0.1, y + 0.1, z));
  kit.add(group, box(x - half, y - half, z - string - tall, x + half, y + half, z - string));
}

// Flag on a pole from a roof point
function flag(kit, [x, y, z], groups) {
  const [tall, half, long, drop] = FLAG_MM;
  kit.add('steelStub', box(x - half, y - half, z - SINK_MM, x + half, y + half, z + tall));
  groups.forEach((group, index) => {
    const low = z + tall - drop + (index * drop) / groups.length;
    kit.add(group, box(x + half, y - 0.1, low, x + half + long, y + 0.1, low + drop / groups.length));
  });
}

const LIFE = {
  clinic(kit) {
    const faces = openFaces(kit);
    const radius = ROUND_MM;
    // Teal fascia band, stopping where the corners round
    const [tall, out] = BAND_MM;
    for (const run of faces) {
      const roundStart = (kit.rounded || []).includes((run.side + 3) % 4);
      const roundEnd = (kit.rounded || []).includes(run.side);
      kit.add('careTeal', run.box(roundStart ? radius : 0, roundEnd ? run.length - radius : run.length, kit.H - 3.5, kit.H - 3.5 + tall, -out, SINK_MM));
    }
    // White cross on a teal panel, front and back
    for (const run of faceOrder(kit).slice(0, 2)) {
      const level = topStory(kit) + 13;
      kit.add('careTeal', run.box(run.length / 2 - 4.5, run.length / 2 + 4.5, level - 4.5, level + 4.5, -0.5, SINK_MM));
      wallCross(kit, run, run.length / 2, level, 3.4, 1.1, 0.9, 'careWhite');
    }
    if (!kit.crown) return;
    const [share, arm, pad, high] = ROOF_CROSS_MM;
    const [x, y] = [kit.W / 2, kit.D / 2];
    const size = (Math.min(kit.W, kit.D) * share) / 2;
    kit.add('careTeal', box(x - size, y - size, kit.H - SINK_MM, x + size, y + size, kit.H + pad));
    kit.add('careWhite', box(x - size * 0.8, y - size * arm * 0.8, kit.H, x + size * 0.8, y + size * arm * 0.8, kit.H + high));
    kit.add('careWhite', box(x - size * arm * 0.8, y - size * 0.8, kit.H, x + size * arm * 0.8, y + size * 0.8, kit.H + high));
  },
  pharmacy(kit) {
    for (const run of kit.formRuns || []) {
      const [half, , high] = BAY_MM;
      const wide = Math.min(half, run.length / 2 - 2.5);
      awning(kit, run, run.length / 2 - wide - 0.5, run.length / 2 + wide + 0.5, high + 4, ['careWhite', 'careTeal']);
      // Lit green cross on a bracket by the bay
      const at = Math.max(2, run.length / 2 - wide - 3);
      const level = high + 6.5;
      kit.add('steelStub', run.box(at - 0.2, at + 0.2, level + 2.3, level + 2.7, -4.2, SINK_MM));
      kit.add('careCross', run.prismU([[-2.6, level + 2.2], [-1.8, level + 2.2], [-1.8, level + 0.4], [0, level + 0.4], [0, level - 0.4], [-1.8, level - 0.4], [-1.8, level - 2.2], [-2.6, level - 2.2], [-2.6, level - 0.4], [-4.4, level - 0.4], [-4.4, level + 0.4], [-2.6, level + 0.4]], at - 0.5, at + 0.5));
    }
    band(kit, kit.H - 3.5, 'careTeal');
    if (!kit.crown) return;
    const [x, y] = seededCell(kit);
    kit.add('steelStub', box(x - 0.3, y - 0.3, kit.H - SINK_MM, x + 0.3, y + 0.3, kit.H + 8));
    kit.add('careCross', box(x - 4, y - 0.5, kit.H + 9, x + 4, y + 0.5, kit.H + 11.6));
    kit.add('careCross', box(x - 1.3, y - 0.5, kit.H + 6, x + 1.3, y + 0.5, kit.H + 14.6));
  },
  bathhouse(kit) {
    for (const run of styleOf(kit).keep('curtains') ? faceOrder(kit).slice(0, 2) : []) {
      // Teal curtains in the arched door, white tile band above
      const middle = run.length / 2;
      for (const [from, to] of [[middle - 3.8, middle - 0.3], [middle + 0.3, middle + 3.8]]) kit.add('careTeal', run.box(from, to, 5.5, 9.5, 0.2, 0.7));
    }
    band(kit, STORY_MM - 6.5, 'careTeal');
    const run = kit.formRun;
    if (run) {
      const [radius] = FLUE_MM;
      const [x, y] = run.point(flueAlong(kit, run), 0, 0);
      const top = kit.crown ? kit.H + FLUE_MM[1] : kit.H;
      for (let level = 5; level < top - 3; level += 7) kit.add('careTeal', cyl(x, y, level, level + 1.2, radius + 0.3, radius + 0.3, 16));
    }
    if (kit.pool) {
      const [lowX, lowY, highX, highY, floor] = kit.pool;
      kit.add('careTeal', box(lowX, lowY, floor - SINK_MM, highX, highY, floor + 0.8));
    }
  },
  foodstall(kit) {
    const [, high, , reach, , margin] = COUNTER_MM;
    for (const run of kit.formRuns || []) {
      awning(kit, run, margin - 0.5, run.length - margin + 0.5, high + 3.5, ['foodRed', 'careWhite'], 4.5);
      // Stools at the counter
      const [half, tall, out] = STOOL_MM;
      const count = styleOf(kit).keep('stools') ? Math.max(2, Math.floor((run.length - 2 * margin) / 6)) : 0;
      for (let index = 0; index < count; index++) {
        const along = margin + 2 + (index * (run.length - 2 * margin - 4)) / Math.max(1, count - 1);
        const [x, y] = run.point(along, 0, -out - reach + 1);
        kit.add('darkStub', box(x - 0.2, y - 0.2, 0, x + 0.2, y + 0.2, tall));
        kit.add('foodRed', cyl(x, y, tall, tall + 0.7, half, half, 8));
      }
      if (styleOf(kit).keep('lanterns')) for (const along of [margin + 1.5, run.length - margin - 1.5]) lantern(kit, run.point(along, high + 0.5, -reach - 1), 'foodRed');
    }
    band(kit, kit.H - 3.5, 'foodRed');
    if (kit.crown) {
      const [x, y] = seededCell(kit);
      kit.add('steelStub', box(x - 0.3, y - 0.3, kit.H - SINK_MM, x + 0.3, y + 0.3, kit.H + 5));
      kit.add('foodOchre', box(x - 5, y - 0.4, kit.H + 5, x + 5, y + 0.4, kit.H + 10));
      kit.add('foodRed', box(x - 4.2, y - 0.55, kit.H + 5.8, x + 4.2, y + 0.55, kit.H + 9.2));
    }
  },
  canteen(kit) {
    for (const run of kit.formRuns || []) {
      const [reach, thick, , , below] = CANOPY_MM;
      const high = kit.H - below;
      // Striped valance on the canopy edge, tables below
      const stripes = Math.max(2, Math.round((run.length - 2) / 2.4));
      for (let piece = 0; piece < stripes; piece++) {
        const from = 1 + (piece * (run.length - 2)) / stripes;
        kit.add(piece % 2 ? 'foodOchre' : 'foodRed', run.box(from, from + (run.length - 2) / stripes, high - thick - 1.4, high + 0.2, -reach - 0.4, -reach + 0.2));
      }
      const tables = styleOf(kit).keep('tables') ? Math.max(1, Math.floor((run.length - 4) / 10)) : 0;
      for (let index = 0; index < tables; index++) {
        const along = (run.length * (index + 0.5)) / tables;
        const [x, y] = run.point(along, 0, -3.5);
        kit.add('foodOchre', box(x - 2, y - 1.2, 3.6, x + 2, y + 1.2, 4.2));
        kit.add('darkStub', box(x - 0.3, y - 0.3, 0, x + 0.3, y + 0.3, 3.6));
        for (const side of [-1, 1]) {
          const [benchX, benchY] = run.point(along, 0, -3.5 + side * 2.2);
          kit.add('foodRed', box(benchX - 1.8, benchY - 0.5, 2, benchX + 1.8, benchY + 0.5, 2.6));
        }
      }
      for (const along of [run.length / 3, (run.length * 2) / 3]) kit.add('glow', run.box(along - 0.6, along + 0.6, high - thick - 1.8, high - thick - 0.6, -3, -1.8));
    }
    band(kit, kit.H - 3.5, 'foodOchre');
  },
  school(kit) {
    for (const { run, middle, level, face } of kit.clocks || []) {
      kit.add('learnPale', run.prismW(octagon(middle, level, CLOCK_FACE_MM[0] - 0.3), face - 0.4, face + SINK_MM));
      kit.add('learnBlue', run.box(middle - 0.2, middle + 0.2, level, level + 2, face - 0.7, face - 0.3));
      kit.add('learnBlue', run.box(middle, middle + 1.5, level - 0.2, level + 0.2, face - 0.7, face - 0.3));
    }
    // Blueprint blue window heads and a flag
    band(kit, topStory(kit) + 19, 'learnBlue');
    const run = styleOf(kit).keep('flag') ? (kit.formRuns || [])[0] : null;
    if (run && kit.crown) flag(kit, [...run.point(run.length / 2, 0, (TOWER_MM[4] - TOWER_MM[1]) / 2).slice(0, 2), kit.H + TOWER_MM[2] + TOWER_MM[3] - 1], ['learnBlue', 'learnPale']);
    else if (run) flag(kit, [...run.point(Math.min(run.length - 2, run.length / 2 + TOWER_MM[0] + 2), 0, 1.5).slice(0, 2), kit.H], ['learnBlue', 'learnPale']);
  },
  library(kit) {
    const run = kit.formRun;
    if (run) {
      const [reach, , below, margin] = BALCONY_MM;
      const top = kit.H - below;
      // Pale parapet with a blue rail, and a reading lamp
      kit.add('learnPale', run.box(margin, run.length - margin, top - SINK_MM, top + 3, -reach, -reach + 0.4));
      kit.add('learnBlue', run.box(margin, run.length - margin, top + 3, top + 3.6, -reach - 0.1, -reach + 0.5));
      if (styleOf(kit).keep('lamp')) kit.add('glow', run.box(run.length / 2 + 3.5, run.length / 2 + 4.5, top + 3.5, top + 4.5, -0.8, SINK_MM));
    }
    // Long blue banners on a seeded face
    const face = styleOf(kit).keep('banners') ? lifeFace(kit) : null;
    if (face) {
      const drop = Math.min(13, kit.H * 0.45);
      for (const along of [3.5, face.length - 3.5]) {
        kit.add('learnBlue', face.box(along - 1.5, along + 1.5, kit.H - 2 - drop, kit.H - 2, -0.5, SINK_MM));
        kit.add('steelStub', face.box(along - 1.9, along + 1.9, kit.H - 2.1, kit.H - 1.6, -0.8, SINK_MM));
      }
    }
    band(kit, kit.H - 3.5, 'learnBlue');
    for (const [x, lowY, highY] of kit.saw || []) kit.add('learnPale', box(x - 0.3, lowY + 0.4, kit.H + 0.6, x + 0.1, highY - 0.4, kit.H + SAW_MM[1] - 0.8));
  },
  arcade(kit) {
    for (const { run, from, to, tall, depth } of kit.caverns || []) {
      // Lit frame round the cavern mouth
      const bar = 0.7;
      kit.add('leisureNeon', run.box(from - bar, to + bar, tall, tall + bar, -0.4, SINK_MM));
      for (const edge of [from - bar, to]) kit.add('leisureNeon', run.box(edge, edge + bar, 0, tall + bar, -0.4, SINK_MM));
      kit.add('darkStub', run.box(from, to, 0, tall, depth - 0.4, depth));
      for (const along of [from + 2.5, to - 2.5]) kit.add('leisureCyan', run.box(along - 1.2, along + 1.2, 4, 7, depth - 0.8, depth - 0.3));
      // Machines out on the patio
      const [half, deep, high, out] = MACHINE_MM;
      for (const [along, group] of styleOf(kit).keep('machines') ? [[from + half, 'leisurePink'], [to - half, 'leisureCyan']] : []) {
        const [x, y] = run.point(along, 0, -out);
        kit.add(group, box(x - half, y - deep, 0, x + half, y + deep, high));
        kit.add('glow', run.box(along - half + 0.4, along + half - 0.4, high - 3, high - 1, -out - deep - 0.1, -out - deep + 0.3));
      }
      if (styleOf(kit).keep('tube')) kit.add('leisurePink', run.box(to + 1.5, to + 2.3, tall + 1.5, Math.min(kit.H - 1, tall + 11), -3.5, SINK_MM));
    }
    band(kit, kit.H - 3.5, 'leisurePink');
    if (!kit.crown) return;
    const [half, tall, posts, bar] = SIGN_FRAME_MM;
    // Sign slides along the roof by seed, kept inside it
    const slack = Math.max(0, kit.W / 2 - half - bar - SIGN_EDGE_MM);
    const [x, y] = [kit.W / 2 + styleOf(kit).shift * slack, kit.D / 2];
    for (const side of [-1, 1]) kit.add('steelStub', box(x + side * (half - 1) - 0.3, y - 0.3, kit.H - SINK_MM, x + side * (half - 1) + 0.3, y + 0.3, kit.H + posts));
    kit.add('leisurePink', box(x - half, y - 0.3, kit.H + posts, x + half, y + 0.3, kit.H + posts + tall));
    kit.add('leisureNeon', box(x - half - bar, y - 0.5, kit.H + posts - bar, x + half + bar, y + 0.5, kit.H + posts));
    kit.add('leisureNeon', box(x - half - bar, y - 0.5, kit.H + posts + tall, x + half + bar, y + 0.5, kit.H + posts + tall + bar));
  },
  gym(kit) {
    band(kit, topStory(kit) + 2, 'leisureLime');
    const face = lifeFace(kit);
    if (face) kit.add('leisurePink', face.box(face.length - 3, face.length - 2.2, topStory(kit) + 11, kit.H - 2, -3.6, SINK_MM));
    if (!kit.crown) return;
    // Fenced roof court with a hoop
    const [lowX, lowY, highX, highY] = roofBox(kit, 1);
    kit.add('leisureLime', box(lowX, lowY, kit.H - SINK_MM, highX, highY, kit.H + 0.3));
    kit.add('careWhite', box((lowX + highX) / 2 - 0.15, lowY + 1, kit.H + 0.3, (lowX + highX) / 2 + 0.15, highY - 1, kit.H + 0.4));
    const [post, tall, spacing] = FENCE_MM;
    const edges = [[lowX, lowY, highX, lowY], [highX, lowY, highX, highY], [highX, highY, lowX, highY], [lowX, highY, lowX, lowY]];
    for (const [fromX, fromY, toX, toY] of edges) {
      const length = Math.hypot(toX - fromX, toY - fromY);
      const count = Math.max(1, Math.round(length / spacing));
      for (let index = 0; index < count; index++) {
        const share = index / count;
        const px = fromX + (toX - fromX) * share;
        const py = fromY + (toY - fromY) * share;
        kit.add('steelStub', box(px - post, py - post, kit.H, px + post, py + post, kit.H + tall));
      }
      kit.add('darkStub', box(Math.min(fromX, toX) - 0.1, Math.min(fromY, toY) - 0.1, kit.H + tall - 0.4, Math.max(fromX, toX) + 0.1, Math.max(fromY, toY) + 0.1, kit.H + tall));
    }
    const [board, thick, ring, high] = HOOP_MM;
    const hoopX = styleOf(kit).swap ? highX - 1.5 - HOOP_MM[1] - 2 * HOOP_MM[2] : lowX + 1.5;
    const hoopY = (lowY + highY) / 2;
    kit.add('steelStub', box(hoopX - 0.3, hoopY - 0.3, kit.H, hoopX + 0.3, hoopY + 0.3, kit.H + high));
    kit.add('careWhite', box(hoopX, hoopY - board, kit.H + high - 1, hoopX + thick, hoopY + board, kit.H + high + 2));
    kit.add('leisurePink', cyl(hoopX + thick + ring, hoopY, kit.H + high - 0.2, kit.H + high + 0.2, ring, ring, 10));
  },
  laundromat(kit) {
    for (const { run, along, level } of kit.holes || []) {
      const [apothem] = PORTHOLE_MM;
      kit.add('serviceGrey', run.prismW(octagon(along, level, apothem + 0.6), -0.5, SINK_MM));
      kit.add('glow', run.prismW(octagon(along, level, apothem - 0.8), 1.6, 1.95));
    }
    band(kit, kit.H - 3.2, 'serviceYellow');
    if (!kit.crown) return;
    // Drying lines across the roof with washing
    const [post, tall] = LINE_POST_MM;
    const [lowX, lowY, highX, highY] = roofBox(kit, 2.5);
    const rows = Math.max(1, Math.round((highY - lowY) / 7));
    const garments = ['careWhite', 'serviceYellow', 'leisureCyan', 'foodRed'];
    for (let row = 0; row <= rows; row++) {
      const y = lowY + ((highY - lowY) * row) / rows;
      for (const x of [lowX, highX]) kit.add('steelStub', box(x - post, y - post, kit.H - SINK_MM, x + post, y + post, kit.H + tall));
      kit.add('darkStub', box(lowX, y - 0.08, kit.H + tall - 0.6, highX, y + 0.08, kit.H + tall - 0.4));
      let turn = row + styleOf(kit).cell;
      for (let x = lowX + 1.5; x + 2 <= highX - 1; x += 3) {
        kit.add(garments[turn % garments.length], box(x, y - 0.15, kit.H + tall - 3.2 - (turn % 2), x + 2, y + 0.15, kit.H + tall - 0.6));
        turn++;
      }
    }
  },
  courier(kit) {
    for (const { run, from, to, tall, reach } of kit.docks || []) {
      kit.add('serviceYellow', run.box(from, to, tall, tall + 0.2, -reach, -reach + 0.8));
      // Parcels on the dock, a grey canopy over the door
      const [half, high] = PARCEL_MM;
      for (const [along, stack] of styleOf(kit).keep('dockParcels') ? [[from + 2.2, 2], [to - 2.4, 1]] : []) {
        for (let level = 0; level < stack; level++) {
          const [x, y] = run.point(along + level * 0.4, 0, -reach + 2.2);
          kit.add(level % 2 ? 'foodOchre' : 'serviceYellow', box(x - half, y - half, tall + level * high, x + half, y + half, tall + (level + 1) * high));
        }
      }
      kit.add('serviceGrey', run.box(from, to, Math.min(STORY_MM - 2.4, 14), Math.min(STORY_MM - 2.4, 14) + 0.8, -reach, SINK_MM));
    }
    band(kit, kit.H - 3.5, 'serviceYellow');
    if (!kit.crown) return;
    const [x, y] = kit.cellCenters()[kit.cells.length - 1];
    const [mast, tall, dish] = MAST_MM;
    // Parcels waiting on the roof by the mast
    const [half, high] = PARCEL_MM;
    const [parcelX, parcelY] = kit.cellCenters()[0];
    const parcels = styleOf(kit).keep('parcels') ? 3 : 0;
    for (let level = 0; level < parcels; level++) kit.add(level % 2 ? 'foodOchre' : 'serviceYellow', box(parcelX - 4 - half + level * 0.6, parcelY - half, kit.H - SINK_MM + level * high, parcelX - 4 + half + level * 0.6, parcelY + half, kit.H + (level + 1) * high));
    kit.add('serviceYellow', box(parcelX + 1 - half, parcelY - 3 - half, kit.H - SINK_MM, parcelX + 1 + half, parcelY - 3 + half, kit.H + high));
    kit.add('steelStub', box(x - mast, y - mast, kit.H - SINK_MM, x + mast, y + mast, kit.H + tall));
    kit.add('serviceGrey', cyl(x + 1.2, y, kit.H + tall * 0.6, kit.H + tall * 0.6 + 0.6, dish, dish * 0.4, 10));
    kit.add('serviceYellow', box(x - 0.6, y - 0.6, kit.H + tall, x + 0.6, y + 0.6, kit.H + tall + 1));
  },
  workshop(kit) {
    const run = styleOf(kit).keep('bollards') ? lifeFace(kit) : null;
    if (run) {
      // Hazard posts either side of the roller door
      const [half, tall, stripe] = BOLLARD_MM;
      for (const along of [run.length / 2 - 10, run.length / 2 + 10]) {
        if (along < 1 || along > run.length - 1) continue;
        const [x, y] = run.point(along, 0, -2.5);
        kit.add('serviceYellow', box(x - half, y - half, 0, x + half, y + half, tall));
        for (let level = stripe; level < tall; level += stripe * 2) kit.add('darkStub', box(x - half - 0.05, y - half - 0.05, level, x + half + 0.05, y + half + 0.05, level + stripe));
      }
    }
    if (kit.crown && kit.gantry) {
      const { run, middle, top } = kit.gantry;
      const [post, , beam, reach] = GANTRY_MM;
      // Hazard stripes along the arm, one in two
      for (let stripe = 0; -reach + stripe * 2 < 3; stripe++) {
        const along = -reach + stripe * 2;
        kit.add(stripe % 2 ? 'darkStub' : 'serviceYellow', run.box(middle - post - 0.1, middle + post + 0.1, top - 0.1, top + beam + 0.1, along, along + 1));
      }
    }
    for (const [x, y, z] of kit.hooks || []) {
      kit.add('serviceYellow', box(x - 0.9, y - 0.9, z - 1.2, x + 0.9, y + 0.9, z));
      kit.add('darkStub', box(x - 0.1, y - 0.1, z - 6, x + 0.1, y + 0.1, z - 1.2));
      kit.add('serviceGrey', box(x - 0.6, y - 0.6, z - 7, x + 0.6, y + 0.6, z - 6));
    }
    band(kit, kit.H - 2.6, 'serviceYellow');
  },
  barber(kit) {
    const run = lifeFace(kit);
    if (!run) return;
    // Awning and pole swap ends by seed
    const flip = styleOf(kit).swap;
    awning(kit, run, flip ? 5.5 : 2, flip ? run.length - 2 : run.length - 5.5, STORY_MM - 6.2, ['serviceGrey', 'careWhite'], 3);
    // Striped pole by the door
    const [x, y] = run.point(flip ? 3 : run.length - 3, 0, -1.1);
    for (let level = 3; level + 1.2 <= 10.2; level += 2.4) {
      kit.add('spiritRed', cyl(x, y, level, level + 1.2, 0.9, 0.9, 8));
      kit.add('careWhite', cyl(x, y, level + 1.2, level + 2.4, 0.9, 0.9, 8));
    }
    band(kit, STORY_MM - 5.8, 'serviceYellow');
  },
};

// Adds the life layer for a building amenity, render only
export function lifeAmenity(kit) {
  const kind = kit.variant.family;
  if (!LIFE[kind]) return false;
  kit.ports = kit.ports || [];
  LIFE[kind](kit);
  return true;
}
