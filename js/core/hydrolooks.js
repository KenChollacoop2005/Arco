import { CELL_MM, PLOT_BED } from '../config.js';
import { box, prism, prismZ, cyl } from './kit.js';
import { makeRng, mixSeed } from './rng.js';
import { plotLook, plotPortSpots, bridgeBedSpan, lookOf, basicPlotOf } from './plots.js';

// Hydroponic looks from Run M8: PVC tables, the two-sided bridge version, link stubs and grow lights
const PAVE_MM = 2.5; // paving height under hydroponics
const EDGE_MM = CELL_MM / 2; // cell edge from its centre
export const PVC_LOOK_ERA = 3; // first look era that may roll the PVC table look
const PVC_SALT = 0x9c01; // keeps the PVC roll apart from the vessel roll
const PVC_SHARE = 0.25; // draft: chance a new hydroponic is the PVC table setup
const PVC_PIPE_MM = { hydro: [1.0, 0.6], hydrofull: [0.9, 0.55] }; // pipe radius and how far its centre sits under the plants
const PVC_TABLE_MM = [0.35, 0.45, 0.6]; // table top thickness, leg half width, leg inset
const PVC_GAP_MM = 0.6; // gap between two tables
const PVC_TURN_DEG = { hydro: [2, 4], hydrofull: [0.8, 1.4] }; // how far the second table turns, home-made and neat
const PVC_CAP_MM = [0.4, 0.15]; // end cap length and extra radius
const PVC_HOLE_MM = 0.75; // plant hole radius
const FITTING_MM = [1.7, 1.2, 6.7]; // port post half width, depth and top
const SCRAPPY_FACE_MM = 8.0; // a Scrappy hydroponic's port face from its middle
const LINK_MM = [PAVE_MM + 1.3, 0.35, 0.14, 0.4, 0.55]; // link pipe centre height, pipe radius, wire radius, sink into the vessel, coupling half width across a tub gap
const TUBE_SIDES = 10; // facets round a pipe
export const SCRAPPY_LOOKS = ['crate', 'pool', 'tub', 'barrel', 'twin']; // vessel kinds, in the roll order plotbeds uses
export const BRIDGE_HYDRO_LOOKS = ['corrugated', 'barrels', 'sink', 'bathtub', 'crates', 'tank', 'gutters', 'trough', 'pvc']; // draft: two-sided looks on a bridge
const BRIDGE_HYDRO_SALT = 0xb4d0; // keeps the bridge look roll apart
const BH_ALONG_MM = 8.8; // containers run this far each way along the walkway
const BH_KEEP_MM = [0.4, 0.1]; // containers stay this far off the walkway edge and the railing
const BH_BOARD = ['woodDark', 0.25]; // boards each side stands on, and their thickness
const BH_TOP_MM = 5.7; // container rims stop here; linings and taps reach 0.15 more, under the 6 mm railing
const BH_RIM_MM = 0.4; // rim over the water
const BH_FEED_MM = [9.0, 10.4, 1.4, 10.6, 4.8]; // feed box along from, to, across from, to, top
const BH_LINK_MM = [0.35, 0.14, 9.6, 0.3]; // deck pipe radius, wire radius, where it crosses the walkway, how far it runs into a container's end
export const BH_PORT_MM = { water: 3.4, power: 8.2, z: 2.6 }; // port spots on the feed box: across offsets and height
const TARPS = ['tinBlue', 'paintTeal', 'paintRose']; // tarp lining colours
const ENAMELS = ['paintRose', 'concrete', 'tinGrey', 'paintTeal']; // old enamel colours
const PAINTS = ['rust', 'tinBlue', 'paintOchre']; // barrel paints
const LIGHT_MM = { post: 0.3, cord: 0.12, bulb: 0.35, corner: 9.1, rise: 7.5, arm: 0.2, rim: 9.8, hold: 0.25 }; // light post radius, cord half width, bulb, corner spot on the paving, height over the water, arm half width, post spot on a tank rim, how far a bridge post leans into its container
export const LIGHT_KINDS = { crate: 'string', pool: 'string', tub: 'bulb', twin: 'bulb', barrel: 'bulb', pvc: 'desk', tank: 'bar', pvcfull: 'bar', bridge: 'string' }; // draft: light each look shows when powered

// Round section in (a, b), counter-clockwise
const circle = (centerA, centerB, radius, sides = TUBE_SIDES) => Array.from({ length: sides }, (unused, step) => [centerA + radius * Math.cos((step / sides) * Math.PI * 2), centerB + radius * Math.sin((step / sides) * Math.PI * 2)]);
// Box turned about z round its own middle
const turnedBox = (centerX, centerY, turn, halfA, halfB, low, high) => {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return prism([centerX, centerY, 0], [cos, sin, 0], [-sin, cos, 0], [0, 0, 1], [[-halfA, -halfB], [halfA, -halfB], [halfA, halfB], [-halfA, halfB]], low, high);
};
// Level pipe along a turned direction, from and to measured from its origin
const turnedTube = (originX, originY, turn, across, z, radius, from, to) => {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return prism([originX, originY, 0], [-sin, cos, 0], [0, 0, 1], [cos, sin, 0], circle(across, z, radius), from, to);
};
// Straight rod between two points, square section
export function rod(from, to, half) {
  const span = to.map((value, axis) => value - from[axis]);
  const length = Math.hypot(...span);
  const along = span.map((value) => value / length);
  const flat = Math.hypot(along[0], along[1]);
  const across = flat > 1e-6 ? [-along[1] / flat, along[0] / flat, 0] : [1, 0, 0];
  const up = [across[1] * along[2] - across[2] * along[1], across[2] * along[0] - across[0] * along[2], across[0] * along[1] - across[1] * along[0]];
  return prism(from, across, up, along, [[-half, -half], [half, -half], [half, half], [-half, half]], 0, length);
}

// True when a hydroponic of this look seed and era is the PVC table setup
export const isPvcLook = (seed, era) => (era || 0) >= PVC_LOOK_ERA && makeRng(mixSeed(seed >>> 0, PVC_SALT)).chance(PVC_SHARE);

// One table with its legs; turn about its middle
function table(kit, [x, y], turn, [halfA, halfB], top, tops, legs) {
  const [thick, leg, inset] = PVC_TABLE_MM;
  kit.add(tops, turnedBox(x, y, turn, halfA, halfB, top - thick, top));
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  for (const [signA, signB] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const [a, b] = [signA * (halfA - inset), signB * (halfB - inset)];
    kit.add(legs, turnedBox(x + a * cos - b * sin, y + a * sin + b * cos, turn, leg, leg, PAVE_MM - 0.05, top - thick + 0.05));
  }
}

// PVC pipes with plant holes on one big table or two (the second turned a little): home-made on a Scrappy hydroponic, neat on the full one
// slots: across; face: port face from the middle; spots: [side, along share] of every port
export function pvcSetup(kit, type, look, [centerX, centerY], rng, face, spots) {
  const neat = type === 'hydrofull';
  const across = neat ? 3 : 2;
  const inner = look.half - look.wall;
  const pitch = (inner * 2) / across;
  const rows = Array.from({ length: across }, (unused, index) => -inner + (index + 0.5) * pitch);
  const [radius, under] = PVC_PIPE_MM[type];
  const pipeZ = look.soil - under;
  const top = pipeZ - radius;
  const halfA = face - FITTING_MM[1] - 0.3;
  const reach = halfA - PVC_CAP_MM[0];
  const edge = rows[rows.length - 1] + radius + PVC_TABLE_MM[2];
  const tones = neat ? ['steel', 'steel'] : [rng.pick(['woodPale', 'tinGrey', 'wood']), rng.pick(['woodGrey', 'tinBlue', 'woodDark'])];
  const legs = neat ? ['steel', 'steel'] : [rng.pick(['steel', 'woodDark']), rng.pick(['steel', 'woodDark', 'rust'])];
  const two = rng.chance(0.5);
  // Rows each table carries: all on one, or split at the widest gap
  const split = two ? Math.ceil(rows.length / 2) : rows.length;
  const groups = two ? [rows.slice(0, split), rows.slice(split)] : [rows];
  const turnRange = PVC_TURN_DEG[type];
  groups.forEach((carried, index) => {
    const low = index === 0 ? -edge : (rows[split - 1] + rows[split]) / 2 + PVC_GAP_MM / 2;
    const high = index === groups.length - 1 ? edge : (rows[split - 1] + rows[split]) / 2 - PVC_GAP_MM / 2;
    const middle = (low + high) / 2;
    const turn = index === 1 ? (rng.chance(0.5) ? 1 : -1) * rng.range(...turnRange) * (Math.PI / 180) : 0;
    const [x, y] = [centerX, centerY + middle];
    table(kit, [x, y], turn, [halfA, (high - low) / 2], top, tones[index], legs[index]);
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    for (const row of carried) {
      const offset = row - middle;
      kit.add('pvc', turnedTube(x, y, turn, offset, pipeZ, radius, -reach, reach));
      for (const end of [-1, 1]) kit.add('pvc', turnedTube(x, y, turn, offset, pipeZ, radius + PVC_CAP_MM[1], end > 0 ? reach - 0.05 : -reach - PVC_CAP_MM[0], end > 0 ? reach + PVC_CAP_MM[0] : -reach + 0.05));
      for (let column = 0; column < across; column++) {
        const along = -inner + (column + 0.5) * pitch;
        kit.add('holeStub', cyl(x + along * cos - offset * sin, y + along * sin + offset * cos, pipeZ + radius - 0.2, pipeZ + radius + 0.03, PVC_HOLE_MM, PVC_HOLE_MM, 10));
      }
      // Home-made: a wrap of tape on the pipe
      if (!neat && rng.chance(0.5)) {
        const at = rng.range(-reach * 0.6, reach * 0.6);
        kit.add('darkStub', turnedTube(x, y, turn, offset, pipeZ, radius + 0.06, at - 0.3, at + 0.3));
      }
    }
  });
  // A post under every port spot, from the paving: clean fittings or old cans
  const posts = neat ? ['pvc'] : ['paintTeal', 'tinBlue', 'paintOchre', 'rust'];
  for (const [side, share] of spots) {
    const [normalX, normalY] = [[1, 0], [0, 1], [-1, 0], [0, -1]][side];
    const along = (share - 0.5) * CELL_MM;
    const [x, y] = [centerX + normalX * (face - FITTING_MM[1] / 2) - normalY * along, centerY + normalY * (face - FITTING_MM[1] / 2) + normalX * along];
    const [halfX, halfY] = normalX !== 0 ? [FITTING_MM[1] / 2, FITTING_MM[0]] : [FITTING_MM[0], FITTING_MM[1] / 2];
    kit.add(rng.pick(posts), box(x - halfX, y - halfY, PAVE_MM - 0.05, x + halfX, y + halfY, FITTING_MM[2]));
  }
}

// Port spots of a plot type as [side, along share]
export const portSpotsOf = (type) => plotPortSpots(type).map(([, side, share]) => [side, share]);

// Pipe and wire from a Scrappy vessel's base to the cell edge on each linked side; the neighbour draws the other half
// gap: the vessel is two tubs split along local x, so a coupling bridges their gap on the y sides
export function linkStubs(kit, mask, [centerX, centerY], gap = false) {
  const [z, pipe, wire, sink] = LINK_MM;
  for (let side = 0; side < 4; side++) {
    if (!(mask & (1 << side))) continue;
    const [normalX, normalY] = [[1, 0], [0, 1], [-1, 0], [0, -1]][side];
    const turn = Math.atan2(normalY, normalX);
    if (gap && normalY !== 0) kit.add('linePipeStub', box(centerX - LINK_MM[4], centerY + normalY * (SCRAPPY_FACE_MM - sink - 0.8), z - pipe - 0.1, centerX + LINK_MM[4], centerY + normalY * (SCRAPPY_FACE_MM - 0.2), z + pipe + 0.1));
    kit.add('linePipeStub', turnedTube(centerX, centerY, turn, 0, z, pipe, SCRAPPY_FACE_MM - sink, EDGE_MM));
    kit.add('darkStub', turnedTube(centerX, centerY, turn, 0, z + pipe + wire - 0.04, wire, SCRAPPY_FACE_MM - sink, EDGE_MM));
  }
}

// A two-sided Scrappy hydroponic's plan: look, the side and end its feed box is on, container span across
export function bridgeHydroPlan(seed, share) {
  const rng = makeRng(mixSeed(seed >>> 0, BRIDGE_HYDRO_SALT));
  const look = BRIDGE_HYDRO_LOOKS[rng.int(0, BRIDGE_HYDRO_LOOKS.length - 1)];
  const side = rng.chance(0.5) ? 1 : -1;
  const end = rng.chance(0.5) ? 1 : -1;
  const [inEdge, railFace] = bridgeBedSpan(share);
  return { look, side, end, span: [inEdge + BH_KEEP_MM[0], railFace - BH_KEEP_MM[1]], seed: rng.int(0, 0xffff) };
}

// Port spots of a two-sided Scrappy hydroponic in its own frame: water and power side by side on the feed box's end
export function bridgeHydroPorts(seed, share, axis) {
  const plan = bridgeHydroPlan(seed, share);
  const spot = (across) => {
    const [along, side] = [plan.end * BH_FEED_MM[1], plan.side * across];
    const [x, y] = axis === 0 ? [EDGE_MM + along, EDGE_MM + side] : [EDGE_MM + side, EDGE_MM + along];
    return { position: [x, y, BH_PORT_MM.z], normal: axis === 0 ? [plan.end, 0, 0] : [0, plan.end, 0] };
  };
  return { water: spot(BH_PORT_MM.water), power: spot(BH_PORT_MM.power) };
}

// A Scrappy hydroponic on a bridge arch: a container against each railing, ports together on one side's feed box,
// and a pipe and wire along the deck between the two containers
export function bridgeHydro(kit, seed, axis, share) {
  const own = plotLook('hydro', seed);
  const plan = bridgeHydroPlan(seed, share);
  const rng = makeRng(plan.seed);
  const [[centerX, centerY]] = kit.cellCenters();
  const water = own.soil;
  const rim = Math.min(BH_TOP_MM, water + BH_RIM_MM);
  const [low, high] = plan.span;
  const middle = (low + high) / 2;
  const half = (high - low) / 2;
  const length = BH_ALONG_MM;
  const slotAlong = (own.half - own.wall) / 2;
  const at = (along, across) => (axis === 0 ? [centerX + along, centerY + across] : [centerX + across, centerY + along]);
  // A box in walkway terms: along and across ranges, any order
  const part = (group, [alongA, alongB], [acrossA, acrossB], bottom, top, cut = false) => {
    const [first, second] = [at(alongA, acrossA), at(alongB, acrossB)];
    const shape = box(Math.min(first[0], second[0]), Math.min(first[1], second[1]), bottom, Math.max(first[0], second[0]), Math.max(first[1], second[1]), top);
    if (cut) kit.cut(shape, group);
    else kit.add(group, shape);
  };
  const round = (group, along, across, bottom, top, radius, cut = false) => {
    const [x, y] = at(along, across);
    const shape = cyl(x, y, bottom, top, radius, radius, 16);
    if (cut) kit.cut(shape, group);
    else kit.add(group, shape);
  };
  const tubeAlong = (group, across, z, radius, from, to) => {
    const [x, y] = at(0, across);
    kit.add(group, turnedTube(x, y, axis === 0 ? 0 : Math.PI / 2, 0, z, radius, from, to));
  };
  // A rounded slab in walkway terms
  const rounded = (group, [alongA, alongB], [acrossA, acrossB], bottom, top, bend, cut = false) => {
    const points = [];
    const [a0, a1, c0, c1] = [Math.min(alongA, alongB), Math.max(alongA, alongB), Math.min(acrossA, acrossB), Math.max(acrossA, acrossB)];
    const corners = [[a1 - bend, c1 - bend, 0], [a0 + bend, c1 - bend, 1], [a0 + bend, c0 + bend, 2], [a1 - bend, c0 + bend, 3]];
    for (const [ca, cc, quarter] of corners) for (let step = 0; step <= 3; step++) {
      const angle = ((quarter + step / 3) * Math.PI) / 2;
      points.push(at(ca + bend * Math.cos(angle), cc + bend * Math.sin(angle)));
    }
    const shape = prismZ(axis === 0 ? points : [...points].reverse(), bottom, top);
    if (cut) kit.cut(shape, group);
    else kit.add(group, shape);
  };
  // Corrugated walls: a tub with ribs on its walkway face
  const corrugated = (sign, from, to) => {
    const tin = rng.pick(['tinGrey', 'tinBlue', 'rust']);
    for (const offset of [-half + 0.8, half - 0.8]) part('woodDark', [from, to], [sign * (middle + offset - 0.4), sign * (middle + offset + 0.4)], 0, 0.45);
    part(tin, [from, to], [sign * low, sign * high], 0.45, rim);
    part(tin, [from + 0.3, to - 0.3], [sign * (low + 0.3), sign * (high - 0.3)], 0.75, rim + 1, true);
    part('water', [from + 0.3, to - 0.3], [sign * (low + 0.3), sign * (high - 0.3)], 0.75, water);
    for (let rib = from + 0.5; rib < to - 0.3; rib += 0.9) part(tin, [rib - 0.15, rib + 0.15], [sign * (low - 0.15), sign * (low + 0.05)], 0.45, rim);
    return { bottomAt: () => 0.45 };
  };
  // A box lined with tarp, its flap folded over the walkway rim
  const crate = (sign, from, to, wood) => {
    const tarp = rng.pick(TARPS);
    part(wood, [from, to], [sign * low, sign * high], 0, rim);
    part(wood, [from + 0.35, to - 0.35], [sign * (low + 0.35), sign * (high - 0.35)], 0.35, rim + 1, true);
    for (const z of [rim * 0.33, rim * 0.66]) part('woodDark', [from + 0.2, to - 0.2], [sign * (low - 0.08), sign * (low + 0.02)], z - 0.06, z + 0.06);
    const lining = [sign * (low + 0.35), sign * (high - 0.35)];
    part(tarp, [from + 0.35, to - 0.35], [lining[0], lining[0] + sign * 0.2], 0.35, rim + 0.15);
    part(tarp, [from + 0.35, to - 0.35], [lining[1] - sign * 0.2, lining[1]], 0.35, rim + 0.15);
    part(tarp, [from + 0.35, from + 0.55], lining, 0.35, rim + 0.15);
    part(tarp, [to - 0.55, to - 0.35], lining, 0.35, rim + 0.15);
    part(tarp, [from + 0.6, to - 0.6], [sign * (low - 0.2), sign * (low + 0.35)], rim, rim + 0.12);
    part('water', [from + 0.55, to - 0.55], [sign * (low + 0.55), sign * (high - 0.55)], 0.35, water);
    return { bottomAt: () => 0 };
  };
  const looks = {
    corrugated: (sign) => corrugated(sign, -length, length),
    barrels(sign) {
      const count = rng.int(2, 3);
      const radius = Math.min(half, length / count - 0.15);
      // The end barrels reach the container ends, the rest spread evenly between
      const centres = Array.from({ length: count }, (unused, index) => -length + radius + (index * (2 * (length - radius))) / (count - 1));
      for (let index = 0; index < count; index++) {
        const along = centres[index];
        const paint = rng.pick(PAINTS);
        round(paint, along, sign * middle, 0, rim, radius);
        // Hoops are drawn only; inside they sit hidden under the water
        for (const share of [0.3, 0.8]) round('steelStub', along, sign * middle, rim * share - 0.12, rim * share + 0.12, radius + 0.1);
        round(paint, along, sign * middle, 0.3, rim + 1, radius - 0.3, true);
        round('water', along, sign * middle, 0.3, water, radius - 0.3);
        if (index > 0) tubeAlong('linePipe', sign * middle, 0.8, 0.3, centres[index - 1] + radius - 0.3, along - radius + 0.3);
      }
      return { bottomAt: () => 0 };
    },
    sink(sign) {
      const flip = rng.chance(0.5) ? 1 : -1;
      const [sinkFrom, sinkTo] = flip > 0 ? [length - 6, length] : [-length, -length + 6];
      const enamel = rng.pick(ENAMELS);
      const base = rim - 1.8;
      for (const along of [sinkFrom + 0.6, sinkTo - 0.6]) for (const across of [low + 0.6, high - 0.6]) part('steel', [along - 0.25, along + 0.25], [sign * (across - 0.25), sign * (across + 0.25)], 0, base + 0.05);
      part(enamel, [sinkFrom, sinkTo], [sign * low, sign * high], base, rim);
      part(enamel, [sinkFrom + 0.35, sinkTo - 0.35], [sign * (low + 0.35), sign * (high - 0.35)], base + 0.3, rim + 1, true);
      part('water', [sinkFrom + 0.35, sinkTo - 0.35], [sign * (low + 0.35), sign * (high - 0.35)], base + 0.3, water);
      const tapAlong = (sinkFrom + sinkTo) / 2;
      part('steel', [tapAlong - 0.25, tapAlong + 0.25], [sign * (high - 0.3), sign * (high + 0.05)], rim - 0.1, rim + 0.12);
      const [tubFrom, tubTo] = flip > 0 ? [-length, length - 6.3] : [-length + 6.3, length];
      corrugated(sign, tubFrom, tubTo);
      return { bottomAt: (end) => (end === flip ? base : 0.45) };
    },
    bathtub(sign) {
      const enamel = rng.pick(ENAMELS);
      const feet = 0.6;
      for (const along of [-length + 1.2, length - 1.2]) for (const across of [low + 1, high - 1]) part('steel', [along - 0.35, along + 0.35], [sign * (across - 0.35), sign * (across + 0.35)], 0, feet + 0.1);
      rounded(enamel, [-length, length], [sign * low, sign * high], feet, rim, 1.4);
      rounded(enamel, [-length + 0.45, length - 0.45], [sign * (low + 0.45), sign * (high - 0.45)], feet + 0.4, rim + 1, 1.0, true);
      rounded('water', [-length + 0.45, length - 0.45], [sign * (low + 0.45), sign * (high - 0.45)], feet + 0.4, water, 1.0);
      const end = rng.chance(0.5) ? 1 : -1;
      part('steel', [end * (length - 0.45) - 0.2, end * (length - 0.45) + 0.2], [sign * (middle - 0.2), sign * (middle + 0.2)], rim - 0.1, rim + 0.05);
      return { bottomAt: () => feet };
    },
    crates(sign) {
      crate(sign, -length, -0.15, rng.pick(['woodPale', 'wood']));
      return crate(sign, 0.15, length, rng.pick(['woodPale', 'wood', 'woodGrey']));
    },
    tank(sign) {
      part(rng.pick(['woodDark', 'steel']), [-length, length], [sign * low, sign * high], 0, 0.5);
      rounded('pvc', [-length + 0.2, length - 0.2], [sign * (low + 0.2), sign * (high - 0.2)], 0.5, rim, 1.0);
      rounded('pvc', [-length + 0.5, length - 0.5], [sign * (low + 0.5), sign * (high - 0.5)], 0.8, rim + 1, 0.7, true);
      rounded('water', [-length + 0.5, length - 0.5], [sign * (low + 0.5), sign * (high - 0.5)], 0.8, water, 0.7);
      for (let bar = -length + 1.2; bar <= length - 1.1; bar += 2.4) part('steel', [bar - 0.1, bar + 0.1], [sign * (low + 0.05), sign * (low + 0.3)], 0.5, rim);
      part('steel', [-length + 0.6, length - 0.6], [sign * (low + 0.05), sign * (low + 0.3)], rim - 0.25, rim);
      return { bottomAt: () => 0 };
    },
    gutters(sign) {
      const tin = rng.pick(['tinGrey', 'paintOchre', 'tinBlue']);
      const bottom = water - 1.3;
      const [from, to] = [middle - 1.4, middle + 1.4];
      part(tin, [-length, length], [sign * from, sign * to], bottom, rim);
      part(tin, [-length + 0.2, length - 0.2], [sign * (from + 0.2), sign * (to - 0.2)], bottom + 0.2, rim + 1, true);
      part('water', [-length + 0.2, length - 0.2], [sign * (from + 0.2), sign * (to - 0.2)], bottom + 0.2, water);
      for (const edge of [from, to]) part(tin, [-length, length], [sign * (edge - 0.12), sign * (edge + 0.12)], rim - 0.1, rim + 0.1);
      const brackets = rng.int(3, 4);
      for (let index = 0; index < brackets; index++) {
        const along = -length + 0.8 + (index * (2 * length - 1.6)) / (brackets - 1);
        part('steel', [along - 0.25, along + 0.25], [sign * (middle - 0.25), sign * (middle + 0.25)], 0, bottom - 0.25);
        part('steel', [along - 0.25, along + 0.25], [sign * (from - 0.2), sign * (to + 0.2)], bottom - 0.3, bottom + 0.02);
      }
      return { bottomAt: () => bottom };
    },
    trough(sign) {
      const tone = rng.pick(['tinGrey', 'woodGrey', 'concrete']);
      const legTop = 1.6;
      for (const along of [-length + 0.8, length - 0.8]) for (const across of [middle - 1.6, middle + 1.6]) part('woodDark', [along - 0.3, along + 0.3], [sign * (across - 0.3), sign * (across + 0.3)], 0, legTop + 0.05);
      // Sloped sides: narrow at the foot, the full width at the rim
      const profile = (inset, bottom, top) => [[sign * (middle - 2 + inset), bottom], [sign * (middle + 2 - inset), bottom], [sign * (high - inset), top], [sign * (low + inset), top]];
      const sweep = (group, poly, from, to, cut = false) => {
        const ordered = sign > 0 ? poly : [...poly].reverse();
        const shape = axis === 0 ? prism([centerX, centerY, 0], [0, 1, 0], [0, 0, 1], [1, 0, 0], ordered, from, to) : prism([centerX, centerY, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0], [...ordered].reverse(), from, to);
        if (cut) kit.cut(shape, group);
        else kit.add(group, shape);
      };
      sweep(tone, profile(0, legTop, rim), -length, length);
      sweep(tone, profile(0.3, legTop + 0.3, rim + 1), -length + 0.3, length - 0.3, true);
      const share = (water - legTop - 0.3) / (rim + 1 - legTop - 0.3);
      const inner = profile(0.3, legTop + 0.3, rim + 1);
      const wet = [inner[0], inner[1], [inner[1][0] + (inner[2][0] - inner[1][0]) * share, water], [inner[0][0] + (inner[3][0] - inner[0][0]) * share, water]];
      sweep('water', wet, -length + 0.3, length - 0.3);
      return { bottomAt: () => legTop };
    },
    pvc(sign, onTable) {
      if (!onTable) return crate(sign, -length, length, rng.pick(['wood', 'woodPale']));
      const radius = 1.0;
      const pipeZ = water - 0.6;
      const top = pipeZ - radius;
      part('steel', [-length, length], [sign * low, sign * high], top - 0.3, top);
      for (const along of [-length + 0.6, length - 0.6]) for (const across of [low + 0.6, high - 0.6]) part('steel', [along - 0.25, along + 0.25], [sign * (across - 0.25), sign * (across + 0.25)], 0, top - 0.25);
      const reach = length - 0.4;
      tubeAlong('pvc', sign * middle, pipeZ, radius, -reach, reach);
      for (const end of [-1, 1]) tubeAlong('pvc', sign * middle, pipeZ, radius + 0.15, end > 0 ? reach - 0.05 : -reach - 0.4, end > 0 ? reach + 0.4 : -reach + 0.05);
      for (const along of [-slotAlong, slotAlong]) {
        const [x, y] = at(along, sign * middle);
        kit.add('holeStub', cyl(x, y, pipeZ + radius - 0.2, pipeZ + radius + 0.03, PVC_HOLE_MM, PVC_HOLE_MM, 10));
      }
      return { bottomAt: () => top - 0.3 };
    },
  };
  const tableSide = rng.chance(0.5) ? 1 : -1;
  // Old boards under each side tie its containers into one piece
  for (const sign of [-1, 1]) part(BH_BOARD[0], [-length, length], [sign * low, sign * high], 0, BH_BOARD[1]);
  const bottoms = new Map([-1, 1].map((sign) => [sign, looks[plan.look](sign, sign === tableSide)]));
  // Feed box on one side's end, the ports side by side on its end face
  const [feedFrom, feedTo, feedIn, feedOut, feedTop] = BH_FEED_MM;
  const { end, side } = plan;
  part('steel', [end * feedFrom, end * feedTo], [side * feedIn, side * feedOut], 0, feedTop);
  // Pipe and wire along the deck from the feed box, across the walkway, into the base of each container's end
  const [pipe, wire] = [BH_LINK_MM[0], BH_LINK_MM[1]];
  const run = end * BH_LINK_MM[2];
  const into = end * (length - BH_LINK_MM[3]);
  const lay = (group, radius, z) => {
    const [x, y] = at(run, 0);
    kit.add(group, turnedTube(x, y, axis === 0 ? Math.PI / 2 : 0, 0, z, radius, Math.min(side * (feedIn + 0.2), -side * middle), Math.max(side * (feedIn + 0.2), -side * middle)));
    for (const sign of [-1, 1]) {
      const reach = sign === side ? end * feedFrom + end * 0.05 : run;
      tubeAlong(group, sign * middle, z, radius, Math.min(reach, into), Math.max(reach, into));
    }
  };
  lay('linePipe', pipe, pipe);
  lay('darkStub', wire, 2 * pipe + wire - 0.05);
  round('linePipe', run, -side * middle, 0, 2 * pipe, pipe + 0.08);
  for (const sign of [-1, 1]) {
    const bottom = bottoms.get(sign).bottomAt(end);
    if (bottom > 2 * pipe - 0.3) round('linePipe', into, sign * middle, 0, bottom + 0.3, pipe);
  }
}

// Light fixture a powered hydroponic shows, in its own frame; drawn only, never printed
// instance: the placed plot with its look and bridge fields; returns {kind, ops}
export function hydroLight(instance) {
  const basic = basicPlotOf(instance);
  if (!basic || (basic.plot !== 'hydro' && basic.plot !== 'hydrofull')) return null;
  const seed = lookOf(instance) ?? instance.seed;
  const look = plotLook(basic.plot, seed);
  const era = instance.le || 0;
  const ops = [];
  const add = (group, shape) => ops.push({ group, shape });
  const [centerX, centerY] = [EDGE_MM, EDGE_MM];
  const { post: postMm, cord, bulb: bulbMm, corner, arm } = LIGHT_MM;
  const top = look.soil + LIGHT_MM.rise;
  // A level bar between two points, square section
  const bar = (group, [x0, y0], [x1, y1], z, half) => add(group, box(Math.min(x0, x1) - (x0 === x1 ? half : 0), Math.min(y0, y1) - (y0 === y1 ? half : 0), z - half, Math.max(x0, x1) + (x0 === x1 ? half : 0), Math.max(y0, y1) + (y0 === y1 ? half : 0), z + half));
  const bulb = (x, y, z) => {
    add('darkStub', box(x - cord, y - cord, z - 0.6, x + cord, y + cord, z));
    add('lamp', cyl(x, y, z - 0.6 - bulbMm * 2, z - 0.58, bulbMm, bulbMm * 0.7, 8));
  };
  const post = (x, y, from, to) => add('steelStub', cyl(x, y, from, to, postMm, postMm, 8));
  // A string of lights strung tight between two post tops, bulbs hung along it
  const string = (first, second, z, bulbs = 3) => {
    bar('darkStub', first, second, z, cord);
    for (let index = 1; index <= bulbs; index++) {
      const share = index / (bulbs + 1);
      bulb(first[0] + (second[0] - first[0]) * share, first[1] + (second[1] - first[1]) * share, z);
    }
  };
  if (instance.bp) {
    const plan = bridgeHydroPlan(seed, instance.bw);
    const axis = instance.bp - 1;
    const middle = (plan.span[0] + plan.span[1]) / 2;
    const along = -plan.end * (BH_ALONG_MM + postMm - LIGHT_MM.hold);
    const at = (across) => (axis === 0 ? [centerX + along, centerY + across] : [centerX + across, centerY + along]);
    // Posts against the far ends of both containers, their middles on the containers' rims
    const lift = 2 * (Math.min(BH_TOP_MM, look.soil + BH_RIM_MM) - 0.3);
    for (const sign of [-1, 1]) post(...at(sign * middle), 0, lift);
    string(at(-middle), at(middle), lift - 0.15);
    return { kind: LIGHT_KINDS.bridge, ops };
  }
  const kind = basic.plot === 'hydrofull' ? (isPvcLook(seed, era) ? LIGHT_KINDS.pvcfull : LIGHT_KINDS.tank) : isPvcLook(seed, era) ? LIGHT_KINDS.pvc : LIGHT_KINDS[SCRAPPY_LOOKS[makeRng(look.wearSeed).int(0, SCRAPPY_LOOKS.length - 1)]];
  const [left, right, far] = [centerX - corner, centerX + corner, centerY + corner];
  if (kind === 'string') {
    for (const x of [left, right]) post(x, far, PAVE_MM - 0.05, top);
    string([left, far], [right, far], top - 0.15);
  } else if (kind === 'bulb') {
    // A bent post with one bulb under a tin shade over the bed
    post(left, far, PAVE_MM - 0.05, top);
    const reach = [centerX - corner * 0.4, centerY + corner * 0.4];
    bar('steelStub', [left, far], [reach[0], far], top - 0.2, arm);
    bar('steelStub', [reach[0], far], reach, top - 0.2, arm);
    bulb(reach[0], reach[1], top - 0.2);
    add('steelStub', cyl(reach[0], reach[1], top - 0.8, top - 0.3, 1.0, 0.3, 10));
  } else if (kind === 'desk') {
    // An old desk lamp on a crate in the corner, its head over the pipes
    const [x, y] = [left + 0.6, far - 0.6];
    const crateTop = PAVE_MM + 3.2;
    add('woodStub', box(x - 1.3, y - 1.3, PAVE_MM - 0.05, x + 1.3, y + 1.3, crateTop));
    add('darkStub', cyl(x, y, crateTop - 0.02, crateTop + 0.25, 0.9, 0.8, 10));
    const high = crateTop + 3.6;
    add('darkStub', box(x - 0.15, y - 0.15, crateTop + 0.2, x + 0.15, y + 0.15, high + 0.15));
    const head = [x + 3.4, y - 3.4];
    bar('darkStub', [x, y], [head[0], y], high, 0.15);
    bar('darkStub', [head[0], y], head, high, 0.15);
    add('darkStub', cyl(head[0], head[1], high - 1.0, high + 0.05, 1.1, 0.35, 10));
    add('lamp', cyl(head[0], head[1], high - 1.05, high - 0.95, 0.95, 0.95, 10));
  } else if (kind === 'bar' && basic.plot === 'hydrofull' && !isPvcLook(seed, era)) {
    // A grow-light bar on two posts standing on the tank rim
    const rimTop = PLOT_BED.hydrofull.top;
    for (const sign of [-1, 1]) post(centerX + sign * LIGHT_MM.rim, centerY, rimTop - 0.3, top + 0.25);
    add('steelStub', box(centerX - LIGHT_MM.rim, centerY - 0.7, top - 0.5, centerX + LIGHT_MM.rim, centerY + 0.7, top + 0.25));
    add('growLamp', box(centerX - LIGHT_MM.rim + 1.2, centerY - 0.55, top - 0.65, centerX + LIGHT_MM.rim - 1.2, centerY + 0.55, top - 0.48));
  } else {
    // A grow-light bar on a gantry over the bed
    for (const x of [left, right]) {
      post(x, far, PAVE_MM - 0.05, top + 0.2);
      bar('steelStub', [x, far], [x, centerY], top, arm);
    }
    add('steelStub', box(left, centerY - 0.7, top - 0.5, right, centerY + 0.7, top + 0.25));
    add('growLamp', box(left + 1.2, centerY - 0.55, top - 0.65, right - 1.2, centerY + 0.55, top - 0.48));
  }
  return { kind, ops };
}
