import { box, prismX, prismY, prismZ, cyl, octagon } from './kit.js';
import { makeRng, mixSeed, hashString } from './rng.js';
import { CELL_MM, PIPE_RADIUS_MM, STREAM_CHANNEL_MM, STREAM_SINK_MM, HUMAN_MM, HUMAN_SHARES } from '../config.js';

const SINK_MM = 0.25; // parts sunk into what holds them
const CUT_OVER_MM = 1; // cuts run this far past the face they open
const ROUND_SIDES = 10; // facets on stacks and drums
const FRAME_ROWS_MAX = 3; // most rotor rows on a frame turbine
const FRAME_ROOM_MM = [6, 2]; // frame turbine room kept above the rows, cap over the top row
const FRAME_BAR_MM = 0.7; // hub bar half height
const FRAME_HUB_MM = [0.8, 1]; // rotor hub out from the post, gap past the rotor
const DUCT_COUNT = [2, 3]; // ducts in a row, by seed
const DUCT_GAP_MM = 1; // space between ducts
const DUCT_FAN_GAP_MM = 0.3; // fan blade tip clear of the duct wall
const SOLAR_BASE_MM = 2.5; // base slab under solar forms
const POLE_TOP_MM = [10, 15, 1]; // tracker panel height range, room left under the top
const POLE_SIDES = [8, 4, 45]; // tracker pole facets, cone facets, cone turn in degrees
const PANEL_TILT = [0.25, 0.5]; // tracker panel rise per mm across, by seed
const SOLAR_EDGE_MM = 1; // wall panels stop this far inside the top and ends
const AWNING_END_MM = 4; // no extra awning post this close to the end post
const AWNING_SKIN_IN_MM = 0.6; // awning panel skin inset from the roof edge
const CURB_MM = 4; // low bases under roof parts
const GEN_STACK_MM = [9, 3.4, 2.8, 2]; // generator stack zone height, radius low, high, soot cap
const GEN_BAND_MM = 2.2; // generator hazard band
const GEN_LOUVRE_MM = [1, 1.1, 3, 0.2]; // louvre slot height, depth, pitch, end margin share
const GEN_VENT_MM = [2, 2.5, 4]; // roof vent half width, half depth, height
const BASIN_MM = [6, 1.6, 2.5, 4.6]; // spring basin height, wall, floor, water top
const ROCK_MM = [1.6, 2.8]; // spring rock radius range
const CATCHER_MM = [5, 11, 9.4, 2.5, 0.8, 7.8]; // rain catcher drum radius, drum top, dish radius, rim height, bowl floor, bowl radius
const CATCHER_FLARE = 1.1; // dish flare rise per mm out, steeper than 45 degrees
const CATCHER_BASE_MM = 2; // rain catcher base plate
const WELL_MM = [8, 1.6, 6.5, 2.2, 1.4, 16, 2]; // well curb half, wall, height, water drop, post half, beam height, beam depth
const WELL_MOTOR_MM = [3.2, 2.6, 4]; // well pump motor half x, half y, height
const WHEEL_MM = [9, 2.2, 4, 1.6, 2.4, 2]; // wheel apothem, rim lift, pier width, axle apothem, notch width, notch depth
const WHEEL_SIDES_MM = 8; // wheel thickness across the flow
const WHEEL_GROW_MM = 6; // wheel apothem added per story past one
const WHEEL_UP_MM = 6; // raised wheel apothem, clear under the flume
const FLUME_MM = [5, 1.2, 3]; // raised wheel flume half width, wall, depth
const WHEEL_LOOK_MM = [11.2, 4.6, 0.55, 1.1]; // drawn wheel radius, ring offset across, ring thickness, ring depth
const WHEEL_DIP = 0.175; // share of the wheel's height under the water
const WHEEL_PADDLES = 14; // flat paddles round the rim
const WHEEL_PADDLE_MM = [0.35, 2.4, 0.5]; // paddle thickness, reach in from the rim, reach past it
const WHEEL_SPOKES = 8; // spokes in each ring
const WHEEL_SPOKE_MM = 0.45; // spoke width
const WHEEL_HUB_MM = [1.5, 0.6]; // hub radius, axle radius
const WHEEL_ROUND = 48; // ring pieces round the wheel
const WHEEL_FRAME_MM = [0.45, 1.2, 0.9, 1.4]; // support post half size, post offset along the flow, cross beam depth, post top past the axle
const WHEEL_EDGE_MM = [7, 1.4]; // channel half width and edging stone width, as the stream
const WHEEL_BOX_MM = [3, 3.5, 1.2, 0.3]; // housing half width, depth, least half width, cap overhang
const WHEEL_BOX_ABOVE_MM = 2.5; // housing rises at least this far past its port
const WHEEL_CHURN_MM = [0.25, 0.9, 0.04]; // churn blob radius range, lift over the water
const WHEEL_CHURN_BLOBS = 9; // churn blobs where the paddles dip in
const WHEEL_PRINT = { concrete: 'printConcrete', steel: 'printSteel', wheel: 'printWheel' }; // printed body groups, never drawn
const STUB_ZONE_MM = 5.5; // stub reach between the body and the cell line
const STUB_MM = [1.5 * PIPE_RADIUS_MM, 0.8]; // round pipe radius, 1.5 water lines; hole radius
const STUB_SIDES = 24; // facets round the pipe, so it reads round
const STUB_FLANGE_MM = [0.45, 0.35]; // flange collar past the pipe, its thickness
const STUB_HOLE_MM = [1.4, 0.15]; // hole depth into the open end, dark back thickness
const STUB_CORE = [0.66, 1.05]; // printed core half size share of the pipe radius, keel depth share
const STUB_COUNT = [2, 5]; // stubs on the outlet face, by seed
const STUB_FLOWING = [1, 2]; // stubs that pour, by seed
const STUB_BAND_MM = [2.5, 3]; // stubs keep this far off the floor and the top
const STUB_GAP_MM = 1.2; // clear space between two stubs
const STUB_PAST_MM = [0, 7]; // render only stub length past the body face, by seed
const STUB_POUR_PAST_MM = [1.5, 4]; // a flowing stub ends this far past the cell edge
const STUB_SHOWN = { steel: 'steelStub', rust: 'rustStub' }; // render only group for a stub's outer length
const POUR_KINDS = ['runoff', 'disposal']; // an arch pipe pours clear or murky
const BASIN_INSET_MM = [2, 1.6, 0.6]; // runoff roof basin inset, depth, water below the top
const DISPOSAL_TANK_MM = [5, 4]; // disposal roof tank radius and height
const ARCH_MM = [7.5, 6, 1.15]; // arch half width, springing height, crown rise per mm of half width
const ARCHWAY_BAND_MM = 6; // flat band over the arch, deep enough for a socket
const ARCHWAY_PIER_MM = 4.5; // pier width along the span, on the plinth and in water
const ARCHWAY_END_MM = 1.6; // solid left at each end of an arch in the air
const ARCHWAY_HAUNCH_MM = 2.4; // 45 degree haunch under a round arch in the air, clear of the dovetail slot
const ARCHWAY_REVEAL_MM = 0.8; // arch face set back under the band; piers stand proud by this
const ARCHWAY_RISE_MM = 12.5; // segmental rise over 2 and 3 cells, half a cell
const ARCHWAY_FACETS = 32; // straight pieces along the curve
const ARCHWAY_PIPES = [1, 3]; // runoff and disposal pipes over the stream, by seed
const ARCHWAY_PIPE_ROOM_MM = [0.4, 0.5]; // pipe keeps off the curve and the top
const ARCHWAY_POUR_EDGE_MM = 1; // a pour lands this far inside the channel edge
const ARCHWAY_STAIN_MM = [1.2, 2, 0.2]; // stain streak width range under a pipe, thickness
const ARCHWAY_TUFT_MM = [0.7, 1.3]; // growth tuft radius range at the waterline
const ARCHWAY_TUFTS = [2, 4]; // growth tufts per arch over the stream, by seed
const ARCHWAY_REVEAL_DEEP_MM = 1.4; // door reveal depth off the pier
const ARCHWAY_DOOR_ROOM_MM = 0.6; // plain pier kept over the reveal head
const ARCHWAY_JAMB_MM = 0.8; // reveal jamb and head width
const ARCHWAY_LEAF_MM = [0.25, 0.45, 0.08]; // leaf stand-off, plank width, seam depth
const ARCHWAY_STRAP_MM = [0.35, 0.12, 0.72]; // hinge strap height, thickness, reach across the leaf
const ARCHWAY_DOOR_TRIES = 6; // seeded spots tried before a door is skipped
const ARCHWAY_PORT_KEEP_MM = 1.5; // door and clutter keep this far from any port
const ARCHWAY_DOOR_CLEAR = 1; // clear ground in front of a door, in door widths
const ARCHWAY_CLUTTER_KEEP_MM = 0.3; // gap between clutter pieces, off the path and the arch ends
const ARCHWAY_CLUTTER_TRIES = 12; // seeded spots tried per piece
const ARCHWAY_TOTALS = { 1: [1, 3], 2: [2, 6], 3: [3, 8] }; // pieces per arch by cells spanned
const ARCHWAY_DOOR_SMALLS = [1, 3]; // small pieces beside a door
const ARCHWAY_SIDE_PLANS = [['wall', 3], ['out', 2.5], ['smalls', 2.5], ['bare', 2]]; // a plain side: big piece on the wall, big piece out, small pieces only, or bare
const ARCHWAY_SIDE_SMALLS = [[0, 2], [1, 3]]; // small pieces with a big one, and alone
const ARCHWAY_DOOR_KINDS = [['barrel', 2], ['crates', 3], ['slimPlanter', 2], ['sack', 2]]; // small or medium pieces beside a door
const ARCHWAY_SMALL_KINDS = [['barrel', 2], ['crates', 3], ['slimPlanter', 2], ['sack', 2], ['bin', 1.5], ['planter', 1.5]]; // small pieces on a plain side
const ARCHWAY_BIG_KINDS = [['booth', 1], ['table', 1], ['bench', 1]]; // one big piece at most per side
const ARCHWAY_NARROW_SMALLS = [['barrel', 1], ['crates', 1], ['slimPlanter', 1], ['sack', 1]]; // 1-cell arch small pieces
const ARCHWAY_CRATE_STACK = [1, 3]; // crates in a stack
const ARCHWAY_HEAD_ROOM_MM = 0.6; // clutter keeps under the arch curve
const MOSS_REACH_MM = 5.5; // moss climbs at most this high
const MOSS_CLUSTER_MM = 1.2; // one moss cluster per this run of face, before bare spots
const MOSS_BARE = 0.3; // share of clusters left out, so some spots stay bare
const MOSS_BLOBS = [5, 11]; // blobs per cluster
const MOSS_BLOB_MM = [0.3, 0.95, 1.6]; // blob radius range, cluster spread
const MOSS_SPECKS = [20, 34]; // single spray specks per face
const MOSS_SPECK_MM = [0.1, 0.25]; // speck radius range
const MOSS_THICK_MM = [0.12, 0.2]; // blob thickness off the face, over the damp
const MOSS_CORNER = 0.6; // share of clusters pulled toward the base corners
const MOSS_TONES = [['mossDeep', 0.3], ['mossYellow', 0.2], ['mossOlive', 0.25], ['mossGrey', 0.15], ['mossBrown', 0.1]]; // moss colours and weights
const MOSS_SIDES = 7; // blob outline corners
const DAMP_MM = [0.3 * CELL_MM, 0.6, 0.3]; // damp stain height, then its darker bands as shares
const DAMP_THICK_MM = 0.03; // each damp band sits this far over the one under it
const DAMP_WAVE_MM = [0.18, 1.6]; // damp top wave share, wave length
const DAMP_STEPS = 10; // points along a damp band's top
const SUPPORT_FORMS = ['columns', 'struts']; // support frame forms by seed
const BAY_USES = ['garden', 'stall', 'empty']; // what the open bay holds, by seed
const SUPPORT_POST_MM = 4.5; // column frame pillar width
const STRUT_POST_MM = 3; // strut frame corner post width
const SUPPORT_FLOOR_MM = 1.4; // floor plate under the frame and its bay
const STRUT_MM = 2.4; // strut thickness
const SUPPORT_SLAB_MM = 6; // top slab, deep enough for a socket
const BAY_BED_MM = 4.5; // garden bed half width
const BAY_SOIL_MM = 3.5; // garden bed soil height
const BAY_BUSH_MM = 4; // garden bush height
const BAY_COUNTER_MM = [5, 3, 7]; // stall counter half length, depth, height
const BAY_TARP_MM = 1.4; // stall tarp under the slab
export const TURBINE_FORMS = ['vertical', 'three', 'drum', 'frame', 'ducted']; // turbine forms by seed
export const SOLAR_FORMS = ['rack', 'tracker', 'wall', 'awning']; // solar forms by seed
const MAST_MM = [2, 1.5]; // turbine mast radius low and high
const NACELLE_MM = [5, 2, 2.4]; // nacelle half length, half width, height
const BLADE_MM = [0.6, 1.2]; // blade half thickness, half width
const BLADE_REACH_MM = [7, 10]; // three blade rotor radius range
const DRUM_MM = [5.5, 0.9, 6]; // drum rotor radius, vane half width, vanes
const FRAME_MM = [1.4, 4, 3.2]; // frame post half, rotor spacing, small rotor radius
const DUCT_MM = [4.2, 1.4, 6]; // duct half size, wall, length
const PANEL_MM = [1.3, 1.8, 0.6]; // panel skin, wedge foot, wedge thin end
const POLE_MM = [1.6, 7.5, 6]; // tracker pole radius, panel half size, cone rise
const WALL_PANEL_MM = [2.4, 17]; // facade panel slab half thickness, height
const AWNING_MM = [1.3, 13, 2.4]; // awning post half, eave height, roof thickness
const AWNING_STEP_MM = 16; // awning post spacing along a long side

const centre = (kit) => [kit.W / 2, kit.D / 2];

// Turbine or solar form, as the recipe rolls it
export function formOf(variant) {
  const forms = variant.family === 'turbine' ? TURBINE_FORMS : SOLAR_FORMS;
  return makeRng(mixSeed(variant.seed >>> 0, hashString(variant.family))).pick(forms);
}

// Generator room: a block with louvres, a hazard band and a stack on top
function generator(kit) {
  const [zone, radiusLow, radiusHigh, cap] = GEN_STACK_MM;
  const roomTop = kit.H - zone;
  kit.slab('concrete', kit.clear, 0, roomTop - GEN_BAND_MM);
  kit.slab('hazard', kit.clear, roomTop - GEN_BAND_MM, roomTop);
  const [slot, depth, pitch, margin] = GEN_LOUVRE_MM;
  const low = kit.clear;
  for (let at = CURB_MM; at + slot < roomTop - GEN_BAND_MM - CUT_OVER_MM; at += pitch) {
    kit.cut(box(low - CUT_OVER_MM, kit.D * margin, at, low + depth, kit.D * (1 - margin), at + slot));
    kit.cut(box(kit.W - low - depth, kit.D * margin, at, kit.W - low + CUT_OVER_MM, kit.D * (1 - margin), at + slot));
  }
  const [centerX, centerY] = kit.cellCenters()[0];
  kit.add('steel', cyl(centerX, centerY, roomTop - SINK_MM, kit.H - cap, radiusLow, radiusHigh, ROUND_SIDES));
  kit.add('soot', cyl(centerX, centerY, kit.H - cap, kit.H, radiusHigh, radiusHigh, ROUND_SIDES));
  kit.anchors.smoke.push([centerX, centerY, kit.H]);
  const [halfX, halfY, tall] = GEN_VENT_MM;
  const [lastX, lastY] = kit.cellCenters()[kit.cells.length - 1];
  const ventX = kit.cells.length > 1 ? lastX : centerX + radiusLow + halfX + 1.5;
  if (ventX + halfX <= kit.W - kit.clear) kit.add('steel', box(ventX - halfX, lastY - halfY, roomTop - SINK_MM, ventX + halfX, lastY + halfY, roomTop + tall));
}

// Spring: a low stone basin of water with a few rocks on its rim
function spring(kit) {
  const [height, wall, floor, water] = BASIN_MM;
  kit.slab('concrete', kit.clear, 0, height);
  kit.carve(kit.clear + wall, floor, height + 1);
  kit.slab('water', kit.clear + wall, floor - SINK_MM, water);
  for (const [centerX, centerY] of kit.cellCenters()) {
    const radius = kit.rng.range(ROCK_MM[0], ROCK_MM[1]);
    const corner = kit.rng.pick([[-1, -1], [1, -1], [1, 1], [-1, 1]]);
    const reach = 12.5 - kit.clear - radius;
    kit.add('dark', cyl(centerX + corner[0] * reach, centerY + corner[1] * reach, height - SINK_MM, height + radius, radius, radius * 0.5, 7));
  }
}

// Rain catcher: a drum under a flared dish that holds the rain
function raincatcher(kit) {
  const [drum, drumTop, dish, rim, lip, bowl] = CATCHER_MM;
  // A shared base plate keeps two catchers one piece
  kit.slab('concrete', kit.clear, 0, CATCHER_BASE_MM);
  for (const [centerX, centerY] of kit.cellCenters()) {
    kit.add('steel', cyl(centerX, centerY, CATCHER_BASE_MM - SINK_MM, drumTop, drum, drum, 12));
    const flareTop = drumTop + (dish - drum) * CATCHER_FLARE;
    kit.add('steel', cyl(centerX, centerY, drumTop - SINK_MM, flareTop, drum, dish, 12));
    kit.add('concrete', cyl(centerX, centerY, flareTop - SINK_MM, flareTop + rim, dish, dish, 12));
    kit.cut(cyl(centerX, centerY, flareTop + lip, flareTop + rim + 1, bowl, bowl, 12), 'concrete');
    kit.add('water', cyl(centerX, centerY, flareTop + lip - SINK_MM, flareTop + rim - 0.7, bowl + SINK_MM, bowl + SINK_MM, 12));
  }
}

// Well: a square curb round a shaft, two posts, a beam and a pump motor
function well(kit) {
  const [centerX, centerY] = centre(kit);
  const [half, wall, height, drop, post, beam, beamDepth] = WELL_MM;
  kit.add('concrete', box(centerX - half, centerY - half, 0, centerX + half, centerY + half, height));
  kit.cut(box(centerX - half + wall, centerY - half + wall, height - drop - 3, centerX + half - wall, centerY + half - wall, height + 1));
  kit.add('water', box(centerX - half + wall - SINK_MM, centerY - half + wall - SINK_MM, height - drop - 3.2, centerX + half - wall + SINK_MM, centerY + half - wall + SINK_MM, height - drop));
  for (const sign of [-1, 1]) kit.add('wood', box(centerX + sign * (half - post) - post, centerY - post, height - SINK_MM, centerX + sign * (half - post) + post, centerY + post, beam + beamDepth));
  kit.add('wood', box(centerX - half, centerY - post, beam, centerX + half, centerY + post, beam + beamDepth));
  const [motorX, motorY, motorTall] = WELL_MOTOR_MM;
  kit.add('steel', box(centerX - motorX, centerY + half - wall - motorY * 2 + SINK_MM, height - SINK_MM, centerX + motorX, centerY + half - SINK_MM, height + motorTall));
}

// Wheel disc in the flow plane, with notched paddles and an axle into its piers
function wheelOn(kit, base, apothem, pierTop) {
  const [, , pierWidth, axle, notchWide, notchDeep] = WHEEL_MM;
  const centerX = kit.W / 2;
  const axleZ = base + apothem + WHEEL_MM[1];
  const sideA = kit.clear + pierWidth;
  const sideB = kit.D - kit.clear - pierWidth;
  const middle = kit.D / 2;
  for (const [from, to] of [[kit.clear, sideA], [sideB, kit.D - kit.clear]]) kit.add('concrete', box(kit.clear, from, base, kit.W - kit.clear, to, pierTop));
  kit.add('steel', prismY(octagon(centerX, axleZ, axle), sideA - SINK_MM, sideB + SINK_MM));
  const half = WHEEL_SIDES_MM / 2;
  kit.add('wheel', prismY(octagon(centerX, axleZ, apothem), middle - half, middle + half));
  for (const [stepX, stepZ] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const tipX = centerX + stepX * apothem;
    const tipZ = axleZ + stepZ * apothem;
    // Each notch starts past the rim so no faces meet flush
    const notch = stepX === 0
      ? box(centerX - notchWide / 2, middle - half - 1, stepZ > 0 ? tipZ - notchDeep : tipZ - 1, centerX + notchWide / 2, middle + half + 1, stepZ > 0 ? tipZ + 1 : tipZ + notchDeep)
      : box(stepX > 0 ? tipX - notchDeep : tipX - 1, middle - half - 1, axleZ - notchWide / 2, stepX > 0 ? tipX + 1 : tipX + notchDeep, middle + half + 1, axleZ + notchWide / 2);
    kit.cut(notch, 'wheel');
  }
  kit.anchors.spinY = [...(kit.anchors.spinY || []), [centerX, axleZ]];
  return axleZ;
}

// Base water wheel: stands in the stream, flow along its length
function wheel(kit) {
  const apothem = Math.min(WHEEL_MM[0] + (kit.stories - 1) * WHEEL_GROW_MM, kit.W / 2 - kit.clear - 0.5);
  const first = kit.ops.length;
  wheelOn(kit, 0, apothem, apothem + WHEEL_MM[1] + WHEEL_MM[3] + 2);
  if (!kit.forms) return;
  // Meshes print the same body but draw a timber wheel; ports keep reading the plain body
  for (const op of kit.ops.slice(first)) if (WHEEL_PRINT[op.group]) op.group = WHEEL_PRINT[op.group];
  kit.anchors.spinY = [];
  timberWheel(kit);
}

// Ring piece of an annulus in the xz plane, swept across y
const ringPiece = (centerX, centerZ, inner, outer, from, to) => [[centerX + inner * Math.cos(from), centerZ + inner * Math.sin(from)], [centerX + outer * Math.cos(from), centerZ + outer * Math.sin(from)], [centerX + outer * Math.cos(to), centerZ + outer * Math.sin(to)], [centerX + inner * Math.cos(to), centerZ + inner * Math.sin(to)]];

// Flat board from one radius to another at an angle, in the xz plane
function radialBoard(centerX, centerZ, angle, inner, outer, half) {
  const [along, side] = [[Math.cos(angle), Math.sin(angle)], [-Math.sin(angle), Math.cos(angle)]];
  const at = (reach, offset) => [centerX + along[0] * reach + side[0] * offset, centerZ + along[1] * reach + side[1] * offset];
  return [at(inner, -half), at(outer, -half), at(outer, half), at(inner, half)];
}

// Drawn water wheel: two rings, spokes to a hub, flat paddles, dipping into the stream; turns with the flow under it
function timberWheel(kit) {
  const [radius, ringOff, ringThick, ringDeep] = WHEEL_LOOK_MM;
  const centerX = kit.W / 2;
  const middle = kit.D / 2;
  const water = -STREAM_SINK_MM;
  const axleZ = water + radius * (1 - 2 * WHEEL_DIP);
  // wf -1: the stream runs toward local -x here, so the bottom paddles move that way
  const flow = kit.variant.wf === -1 ? -1 : 1;
  const turning = flow > 0 ? 'wheelTimber' : 'wheelTimberBack';
  const round = (reach) => Array.from({ length: WHEEL_ROUND / 2 }, (unused, step) => {
    const angle = (step / (WHEEL_ROUND / 2)) * Math.PI * 2;
    return [centerX + reach * Math.cos(angle), axleZ + reach * Math.sin(angle)];
  });
  for (const side of [-1, 1]) {
    const ringY = middle + side * ringOff;
    for (let step = 0; step < WHEEL_ROUND; step++) {
      const from = (step / WHEEL_ROUND) * Math.PI * 2;
      kit.add(turning, prismY(ringPiece(centerX, axleZ, radius - ringDeep, radius, from - 0.002, from + (Math.PI * 2) / WHEEL_ROUND + 0.002), ringY - ringThick / 2, ringY + ringThick / 2));
    }
    for (let spoke = 0; spoke < WHEEL_SPOKES; spoke++) {
      const angle = ((spoke + (side > 0 ? 0.5 : 0)) / WHEEL_SPOKES) * Math.PI * 2;
      kit.add(turning, prismY(radialBoard(centerX, axleZ, angle, WHEEL_HUB_MM[0] - SINK_MM, radius - ringDeep + SINK_MM, WHEEL_SPOKE_MM / 2), ringY - WHEEL_SPOKE_MM / 2, ringY + WHEEL_SPOKE_MM / 2));
    }
  }
  // Paddles between the rings, evenly spaced
  const [paddleHalf, paddleIn, paddleOut] = WHEEL_PADDLE_MM;
  for (let paddle = 0; paddle < WHEEL_PADDLES; paddle++) {
    const angle = (paddle / WHEEL_PADDLES) * Math.PI * 2;
    kit.add(turning, prismY(radialBoard(centerX, axleZ, angle, radius - paddleIn, radius + paddleOut, paddleHalf / 2), middle - ringOff - ringThick / 2, middle + ringOff + ringThick / 2));
  }
  // Hub and axle, out to the supports on the edging stones
  const [channel, edge] = WHEEL_EDGE_MM;
  const [postHalf, postOff, beamDeep, postPast] = WHEEL_FRAME_MM;
  const axle = WHEEL_HUB_MM[1];
  const posts = [middle - channel - edge / 2, middle + channel + edge / 2];
  kit.add(turning, prismY(round(WHEEL_HUB_MM[0]), middle - ringOff, middle + ringOff));
  kit.add(turning, prismY(round(axle), posts[0] - postHalf, posts[1] + postHalf));
  // Two posts and a cross beam on each edging stone, outside the channel; the axle rests on the beam
  for (const postY of posts) {
    const across = [postY - postHalf, postY + postHalf];
    for (const side of [-1, 1]) kit.add('timberStub', box(centerX + side * postOff - postHalf, across[0], 0, centerX + side * postOff + postHalf, across[1], axleZ + axle + postPast));
    const reach = postOff + postHalf + SINK_MM;
    kit.add('timberStub', box(centerX - reach, across[0] - SINK_MM, axleZ - axle - beamDeep, centerX + reach, across[1] + SINK_MM, axleZ - axle));
    kit.add('timberStub', box(centerX - reach, across[0] - SINK_MM, axleZ + axle + postPast - beamDeep / 2, centerX + reach, across[1] + SINK_MM, axleZ + axle + postPast + beamDeep / 2));
  }
  housingBox(kit, middle - channel, middle + channel, centerX - postOff - postHalf, centerX + postOff + postHalf);
  // White churn where the paddles come down into the water, upstream of the axle
  const depth = axleZ - water;
  const entry = centerX - flow * Math.sqrt(Math.max(0, radius * radius - depth * depth));
  for (let blob = 0; blob < WHEEL_CHURN_BLOBS; blob++) {
    const size = kit.rng.range(WHEEL_CHURN_MM[0], WHEEL_CHURN_MM[1]);
    const at = [entry + flow * kit.rng.range(-0.6, 1.6), middle + kit.rng.range(-ringOff, ringOff)];
    kit.add('churn', cyl(at[0], at[1], water, water + WHEEL_CHURN_MM[2] + kit.rng.range(0, 0.03), size, size, 9));
  }
  kit.anchors.spinY = [[centerX, axleZ]];
}

// Small concrete housing beside the channel, on the wheel's power port; the port itself never moves
function housingBox(kit, channelLow, channelHigh, postsFrom, postsTo) {
  const port = kit.ports.find((spot) => spot.type === 'power') || { position: [kit.W / 2 + 6, kit.clear, 6], normal: [0, -1, 0] };
  const [wide, deep, least, cap] = WHEEL_BOX_MM;
  const [x, y, z] = port.position;
  const [normalX, normalY] = port.normal;
  const [, edge] = WHEEL_EDGE_MM;
  // Centred on the port: as high over it as under it
  const top = Math.max(2 * z, z + WHEEL_BOX_ABOVE_MM);
  // Narrower near a cell edge, so the port stays in the middle
  const along = normalY !== 0 ? x : y;
  const span = normalY !== 0 ? kit.W : kit.D;
  // On an end face it also stops at the channel edge
  const toChannel = normalY !== 0 ? wide : y < kit.D / 2 ? channelLow - y : y - channelHigh;
  const half = Math.max(least, Math.min(wide, toChannel, along - kit.clear, span - kit.clear - along));
  let low;
  let high;
  if (normalY !== 0) {
    // On a long face: as deep as the edging allows
    const [fromX, toX] = [x - half, x + half];
    const clearOfPosts = toX < postsFrom || fromX > postsTo;
    // Stops at the channel edge, or at the posts when it would meet them
    const postFace = WHEEL_FRAME_MM[0] + edge / 2 + SINK_MM;
    const stop = normalY < 0 ? (clearOfPosts ? channelLow - SINK_MM : channelLow - postFace) : clearOfPosts ? channelHigh + SINK_MM : channelHigh + postFace;
    const faceY = y;
    const inner = normalY < 0 ? Math.min(faceY + deep, stop) : Math.max(faceY - deep, stop);
    low = [fromX, Math.min(faceY, inner)];
    high = [toX, Math.max(faceY, inner)];
  } else {
    // On an end face: beside the channel, on the deck and edging
    const faceX = x;
    const inner = faceX - normalX * deep;
    // A port right at the channel edge: the box slides back out of the water
    const slide = y < kit.D / 2 ? Math.min(0, channelLow - (y + half)) : Math.max(0, channelHigh - (y - half));
    const [fromY, toY] = [y - half + slide, y + half + slide];
    low = [Math.min(faceX, inner), fromY];
    high = [Math.max(faceX, inner), toY];
  }
  kit.add('concreteStub', box(low[0], low[1], 0, high[0], high[1], top));
  kit.add('concreteStub', box(low[0] - cap, low[1] - cap, top - SINK_MM, high[0] + cap, high[1] + cap, top + cap));
}

// Raised wheel: one pier rises to carry a flume that pours onto the wheel
function wheelup(kit) {
  kit.slab('concrete', kit.clear, 0, CURB_MM);
  const axleZ = wheelOn(kit, CURB_MM - SINK_MM, WHEEL_UP_MM, CURB_MM + WHEEL_UP_MM + 4);
  const [, wall, depth] = FLUME_MM;
  const top = kit.H - 1;
  const floor = top - depth - wall;
  const pier = kit.clear + WHEEL_MM[2];
  // Both piers rise so the flume floor spans between them
  kit.add('concrete', box(kit.clear, kit.clear, CURB_MM - SINK_MM, kit.W - kit.clear, pier, floor + SINK_MM));
  kit.add('concrete', box(kit.clear, kit.D - pier, CURB_MM - SINK_MM, kit.W - kit.clear, kit.D - kit.clear, floor + SINK_MM));
  kit.add('concrete', box(kit.clear, kit.clear, floor, kit.W / 2, kit.D - kit.clear, top));
  kit.cut(box(kit.clear - 1, kit.clear + wall, top - depth, kit.W / 2 + 1, kit.D - kit.clear - wall, top + 1));
  kit.add('water', box(kit.clear, kit.clear + wall - SINK_MM, top - depth - SINK_MM, kit.W / 2, kit.D - kit.clear - wall + SINK_MM, top - 1));
  return axleZ;
}

// Round section for a pipe
function roundSection(centerA, centerZ, radius) {
  return Array.from({ length: STUB_SIDES }, (unused, side) => {
    const angle = (side / STUB_SIDES) * Math.PI * 2;
    return [centerA + radius * Math.cos(angle), centerZ + radius * Math.sin(angle)];
  });
}

// Outer half size of a pipe stub, flange included
const stubHalf = () => STUB_MM[0] + STUB_FLANGE_MM[0];

// Printable teardrop core inside the round pipe: flat top, keel steeper than 45 degrees
function printCore(centerA, centerZ) {
  const half = STUB_MM[0] * STUB_CORE[0];
  const side = half * Math.tan(Math.PI / 8);
  return [[centerA + half, centerZ - side], [centerA + half, centerZ + side], [centerA + side, centerZ + half], [centerA - side, centerZ + half], [centerA - half, centerZ + side], [centerA - half, centerZ - side], [centerA, centerZ - side - half * STUB_CORE[1]]];
}

// Round pipe out of a wall along local x or y: flange at the wall, a dark round hole at the open end
// Drawn in the shown group; a printed group gets the teardrop core up to split; returns the hole centre
function pipeStub(kit, axis, [across, centerZ], wall, end, { shown, printed = null, split = end }) {
  const sweep = axis === 'x' ? prismX : prismY;
  const out = Math.sign(end - wall) || 1;
  const [radius, hole] = STUB_MM;
  const [depth, back] = STUB_HOLE_MM;
  // The printed core stops short of the hole
  const coreEnd = out * Math.min(out * split, out * end - (depth + back));
  if (printed) kit.add(printed, sweep(printCore(across, centerZ), wall - out * SINK_MM, coreEnd));
  kit.add(shown, sweep(roundSection(across, centerZ, radius), wall - out * SINK_MM, end));
  kit.add(shown, sweep(roundSection(across, centerZ, radius + STUB_FLANGE_MM[0]), wall - out * SINK_MM, wall + out * STUB_FLANGE_MM[1]));
  const bore = sweep(roundSection(across, centerZ, hole), end - out * depth, end + out);
  kit.cut(bore, shown);
  kit.add('holeStub', sweep(roundSection(across, centerZ, hole + SINK_MM), end - out * (depth + back), end - out * depth + out * SINK_MM));
  return axis === 'x' ? [end, across, centerZ] : [across, end, centerZ];
}

// Evenly spread slot centers on one axis, and the jitter each may take
function slotAxis(low, high, size) {
  const count = Math.max(1, Math.floor((high - low) / (size + STUB_GAP_MM)) + 1);
  const step = count > 1 ? (high - low) / (count - 1) : 0;
  return { centers: Array.from({ length: count }, (unused, index) => low + index * step), jitter: count > 1 ? (step - size - STUB_GAP_MM) / 2 : 0 };
}

// Seeded stub spots on the outlet face, one per slot, none overlapping
function stubSpots(kit, top) {
  const half = stubHalf();
  const across = slotAxis(kit.clear + half + STUB_GAP_MM, kit.D - kit.clear - half - STUB_GAP_MM, 2 * half);
  const up = slotAxis(STUB_BAND_MM[0] + half, top - STUB_BAND_MM[1] - half, 2 * half);
  const slots = across.centers.flatMap((centerY) => up.centers.map((centerZ) => [centerY, centerZ]));
  const want = Math.min(slots.length, kit.rng.int(STUB_COUNT[0], STUB_COUNT[1]));
  return kit.rng.shuffle(slots).slice(0, want).map(([centerY, centerZ]) => [centerY + kit.rng.range(-across.jitter, across.jitter), centerZ + kit.rng.range(-up.jitter, up.jitter)]);
}

// Full body with pipe stubs on local +x; one or two of them pour
function outletBody(kit, stubGroup, top) {
  const face = kit.W - kit.clear - STUB_ZONE_MM;
  const half = stubHalf();
  const spots = stubSpots(kit, top);
  const pouring = kit.rng.shuffle(spots.map((spot, index) => index)).slice(0, kit.rng.int(STUB_FLOWING[0], STUB_FLOWING[1]));
  // Seeded outer lengths, render only; flowing stubs clear the cell edge and the stubs under them
  const past = spots.map(() => kit.rng.range(STUB_PAST_MM[0], STUB_PAST_MM[1]));
  const edge = kit.clear; // body face to cell edge
  const order = spots.map((spot, index) => index).sort((first, second) => spots[first][1] - spots[second][1]);
  for (const index of order) {
    if (!pouring.includes(index)) continue;
    const [centerY, centerZ] = spots[index];
    const under = spots.map((spot, other) => (spot[1] < centerZ && Math.abs(spot[0] - centerY) < 2 * half + STUB_GAP_MM ? past[other] : 0));
    past[index] = Math.max(edge + kit.rng.range(STUB_POUR_PAST_MM[0], STUB_POUR_PAST_MM[1]), ...under.map((length) => length + STUB_GAP_MM));
  }
  spots.forEach(([centerY, centerZ], index) => {
    const end = kit.W - kit.clear + past[index];
    const mouth = pipeStub(kit, 'x', [centerY, centerZ], face, end, { shown: STUB_SHOWN[stubGroup], printed: stubGroup, split: kit.W - kit.clear });
    if (pouring.includes(index)) kit.anchors.outlet.push({ at: mouth, dir: [1, 0, 0] });
  });
  return face;
}

// Runoff: a full block with steel stubs and a rain basin on top
function runoff(kit) {
  const face = kit.W - kit.clear - STUB_ZONE_MM;
  kit.add('concrete', box(kit.clear, kit.clear, 0, face, kit.D - kit.clear, kit.H));
  const [inset, depth, water] = BASIN_INSET_MM;
  kit.cut(box(kit.clear + inset, kit.clear + inset, kit.H - depth, face - inset, kit.D - kit.clear - inset, kit.H + 1), 'concrete');
  kit.add('water', box(kit.clear + inset - SINK_MM, kit.clear + inset - SINK_MM, kit.H - depth - SINK_MM, face - inset + SINK_MM, kit.D - kit.clear - inset + SINK_MM, kit.H - water));
  outletBody(kit, 'steel', kit.H);
}

// Disposal: a full block with rusty stubs, a hazard band and a roof tank
function disposal(kit) {
  const [radius, height] = DISPOSAL_TANK_MM;
  const top = kit.H - height;
  const face = kit.W - kit.clear - STUB_ZONE_MM;
  kit.add('concrete', box(kit.clear, kit.clear, 0, face, kit.D - kit.clear, top - GEN_BAND_MM));
  kit.add('hazard', box(kit.clear, kit.clear, top - GEN_BAND_MM - SINK_MM, face, kit.D - kit.clear, top));
  outletBody(kit, 'rust', top - GEN_BAND_MM);
  kit.add('rust', cyl((kit.clear + face) / 2, kit.D / 2, top - SINK_MM, kit.H, radius, radius * 0.8, 10));
}

// Arched foundation: pointed arch along local x
function arch(kit) {
  kit.slab('concrete', kit.inset, 0, kit.H);
  const [half, spring, rise] = ARCH_MM;
  const centerY = kit.D / 2;
  const crown = spring + half * rise;
  kit.cut(prismX([[centerY - half, -1], [centerY + half, -1], [centerY + half, spring], [centerY, crown], [centerY - half, spring]], -1, kit.W + 1));
}

// Intrados points from the left springing to the right, and its height at any x
function archCurve(from, to, spring, rise, round) {
  const middle = (from + to) / 2;
  const half = (to - from) / 2;
  const radius = round ? half : (half * half + rise * rise) / (2 * rise);
  const centerZ = round ? spring : spring + rise - radius;
  const start = Math.atan2(spring - centerZ, from - middle);
  const end = Math.atan2(spring - centerZ, to - middle);
  const points = Array.from({ length: ARCHWAY_FACETS + 1 }, (unused, step) => {
    const angle = start + ((end - start) * step) / ARCHWAY_FACETS;
    return [middle + radius * Math.cos(angle), centerZ + radius * Math.sin(angle)];
  });
  const heightAt = (x) => (x <= from || x >= to ? 0 : centerZ + Math.sqrt(Math.max(0, radius * radius - (x - middle) * (x - middle))));
  return { points, heightAt };
}

// Seeded runoff and disposal pipes on the arch's open faces, over the channel, each pouring into the stream
function archOutlets(kit, heightAt, faces, open) {
  const half = stubHalf();
  const [curveRoom, topRoom] = ARCHWAY_PIPE_ROOM_MM;
  const top = kit.H - half - topRoom;
  const cells = Math.round(kit.W / CELL_MM);
  const wet = Math.min(cells - 1, kit.variant.wx || 0);
  const middle = (wet + 0.5) * CELL_MM;
  const reach = STREAM_CHANNEL_MM / 2 - ARCHWAY_POUR_EDGE_MM;
  const spots = [];
  for (let x = middle - reach; x <= middle + reach; x += half / 2) {
    const floor = Math.max(heightAt(x - half), heightAt(x), heightAt(x + half)) + half + curveRoom;
    if (floor <= top) for (const face of open) spots.push({ x, face, low: floor });
  }
  const want = kit.rng.int(ARCHWAY_PIPES[0], ARCHWAY_PIPES[1]);
  const chosen = [];
  for (const spot of kit.rng.shuffle(spots)) {
    if (chosen.length >= want) break;
    if (chosen.some((other) => other.face === spot.face && Math.abs(other.x - spot.x) < 2 * half + STUB_GAP_MM)) continue;
    chosen.push(spot);
  }
  for (const spot of chosen) {
    const kind = kit.rng.pick(POUR_KINDS);
    const centerZ = kit.rng.range(spot.low, top);
    const [faceY, out] = spot.face === 0 ? [faces[0], -1] : [faces[1], 1];
    // The pipe ends past the cell edge, so it pours clear of the face
    const past = kit.rng.range(STUB_POUR_PAST_MM[0], STUB_POUR_PAST_MM[1]);
    const end = out < 0 ? -past : kit.D + past;
    const mouth = pipeStub(kit, 'y', [spot.x, centerZ], faceY, end, { shown: STUB_SHOWN[kind === 'runoff' ? 'steel' : 'rust'] });
    kit.anchors.outlet.push({ at: mouth, dir: [0, out, 0], kind });
    // A dark streak runs down the face to the curve under the pipe
    const wide = kit.rng.range(ARCHWAY_STAIN_MM[0], ARCHWAY_STAIN_MM[1]) / 2;
    const foot = heightAt(spot.x);
    if (centerZ - half > foot + SINK_MM) kit.add('stain', box(spot.x - wide, faceY - out * SINK_MM, foot, spot.x + wide, faceY + out * ARCHWAY_STAIN_MM[2], centerZ - half));
  }
}

// A flat outline on a pier face: along and up in mm, swept out from the face
function faceSweep(face, outline, from, to) {
  const out = face.out;
  return face.axis === 'y' ? prismY(outline, face.at - out * from, face.at + out * to) : prismX(outline, face.at - out * from, face.at + out * to);
}

// Irregular blob outline round a point, kept on the face
function blobOutline(kit, face, along, up, radius) {
  return Array.from({ length: MOSS_SIDES }, (unused, corner) => {
    const angle = ((corner + kit.rng.range(-0.3, 0.3)) / MOSS_SIDES) * Math.PI * 2;
    const reach = radius * kit.rng.range(0.6, 1.2);
    return [Math.min(face.high, Math.max(face.low, along + reach * Math.cos(angle))), Math.max(0, up + reach * Math.sin(angle))];
  });
}

// Damp stain: three bands with wavy tops, darker and lower toward the water
function dampBands(kit, face) {
  const [tall, ...shares] = DAMP_MM;
  ['damp3', 'damp2', 'damp1'].forEach((group, band) => {
    const height = tall * [1, ...shares][band];
    const phase = kit.rng.range(0, Math.PI * 2);
    const tops = Array.from({ length: DAMP_STEPS + 1 }, (unused, step) => {
      const along = face.low + ((face.high - face.low) * step) / DAMP_STEPS;
      const wave = Math.sin(along / DAMP_WAVE_MM[1] + phase) * 0.5 + kit.rng.range(-0.5, 0.5);
      return [along, height * (1 + DAMP_WAVE_MM[0] * wave)];
    });
    kit.add(group, faceSweep(face, [[face.high, 0], [face.low, 0], ...tops], SINK_MM, DAMP_THICK_MM * (band + 1)));
  });
}

// Moss in patches: clusters of blobs in mixed greens, low and toward the base corners, with bare spots
function mossPatches(kit, face) {
  const length = face.high - face.low;
  const blob = (along, up, radius) => kit.add(kit.rng.weighted(MOSS_TONES), faceSweep(face, blobOutline(kit, face, along, up, radius), SINK_MM, DAMP_THICK_MM * 3 + kit.rng.range(MOSS_THICK_MM[0], MOSS_THICK_MM[1])));
  const clusters = Math.max(1, Math.round(length / MOSS_CLUSTER_MM));
  for (let cluster = 0; cluster < clusters; cluster++) {
    if (kit.rng.chance(MOSS_BARE)) continue;
    const corner = kit.rng.chance(MOSS_CORNER);
    const pull = kit.rng.next() ** 2 * length * 0.5;
    const along = corner ? (kit.rng.chance(0.5) ? face.low + pull : face.high - pull) : face.low + kit.rng.next() * length;
    const up = kit.rng.next() ** 2 * MOSS_REACH_MM * 0.7;
    const blobs = kit.rng.int(MOSS_BLOBS[0], MOSS_BLOBS[1]);
    for (let index = 0; index < blobs; index++) {
      const spread = MOSS_BLOB_MM[2] * kit.rng.next();
      const angle = kit.rng.range(0, Math.PI * 2);
      const blobUp = Math.max(0, up + spread * Math.sin(angle) * 0.7);
      if (blobUp > MOSS_REACH_MM) continue;
      const shrink = 1 - (blobUp / MOSS_REACH_MM) * 0.6;
      blob(along + spread * Math.cos(angle), blobUp, kit.rng.range(MOSS_BLOB_MM[0], MOSS_BLOB_MM[1]) * shrink);
    }
  }
  const specks = kit.rng.int(MOSS_SPECKS[0], MOSS_SPECKS[1]);
  for (let index = 0; index < specks; index++) blob(face.low + kit.rng.next() * length, kit.rng.next() ** 2 * MOSS_REACH_MM, kit.rng.range(MOSS_SPECK_MM[0], MOSS_SPECK_MM[1]));
}

// Damp, moss and a little growth where the piers stand in the water; each pier differs by seed
function archDamp(kit, piers) {
  for (const [fromX, toX] of piers) {
    const inner = fromX < kit.W / 2 ? toX : fromX;
    const faces = [
      { axis: 'y', at: kit.inset, out: -1, low: fromX, high: toX },
      { axis: 'y', at: kit.D - kit.inset, out: 1, low: fromX, high: toX },
      { axis: 'x', at: inner, out: fromX < kit.W / 2 ? 1 : -1, low: kit.inset, high: kit.D - kit.inset },
    ];
    for (const face of faces) {
      dampBands(kit, face);
      mossPatches(kit, face);
    }
  }
  const tufts = kit.rng.int(ARCHWAY_TUFTS[0], ARCHWAY_TUFTS[1]);
  for (let tuft = 0; tuft < tufts; tuft++) {
    const [fromX, toX] = kit.rng.pick(piers);
    const radius = kit.rng.range(ARCHWAY_TUFT_MM[0], ARCHWAY_TUFT_MM[1]);
    const faceY = kit.rng.chance(0.5) ? kit.inset : kit.D - kit.inset;
    kit.add('moss', cyl(kit.rng.range(fromX + radius, toX - radius), faceY, 0, radius * 1.6, radius, radius * 0.3, 6));
  }
}

// Arch: a plain concrete arch through the full depth under a flat band; local x spans the gap
function archway(kit) {
  const form = kit.variant.av || 0;
  const air = form === 2;
  const low = kit.inset;
  const high = kit.W - kit.inset;
  const front = kit.inset + ARCHWAY_REVEAL_MM;
  const back = kit.D - kit.inset - ARCHWAY_REVEAL_MM;
  const crown = kit.H - ARCHWAY_BAND_MM;
  const round = kit.W <= CELL_MM;
  // In the air the underside slopes down to the floor line, flush with the walls below
  const haunch = air && round ? ARCHWAY_HAUNCH_MM : 0;
  const foot = low + (air ? ARCHWAY_END_MM : ARCHWAY_PIER_MM);
  const from = foot + haunch;
  const to = kit.W - from;
  // On the plinth look the springing rises until a full door fits under it; the curve flattens to suit
  const doorSpring = form === 0 ? HUMAN_MM * HUMAN_SHARES.door + ARCHWAY_JAMB_MM + ARCHWAY_DOOR_ROOM_MM : 0;
  const plainRise = round ? (to - from) / 2 : ARCHWAY_RISE_MM;
  const raised = !air && crown - plainRise < doorSpring;
  const rise = raised ? crown - doorSpring : plainRise;
  const spring = air ? haunch : crown - rise;
  const curve = archCurve(from, to, spring, rise, round && !raised);
  kit.add('concrete', box(low, kit.inset, crown, high, kit.D - kit.inset, kit.H));
  const outline = [[high, crown + SINK_MM], [low, crown + SINK_MM], [low, 0], [foot, 0], ...(spring > 0 ? [[from, spring]] : []), ...curve.points.slice(1, -1), ...(spring > 0 ? [[to, spring]] : []), [kit.W - foot, 0], [high, 0]];
  kit.add('concrete', prismY(outline, front, back));
  if (air) return;
  // Piers stand proud of the arch face, their heads sloped back to it
  const piers = [[low, from], [to, high]];
  for (const [fromX, toX] of piers) {
    kit.add('concrete', prismX([[kit.inset, 0], [front + SINK_MM, 0], [front + SINK_MM, spring + ARCHWAY_REVEAL_MM + SINK_MM], [kit.inset, spring]], fromX, toX));
    kit.add('concrete', prismX([[back - SINK_MM, 0], [kit.D - kit.inset, 0], [kit.D - kit.inset, spring], [back - SINK_MM, spring + ARCHWAY_REVEAL_MM + SINK_MM]], fromX, toX));
  }
  if (form === 0) {
    const door = archDoor(kit, [from, to], spring, [front, back]);
    archClutter(kit, [from, to], curve.heightAt, spring, [front, back], door);
    return;
  }
  if (form !== 1) return;
  // Faces with a neighbour beside them take no pipe: 0 the front, local -y, 1 the back
  const open = [0, 1].filter((face) => !((kit.trim >> (face === 0 ? 3 : 1)) & 1));
  archOutlets(kit, curve.heightAt, [front, back], open);
  archDamp(kit, piers);
}

// A seeded plank door with strap hinges in a deep concrete reveal, on one pier's inner face, never at a port
function archDoor(kit, [from, to], spring, [front, back]) {
  const tall = HUMAN_MM * HUMAN_SHARES.door;
  const half = (HUMAN_MM * HUMAN_SHARES.doorWide) / 2;
  const depth = ARCHWAY_REVEAL_DEEP_MM;
  const jamb = ARCHWAY_JAMB_MM;
  if (tall + jamb > spring) return null;
  const reach = half + jamb;
  const low = front + reach + ARCHWAY_LEAF_MM[1];
  const high = back - reach - ARCHWAY_LEAF_MM[1];
  if (high <= low) return null;
  const ports = kit.ports || [];
  for (let attempt = 0; attempt < ARCHWAY_DOOR_TRIES; attempt++) {
    const side = kit.rng.int(0, 1);
    const centerY = kit.rng.range(low, high);
    const faceX = side === 0 ? from : to;
    const out = side === 0 ? 1 : -1;
    const near = ports.some(({ position: [x, y, z] }) => Math.abs(x - faceX) < depth + ARCHWAY_PORT_KEEP_MM && Math.abs(y - centerY) < reach + ARCHWAY_PORT_KEEP_MM && z < tall + jamb + ARCHWAY_PORT_KEEP_MM);
    if (near) continue;
    // Across the face: x is the stand-off from the pier, y along the passage
    const slab = (off0, off1, y0, y1, z0, z1, group) => kit.add(group, box(Math.min(faceX + out * off0, faceX + out * off1), y0, z0, Math.max(faceX + out * off0, faceX + out * off1), y1, z1));
    slab(-SINK_MM, depth, centerY - reach, centerY - half, 0, tall + jamb, 'concreteStub');
    slab(-SINK_MM, depth, centerY + half, centerY + reach, 0, tall + jamb, 'concreteStub');
    slab(-SINK_MM, depth, centerY - half, centerY + half, tall, tall + jamb, 'concreteStub');
    const [standOff, plank, seam] = ARCHWAY_LEAF_MM;
    slab(-SINK_MM, standOff, centerY - half, centerY + half, 0, tall, 'woodStub');
    for (let at = centerY - half + plank; at < centerY + half - plank * 0.5; at += plank) slab(standOff - SINK_MM, standOff + seam, at - seam / 2, at + seam / 2, 0, tall, 'timberStub');
    // Strap hinges run from the hinge side most of the way across
    const [strapTall, strapThick, strapReach] = ARCHWAY_STRAP_MM;
    const hingeLow = kit.rng.chance(0.5);
    const strapFrom = hingeLow ? centerY - half : centerY + half - half * 2 * strapReach;
    for (const at of [tall * 0.18, tall * 0.78]) slab(standOff - SINK_MM, standOff + seam + strapThick, strapFrom, strapFrom + half * 2 * strapReach, at, at + strapTall, 'darkStub');
    kit.anchors.door = { side, x: faceX, y: centerY, half, tall };
    // Kept clear: the reveal and the ground in front of the door
    const clearX = depth + half * 2 * ARCHWAY_DOOR_CLEAR;
    return { side, x0: Math.min(faceX, faceX + out * clearX), x1: Math.max(faceX, faceX + out * clearX), y0: centerY - reach, y1: centerY + reach };
  }
  return null;
}

// Person-sized clutter, from the human scale: footprint across and along (local x, y) and height
const humanMm = (share) => HUMAN_MM * HUMAN_SHARES[share];
const CLUTTER_SIZES = {
  crates: () => [humanMm('crate'), humanMm('crate'), humanMm('crate')],
  barrel: () => [humanMm('barrel') * 0.68, humanMm('barrel') * 0.68, humanMm('barrel')],
  bin: () => [humanMm('bin') * 0.7, humanMm('bin') * 0.85, humanMm('bin')],
  sack: () => [humanMm('sacks') * 1.1, humanMm('sacks') * 1.4, humanMm('sacks')],
  planter: () => [humanMm('planter') * 1.2, humanMm('planter') * 1.2, humanMm('planter') * 2.2],
  slimPlanter: () => [humanMm('planter') * 0.7, humanMm('planter') * 1.8, humanMm('planter') * 1.9],
  booth: () => [humanMm('counter') * 0.7, humanMm('counter') * 1.5, humanMm('awning')],
  table: () => [humanMm('tableTop') * 1, humanMm('tableTop') * 2.4, humanMm('tableTop') * 1.25],
  bench: () => [humanMm('benchSeat') * 0.9, humanMm('benchSeat') * 3.4, humanMm('benchSeat') * 1.8],
};

// Draws one clutter piece in its footprint; out points from the pier toward the path
function drawClutter(kit, kind, [x0, x1, y0, y1], top, out) {
  const middleX = (x0 + x1) / 2;
  const middleY = (y0 + y1) / 2;
  const wide = x1 - x0;
  const long = y1 - y0;
  // Across measured from the wall side (0) to the path side (1)
  const at = (share) => (out > 0 ? x0 + wide * share : x1 - wide * share);
  const span = (from, to) => [Math.min(at(from), at(to)), Math.max(at(from), at(to))];
  if (kind === 'crates') {
    // A stack of equal crates, each with a slat band, the upper ones turned a little
    const size = humanMm('crate');
    const count = Math.max(1, Math.round(top / size));
    for (let level = 0; level < count; level++) {
      const shift = level === 0 ? 0 : kit.rng.range(-0.25, 0.25);
      const [low, high] = [level * size - (level ? SINK_MM : 0), (level + 1) * size];
      const inset = level === 0 ? 0 : 0.3;
      kit.add('woodStub', box(x0 + inset, y0 + inset + shift, low, x1 - inset, y1 - inset + shift, high));
      kit.add('timberStub', box(x0 + inset, y0 + inset + shift, low + size * 0.45, x1 - inset, y1 - inset + shift, low + size * 0.55));
    }
  } else if (kind === 'barrel') {
    const radius = Math.min(wide, long) / 2;
    kit.add(kit.rng.chance(0.5) ? 'rustStub' : 'steelStub', cyl(middleX, middleY, 0, top, radius * 0.92, radius * 0.92, 16));
    for (const share of [0.2, 0.8]) kit.add('darkStub', cyl(middleX, middleY, top * share - 0.1, top * share + 0.1, radius, radius, 16));
  } else if (kind === 'bin') {
    kit.add('steelStub', box(x0, y0, 0, x1, y1, top - 0.3));
    kit.add('darkStub', box(x0 - 0.08, y0 - 0.08, top - 0.3 - SINK_MM, x1 + 0.08, y1 + 0.08, top));
  } else if (kind === 'sack') {
    kit.add('woodStub', box(x0, y0, 0, x1, y1, top * 0.75));
    kit.add('woodStub', box(x0 + wide * 0.15, y0 + long * 0.15, top * 0.75 - SINK_MM, x1 - wide * 0.15, y1 - long * 0.15, top));
  } else if (kind === 'slimPlanter') {
    const pot = humanMm('planter');
    kit.add('concreteStub', box(x0, y0, 0, x1, y1, pot));
    kit.add('darkStub', box(x0 + 0.3, y0 + 0.3, pot - 0.25, x1 - 0.3, y1 - 0.3, pot + 0.05));
    const tone = kit.rng.pick(['mossDeep', 'mossOlive', 'mossYellow']);
    for (const share of [0.25, 0.75]) kit.add(tone, cyl(middleX, y0 + long * share, pot, top, wide * 0.4, wide * 0.22, 8));
  } else if (kind === 'planter') {
    const pot = top / 2.2;
    kit.add('concreteStub', box(x0, y0, 0, x1, y1, pot));
    kit.add('darkStub', box(x0 + 0.3, y0 + 0.3, pot - 0.25, x1 - 0.3, y1 - 0.3, pot + 0.05));
    kit.add(kit.rng.pick(['mossDeep', 'mossOlive', 'mossYellow']), cyl(middleX, middleY, pot, top, Math.min(wide, long) * 0.42, Math.min(wide, long) * 0.25, 9));
  } else if (kind === 'booth') {
    // A counter toward the path, two posts at the back and a sloped awning
    const counter = humanMm('counter');
    const [counterLow, counterHigh] = span(0.45, 1);
    kit.add('woodStub', box(counterLow, y0, 0, counterHigh, y1, counter));
    kit.add('timberStub', box(counterLow - 0.1, y0 - 0.1, counter, counterHigh + 0.1, y1 + 0.1, counter + 0.3));
    const post = 0.35;
    const [postLow, postHigh] = span(0.02, 0.02 + post / wide);
    for (const postY of [y0 + post, y1 - post]) kit.add('timberStub', box(postLow, postY - post / 2, 0, postHigh, postY + post / 2, top));
    const cloth = kit.rng.pick(['clothTeal', 'accentRed', 'signGreen']);
    const rear = at(0);
    const front = at(1);
    const slope = [[rear, top], [front, top - wide * 0.35], [front, top - wide * 0.35 - 0.25], [rear, top - 0.25]];
    kit.add(cloth, prismY(out > 0 ? slope : [...slope].reverse(), y0, y1));
  } else if (kind === 'table') {
    // A table in the middle with a chair at one or both ends
    const tableTop = humanMm('tableTop');
    const seat = humanMm('chairSeat');
    const chair = Math.min(wide * 0.75, long * 0.22);
    const [tableLow, tableHigh] = span(0.08, 0.92);
    const tableFrom = y0 + chair + 0.3;
    const tableTo = y1 - chair - 0.3;
    kit.add('woodStub', box(tableLow, tableFrom, tableTop - 0.3, tableHigh, tableTo, tableTop));
    kit.add('timberStub', box(middleX - 0.3, middleY - 0.3, 0, middleX + 0.3, middleY + 0.3, tableTop - 0.3 + SINK_MM));
    kit.add('timberStub', box(middleX - 1.1, middleY - 1.1, 0, middleX + 1.1, middleY + 1.1, 0.2));
    const ends = kit.rng.chance(0.5) ? [0, 1] : [kit.rng.int(0, 1)];
    for (const end of ends) {
      const [chairFrom, chairTo] = end === 0 ? [y0, y0 + chair] : [y1 - chair, y1];
      const [backFrom, backTo] = end === 0 ? [y0, y0 + 0.3] : [y1 - 0.3, y1];
      kit.add('timberStub', box(middleX - chair / 2, chairFrom, seat - 0.25, middleX + chair / 2, chairTo, seat));
      for (const legY of [chairFrom + 0.15, chairTo - 0.15]) for (const legX of [middleX - chair / 2 + 0.15, middleX + chair / 2 - 0.15]) kit.add('timberStub', box(legX - 0.13, legY - 0.13, 0, legX + 0.13, legY + 0.13, seat - 0.25 + SINK_MM));
      kit.add('timberStub', box(middleX - chair / 2, backFrom, seat - SINK_MM, middleX + chair / 2, backTo, seat * 1.9));
    }
  } else {
    // Bench: a timber seat on two concrete legs, a back on the wall side
    const seat = humanMm('benchSeat');
    kit.add('concreteStub', box(x0 + 0.2, y0 + 0.4, 0, x1 - 0.2, y0 + 1.1, seat - 0.3 + SINK_MM));
    kit.add('concreteStub', box(x0 + 0.2, y1 - 1.1, 0, x1 - 0.2, y1 - 0.4, seat - 0.3 + SINK_MM));
    kit.add('woodStub', box(x0, y0, seat - 0.3, x1, y1, seat));
    const [backLow, backHigh] = span(0, 0.18);
    kit.add('woodStub', box(backLow, y0, seat - SINK_MM, backHigh, y1, top));
  }
}

// Seeded clutter under the arch, a small budget per side: beside the door, or a plain side's plan
function archClutter(kit, [from, to], heightAt, spring, [front, back], door) {
  const cells = Math.round(kit.W / CELL_MM);
  const narrow = cells === 1;
  const middle = kit.W / 2;
  const keep = ARCHWAY_CLUTTER_KEEP_MM;
  // The clear path down the middle is as wide as a door
  const path = (HUMAN_MM * HUMAN_SHARES.doorWide) / 2 + keep;
  const ceiling = (x) => Math.max(spring, heightAt(x)) - ARCHWAY_HEAD_ROOM_MM;
  const ports = kit.ports || [];
  const placed = door ? [{ ...door, kind: 'door' }] : [];
  const sides = [[from + keep, middle - path], [middle + path, to - keep]];
  const free = (x0, x1, y0, y1) => placed.every((other) => x1 + keep <= other.x0 || x0 >= other.x1 + keep || y1 + keep <= other.y0 || y0 >= other.y1 + keep)
    && ports.every(({ position: [x, y] }) => x < x0 - ARCHWAY_PORT_KEEP_MM || x > x1 + ARCHWAY_PORT_KEEP_MM || y < y0 - ARCHWAY_PORT_KEEP_MM || y > y1 + ARCHWAY_PORT_KEEP_MM);
  const doorSide = door ? door.side : -1;
  // Places one piece on a side; where: 'wall' against the pier, 'out' toward the path, 'door' beside the door, 'any'
  const put = (side, kind, where) => {
    const [low, high] = sides[side];
    const out = side === 0 ? 1 : -1;
    let [across, along, tall] = CLUTTER_SIZES[kind]();
    if (kind === 'crates') tall *= kit.rng.int(ARCHWAY_CRATE_STACK[0], ARCHWAY_CRATE_STACK[1]);
    if (['bin', 'sack'].includes(kind) && kit.rng.chance(0.5) && along <= high - low) [across, along] = [along, across];
    if (across > high - low || along > back - front - 2 * keep) return false;
    for (let attempt = 0; attempt < ARCHWAY_CLUTTER_TRIES; attempt++) {
      const hug = where === 'wall' || where === 'door' || (where === 'any' && kit.rng.chance(0.5));
      let x0 = hug ? (side === 0 ? low : high - across) : kit.rng.range(low, high - across);
      // Out from the wall: nearer the path than the wall
      if (where === 'out') x0 = side === 0 ? kit.rng.range((low + high - across) / 2, high - across) : kit.rng.range(low, (low + high - across) / 2);
      let y0 = kit.rng.range(front + keep, back - keep - along);
      // Beside the door: just past one jamb
      if (where === 'door') {
        const gap = kit.rng.range(keep, keep + 1.5);
        y0 = kit.rng.chance(0.5) ? door.y1 + gap : door.y0 - gap - along;
        if (y0 < front + keep || y0 + along > back - keep) continue;
      }
      // A stack too tall for the curve loses crates
      while (kind === 'crates' && tall > Math.min(ceiling(x0), ceiling(x0 + across)) && tall > humanMm('crate') + 1e-9) tall -= humanMm('crate');
      if (tall > Math.min(ceiling(x0), ceiling(x0 + across)) || !free(x0, x0 + across, y0, y0 + along)) continue;
      drawClutter(kit, kind, [x0, x0 + across, y0, y0 + along], tall, out);
      placed.push({ kind, side, x0, x1: x0 + across, y0, y1: y0 + along, top: tall });
      return true;
    }
    return false;
  };
  const smallKinds = narrow ? ARCHWAY_NARROW_SMALLS : ARCHWAY_SMALL_KINDS;
  // Plans: [side, kind, where] in order, big pieces first
  const plan = [[], []];
  for (const side of [0, 1]) {
    if (side === doorSide) {
      const count = kit.rng.int(ARCHWAY_DOOR_SMALLS[0], ARCHWAY_DOOR_SMALLS[1]);
      for (let index = 0; index < count; index++) plan[side].push([kit.rng.weighted(ARCHWAY_DOOR_KINDS), 'door']);
      continue;
    }
    const choice = kit.rng.weighted(ARCHWAY_SIDE_PLANS);
    if (choice === 'bare') continue;
    const big = choice !== 'smalls';
    if (big) plan[side].push([narrow ? 'bench' : kit.rng.weighted(ARCHWAY_BIG_KINDS), choice]);
    const [least, most] = ARCHWAY_SIDE_SMALLS[big ? 0 : 1];
    const count = kit.rng.int(least, most);
    for (let index = 0; index < count; index++) plan[side].push([kit.rng.weighted(smallKinds), 'any']);
  }
  // Keep the planned total in range: trim small pieces, or add them beside the door, then on a plain side
  const [fewest, most] = ARCHWAY_TOTALS[cells] || ARCHWAY_TOTALS[3];
  const total = () => plan[0].length + plan[1].length;
  // Loose pieces go first, then extras beside the door, never its last one
  const trimmable = (side) => {
    const loose = plan[side].findIndex(([, where]) => where === 'any');
    if (loose >= 0) return loose;
    return side === doorSide && plan[side].length > 1 ? plan[side].length - 1 : -1;
  };
  while (total() > most) {
    const order = plan[0].length >= plan[1].length ? [0, 1] : [1, 0];
    const side = order.find((entry) => trimmable(entry) >= 0);
    if (side === undefined) break;
    plan[side].splice(trimmable(side), 1);
  }
  for (const side of [0, 1]) for (const entry of plan[side]) put(side, ...entry);
  const placedCount = () => placed.length - (door ? 1 : 0);
  // Pieces that found no room are made up for, beside the door first, then anywhere on a plain side
  for (let attempt = 0; attempt < ARCHWAY_CLUTTER_TRIES && placedCount() < fewest; attempt++) {
    const besideDoor = doorSide >= 0 && placed.filter((entry) => entry.side === doorSide).length < ARCHWAY_DOOR_SMALLS[1] && attempt % 2 === 0;
    if (besideDoor) put(doorSide, kit.rng.weighted(ARCHWAY_DOOR_KINDS), 'door');
    else put(doorSide === 0 ? 1 : doorSide === 1 ? 0 : kit.rng.int(0, 1), kit.rng.weighted(smallKinds), 'any');
  }
  kit.anchors.clutter = placed.filter((entry) => entry.kind !== 'door');
}

// Three-blade rotor in the plane across local x, blades render only
function threeBlade(kit, hubX, hubY, hubZ, reach, turn) {
  const [halfThick, halfWide] = BLADE_MM;
  for (let blade = 0; blade < 3; blade++) {
    const angle = turn + (blade * Math.PI * 2) / 3;
    const out = [Math.cos(angle), Math.sin(angle)];
    const side = [-out[1], out[0]];
    const tip = [hubY + out[0] * reach, hubZ + out[1] * reach];
    const root = [hubY, hubZ];
    kit.add('blade', prismX([[root[0] - side[0] * halfWide, root[1] - side[1] * halfWide], [tip[0] - side[0] * halfWide * 0.4, tip[1] - side[1] * halfWide * 0.4], [tip[0] + side[0] * halfWide * 0.4, tip[1] + side[1] * halfWide * 0.4], [root[0] + side[0] * halfWide, root[1] + side[1] * halfWide]], hubX - halfThick, hubX + halfThick));
  }
  kit.anchors.spinX = [...(kit.anchors.spinX || []), [hubY, hubZ]];
}

// Turbine forms; size and count vary by seed and height
export function turbineForm(kit, vertical) {
  const form = kit.rng.pick(TURBINE_FORMS);
  if (form === 'vertical') return vertical(kit);
  const [centerX, centerY] = centre(kit);
  kit.slab('concrete', kit.clear, 0, CURB_MM);
  const turn = kit.rng.range(0, Math.PI * 2);
  if (form === 'three') {
    const [length, half, tall] = NACELLE_MM;
    const reach = kit.rng.range(BLADE_REACH_MM[0], BLADE_REACH_MM[1]);
    const hubZ = kit.H - reach - 1;
    kit.add('steel', cyl(centerX, centerY, CURB_MM - SINK_MM, hubZ - tall / 2, MAST_MM[0], MAST_MM[1], 10));
    kit.add('steel', box(centerX - length, centerY - half, hubZ - tall / 2, centerX + length * 0.6, centerY + half, hubZ + tall / 2));
    kit.add('hazard', prismX(octagon(centerY, hubZ, tall / 2), centerX + length * 0.6 - SINK_MM, centerX + length * 0.6 + 1.2));
    threeBlade(kit, centerX + length * 0.6 + 1.6, centerX, hubZ, Math.min(reach, kit.D / 2 - kit.clear - 0.5), turn);
    return null;
  }
  if (form === 'drum') {
    const [radius, vane, count] = DRUM_MM;
    const low = kit.H - kit.rng.range(12, Math.min(18, kit.H - CURB_MM - 4));
    kit.add('steel', cyl(centerX, centerY, CURB_MM - SINK_MM, kit.H - 1, MAST_MM[1], MAST_MM[1], 10));
    kit.add('rotor', cyl(centerX, centerY, low, low + 1.2, radius, radius, 12));
    kit.add('rotor', cyl(centerX, centerY, kit.H - 2.2, kit.H - 1, radius, radius, 12));
    for (let at = 0; at < count; at++) {
      const angle = turn + (at * Math.PI * 2) / count;
      const out = [Math.cos(angle), Math.sin(angle)];
      const side = [-out[1], out[0]];
      const inner = radius * 0.45;
      const quad = [[out[0] * inner - side[0] * vane, out[1] * inner - side[1] * vane], [out[0] * radius - side[0] * vane, out[1] * radius - side[1] * vane], [out[0] * radius + side[0] * vane, out[1] * radius + side[1] * vane], [out[0] * inner + side[0] * vane, out[1] * inner + side[1] * vane]].map(([x, y]) => [centerX + x, centerY + y]);
      kit.add('rotor', prismZ(quad, low + 1, kit.H - 2));
    }
    kit.anchors.spin = [centerX, centerY];
    return null;
  }
  if (form === 'frame') {
    const [post, spacing, radius] = FRAME_MM;
    const rows = Math.max(1, Math.min(FRAME_ROWS_MAX, Math.floor((kit.H - CURB_MM - FRAME_ROOM_MM[0]) / (radius * 2 + spacing))));
    const top = CURB_MM + rows * (radius * 2 + spacing) + FRAME_ROOM_MM[1];
    for (const sign of [-1, 1]) kit.add('steel', box(centerX - post, centerY + sign * (kit.D / 2 - kit.clear - post) - post, CURB_MM - SINK_MM, centerX + post, centerY + sign * (kit.D / 2 - kit.clear - post) + post, top));
    kit.add('steel', box(centerX - post, kit.clear, top - post * 2, centerX + post, kit.D - kit.clear, top));
    for (let row = 0; row < rows; row++) {
      const hubZ = CURB_MM + spacing + radius + row * (radius * 2 + spacing);
      kit.add('steel', box(centerX - post, kit.clear + post, hubZ - FRAME_BAR_MM, centerX + post, kit.D - kit.clear - post, hubZ + FRAME_BAR_MM));
      for (const sign of [-1, 1]) threeBlade(kit, centerX + post + FRAME_HUB_MM[0], centerY + sign * (radius + FRAME_HUB_MM[1]), hubZ, radius, turn + row);
    }
    return null;
  }
  // Ducted: small square ducts on a curb, each with a fan
  const [half, wall, length] = DUCT_MM;
  const count = Math.min(kit.rng.int(DUCT_COUNT[0], DUCT_COUNT[1]), Math.floor((kit.D - 2 * kit.clear) / (half * 2 + DUCT_GAP_MM)));
  const levels = kit.stories > 2 ? 2 : 1;
  for (let level = 0; level < levels; level++) {
    for (let at = 0; at < count; at++) {
      const ductY = kit.clear + half + at * (half * 2 + DUCT_GAP_MM);
      const ductZ = CURB_MM + half + level * (half * 2 - SINK_MM);
      kit.add('steel', box(centerX - length / 2, ductY - half, ductZ - half, centerX + length / 2, ductY + half, ductZ + half));
      kit.cut(box(centerX - length / 2 - CUT_OVER_MM, ductY - half + wall, ductZ - half + wall, centerX + length / 2 + CUT_OVER_MM, ductY + half - wall, ductZ + half - wall), 'steel');
      threeBlade(kit, centerX, ductY, ductZ, half - wall - DUCT_FAN_GAP_MM, turn + at);
    }
  }
  return null;
}

// Solar forms: tilted rack, pole tracker, upright wall panels, panel awning
export function solarForm(kit, rack) {
  const form = kit.rng.pick(SOLAR_FORMS);
  if (form === 'rack') return rack(kit);
  const [skin, foot] = PANEL_MM;
  kit.slab('concrete', kit.clear, 0, SOLAR_BASE_MM);
  if (form === 'tracker') {
    const [pole, half, rise] = POLE_MM;
    for (const [centerX, centerY] of kit.cellCenters()) {
      const top = Math.min(kit.H - half - POLE_TOP_MM[2], kit.rng.range(POLE_TOP_MM[0], POLE_TOP_MM[1]));
      kit.add('steel', cyl(centerX, centerY, SOLAR_BASE_MM - SINK_MM, top - rise, pole, pole, POLE_SIDES[0]));
      kit.add('steel', cyl(centerX, centerY, top - rise - SINK_MM, top, pole, half, POLE_SIDES[1], POLE_SIDES[2]));
      // Panel on a wedge, tilted to the seeded side
      const tilt = kit.rng.range(PANEL_TILT[0], PANEL_TILT[1]);
      const low = top;
      const thin = PANEL_MM[2];
      kit.add('steel', prismY([[centerX - half, low - SINK_MM], [centerX + half, low - SINK_MM], [centerX + half, low + half * 2 * tilt], [centerX - half, low + thin]], centerY - half, centerY + half));
      kit.add('solar', prismY([[centerX - half, low + thin - SINK_MM], [centerX + half, low + half * 2 * tilt - SINK_MM], [centerX + half, low + half * 2 * tilt + skin], [centerX - half, low + thin + skin]], centerY - half, centerY + half));
    }
    return null;
  }
  if (form === 'wall') {
    const [half, tall] = WALL_PANEL_MM;
    const height = Math.min(kit.H - SOLAR_EDGE_MM, tall);
    const alongX = kit.W >= kit.D;
    const middle = alongX ? kit.D / 2 : kit.W / 2;
    const span = (from, to, low, high) => (alongX ? box(kit.clear + SOLAR_EDGE_MM, from, low, kit.W - kit.clear - SOLAR_EDGE_MM, to, high) : box(from, kit.clear + SOLAR_EDGE_MM, low, to, kit.D - kit.clear - SOLAR_EDGE_MM, high));
    kit.add('concrete', span(middle - half, middle + half, SOLAR_BASE_MM - SINK_MM, height));
    kit.add('solar', span(middle - half - skin, middle - half + SINK_MM, foot + SOLAR_BASE_MM, height - SOLAR_EDGE_MM));
    kit.add('solar', span(middle + half - SINK_MM, middle + half + skin, foot + SOLAR_BASE_MM, height - SOLAR_EDGE_MM));
    return null;
  }
  // Awning on one or two cells only: wider roofs would need posts inside
  if (kit.cells.length > 2) return rack(kit);
  const [post, eave, roof] = AWNING_MM;
  const top = Math.min(kit.H - roof - skin, eave);
  for (const [cornerX, cornerY] of [[kit.clear + post, kit.clear + post], [kit.W - kit.clear - post, kit.clear + post], [kit.W - kit.clear - post, kit.D - kit.clear - post], [kit.clear + post, kit.D - kit.clear - post]]) {
    kit.add('steel', box(cornerX - post, cornerY - post, SOLAR_BASE_MM - SINK_MM, cornerX + post, cornerY + post, top));
  }
  // Posts under long sides keep every roof bridge under the limit
  for (let at = kit.clear + post + AWNING_STEP_MM; at < kit.W - kit.clear - post - AWNING_END_MM; at += AWNING_STEP_MM) {
    for (const cornerY of [kit.clear + post, kit.D - kit.clear - post]) kit.add('steel', box(at - post, cornerY - post, SOLAR_BASE_MM - SINK_MM, at + post, cornerY + post, top));
  }
  for (let at = kit.clear + post + AWNING_STEP_MM; at < kit.D - kit.clear - post - AWNING_END_MM; at += AWNING_STEP_MM) {
    for (const cornerX of [kit.clear + post, kit.W - kit.clear - post]) kit.add('steel', box(cornerX - post, at - post, SOLAR_BASE_MM - SINK_MM, cornerX + post, at + post, top));
  }
  kit.add('concrete', box(kit.clear, kit.clear, top - SINK_MM, kit.W - kit.clear, kit.D - kit.clear, top + roof));
  kit.add('solar', box(kit.clear + AWNING_SKIN_IN_MM, kit.clear + AWNING_SKIN_IN_MM, top + roof - SINK_MM, kit.W - kit.clear - AWNING_SKIN_IN_MM, kit.D - kit.clear - AWNING_SKIN_IN_MM, top + roof + skin));
  return null;
}

// Support: a frame that carries one module and, through it, its neighbours
function support(kit) {
  const form = kit.rng.pick(SUPPORT_FORMS);
  const use = kit.rng.pick(BAY_USES);
  const low = kit.clear;
  const high = kit.W - kit.clear;
  const middle = kit.W / 2;
  const slab = kit.H - SUPPORT_SLAB_MM;
  kit.add('concrete', box(low, low, slab, high, high, kit.H));
  // Floor plate under the frame and bay
  kit.add('concrete', box(low, low, 0, high, high, SUPPORT_FLOOR_MM));
  const post = form === 'columns' ? SUPPORT_POST_MM : STRUT_POST_MM;
  for (const cornerX of [low, high - post]) for (const cornerY of [low, high - post]) kit.add('concrete', box(cornerX, cornerY, SUPPORT_FLOOR_MM - SINK_MM, cornerX + post, cornerY + post, slab + SINK_MM));
  if (form === 'struts') {
    // A raking pair up each edge, meeting under the middle of the slab
    const foot = SUPPORT_FLOOR_MM - SINK_MM;
    const head = slab + SINK_MM;
    const pairs = [
      [[low, foot], [low + STRUT_MM, foot], [middle, head], [middle - STRUT_MM, head]],
      [[high - STRUT_MM, foot], [high, foot], [middle + STRUT_MM, head], [middle, head]],
    ];
    for (const strut of pairs) {
      for (const [faceFrom, faceTo] of [[low, low + STRUT_MM], [high - STRUT_MM, high]]) {
        kit.add('steel', prismY(strut, faceFrom, faceTo));
        kit.add('steel', prismX(strut, faceFrom, faceTo));
      }
    }
  }
  // The open bay holds a small ground use inside the frame
  if (use === 'garden') {
    kit.add('soil', box(middle - BAY_BED_MM, middle - BAY_BED_MM, SUPPORT_FLOOR_MM - SINK_MM, middle + BAY_BED_MM, middle + BAY_BED_MM, BAY_SOIL_MM));
    kit.add('plant', cyl(middle, middle, BAY_SOIL_MM - SINK_MM, BAY_SOIL_MM + BAY_BUSH_MM, BAY_BUSH_MM * 0.6, BAY_BUSH_MM * 0.3, 7));
  } else if (use === 'stall') {
    const [counterHalf, counterDeep, counterTall] = BAY_COUNTER_MM;
    kit.add('wood', box(middle - counterHalf, low + post + 0.5, SUPPORT_FLOOR_MM - SINK_MM, middle + counterHalf, low + post + 0.5 + counterDeep, counterTall));
    kit.add(kit.rng.pick(['tarpTerracotta', 'tarpMustard', 'tarpTeal']), box(low + post - SINK_MM, low + post - SINK_MM, slab - BAY_TARP_MM, high - post + SINK_MM, high - post + SINK_MM, slab + SINK_MM));
  }
}

export const PIECE_RECIPES = { generator, spring, raincatcher, well, wheel, wheelup, runoff, disposal, arch, support, archway };
