import { STORY_MM } from '../config.js';
import { box, prismX, prismY, cyl, pyramid, octagon, groupAt } from './kit.js';
import { openSides } from './catalog.js';
import { makeStyle, applyFacades } from './facade.js';

const SINK_MM = 0.25; // parts sunk into what holds them
const SHOP_SILL_MM = 3; // shopfront sill
const SHOP_HEAD_MM = 6.5; // shopfront sign band
const SIGN_MM = [6, 2.6, 0.5, 0.25, 5.5]; // sign width, height, out from the face, into it, top below the story line
const CAP_SIGN_MM = [5, 2.4, 0.8, 6]; // cap sign width, height, thickness, bottom
const SIGN_POST_MM = 1; // sign post square side, render only
const SIGN_STEP_MM = 1; // wall sign search step, along and down
const SIGN_PROBES = 5; // wall points checked behind a sign, per axis
const GYM_LOUVRE_MM = [3, 1.2, 2.4]; // gym louvre grooves, depth, spacing
const CROSS_MM = [3.5, 1.2, 1.4]; // facade cross half length, half width, depth
const CLOCK_MM = [3, 1.6]; // school clock recess apothem and depth
const ARCH_DOOR_MM = [4, 9, 4.5, 2]; // bathhouse door half width, springing, crown rise, depth
const PORCH_MM = [5, 14, 2.4]; // library porch half width, height, depth
const HATCH_MM = [8, 3, 1.6]; // canteen serving hatch sill and head below the top, depth
const MARQUEE_MM = [14, 5, 0.6]; // arcade marquee width, height, out from the face
const LANTERN_SIGN_MM = [1.2, 3]; // noodle bar lantern radius and drop
const POLE_MM = [0.9, 7, 1.2]; // barber pole radius, height, band
const DOOR_MM = [8, 11, 2.2, 1.6]; // roller door half width, height, depth, rib height
const DOOR_RIB_MM = 1.3; // roller door rib depth
const TOP_BAND_MM = 9; // plain band under the top for a detail
const BAND_DROP_MM = 0.5; // details sit this far under the band middle, clear of the top edge
const DOOR_CLEAR_MM = 2; // plain wall over a roller door
const PAGODA_MM = [8, 3, 6, 2.6]; // shrine base half, base height, body half, roof rise per tier
const SLIDE_MM = [4, 8, 2.2]; // playground slide half width, top, tread
const BARS_MM = [0.9, 9, 6]; // climbing frame post half, height, spacing
const TEA_MM = [1.2, 9, 3]; // teahouse post half, eave height, roof flare
const TEA_EDGE_MM = 1.4; // teahouse roof edge thickness
const TEA_SPAN_MM = 13; // most room between teahouse posts
const LOOKOUT_MM = [4, 6.5, 1.6, 4]; // lookout post half, deck thickness, rail thickness, rail height
const LOOKOUT_PIER_MM = 4; // lookout pier thickness against a wall

// Facade style per amenity, or the shopfront
const FRONTS = {
  gym: 'strip', clinic: 'grid', school: 'grid', bathhouse: 'slit', foodstall: 'shop', laundromat: 'oct', library: 'fins',
  arcade: 'blank', barber: 'shop', pharmacy: 'shop', workshop: 'blank', courier: 'blank', canteen: 'strip',
};

// True when the wall behind a sign is solid and the front is clear
function signSpot(kit, run, from, to, low, high, depth, front) {
  for (let along = 0; along < SIGN_PROBES; along++) {
    for (let up = 0; up < SIGN_PROBES; up++) {
      const spot = { along: from + ((along + 0.5) / SIGN_PROBES) * (to - from), up: low + ((up + 0.5) / SIGN_PROBES) * (high - low) };
      const point = run.point(spot.along, spot.up, depth);
      const group = groupAt(kit.ops, point);
      if (!group || group === 'glass') return false;
      if (groupAt(kit.ops, run.point(spot.along, spot.up, -front))) return false;
    }
  }
  return true;
}

// Spots along a wall, middle first, then outward both ways
function alongSpots(length, wide) {
  const spots = [length / 2];
  for (let shift = SIGN_STEP_MM; length / 2 - shift - wide / 2 >= 0; shift += SIGN_STEP_MM) spots.push(length / 2 - shift, length / 2 + shift);
  return spots;
}

// Small sign flush on solid outward wall, story heads first, render only
function wallSign(kit) {
  const [wide, tall, out, into, below] = SIGN_MM;
  const tops = [];
  for (let story = 1; story <= kit.stories; story++) tops.push(story * STORY_MM - below);
  for (let story = 1; story <= kit.stories; story++) {
    for (let top = story * STORY_MM - below - SIGN_STEP_MM; top - tall >= (story - 1) * STORY_MM; top -= SIGN_STEP_MM) tops.push(top);
  }
  for (const run of kit.facades) {
    for (const top of tops) {
      for (const middle of alongSpots(run.length, wide)) {
        if (!signSpot(kit, run, middle - wide / 2, middle + wide / 2, top - tall, top, into / 2, out / 2)) continue;
        kit.add('signSocial', run.box(middle - wide / 2, middle + wide / 2, top - tall, top, -out, into));
        return;
      }
    }
  }
}

// Cap sign flush on a wall face looking down -y, render only
function faceSign(kit, middle, faceY, bottom) {
  const [wide, tall, thick] = CAP_SIGN_MM;
  kit.add('signSocial', box(middle - wide / 2, faceY - thick, bottom, middle + wide / 2, faceY + SINK_MM, bottom + tall));
}

// Cap sign on a small post standing on the floor, render only
function postSign(kit, floor) {
  const [, tall, thick, bottom] = CAP_SIGN_MM;
  const middle = kit.W / 2;
  const back = kit.clear + thick;
  kit.add('steelStub', box(middle - SIGN_POST_MM / 2, back, floor - SINK_MM, middle + SIGN_POST_MM / 2, back + SIGN_POST_MM, bottom + tall));
  faceSign(kit, middle, back, bottom);
}

// Plain wall each kind keeps for its detail
const TOP_BAND = ['gym', 'clinic', 'pharmacy', 'school', 'canteen'];
const DOOR_HEADS = { workshop: () => Math.min(DOOR_MM[1], STORY_MM - 3), courier: () => Math.min(DOOR_MM[1], STORY_MM - 3), bathhouse: () => ARCH_DOOR_MM[1] + ARCH_DOOR_MM[2], library: () => PORCH_MM[1] };

// Shopfront on the ground story or a seeded style, kept off the detail's plain wall
function front(kit, kind) {
  const low = DOOR_HEADS[kind] ? DOOR_HEADS[kind]() + DOOR_CLEAR_MM : 0;
  const high = TOP_BAND.includes(kind) ? kit.H - TOP_BAND_MM : kit.H;
  if (FRONTS[kind] === 'shop') {
    const style = makeStyle(kit.styleRng, 'strip');
    style.sill = SHOP_SILL_MM;
    style.head = SHOP_HEAD_MM;
    style.blank = 0;
    style.grooves = false;
    applyFacades(kit, style, 0, Math.min(STORY_MM, high));
    if (high - STORY_MM >= STORY_MM / 2) applyFacades(kit, makeStyle(kit.styleRng), STORY_MM, high);
    return;
  }
  if (high - low >= STORY_MM / 2) applyFacades(kit, makeStyle(kit.styleRng, FRONTS[kind]), low, high);
}

// A recess cut into the first outward wall from an outline in (along, height)
const recessIn = (kit, run, outline, depth, group = 'concrete') => kit.cut(run.prismW(outline, -1, depth), group);
const rect = (from, to, low, high) => [[from, low], [to, low], [to, high], [from, high]];

// One detail per kind on the outward wall: recesses cut in, fittings outside are render only
const FACE_DETAILS = {
  gym(kit, run, top) {
    const [grooves, depth, pitch] = GYM_LOUVRE_MM;
    for (let at = 0; at < grooves; at++) kit.cut(run.box(2, run.length - 2, top - 3 - at * pitch, top - 3 - at * pitch + 0.9, -1, depth));
  },
  clinic(kit, run, top) {
    const [long, half, depth] = CROSS_MM;
    const middle = run.length / 2;
    const level = top - TOP_BAND_MM / 2 - BAND_DROP_MM;
    recessIn(kit, run, rect(middle - long, middle + long, level - half, level + half), depth);
    recessIn(kit, run, rect(middle - half, middle + half, level - long, level + long), depth);
  },
  pharmacy(kit, run, top) {
    const [long, half, depth] = CROSS_MM;
    const middle = run.length - long * 0.6 - 3;
    const level = top - TOP_BAND_MM / 2 - BAND_DROP_MM;
    recessIn(kit, run, rect(middle - long * 0.6, middle + long * 0.6, level - half, level + half), depth);
    recessIn(kit, run, rect(middle - half, middle + half, level - long * 0.6, level + long * 0.6), depth);
  },
  school(kit, run, top) {
    const [apothem, depth] = CLOCK_MM;
    recessIn(kit, run, octagon(run.length / 2, top - TOP_BAND_MM / 2 - BAND_DROP_MM, apothem), depth);
  },
  bathhouse(kit, run) {
    const [half, spring, rise, depth] = ARCH_DOOR_MM;
    const middle = run.length / 2;
    recessIn(kit, run, [[middle - half, -1], [middle + half, -1], [middle + half, spring], [middle, spring + rise], [middle - half, spring]], depth);
  },
  library(kit, run) {
    const [half, tall, depth] = PORCH_MM;
    const middle = run.length / 2;
    recessIn(kit, run, rect(middle - half, middle + half, -1, tall), depth);
  },
  canteen(kit, run, top) {
    const [low, high, depth] = HATCH_MM;
    recessIn(kit, run, rect(3, run.length - 3, top - low, top - high), depth);
  },
  arcade(kit, run) {
    const [wide, tall, out] = MARQUEE_MM;
    const middle = run.length / 2;
    kit.add('signSocial', run.box(middle - wide / 2, middle + wide / 2, 4, 4 + tall, -out, SINK_MM));
  },
  barber(kit, run) {
    const [radius, tall, band] = POLE_MM;
    const at = run.point(run.length - 3, 0, -radius + SINK_MM);
    for (let level = 3; level + band <= 3 + tall; level += band * 2) {
      kit.add('signSocial', cyl(at[0], at[1], level, level + band, radius, radius, 8));
      kit.add('glass', cyl(at[0], at[1], level + band, level + band * 2, radius, radius, 8));
    }
  },
  foodstall(kit, run) {
    const [half, drop] = LANTERN_SIGN_MM;
    for (const along of [3, run.length - 3]) {
      const at = run.point(along, 0, -half + SINK_MM);
      kit.add('signSocial', cyl(at[0], at[1], STORY_MM - 6 - drop, STORY_MM - 6, half, half, 8));
    }
  },
  laundromat() {},
  workshop(kit, run) {
    rollerDoor(kit, run);
  },
  courier(kit, run) {
    rollerDoor(kit, run);
  },
};

// A roller door with ribs, cut into the ground story
function rollerDoor(kit, run) {
  const [half, tall, deep, rib] = DOOR_MM;
  const middle = run.length / 2;
  const top = Math.min(tall, STORY_MM - 3);
  kit.cut(run.box(middle - half, middle + half, -1, top, -1, deep));
  for (let at = rib; at + rib < top - 0.5; at += rib * 2) kit.add('dark', run.box(middle - half, middle + half, at, at + rib, deep - DOOR_RIB_MM, deep + SINK_MM));
}

// Building amenity: body, wall detail and sign
function building(kind) {
  return (kit) => {
    kit.slab('concrete', kit.inset, 0, kit.H);
    front(kit, kind);
    const run = kit.facades[0];
    if (run) FACE_DETAILS[kind](kit, run, kit.H);
    wallSign(kit);
  };
}

// Lookout pier on a wall side, a 45 degree corbel out to the far deck edge
function wallCorbel(kit, side, under, [lowX, lowY, highX, highY]) {
  const pier = LOOKOUT_PIER_MM;
  const reach = side === 0 || side === 2 ? highX - lowX : highY - lowY;
  const spring = Math.max(0, under - (reach - pier));
  const lift = Math.max(0, (reach - pier) - under);
  // Outline in (distance from the wall, height)
  const outline = [[0, 0], [pier + lift, 0], [pier, spring], [reach, under + SINK_MM], [0, under + SINK_MM]];
  if (lift > 0) outline.splice(2, 1);
  if (side === 0) kit.add('concrete', prismY(outline.map(([out, up]) => [highX - out, up]), lowY, highY));
  if (side === 2) kit.add('concrete', prismY(outline.map(([out, up]) => [lowX + out, up]), lowY, highY));
  if (side === 1) kit.add('concrete', prismX(outline.map(([out, up]) => [highY - out, up]), lowX, highX));
  if (side === 3) kit.add('concrete', prismX(outline.map(([out, up]) => [lowY + out, up]), lowX, highX));
}

// Lookout sign on the column, or flush on the deck edge facing air
function lookoutSign(kit, open, deckBox, under) {
  const [wide, tall, thick] = CAP_SIGN_MM;
  const [lowX, lowY, highX, highY] = deckBox;
  const bottom = under + (LOOKOUT_MM[1] - tall) / 2;
  const middleX = (lowX + highX) / 2;
  const middleY = (lowY + highY) / 2;
  const signs = [
    box(highX - SINK_MM, middleY - wide / 2, bottom, highX + thick, middleY + wide / 2, bottom + tall),
    box(middleX - wide / 2, highY - SINK_MM, bottom, middleX + wide / 2, highY + thick, bottom + tall),
    box(lowX - thick, middleY - wide / 2, bottom, lowX + SINK_MM, middleY + wide / 2, bottom + tall),
    box(middleX - wide / 2, lowY - thick, bottom, middleX + wide / 2, lowY + SINK_MM, bottom + tall),
  ];
  const side = [3, 0, 1, 2].find((each) => !((open >> each) & 1));
  if (side !== undefined) kit.add('signSocial', signs[side]);
}

// Caps: shrine, rooftop playground, teahouse and lookout
const CAPS = {
  shrine(kit) {
    const [x, y] = kit.cellCenters()[0];
    const [base, baseTall, body, rise] = PAGODA_MM;
    kit.add('concrete', box(x - base, y - base, 0, x + base, y + base, baseTall));
    let level = baseTall;
    for (let tier = 0; tier < 2 && level + 3 + rise <= kit.H; tier++) {
      const half = body - tier * 1.6;
      kit.add('wood', box(x - half + 1.5, y - half + 1.5, level - SINK_MM, x + half - 1.5, y + half - 1.5, level + 3));
      kit.add('dark', pyramid(x, y, level + 3 - SINK_MM, level + 3 + rise, half - 1.5 + rise, half - 1.5));
      level += 3 + rise;
    }
    // Sign on the front of the base
    faceSign(kit, x, y - base, (baseTall - CAP_SIGN_MM[1]) / 2);
  },
  playground(kit) {
    kit.slab('paintTeal', kit.clear, 0, 1.4);
    const [x, y] = kit.cellCenters()[0];
    const [half, top, tread] = SLIDE_MM;
    // Platform on a block, slide down at 45 degrees on its side
    kit.add('steel', box(x - 6, y - half, 1.4 - SINK_MM, x - 6 + tread * 2, y + half, top));
    kit.add('paintRose', prismY([[x - 6 + tread * 2 - SINK_MM, top], [x - 6 + tread * 2 - SINK_MM, 1.4 - SINK_MM], [x - 6 + tread * 2 + top - 1.4, 1.4 - SINK_MM]], y - half + 1, y + half - 1));
    const [post, tall, gap] = BARS_MM;
    for (const side of [-gap / 2, gap / 2]) kit.add('steel', box(x + 6 - post, y + side - post, 1.4 - SINK_MM, x + 6 + post, y + side + post, tall));
    for (let level = 3; level < tall; level += 3) kit.add('steel', box(x + 6 - post, y - gap / 2, level - 0.6, x + 6 + post, y + gap / 2, level + 0.6));
    postSign(kit, 1.4);
  },
  teahouse(kit) {
    kit.slab('wood', kit.clear, 0, 1.6);
    const [post, eave, flare] = TEA_MM;
    const low = kit.clear + flare;
    const highX = kit.W - kit.clear - flare;
    const highY = kit.D - kit.clear - flare;
    // Posts along the long side keep every roof bridge short
    const count = Math.max(1, Math.ceil((highX - low - post * 2) / TEA_SPAN_MM));
    for (let step = 0; step <= count; step++) {
      const cornerX = low + ((highX - low - post * 2) * step) / count;
      for (const cornerY of [low, highY - post * 2]) kit.add('wood', box(cornerX, cornerY, 1.6 - SINK_MM, cornerX + post * 2, cornerY + post * 2, eave));
    }
    // Roof widens at 45 degrees to its eaves
    const edge = TEA_EDGE_MM;
    kit.add('dark', prismX([[low, eave - SINK_MM], [highY, eave - SINK_MM], [highY + flare, eave + flare], [highY + flare, eave + flare + edge], [low - flare, eave + flare + edge], [low - flare, eave + flare]], low, highX));
    postSign(kit, 1.6);
  },
  lookout(kit) {
    const [x, y] = kit.cellCenters()[0];
    const [post, deck, rail, railTall] = LOOKOUT_MM;
    const top = kit.H - railTall;
    const under = top - deck;
    const open = openSides(kit.variant);
    const isOpen = (side) => ((open >> side) & 1) === 1;
    // Deck reaches a wall beside it, stops short of the air
    const edge = (side) => (isOpen(side) ? kit.inset : kit.clear);
    const [lowX, lowY, highX, highY] = [edge(2), edge(3), kit.W - edge(0), kit.D - edge(1)];
    kit.add('concrete', box(lowX, lowY, under, highX, highY, top));
    if (!open) {
      // Free standing: a column and a 45 degree corbel under the deck
      const half = Math.min(kit.W, kit.D) / 2 - kit.clear;
      kit.add('concrete', box(x - post, y - post, 0, x + post, y + post, under));
      kit.add('concrete', pyramid(x, y, under - (half - post), under + SINK_MM, post, half));
    } else {
      // Wall pier with a 45 degree corbel
      for (let side = 0; side < 4; side++) if (isOpen(side)) wallCorbel(kit, side, under, [lowX, lowY, highX, highY]);
    }
    // Rails on every side that faces air
    if (!isOpen(0)) kit.add('steel', box(highX - rail, lowY, top - SINK_MM, highX, highY, kit.H));
    if (!isOpen(3)) kit.add('steel', box(lowX, lowY, top - SINK_MM, highX, lowY + rail, kit.H));
    if (!isOpen(1)) kit.add('steel', box(lowX, highY - rail, top - SINK_MM, highX, highY, kit.H));
    if (!isOpen(2)) kit.add('steel', box(lowX, lowY, top - SINK_MM, lowX + rail, highY, kit.H));
    lookoutSign(kit, open, [lowX, lowY, highX, highY], under);
  },
};

// Render-only accents, built only for the render mesh
const AWNING_MM = [3.5, 2.2, 0.5, 2, 0.9]; // awning reach, drop, cloth, stripe width, valance
const BLADE_MM = [1, 4.2]; // blade sign thickness, reach
const STRIPE_MM = [1.6, 0.4]; // gym colour band height, out
const PANEL_MM = [5.5, 4, 0.4]; // clinic panel half width, half height, out
const FLAG_MM = [4.6, 0.6, 4.2]; // wall flag pole reach, pole thickness, flag drop
const FLUE_MM = [1.6, 2, 1.6, 5]; // bath flue radius, cap radius, cap height, ring spacing
const CURTAIN_MM = [3.5, 0.4]; // door curtain drop, gap
const COUNTER_MM = [7, 0.7, 2.5]; // counter height, thickness, reach
const LINE_MM = [3.4, 0.6, 3.2]; // laundry line below the top, arm thickness, garment pitch
const COLUMN_MM = [3.2, 1]; // library column offset, width
const BANNER_MM = [3, 12, 0.5, 2.5]; // library banner width, longest drop, share of height, gap past the porch
const BULB_MM = [0.6, 1.6]; // arcade bulb size, spacing
const HOIST_MM = [1, 4.5, 4]; // workshop hoist beam height, reach, rope length
const JAMB_MM = [1.3, 0.9]; // hazard jamb width, stripe pitch
const PARCEL_MM = [3, 2.6, 2]; // courier parcel width, height, top parcel height
const GATE_MM = [6.6, 1.1, 13, 8.4]; // shrine gate post offset, post size, height, lintel half
const STONE_LANTERN_MM = [7.25, 0.8, 2.6, 1.3]; // shrine lantern offset, post, post height, light
const HANG_LANTERN_MM = [1.4, 2.5]; // teahouse lantern size, string length
const SEESAW_MM = [6, 1.4, 2.8]; // playground seesaw half length, width, tilt rise
const SCOPE_MM = [2.6, 1.2, 10, 4]; // lookout tripod height, tube thickness, flag pole height, flag length
const GARMENTS = ['trim', 'clothTeal', 'clothOchre', 'accentRed']; // laundry colours, by turn

// Sloped cloth awning with a valance, in stripes of the given groups
function awning(kit, run, from, to, high, groups, reach = AWNING_MM[0]) {
  const [, drop, cloth, stripe, valance] = AWNING_MM;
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

// Sign plate standing out from the wall
const blade = (kit, run, at, low, high, group, reach = BLADE_MM[1]) =>
  kit.add(group, run.box(at - BLADE_MM[0] / 2, at + BLADE_MM[0] / 2, low, high, -reach, SINK_MM));

// Cross outline in (depth, height)
function crossOutline(depth, level, long, half) {
  return [
    [depth - half, level + long], [depth + half, level + long], [depth + half, level + half], [depth + long, level + half],
    [depth + long, level - half], [depth + half, level - half], [depth + half, level - long], [depth - half, level - long],
    [depth - half, level - half], [depth - long, level - half], [depth - long, level + half], [depth - half, level + half],
  ];
}

// Shopfront awning height, just under the sign band
const shopHigh = () => STORY_MM - SHOP_HEAD_MM + 0.3;

// One look per building kind; main is the wall that carries its detail
const FACE_DRESS = {
  gym(kit, run, top) {
    const [tall, out] = STRIPE_MM;
    const low = top - TOP_BAND_MM;
    kit.add('clothOchre', run.box(1, run.length - 1, low, low + tall, -out, SINK_MM));
    const at = run.length - 2;
    blade(kit, run, at, low + tall + 0.5, top - 1, 'clothOchre');
    const middle = (low + top) / 2;
    kit.add('darkStub', run.box(at - 0.6, at + 0.6, middle - 0.3, middle + 0.3, -3.4, -0.8));
    for (const [near, far] of [[-3.7, -3], [-1.2, -0.5]]) kit.add('darkStub', run.box(at - 0.7, at + 0.7, middle - 1.4, middle + 1.4, near, far));
  },
  clinic(kit, run, top, main) {
    const [long, half, depth] = CROSS_MM;
    const [wide, tall, out] = PANEL_MM;
    const middle = run.length / 2;
    const level = top - TOP_BAND_MM / 2 - BAND_DROP_MM;
    kit.add('trim', run.box(middle - wide, middle + wide, level - tall, level + tall, -out, SINK_MM));
    for (const [across, up] of [[long, half], [half, long]]) {
      if (main) kit.cut(run.box(middle - across, middle + across, level - up, level + up, -1, 1), 'trim');
      kit.add('signSocial', run.box(middle - across, middle + across, level - up, level + up, main ? -out : -out - 0.2, main ? depth + SINK_MM : 0));
    }
  },
  school(kit, run, top, main) {
    const [apothem, recessDepth] = CLOCK_MM;
    const depth = main ? recessDepth : -0.4;
    const middle = run.length / 2;
    const level = top - TOP_BAND_MM / 2 - BAND_DROP_MM;
    kit.add('trim', run.prismW(octagon(middle, level, apothem - 0.3), depth - 0.6, main ? depth + SINK_MM : SINK_MM));
    kit.add('darkStub', run.box(middle - 0.25, middle + 0.25, level, level + apothem * 0.7, depth - 0.9, depth - 0.5));
    kit.add('darkStub', run.box(middle, middle + apothem * 0.55, level - 0.25, level + 0.25, depth - 0.9, depth - 0.5));
    const [reach, thick, drop] = FLAG_MM;
    const at = 2.5;
    const foot = top - TOP_BAND_MM + 0.5;
    kit.add('steelStub', run.prismU([[SINK_MM, foot], [-reach, foot + reach], [-reach, foot + reach + thick], [SINK_MM, foot + thick]], at - 0.3, at + 0.3));
    kit.add('accentRed', run.prismU([[-reach * 0.2, foot + reach * 0.2], [-reach, foot + reach], [-reach, foot + reach - drop], [-reach * 0.2, foot + reach * 0.2 - drop]], at - 0.15, at + 0.15));
  },
  bathhouse(kit, run, top, main) {
    const [half, spring] = ARCH_DOOR_MM;
    const [drop, gap] = CURTAIN_MM;
    const middle = run.length / 2;
    const curtains = main ? [[middle - half + 0.2, middle - gap / 2], [middle + gap / 2, middle + half - 0.2]] : [];
    for (const [from, to] of curtains) kit.add('clothTeal', run.box(from, to, spring - drop, spring + 0.5, 0.2, 0.6));
    const [radius, capRadius, capTall, rings] = FLUE_MM;
    const at = run.point(run.length - radius - 1.3, 0, -radius + SINK_MM);
    kit.add('steelStub', cyl(at[0], at[1], 1, top - capTall, radius, radius, 8));
    kit.add('darkStub', cyl(at[0], at[1], top - capTall, top - 0.3, capRadius, capRadius * 0.7, 8));
    for (let level = rings; level < top - capTall - 1; level += rings) kit.add('clothTeal', cyl(at[0], at[1], level, level + 0.8, radius + 0.25, radius + 0.25, 8));
  },
  foodstall(kit, run) {
    const [half] = LANTERN_SIGN_MM;
    const from = 3 + half + 0.8;
    awning(kit, run, from, run.length - from, shopHigh(), ['accentRed']);
    const [high, thick, reach] = COUNTER_MM;
    kit.add('woodStub', run.box(from, run.length - from, high, high + thick, -reach, SINK_MM));
  },
  laundromat(kit, run, top) {
    const [below, arm, pitch] = LINE_MM;
    const level = top - below;
    const reach = AWNING_MM[0];
    for (const at of [1.5, run.length - 1.5]) kit.add('steelStub', run.box(at - arm / 2, at + arm / 2, level - 0.2, level + 0.4, -reach - 0.3, SINK_MM));
    kit.add('darkStub', run.box(1.5, run.length - 1.5, level - 0.1, level + 0.1, -reach, -reach + 0.2));
    let turn = Math.floor(kit.styleRng.next() * GARMENTS.length);
    for (let at = 3; at + pitch * 0.7 <= run.length - 3; at += pitch) {
      const tall = turn % 2 ? 3.4 : 2.6;
      kit.add(GARMENTS[turn % GARMENTS.length], run.box(at, at + pitch * 0.7, level - tall, level - 0.05, -reach - 0.15, -reach + 0.25));
      turn++;
    }
    kit.add('steelStub', run.box(1.5, 4.5, level - 6.5, level - 6, -reach, SINK_MM));
    kit.add('woodStub', run.box(1.8, 4.2, level - 6, level - 4.4, -reach + 0.3, -0.3));
  },
  library(kit, run, top, main) {
    const [, tall, depth] = PORCH_MM;
    const [offset, wide] = COLUMN_MM;
    const middle = run.length / 2;
    for (const side of main ? [-1, 1] : []) kit.add('trim', run.box(middle + side * offset - wide / 2, middle + side * offset + wide / 2, 0, tall, 0.3, depth + SINK_MM));
    const [bannerWide, longest, share, gap] = BANNER_MM;
    const drop = Math.min(longest, top * share);
    const half = PORCH_MM[0];
    for (const at of [middle - half - gap, middle + half + gap]) {
      kit.add('clothTeal', run.box(at - bannerWide / 2, at + bannerWide / 2, top - 1.5 - drop, top - 1.5, -0.45, SINK_MM));
      kit.add('steelStub', run.box(at - bannerWide / 2 - 0.4, at + bannerWide / 2 + 0.4, top - 1.6, top - 1.1, -0.8, SINK_MM));
    }
  },
  arcade(kit, run, top, main) {
    const [wide, tall, out] = MARQUEE_MM;
    const [bulb, pitch] = BULB_MM;
    const middle = run.length / 2;
    for (let at = middle - wide / 2 + 0.8; main && at <= middle + wide / 2 - 0.8; at += pitch) {
      for (const level of [4.4, 4 + tall - 0.4 - bulb]) kit.add('glow', run.box(at - bulb / 2, at + bulb / 2, level, level + bulb, -out - 0.4, -out + SINK_MM));
    }
    const at = Math.min(run.length - 2, middle + wide / 2 + 1.5);
    blade(kit, run, at, 4 + tall + 1, Math.min(top - 1.5, 4 + tall + 1 + 18), 'clothOchre');
  },
  barber(kit, run) {
    awning(kit, run, 2, run.length - 5.5, shopHigh(), ['accentRed', 'trim'], 2.6);
  },
  pharmacy(kit, run, top, main) {
    const [long, half, depth] = CROSS_MM;
    const middle = run.length - long * 0.6 - 3;
    const level = top - TOP_BAND_MM / 2 - BAND_DROP_MM;
    for (const [across, up] of main ? [[long * 0.6, half], [half, long * 0.6]] : []) {
      kit.add('signGreen', run.box(middle - across, middle + across, level - up, level + up, -0.2, depth + SINK_MM));
    }
    const at = 2.2;
    kit.add('signGreen', run.prismU(crossOutline(-2.7, level, 2.1, 0.7), at - BLADE_MM[0] / 2, at + BLADE_MM[0] / 2));
    kit.add('steelStub', run.box(at - 0.2, at + 0.2, level + 2.1, level + 2.5, -3.6, SINK_MM));
  },
  workshop(kit, run, top, main) {
    const [half, tall] = DOOR_MM;
    const middle = run.length / 2;
    const door = Math.min(tall, STORY_MM - 3);
    const [jamb, pitch] = JAMB_MM;
    for (const from of main ? [middle - half - jamb, middle + half] : []) {
      kit.add('hazardStub', run.box(from, from + jamb, 0, door + 0.6, -0.4, SINK_MM));
      for (let level = 0; level + pitch * 2 <= door + 0.6; level += pitch * 2) {
        kit.add('darkStub', run.prismW([[from, level], [from + jamb, level + pitch], [from + jamb, level + pitch * 2], [from, level + pitch]], -0.55, -0.3));
      }
    }
    const [beam, reach, rope] = HOIST_MM;
    const low = Math.min(top - 1.5 - beam, door + DOOR_CLEAR_MM + 7);
    kit.add('steelStub', run.box(middle - 0.5, middle + 0.5, low, low + beam, -reach, SINK_MM));
    kit.add('darkStub', run.box(middle - 0.15, middle + 0.15, low - rope, low, -reach + 0.5, -reach + 0.8));
    kit.add('hazardStub', run.box(middle - 0.6, middle + 0.6, low - rope - 1, low - rope, -reach + 0.2, -reach + 1.1));
  },
  courier(kit, run, top, main) {
    const [half, tall] = DOOR_MM;
    const middle = run.length / 2;
    const door = Math.min(tall, STORY_MM - 3);
    const reach = AWNING_MM[0] + 0.5;
    kit.add('clothTeal', run.box(middle - half - 1, middle + half + 1, door + 0.6, door + 1.4, -reach, SINK_MM));
    for (const at of [middle - half - 0.5, middle + half + 0.5]) {
      kit.add('darkStub', run.prismU([[SINK_MM, door + 5], [-reach + 0.2, door + 1.1], [-reach + 0.2, door + 1.5], [SINK_MM, door + 5.4]], at - 0.15, at + 0.15));
    }
    for (const at of main ? [middle - half + 0.4, middle + half - 1.6] : []) kit.add('darkStub', run.box(at, at + 1.2, 0.8, 2.4, -1.2, SINK_MM));
    const [wide, high, topTall] = PARCEL_MM;
    const from = Math.max(0.5, middle - half - 1.4 - wide);
    kit.add('woodStub', run.box(from, from + wide, 0, high, -3, SINK_MM));
    kit.add('woodStub', run.box(from + 0.4, from + wide - 0.4, high, high + topTall, -2.6, -0.4));
  },
  canteen(kit, run, top, main) {
    const [low, high] = HATCH_MM;
    awning(kit, run, 2, run.length - 2, top - high + 0.8, ['clothOchre']);
    if (!main) return;
    const [, thick, reach] = COUNTER_MM;
    kit.add('trim', run.box(3, run.length - 3, top - low - thick, top - low, -reach, SINK_MM));
    for (const share of [1 / 3, 2 / 3]) {
      const at = run.length * share;
      kit.add('darkStub', run.box(at - 0.1, at + 0.1, top - high - 1.2, top - high + 0.6, -1.9, -1.7));
      kit.add('glow', run.box(at - 0.6, at + 0.6, top - high - 2.2, top - high - 1.2, -2.4, -1.2));
    }
  },
};

// Lanterns, gates, tables and scopes on the caps
const CAP_DRESS = {
  shrine(kit) {
    const [x, y] = kit.cellCenters()[0];
    const [, baseTall] = PAGODA_MM;
    const [offset, post, tall, lintel] = GATE_MM;
    const front = kit.clear + 0.2;
    for (const side of [-1, 1]) kit.add('accentRed', box(x + side * offset - post / 2, front, 0, x + side * offset + post / 2, front + post, tall));
    kit.add('accentRed', box(x - lintel, front - 0.3, tall - 1.2, x + lintel, front + post + 0.3, tall));
    kit.add('accentRed', box(x - offset - post, front + 0.1, tall - 3.4, x + offset + post, front + post - 0.1, tall - 2.6));
    const [spot, stem, high, light] = STONE_LANTERN_MM;
    for (const side of [-1, 1]) {
      const [cx, cy] = [x + side * spot, y - spot];
      kit.add('trim', box(cx - stem / 2, cy - stem / 2, baseTall - SINK_MM, cx + stem / 2, cy + stem / 2, baseTall + high));
      kit.add('glow', box(cx - light / 2, cy - light / 2, baseTall + high, cx + light / 2, cy + light / 2, baseTall + high + light));
      kit.add('darkStub', pyramid(cx, cy, baseTall + high + light, baseTall + high + light + 0.8, light / 2 + 0.3, 0.2));
    }
  },
  playground(kit) {
    const [x] = kit.cellCenters()[0];
    const [half, wide, rise] = SEESAW_MM;
    const from = kit.clear + 1.8;
    kit.add('clothOchre', prismY([[x - half, 1.4 + 0.6], [x + half, 1.4 + 0.6 + rise], [x + half, 1.4 + 1.2 + rise], [x - half, 1.4 + 1.2]], from, from + wide));
    kit.add('darkStub', box(x - 0.6, from + 0.2, 1.4 - SINK_MM, x + 0.6, from + wide - 0.2, 1.4 + 0.6 + rise / 2));
    if (kit.cells.length < 2) return;
    const [sx, sy] = kit.cellCenters()[1];
    for (const side of [-1, 1]) kit.add('steelStub', box(sx + side * 6 - 0.4, sy - 0.4, 1.4 - SINK_MM, sx + side * 6 + 0.4, sy + 0.4, 12));
    kit.add('steelStub', box(sx - 6.4, sy - 0.4, 11.4, sx + 6.4, sy + 0.4, 12.2));
    for (const side of [-1, 1]) {
      const at = sx + side * 2.6;
      kit.add('darkStub', box(at - 0.1, sy - 0.1, 5, at + 0.1, sy + 0.1, 11.5));
      kit.add('accentRed', box(at - 1.2, sy - 0.9, 4.4, at + 1.2, sy + 0.9, 5));
    }
  },
  teahouse(kit) {
    const [post, eave] = TEA_MM;
    const low = kit.clear + TEA_MM[2];
    const highX = kit.W - kit.clear - TEA_MM[2];
    const [size, string] = HANG_LANTERN_MM;
    for (const cornerX of [low, highX - post * 2]) {
      const x = cornerX + post;
      const y = low - size / 2 - 0.3;
      kit.add('darkStub', box(x - 0.1, y - 0.1, eave - string + size / 2, x + 0.1, y + 0.1, eave + 0.8));
      kit.add('glow', box(x - size / 2, y - size / 2, eave - string - size, x + size / 2, y + size / 2, eave - string + size / 2));
    }
    const [x, y] = [kit.W / 2, kit.D / 2];
    kit.add('woodStub', box(x - 2.5, y - 1.8, 1.6 - SINK_MM, x + 2.5, y + 1.8, 3.2));
    for (const side of [-1, 1]) kit.add('clothTeal', box(x + side * 4.1 - 1, y - 1, 1.6 - SINK_MM, x + side * 4.1 + 1, y + 1, 2.2));
  },
  lookout(kit) {
    const [x, y] = kit.cellCenters()[0];
    const [, , rail, railTall] = LOOKOUT_MM;
    const top = kit.H - railTall;
    const [stand, tube, pole, flag] = SCOPE_MM;
    kit.add('darkStub', box(x - 0.3, y - 0.3, top - SINK_MM, x + 0.3, y + 0.3, top + stand));
    kit.add('darkStub', prismX([[y + 1.8, top + stand - 0.7], [y - 3.2, top + stand + 1.6], [y - 3.2, top + stand + 1.6 + tube], [y + 1.8, top + stand - 0.7 + tube]], x - tube / 2, x + tube / 2));
    const open = openSides(kit.variant);
    const edge = (side) => (((open >> side) & 1) === 1 ? kit.inset : kit.clear);
    const [poleX, poleY] = [kit.W - edge(0) - rail / 2, kit.D - edge(1) - rail / 2];
    kit.add('steelStub', box(poleX - 0.3, poleY - 0.3, top - SINK_MM, poleX + 0.3, poleY + 0.3, top + pole));
    kit.add('accentRed', box(poleX - 0.3 - flag, poleY - 0.15, top + pole - 2.6, poleX - 0.3, poleY + 0.15, top + pole - 0.2));
  },
};

// Adds a kind's render-only accents; printed parts and ports never see them
export function dressAmenity(kit) {
  const kind = kit.variant.family;
  if (CAP_DRESS[kind]) return CAP_DRESS[kind](kit);
  const run = kit.facades[0];
  if (!run || !FACE_DRESS[kind]) return;
  FACE_DRESS[kind](kit, run, kit.H, true);
  // The far wall too, so every turn shows one to the default camera
  const far = kit.facades.find((other) => other.side === (run.side + 2) % 4);
  if (far) FACE_DRESS[kind](kit, far, kit.H, false);
}

export const AMENITY_KINDS = ['gym', 'clinic', 'school', 'shrine', 'bathhouse', 'foodstall', 'laundromat', 'library', 'arcade', 'playground', 'teahouse', 'barber', 'pharmacy', 'workshop', 'courier', 'canteen', 'lookout'];
export const AMENITY_RECIPES = Object.fromEntries(AMENITY_KINDS.map((kind) => [kind, CAPS[kind] || building(kind)]));
