import { CELL_MM, HUMAN_MM, HUMAN_SHARES, CAMERA_AZIMUTH_DEG, HOME_LOOK_FAMILIES } from '../config.js';
import { box, STYLE_SALT } from './kit.js';
import { recess, glassPane, makeStyle } from './facade.js';
import { makeRng, mixSeed } from './rng.js';

// Basic Home and Studio looks (Run M7): shapes by look era, older eras kept as legacy looks
export const MAKEOVER_ERA = 2; // first look era with the made-over Home and Studio
export { HOME_LOOK_FAMILIES };
export const LEGACY_STYLES = { housing: ['grid', 'strip', 'slit', 'egg', 'fins', 'loggia', 'oct', 'blank'], studio: ['strip', 'loggia', 'grid', 'oct'] }; // legacy looks per family, in the order the old roll used
export const DOOR_SIDE = { housing: 1, studio: 0 }; // face the door looks out of, toward the opening camera

export const SINK_MM = 0.25; // parts sunk into what holds them
export const CUT_PAST_MM = 1; // cuts start outside the face
export const PROUD_MM = 0.2; // drawn door leaf off its wall
export const DOOR_TALL_MM = HUMAN_MM * HUMAN_SHARES.door; // door height, one human scale
export const DOOR_HALF_MM = (HUMAN_MM * HUMAN_SHARES.doorWide) / 2; // door half width
export const FRAME_MM = 0.5; // drawn door frame bar
const NICHE_HALF_MM = 1.6; // line hook niche half size
export const WINDOW_DEPTH_MM = [1.4, 2.2]; // window recess depth range
const MULLION_MM = 1.2; // mullion width between grouped panes
const MULLION_BACK_MM = 0.4; // mullion set back from the face

// Home: corner entrance, slab lip, grouped windows, roof hut and rail
const HOME_NOTCH_MM = [16, 18, 12.6]; // entrance recess: starts at x, starts at y, height
const HOME_LIP_MM = [12.6, 1.3, 0.8]; // slab lip: base height, thickness, reach past the wall
const HOME_SHADOW_MM = [0.7, 0.7]; // shadow line under the lip: height, depth
const HOME_UPPER_MM = [15.4, 21.6]; // upper window sill and head
const HOME_LOWER_MM = [3.4, 10]; // lower window sill and head
const HOME_JITTER_MM = 0.8; // most a window sill or head moves per look
const HOME_PANES = [2, 4]; // panes in a grouped window, fewest and most
const HOME_HUT_MM = [7, 9, 5.5, 0.6]; // roof hut: least and most side, height, roof overhang
const HOME_HUT_DOOR_MM = [2, 4]; // roof hut door half width, height
const HOME_RAIL_MM = [3.2, 0.35, 0.5]; // roof rail: height, bar half size, post half size
const HOME_RAIL_POSTS = [3, 5]; // rail posts per edge, fewest and most
const HOME_TRAY_MM = [1.6, 1.4]; // sunken roof: parapet thickness, depth

// Windows by face, in world mm along the face: [from, to] ranges kept clear of ports and line hooks
const HOME_UPPER = { 0: [10.5, 22.6], 1: [7.4, 15.2], 2: [3, 22], 3: [3, 22] };
const HOME_LOWER = { 0: [2.4, 10.6], 2: [4, 21], 3: [4, 21] };
export const HOME_HOOKS = [[0, 5.48, 18.26, 2.41], [1, 18.75, 15.78, 2.41]]; // line hooks of the basic Home: side, along, height, depth (pinned by a test)

// Studio: compact block, one window per face, recessed door, thin parapet
const STUDIO_DOOR_MM = [7.2, 1.8, 0.6]; // door middle along side 0, recess depth, recess margin past the door
const STUDIO_WINDOW = { 0: [12.5, 19.6], 1: [2.6, 10], 2: [3, 22], 3: [3, 22] }; // window ranges along each face
const STUDIO_HEIGHT_MM = { 0: [7, 14.2], 1: [9, 17.5], 2: [8, 18], 3: [8, 18] }; // window sill and head range by face
const STUDIO_SIZES = [[5, 5], [4, 7], [7, 4.4], [5.6, 6]]; // window width and height a look picks from
const STUDIO_HOOD_CHANCE = 0.5; // chance a window gets a drawn hood
const STUDIO_HOOD_MM = [0.7, 0.6, 0.5]; // window hood thickness, reach, past each side
const STUDIO_TRAY_MM = [1.3, 1.2]; // thin parapet thickness (at the least printed wall), sunken roof depth
export const STUDIO_HOOKS = [[0, 19.79, 17.74, 2.56], [1, 19.36, 15.07, 2.56]]; // line hooks of the basic Studio: side, along, height, depth (pinned by a test)

// A legacy look: the style index (lg 1 and up), or the style an older era already rolled; null for the new look
export function legacyStyleOf(worn) {
  const styles = LEGACY_STYLES[worn.family];
  if (!styles) return null;
  if (Number.isInteger(worn.lg) && worn.lg >= 1 && worn.lg <= styles.length) return styles[worn.lg - 1];
  if (worn.lg === 0) return null;
  return (worn.le || 0) < MAKEOVER_ERA ? naturalStyle(worn.family, worn.lk >>> 0) : null;
}

// The style an older look of this seed rolled, read the way the old recipe read it
export function naturalStyle(family, seed) {
  const rng = makeRng(mixSeed(seed >>> 0, STYLE_SALT));
  return family === 'studio' ? rng.pick(LEGACY_STYLES.studio) : makeStyle(rng).type;
}

// Legacy card number of a look (1 and up), or 0 for the new look
export const legacyIndexOf = (worn) => {
  const style = legacyStyleOf(worn);
  return style ? LEGACY_STYLES[worn.family].indexOf(style) + 1 : 0;
};

// A design key saved from a made-over look ends in its mark
export const madeOverKey = (key) => madeOverMark(key) > 0;

// Made-over mark of a design key: 1 for the Run M7 look (:m), 2 for the varied look (:m2), else 0
export const madeOverMark = (key) => (typeof key !== 'string' ? 0 : key.endsWith(':m') ? 1 : key.endsWith(':m2') ? 2 : 0);

// True when a shown piece wears the made-over shape: its own new look, or a made-over design
export const madeOverShown = (shown) => HOME_LOOK_FAMILIES.includes(shown.family) && (Array.isArray(shown.wd) ? !!shown.wd[3] : shown.lk !== undefined && legacyStyleOf(shown) === null);

// The tray and card picture of a basic Home or Studio: its own seed as a new look
export const trayLook = (variant) => (HOME_LOOK_FAMILIES.includes(variant.family) ? { ...variant, lk: variant.seed >>> 0, le: MAKEOVER_ERA } : variant);

// Thumbnail turn of a made-over Home or Studio: the opening view, which sees its door; null leaves the usual pick
export const doorView = (variant) => (variant && HOME_LOOK_FAMILIES.includes(variant.family) && variant.lk !== undefined && !variant.wd && !legacyStyleOf(variant) ? CAMERA_AZIMUTH_DEG : null);

// Face range in a run's own along measure, from world mm along the face
export function alongRange(run, [from, to]) {
  const axis = run.tangent[0] !== 0 ? 0 : 1;
  const ends = [from, to].map((value) => (value - run.origin[axis]) * run.tangent[axis]);
  return [Math.min(...ends), Math.max(...ends)];
}
export const runOf = (kit, side) => kit.walls.find((run) => run.side === side);

// A recessed window of panes with mullions between, printed
export function groupedWindow(kit, run, [u0, u1], [v0, v1], panes, depth) {
  kit.cut(recess(run, u0, u1, v0, v1, depth));
  glassPane(kit, run, u0, u1, v0, v1, depth);
  const width = (u1 - u0) / panes;
  for (let pane = 1; pane < panes; pane++) {
    const at = u0 + width * pane;
    kit.add('concrete', run.box(at - MULLION_MM / 2, at + MULLION_MM / 2, v0, v1 - depth, MULLION_BACK_MM, depth + SINK_MM));
  }
}

// A line hook keeps a small niche, so a drawn line meets the wall where it always did
export function hookNiche(kit, [side, along, height, depth]) {
  const run = runOf(kit, side);
  if (!run) return;
  const half = NICHE_HALF_MM;
  const [u0, u1] = alongRange(run, [along - half, along + half]);
  kit.cut(run.box(u0, u1, height - half, height + half, -CUT_PAST_MM, depth));
}

// Door leaf and frame, drawn only, standing on a wall run
export function doorLeaf(kit, run, middle, base = 0) {
  kit.add('darkStub', run.box(middle - DOOR_HALF_MM, middle + DOOR_HALF_MM, base, base + DOOR_TALL_MM, -PROUD_MM, SINK_MM));
  kit.add('steelStub', run.box(middle - DOOR_HALF_MM - FRAME_MM, middle + DOOR_HALF_MM + FRAME_MM, base + DOOR_TALL_MM, base + DOOR_TALL_MM + FRAME_MM, -PROUD_MM * 2, SINK_MM));
}

// A sill or head moved a little per look
const jittered = (rng, [low, high]) => [low + rng.range(0, HOME_JITTER_MM), high - rng.range(0, HOME_JITTER_MM)];

// The made-over Home: the fuller piece, a corner entrance in the slab's shadow
export function newHome(kit) {
  const { rng, H, inset } = kit;
  const far = CELL_MM - inset;
  kit.slab('concrete', inset, 0, H);
  // Sunken roof inside a parapet
  const [trayWall, trayDepth] = HOME_TRAY_MM;
  kit.carve(inset + trayWall, H - trayDepth, H + CUT_PAST_MM);
  // Deep entrance recess in the front corner the opening camera sees
  const [notchX, notchY, notchTall] = HOME_NOTCH_MM;
  kit.cut(box(notchX, notchY, -CUT_PAST_MM, far + CUT_PAST_MM, far + CUT_PAST_MM, notchTall));
  // Door on the recess's inner wall, facing out of side 1
  const innerRun = { box: (u0, u1, v0, v1, w0, w1) => box(Math.min(u0, u1), notchY - Math.max(w0, w1), v0, Math.max(u0, u1), notchY - Math.min(w0, w1), v1) };
  const doorMiddle = (notchX + far) / 2;
  doorLeaf(kit, innerRun, doorMiddle);
  // Slab lip round all four faces, its shadow line printed under it
  const [lipBase, lipTall, lipOut] = HOME_LIP_MM;
  const [shadowTall, shadowDepth] = HOME_SHADOW_MM;
  for (const run of kit.walls) {
    kit.cut(run.box(-CUT_PAST_MM, run.length + CUT_PAST_MM, lipBase - shadowTall, lipBase, -CUT_PAST_MM, shadowDepth));
    kit.add('concreteStub', run.box(0, run.length, lipBase, lipBase + lipTall, -lipOut, SINK_MM));
  }
  // Corner blocks join the lips, so the slab edge turns each corner whole
  const [minX, minY, maxX, maxY] = kit.rects(inset)[0];
  for (const [cornerX, outX] of [[minX, -lipOut], [maxX, lipOut]]) {
    for (const [cornerY, outY] of [[minY, -lipOut], [maxY, lipOut]]) {
      kit.add('concreteStub', box(Math.min(cornerX, cornerX + outX), Math.min(cornerY, cornerY + outY), lipBase, Math.max(cornerX, cornerX + outX), Math.max(cornerY, cornerY + outY), lipBase + lipTall));
    }
  }
  // Grouped windows, wider below and above the slab
  const depth = rng.range(...WINDOW_DEPTH_MM);
  const upperPanes = rng.int(...HOME_PANES);
  const upper = jittered(rng, HOME_UPPER_MM);
  for (const [side, range] of Object.entries(HOME_UPPER)) {
    const run = runOf(kit, Number(side));
    if (run) groupedWindow(kit, run, alongRange(run, range), upper, Number(side) === 1 ? 2 : upperPanes, depth);
  }
  const lowerPanes = rng.int(...HOME_PANES);
  const lower = jittered(rng, HOME_LOWER_MM);
  for (const [side, range] of Object.entries(HOME_LOWER)) {
    const run = runOf(kit, Number(side));
    if (run) groupedWindow(kit, run, alongRange(run, range), lower, Number(side) === 0 ? 2 : lowerPanes, depth);
  }
  for (const hook of HOME_HOOKS) hookNiche(kit, hook);
  // Roof hut and rail, only with nothing standing on top
  if (kit.variant.crown !== 0) homeRoof(kit);
}

// Stair hut in a back corner and a rail round the roof edge, drawn only
export function homeRoof(kit) {
  const { rng, H, inset } = kit;
  const far = CELL_MM - inset;
  const [least, most, tall, eave] = HOME_HUT_MM;
  const side = rng.range(least, most);
  const corner = rng.int(0, 2);
  const [near, back] = [inset + HOME_TRAY_MM[0], far - HOME_TRAY_MM[0] - side];
  const [hutX, hutY] = [[near, near], [near, back], [back, near]][corner];
  const floor = H - HOME_TRAY_MM[1];
  kit.add('concreteStub', box(hutX, hutY, floor - SINK_MM, hutX + side, hutY + side, H + tall));
  kit.add('concreteStub', box(hutX - eave, hutY - eave, H + tall, hutX + side + eave, hutY + side + eave, H + tall + eave));
  // Hut door toward the roof's middle
  const [doorHalf, doorTall] = HOME_HUT_DOOR_MM;
  const middleX = hutX + side / 2;
  const facesUp = corner === 1;
  const doorY = facesUp ? hutY - PROUD_MM : hutY + side;
  kit.add('darkStub', box(middleX - doorHalf, Math.min(doorY, doorY + PROUD_MM), H, middleX + doorHalf, Math.max(doorY, doorY + PROUD_MM) + SINK_MM, H + doorTall));
  // Rail posts and a top bar along every edge the hut leaves open
  const [railTall, bar, post] = HOME_RAIL_MM;
  const posts = rng.int(...HOME_RAIL_POSTS);
  const edge = inset + HOME_TRAY_MM[0] / 2;
  const top = H + railTall;
  const span = [edge, CELL_MM - edge];
  const lines = [
    { fixed: edge, axis: 0 }, { fixed: CELL_MM - edge, axis: 0 },
    { fixed: edge, axis: 1 }, { fixed: CELL_MM - edge, axis: 1 },
  ];
  const inHut = (x, y) => x > hutX - post - bar && x < hutX + side + post + bar && y > hutY - post - bar && y < hutY + side + post + bar;
  for (const line of lines) {
    const point = (along) => (line.axis === 0 ? [along, line.fixed] : [line.fixed, along]);
    // Rail runs only where the hut leaves the edge open
    const free = [];
    for (let at = span[0]; at <= span[1] + 1e-9; at += (span[1] - span[0]) / 40) if (!inHut(...point(at))) free.push(at);
    if (free.length < 2) continue;
    const [from, to] = [free[0], free[free.length - 1]];
    const [ax, ay] = point(from);
    const [bx, by] = point(to);
    kit.add('steelStub', box(Math.min(ax, bx) - bar, Math.min(ay, by) - bar, top - bar * 2, Math.max(ax, bx) + bar, Math.max(ay, by) + bar, top));
    for (let index = 0; index < posts; index++) {
      const [px, py] = point(from + ((to - from) * index) / (posts - 1));
      kit.add('steelStub', box(px - post, py - post, H - SINK_MM, px + post, py + post, top - bar));
    }
  }
}

// The made-over Studio: one compact block, small windows, a door set into the wall
export function newStudio(kit) {
  const { rng, H, inset } = kit;
  kit.slab('concrete', inset, 0, H);
  const [trayWall, trayDepth] = STUDIO_TRAY_MM;
  kit.carve(inset + trayWall, H - trayDepth, H + CUT_PAST_MM);
  // Door recess on side 0, low, under the high ports
  const front = runOf(kit, DOOR_SIDE.studio);
  const [doorAlong, doorDepth, doorMargin] = STUDIO_DOOR_MM;
  const [doorU] = alongRange(front, [doorAlong, doorAlong]);
  const half = DOOR_HALF_MM + FRAME_MM + doorMargin;
  kit.cut(front.box(doorU - half, doorU + half, -CUT_PAST_MM, DOOR_TALL_MM + FRAME_MM + doorMargin, -CUT_PAST_MM, doorDepth));
  const set = { ...front, box: (u0, u1, v0, v1, w0, w1) => front.box(u0, u1, v0, v1, w0 + doorDepth, w1 + doorDepth) };
  doorLeaf(kit, set, doorU);
  // One modest window a face, its size and place rolled per look
  const [width, tall] = rng.pick(STUDIO_SIZES);
  const depth = rng.range(...WINDOW_DEPTH_MM);
  const hooded = rng.chance(STUDIO_HOOD_CHANCE);
  for (const [side, range] of Object.entries(STUDIO_WINDOW)) {
    const run = runOf(kit, Number(side));
    if (!run) continue;
    const [lowAlong, highAlong] = alongRange(run, range);
    const [lowV, highV] = STUDIO_HEIGHT_MM[side];
    const across = Math.min(width, highAlong - lowAlong);
    const up = Math.min(tall, highV - lowV);
    const u0 = lowAlong + rng.range(0, highAlong - lowAlong - across);
    const v0 = lowV + rng.range(0, highV - lowV - up);
    groupedWindow(kit, run, [u0, u0 + across], [v0, v0 + up], 1, depth);
    if (hooded) {
      const [thick, reach, past] = STUDIO_HOOD_MM;
      kit.add('concreteStub', run.box(u0 - past, u0 + across + past, v0 + up, v0 + up + thick, -reach, SINK_MM));
    }
  }
  for (const hook of STUDIO_HOOKS) hookNiche(kit, hook);
}
