import { STORY_MM } from '../config.js';
import { box, prismX, prismY, cyl, pyramid, octagon, groupAt } from './kit.js';
import { openSides } from './catalog.js';
import { makeStyle, applyFacades } from './facade.js';
import { lifeAmenity, band, clearOfPorts } from './amenityforms.js';
import { entranceAmenity } from './amenityentry.js';
import { amenityStyle, toneGroup } from './amenitystyle.js';
import { GROUPS } from './palette.js';
import { markPhase, settleFaces } from './facefit.js';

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

// Small sign flush on solid outward wall, story heads first, render only; skipSide: a face, or faces, it may not use
function wallSign(kit, skipSide = null) {
  const skipped = Array.isArray(skipSide) ? skipSide : [skipSide];
  const [wide, tall, out, into, below] = SIGN_MM;
  const tops = [];
  for (let story = 1; story <= kit.stories; story++) tops.push(story * STORY_MM - below);
  for (let story = 1; story <= kit.stories; story++) {
    for (let top = story * STORY_MM - below - SIGN_STEP_MM; top - tall >= (story - 1) * STORY_MM; top -= SIGN_STEP_MM) tops.push(top);
  }
  for (const run of kit.facades.filter((each) => !skipped.includes(each.side))) {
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
    markPhase(kit, 'body');
    front(kit, kind);
    markPhase(kit, 'facade');
    const run = kit.facades[0];
    if (run) FACE_DETAILS[kind](kit, run, kit.H);
    markPhase(kit, 'detail');
    wallSign(kit);
    markPhase(kit, 'sign');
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

// Render-only accents on the caps
const GATE_MM = [6.6, 1.1, 13, 8.4]; // shrine gate post offset, post size, height, lintel half
const STONE_LANTERN_MM = [7.25, 0.8, 2.6, 1.3]; // shrine lantern offset, post, post height, light
const HANG_LANTERN_MM = [1.4, 2.5]; // teahouse lantern size, string length
const SEESAW_MM = [6, 1.4, 2.8]; // playground seesaw half length, width, tilt rise
const SCOPE_MM = [2.6, 1.2, 10, 4]; // lookout tripod height, tube thickness, flag pole height, flag length

// Lanterns, gates, tables and scopes on the caps
const CAP_DRESS = {
  shrine(kit) {
    const [x, y] = kit.cellCenters()[0];
    const [, baseTall] = PAGODA_MM;
    const [offset, post, tall, lintel] = GATE_MM;
    const front = kit.clear + 0.2;
    for (const side of [-1, 1]) kit.add('spiritRed', box(x + side * offset - post / 2, front, 0, x + side * offset + post / 2, front + post, tall));
    kit.add('spiritRed', box(x - lintel, front - 0.3, tall - 1.2, x + lintel, front + post + 0.3, tall));
    kit.add('spiritRed', box(x - offset - post, front + 0.1, tall - 3.4, x + offset + post, front + post - 0.1, tall - 2.6));
    const [spot, stem, high, light] = STONE_LANTERN_MM;
    // Stone lanterns by seed: a pair, or one on a seeded side
    const sides = kit.style && !kit.style.keep('lanterns') ? [kit.style.swap ? 1 : -1] : [-1, 1];
    for (const side of sides) {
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
    kit.add('leisureLime', prismY([[x - half, 1.4 + 0.6], [x + half, 1.4 + 0.6 + rise], [x + half, 1.4 + 1.2 + rise], [x - half, 1.4 + 1.2]], from, from + wide));
    kit.add('darkStub', box(x - 0.6, from + 0.2, 1.4 - SINK_MM, x + 0.6, from + wide - 0.2, 1.4 + 0.6 + rise / 2));
    if (kit.cells.length < 2) return;
    const [sx, sy] = kit.cellCenters()[1];
    for (const side of [-1, 1]) kit.add('steelStub', box(sx + side * 6 - 0.4, sy - 0.4, 1.4 - SINK_MM, sx + side * 6 + 0.4, sy + 0.4, 12));
    kit.add('steelStub', box(sx - 6.4, sy - 0.4, 11.4, sx + 6.4, sy + 0.4, 12.2));
    for (const side of [-1, 1]) {
      const at = sx + side * 2.6;
      kit.add('darkStub', box(at - 0.1, sy - 0.1, 5, at + 0.1, sy + 0.1, 11.5));
      kit.add('leisurePink', box(at - 1.2, sy - 0.9, 4.4, at + 1.2, sy + 0.9, 5));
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
      kit.add('foodRed', box(x - size / 2, y - size / 2, eave - string - size, x + size / 2, y + size / 2, eave - string + size / 2));
    }
    const [x, y] = [kit.W / 2, kit.D / 2];
    kit.add('woodStub', box(x - 2.5, y - 1.8, 1.6 - SINK_MM, x + 2.5, y + 1.8, 3.2));
    for (const side of [-1, 1]) kit.add('foodOchre', box(x + side * 4.1 - 1, y - 1, 1.6 - SINK_MM, x + side * 4.1 + 1, y + 1, 2.2));
  },
  lookout(kit) {
    const [x, y] = kit.cellCenters()[0];
    const [, , rail, railTall] = LOOKOUT_MM;
    const top = kit.H - railTall;
    const [stand, tube, pole, flag] = SCOPE_MM;
    // Telescope by seed
    if (!kit.style || kit.style.keep('scope')) kit.add('darkStub', box(x - 0.3, y - 0.3, top - SINK_MM, x + 0.3, y + 0.3, top + stand));
    if (!kit.style || kit.style.keep('scope')) kit.add('darkStub', prismX([[y + 1.8, top + stand - 0.7], [y - 3.2, top + stand + 1.6], [y - 3.2, top + stand + 1.6 + tube], [y + 1.8, top + stand - 0.7 + tube]], x - tube / 2, x + tube / 2));
    const open = openSides(kit.variant);
    const edge = (side) => (((open >> side) & 1) === 1 ? kit.inset : kit.clear);
    const [poleX, poleY] = [kit.W - edge(0) - rail / 2, kit.D - edge(1) - rail / 2];
    kit.add('steelStub', box(poleX - 0.3, poleY - 0.3, top - SINK_MM, poleX + 0.3, poleY + 0.3, top + pole));
    kit.add('leisurePink', box(poleX - 0.3 - flag, poleY - 0.15, top + pole - 2.6, poleX - 0.3, poleY + 0.15, top + pole - 0.2));
  },
};

// Face dress colours per building kind: band, stripes (unused since Run F3), sign
const KIND_DRESS = {
  clinic: ['careTeal', ['careTeal', 'careWhite'], 'careTeal'], pharmacy: ['careTeal', ['careWhite', 'careTeal'], 'careTeal'], bathhouse: ['careTeal', ['careTeal', 'careWhite'], 'careWhite'],
  foodstall: ['foodRed', ['foodRed', 'foodOchre'], 'foodOchre'], canteen: ['foodRed', ['foodRed', 'foodOchre'], 'foodOchre'],
  school: ['learnBlue', ['learnBlue', 'learnPale'], 'learnPale'], library: ['learnBlue', ['learnPale', 'learnBlue'], 'learnBlue'],
  arcade: ['leisurePink', ['leisurePink', 'leisureCyan'], 'leisureCyan'], gym: ['leisureLime', ['leisureLime', 'leisurePink'], 'leisurePink'],
  laundromat: ['serviceYellow', ['serviceYellow', 'careWhite'], 'serviceGrey'], courier: ['serviceYellow', ['serviceYellow', 'serviceGrey'], 'serviceGrey'],
  workshop: ['serviceYellow', ['serviceGrey', 'serviceYellow'], 'serviceYellow'], barber: ['serviceGrey', ['foodRed', 'careWhite'], 'serviceYellow'],
};
const DECOR_FACES_MIN = 2; // every building amenity shows decoration on this many faces
const DRESS_BAND_DROP_MM = 3.2; // face dress band under the top
const DRESS_STORY_CLEAR_MM = 4; // face dress sign keeps above this far under the first story line
const DRESS_SIGN_MM = [7, 3, 0.6]; // face dress sign width, height, out from the face

// Extra faces to dress: walls past the facades, longest first, each pick's opposite next
function dressFaces(kit) {
  const sides = new Set(kit.facades.map((run) => run.side));
  const need = DECOR_FACES_MIN - sides.size;
  if (need <= 0) return [];
  const spare = kit.walls.filter((run) => !sides.has(run.side)).sort((a, b) => b.length - a.length);
  const picked = [];
  let anchor = kit.facades[0] || null;
  while (picked.length < need) {
    const free = spare.filter((run) => !picked.some((other) => other.side === run.side));
    if (free.length === 0) break;
    const run = (anchor && free.find((each) => each.side === (anchor.side + 2) % 4)) || free[0];
    picked.push(run);
    anchor = run;
  }
  // A face built against shows nothing
  return picked.filter((run) => !((kit.trim >> run.side) & 1));
}

// Render-only dress on faces without a facade: band and sign, clear of ports; no awning over a bare wall
function faceDress(kit, kind) {
  const [bandGroup, , signGroup] = KIND_DRESS[kind];
  const under = DRESS_STORY_CLEAR_MM;
  const [wide, tall, out] = DRESS_SIGN_MM;
  const high = Math.min(STORY_MM, kit.H) - under;
  for (const run of dressFaces(kit)) {
    const low = kit.H - DRESS_BAND_DROP_MM;
    if (clearOfPorts(kit, run, 0, run.length, low, low + 3.2)) band(kit, low, bandGroup, [run]);
    const middle = run.length / 2;
    const signTop = low - 1.5;
    if (signTop - tall > high + 1 && clearOfPorts(kit, run, middle - wide / 2, middle + wide / 2, signTop - tall, signTop)) kit.add(signGroup, run.box(middle - wide / 2, middle + wide / 2, signTop - tall, signTop, -out, SINK_MM));
  }
}

// Adds a kind's render-only life layer
export function dressAmenity(kit) {
  const kind = kit.variant.family;
  const style = amenityStyle(kit.variant);
  // Seeded tones of the category colours
  const add = kit.add;
  kit.style = style;
  kit.add = (group, solid) => add(toneGroup(group, style.tone(group)), solid);
  markPhase(kit, 'forms');
  try {
    if (CAP_DRESS[kind]) CAP_DRESS[kind](kit);
    else {
      lifeAmenity(kit);
      if (KIND_DRESS[kind]) faceDress(kit, kind);
    }
    markPhase(kit, 'life');
    entranceAmenity(kit);
    markPhase(kit, 'entrance');
    // A sign the entrance covered moves to another face; windows and portholes may stay dropped
    if (kit.entrance && kit.entrance.signs > 0) wallSign(kit, kit.entrance.side);
    markPhase(kit, 'moved');
    // Building faces: no two details overlap and none hang past the flat wall; a sign with no room moves face
    if (!CAP_DRESS[kind]) {
      const skipped = kit.entrance ? [kit.entrance.side] : [];
      let settled = settleFaces(kit);
      while (settled.signSides.length > 0 && skipped.length < 4) {
        skipped.push(...settled.signSides.filter((side) => !skipped.includes(side)));
        const before = kit.ops.length;
        wallSign(kit, skipped);
        if (kit.ops.length === before) break;
        markPhase(kit, 'moved');
        settled = settleFaces(kit);
      }
    }
  } finally {
    kit.add = add;
  }
}

const FLOOR_PROP_MM = 1; // a drawn prop starting this low stands on the floor

// Bounds of a box or cylinder op, null for other shapes
function propBounds(shape) {
  if (shape.kind === 'box') return { min: shape.min, max: shape.max };
  if (shape.kind !== 'cyl') return null;
  const radius = Math.max(shape.radiusLow, shape.radiusHigh);
  return { min: [shape.center[0] - radius, shape.center[1] - radius, shape.from], max: [shape.center[0] + radius, shape.center[1] + radius, shape.to] };
}

// Drawn floor props outside a side with nothing to stand on are left out; printed parts stay
export function dropFloatingProps(kit) {
  if (!kit.floating) return;
  const kept = kit.ops.filter((op) => {
    const look = GROUPS[op.group] || GROUPS[String(op.group).replace(/\d+$/, '')];
    const bounds = op.cut || (look && look[2]) ? null : propBounds(op.shape);
    if (!bounds || bounds.min[2] > FLOOR_PROP_MM) return true;
    const middle = [(bounds.min[0] + bounds.max[0]) / 2, (bounds.min[1] + bounds.max[1]) / 2];
    const side = middle[0] > kit.W ? 0 : middle[1] > kit.D ? 1 : middle[0] < 0 ? 2 : middle[1] < 0 ? 3 : -1;
    return side < 0 || !((kit.floating >> side) & 1);
  });
  kit.ops.splice(0, kit.ops.length, ...kept);
}

export const AMENITY_KINDS = ['gym', 'clinic', 'school', 'shrine', 'bathhouse', 'foodstall', 'laundromat', 'library', 'arcade', 'playground', 'teahouse', 'barber', 'pharmacy', 'workshop', 'courier', 'canteen', 'lookout'];
export const CAP_KINDS = Object.keys(CAP_DRESS); // open caps: no wall faces to settle
export const AMENITY_RECIPES = Object.fromEntries(AMENITY_KINDS.map((kind) => [kind, CAPS[kind] || building(kind)]));
