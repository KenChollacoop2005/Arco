import { CELL_MM, PLOT_BED } from '../config.js';
import { box, prism, prismZ, cyl } from './kit.js';
import { makeRng } from './rng.js';
import { plotLook, plotPortSpots, bridgeBedSpan, lookOf, basicPlotOf } from './plots.js';
import { isPvcLook, PVC_PIPE_MM, bridgeHydroPlanOf, pvcLayout, BH_ALONG_MM } from './hydroplan.js';

export { isPvcLook, PVC_LOOK_ERA, BRIDGE_HYDRO_LOOKS } from './hydroplan.js';

// Hydroponic looks from Run M8: PVC tables, the two-sided bridge version, link stubs and grow lights
// Run M9B: no paving, posts or feed box; containers stand on the surface
// Run M10: ports sit on a container face, as on planters; PVC tables get a small tank or box only where a port shows
const EDGE_MM = CELL_MM / 2; // cell edge from its centre
const PVC_TABLE_MM = [0.35, 0.45, 0.6]; // table top thickness, leg half width, leg inset
const PVC_CAP_MM = [0.4, 0.15]; // end cap length and extra radius
const PVC_HOLE_MM = 0.75; // plant hole radius
const PVC_RISER_IN_MM = [1.5, 1.2]; // a feed rises this far inside a table's end and its long edge
const PVC_INTO_MM = 0.3; // a neat feed runs this far into its pipe
const PVC_STRETCHER_MM = [0.25, 0.9]; // bar tying two tables' legs: half thickness and height
const SCRAPPY_FACE_MM = 8.0; // a Scrappy hydroponic's vessel face from its middle
const PORT_END_MM = { low: 1.2, pipe: 0.35, wire: 0.14, sink: 0.4 }; // low run height, pipe and wire radius, how far a run sinks into its container
const CARRIER_MM = { into: 0.25, step: 0.05, tank: [1.8, 2.0, 4.4], box: [1.5, 1.6, 4.2], sink: 0.3, lid: [0.25, 0.2] }; // PVC port carriers: how far one tucks under the table edge so it prints with it, edge search step; water tank and power box half width, depth, top; how far a feed runs in; tank lid rise and inset
const WIRE_BESIDE_MM = PORT_END_MM.pipe + PORT_END_MM.wire + 0.02; // a link's wire runs this far beside its pipe
const COUPLING_MM = [0.55, 0.8, 0.2, 0.1]; // coupling over a twin tub gap: half width, reach in past the sink, stop short of the face, stand-off round the pipe
const TUBE_SIDES = 10; // facets round a pipe
export const SCRAPPY_LOOKS = ['crate', 'pool', 'tub', 'barrel', 'twin']; // vessel kinds, in the roll order plotbeds uses
const BH_TOP_MM = 5.7; // container rims stop here; linings and taps reach 0.15 more, under the 6 mm railing
const BH_RIM_MM = 0.4; // rim over the water
const BRIDGE_CARRIER_LOOKS = ['sink', 'gutters', 'pvc']; // bridge looks with no flat container end at the feed end: they get a small tank and box there (Run M10)
const BH_LINK_MM = [0.35, 0.14, 9.4, 0.3]; // deck pipe radius, wire radius, where it crosses the walkway, how far it runs into a container's end
const BH_JOINT_MM = [0.3, 0.5, 1.0]; // pipe tying two containers on one side: radius, reach into each wall, height over the higher floor
const DECOR_MM = { pad: [0.9, 1.4, 0.08], algae: [0.35, 0.7, 0.05], buoy: [0.55, 0.45], floater: [0.9, 0.45, 0.3] }; // spare container decor: lily pad radius range and thickness, algae blob radius range and thickness, buoy radius and rise, floater half length, half width, height
const TARPS = ['tinBlue', 'paintTeal', 'paintRose']; // tarp lining colours
const ENAMELS = ['paintRose', 'concrete', 'tinGrey', 'paintTeal']; // old enamel colours
const PAINTS = ['rust', 'tinBlue', 'paintOchre']; // barrel paints
const SIDE_NORMALS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // local sides east, north, west, south
const DESK_CRATE_TOP_MM = 5.7; // the desk lamp crate top over the ground
const LIGHT_MM = { post: 0.3, cord: 0.12, bulb: 0.35, corner: 9.1, rise: 7.5, arm: 0.2, rim: 9.8, hold: 0.25 }; // light post radius, cord half width, bulb, corner spot on the ground, height over the water, arm half width, post spot on a tank rim, how far a bridge post leans into its container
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
// Box from two corners in any order
const spanBox = ([x0, y0, z0], [x1, y1, z1]) => box(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1));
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

// Point a distance out along a side's normal and across along its tangent, from the middle
const sideAt = ([centerX, centerY], side, out, across) => {
  const [normalX, normalY] = SIDE_NORMALS[side];
  return [centerX + normalX * out - normalY * across, centerY + normalY * out + normalX * across];
};

// Draws with a part role stamped on every op, then puts the old role back
export function asRole(kit, role, draw) {
  const was = kit.role;
  kit.role = role;
  const result = draw();
  kit.role = was;
  return result;
}

// A pipe or wire through points [x, y, z]: level and upright runs, padded at each bend
function runPath(kit, group, points, radius) {
  for (let index = 1; index < points.length; index++) {
    const [from, to] = [points[index - 1], points[index]];
    const [padFrom, padTo] = [index > 1 ? radius : 0, index < points.length - 1 ? radius : 0];
    if (Math.abs(from[2] - to[2]) > 1e-6) {
      const [low, high] = from[2] < to[2] ? [from[2] - padFrom, to[2] + padTo] : [to[2] - padTo, from[2] + padFrom];
      kit.add(group, cyl(from[0], from[1], low, high, radius, radius, TUBE_SIDES));
      continue;
    }
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (length > 1e-6) kit.add(group, turnedTube(from[0], from[1], Math.atan2(to[1] - from[1], to[0] - from[0]), 0, from[2], radius, -padFrom, length + padTo));
  }
}

// PVC looks: a small water tank or power box beside the table at each shown port spot, fed from the table; the port sits on its face (Run M10)
// extent(side, across, width): where the tables end toward a side within a spot's width; shown: bits of spot indexes drawn, undefined draws all (the body ports are placed on)
export function portCarriers(kit, center, spots, { entry, extent, shown }) {
  spots.forEach(([type, side, share], index) => {
    if (shown !== undefined && !(shown & (1 << index))) return;
    const power = type === 'power';
    const across = (share - 0.5) * CELL_MM;
    const [half, depth, top] = power ? CARRIER_MM.box : CARRIER_MM.tank;
    const inner = extent(side, across, half) - CARRIER_MM.into;
    const [near, far] = [sideAt(center, side, inner, across - half), sideAt(center, side, inner + depth, across + half)];
    asRole(kit, 'container', () => kit.add(power ? 'tinGrey' : 'tinBlue', spanBox([near[0], near[1], 0], [far[0], far[1], top])));
    if (!power) {
      const [rise, inset] = CARRIER_MM.lid;
      const [lidNear, lidFar] = [sideAt(center, side, inner + inset, across - half + inset), sideAt(center, side, inner + depth - inset, across + half - inset)];
      asRole(kit, 'container', () => kit.add('tinBlue', spanBox([lidNear[0], lidNear[1], top - 0.05], [lidFar[0], lidFar[1], top + rise])));
    }
    const start = entry(side, across);
    const level = start[start.length - 1][2];
    const into = sideAt(center, side, inner + CARRIER_MM.sink, across);
    asRole(kit, power ? 'wire' : 'pipe', () => runPath(kit, power ? 'darkStub' : 'linePipeStub', [...start, [...into, level]], power ? PORT_END_MM.wire : PORT_END_MM.pipe));
  });
}

// Where a Scrappy vessel's runs start: low in its wall at each side's middle; a twin's tub gap gets a coupling on its y sides
export function vesselEntry(kit, center, twin) {
  const { low, sink, pipe } = PORT_END_MM;
  const [reach, inward, short, stand] = COUPLING_MM;
  if (twin) {
    for (const side of [1, 3]) {
      const [inner, outer] = [sideAt(center, side, SCRAPPY_FACE_MM - sink - inward, 0), sideAt(center, side, SCRAPPY_FACE_MM - short, 0)];
      asRole(kit, 'fitting', () => kit.add('linePipeStub', spanBox([inner[0] - reach, inner[1], low - pipe - stand], [outer[0] + reach, outer[1], low + pipe + stand])));
    }
  }
  return (side, across) => [[...sideAt(center, side, SCRAPPY_FACE_MM - sink, across), low]];
}

// One table with its legs on the ground; turn about its middle
function table(kit, [x, y], turn, [halfA, halfB], top, tops, legs) {
  const [thick, leg, inset] = PVC_TABLE_MM;
  asRole(kit, 'table', () => kit.add(tops, turnedBox(x, y, turn, halfA, halfB, top - thick, top)));
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  for (const [signA, signB] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const [a, b] = [signA * (halfA - inset), signB * (halfB - inset)];
    asRole(kit, 'support', () => kit.add(legs, turnedBox(x + a * cos - b * sin, y + a * sin + b * cos, turn, leg, leg, 0, top - thick + 0.05)));
  }
}

// PVC pipes with plant holes on one big table or two (the second turned a little): home-made on a Scrappy hydroponic, neat on the full one
// face: the tables' outer face from the middle; returns where the feed runs start, with extent(side): how far the tables reach toward a side
export function pvcSetup(kit, type, look, [centerX, centerY], rng, face) {
  const { neat, rows, radius, pipeZ, top, halfA, reach, edge, tones, legs, two, tables, holes } = pvcLayout(type, look, rng, face);
  const underside = top - PVC_TABLE_MM[0];
  const was = kit.role;
  kit.role = 'container';
  tables.forEach((entry, index) => {
    const [x, y] = [centerX, centerY + entry.middle];
    table(kit, [x, y], entry.turn, [halfA, (entry.high - entry.low) / 2], top, tones[index], legs[index]);
    for (const { offset, tape } of entry.pipes) {
      kit.add('pvc', turnedTube(x, y, entry.turn, offset, pipeZ, radius, -reach, reach));
      for (const end of [-1, 1]) kit.add('pvc', turnedTube(x, y, entry.turn, offset, pipeZ, radius + PVC_CAP_MM[1], end > 0 ? reach - 0.05 : -reach - PVC_CAP_MM[0], end > 0 ? reach + PVC_CAP_MM[0] : -reach + 0.05));
      if (tape !== null) kit.add('darkStub', turnedTube(x, y, entry.turn, offset, pipeZ, radius + 0.06, tape - 0.3, tape + 0.3));
    }
  });
  for (const { at: [holeX, holeY] } of holes) kit.add('holeStub', cyl(centerX + holeX, centerY + holeY, pipeZ + radius - 0.2, pipeZ + radius + 0.03, PVC_HOLE_MM, PVC_HOLE_MM, 10));
  kit.role = was;
  // Two tables: a bar from leg to leg at each end ties them into one piece
  if (two) {
    const [half, rise] = PVC_STRETCHER_MM;
    const legAt = (index, signA, signB) => {
      const entry = tables[index];
      const [a, b] = [signA * (halfA - PVC_TABLE_MM[2]), signB * ((entry.high - entry.low) / 2 - PVC_TABLE_MM[2])];
      const [cos, sin] = [Math.cos(entry.turn), Math.sin(entry.turn)];
      return [centerX + a * cos - b * sin, centerY + entry.middle + a * sin + b * cos, rise];
    };
    for (const signA of [-1, 1]) asRole(kit, 'support', () => kit.add(legs[0], rod(legAt(0, signA, 1), legAt(1, signA, -1), half)));
  }
  const local = (x, y, z) => [centerX + x, centerY + y, z];
  // Where the tables end toward a side within a spot's width: out from the middle until the last table top is left behind
  const extent = (side, across, width) => {
    const [normalX, normalY] = SIDE_NORMALS[side];
    let reached = 0;
    for (let offset = -width; offset <= width + 1e-9; offset += CARRIER_MM.step * 4) {
      for (const entry of tables) {
        const [cos, sin, halfB] = [Math.cos(entry.turn), Math.sin(entry.turn), (entry.high - entry.low) / 2];
        for (let out = reached; out <= EDGE_MM; out += CARRIER_MM.step) {
          const [x, y] = [normalX * out - normalY * (across + offset), normalY * out + normalX * (across + offset) - entry.middle];
          if (Math.abs(x * cos + y * sin) <= halfA && Math.abs(-x * sin + y * cos) <= halfB) reached = Math.max(reached, out);
        }
      }
    }
    return reached;
  };
  const yOf = (side, across) => (side === 0 ? across : -across);
  const xOf = (side, across) => (side === 1 ? -across : across);
  if (neat) {
    // Level with the pipes: straight out of a pipe's end cap or its side
    return Object.assign((side, across) => {
      if (side % 2 === 0) return [local((side === 0 ? 1 : -1) * (reach + PVC_CAP_MM[0] / 2), yOf(side, across), pipeZ)];
      const sign = side === 1 ? 1 : -1;
      return [local(xOf(side, across), sign * (rows[rows.length - 1] + PVC_INTO_MM), pipeZ)];
    }, { extent });
  }
  // Home-made: down from under a table, then low along the ground
  const { low } = PORT_END_MM;
  return Object.assign((side, across) => {
    if (side % 2 === 0) {
      const x = (side === 0 ? 1 : -1) * (halfA - PVC_RISER_IN_MM[0]);
      const y = yOf(side, across);
      const under = two ? tables[0].middle + y : y;
      const points = [local(x, under, underside), local(x, under, low)];
      if (Math.abs(under - y) > 1e-6) points.push(local(x, y, low));
      return points;
    }
    const sign = side === 1 ? 1 : -1;
    const y = sign * (edge - PVC_RISER_IN_MM[1]);
    return [local(xOf(side, across), y, underside), local(xOf(side, across), y, low)];
  }, { extent });
}

// Port spots of a plot type as [type, side, along share]
export const portSpotsOf = (type) => plotPortSpots(type);

// Pipe and wire from a Scrappy hydroponic's container to the cell edge on each linked side; the neighbour draws the other half
// mask: linked sides, and from bit 4 the sides whose wire runs on the right of the pipe, so both halves keep it on one world side (Run M10)
export function linkStubs(kit, mask, center, entry) {
  const { pipe, wire } = PORT_END_MM;
  for (let side = 0; side < 4; side++) {
    if (!(mask & (1 << side))) continue;
    const beside = mask & (1 << (side + 4)) ? -WIRE_BESIDE_MM : WIRE_BESIDE_MM;
    for (const [group, thick, across] of [['linePipeStub', pipe, 0], ['darkStub', wire, beside]]) {
      const start = entry(side, across);
      asRole(kit, group === 'darkStub' ? 'wire' : 'pipe', () => runPath(kit, group, [...start, [...sideAt(center, side, EDGE_MM, across), start[start.length - 1][2]]], thick));
    }
  }
}

// A two-sided Scrappy hydroponic's plan: look, feed end, port layout, container span across and each side's containers
export const bridgeHydroPlan = (seed, share) => bridgeHydroPlanOf(seed, bridgeBedSpan(share));

// A Scrappy hydroponic on a bridge arch: a container against each railing standing on the deck,
// a pipe and wire along the deck between them, and their ends at one end of the walkway
export function bridgeHydro(kit, seed, axis, share) {
  const own = plotLook('hydro', seed);
  const plan = bridgeHydroPlan(seed, share);
  const rng = makeRng(plan.seed);
  const [[centerX, centerY]] = kit.cellCenters();
  const water = own.soil;
  const was = kit.role;
  kit.role = 'container';
  const support = (draw) => asRole(kit, 'support', draw);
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
  const round = (group, along, across, bottom, top, radius, cut = false, sides = 16) => {
    const [x, y] = at(along, across);
    const shape = cyl(x, y, bottom, top, radius, radius, sides);
    if (cut) kit.cut(shape, group);
    else kit.add(group, shape);
  };
  const walkTurn = axis === 0 ? 0 : Math.PI / 2;
  const tubeAlong = (group, across, z, radius, from, to) => {
    const [x, y] = at(0, across);
    kit.add(group, turnedTube(x, y, walkTurn, 0, z, radius, from, to));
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
  // A printed pipe through two neighbouring containers' end walls, so one side is one piece
  const joint = (sign, from, to, z) => asRole(kit, 'pipe', () => tubeAlong('linePipe', sign * middle, z, BH_JOINT_MM[0], from - BH_JOINT_MM[1], to + BH_JOINT_MM[1]));
  // Corrugated walls: a tub on runners with ribs on its walkway face
  const corrugated = (sign, from, to) => {
    const tin = rng.pick(['tinGrey', 'tinBlue', 'rust']);
    support(() => { for (const offset of [-half + 0.8, half - 0.8]) part('woodDark', [from, to], [sign * (middle + offset - 0.4), sign * (middle + offset + 0.4)], 0, 0.45); });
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
  // A small thing floating in a container with no slot: algae, a lily pad, a buoy or a floater
  const decor = (spare, across) => asRole(kit, 'decor', () => {
    const pick = makeRng(spare.seed);
    const [x, y] = at(spare.at, across);
    if (spare.decor === 'lilypad') {
      const radius = pick.range(DECOR_MM.pad[0], DECOR_MM.pad[1]);
      kit.add('signGreen', cyl(x + pick.range(-0.4, 0.4), y + pick.range(-0.4, 0.4), water - 0.02, water + DECOR_MM.pad[2], radius, radius, 12));
    } else if (spare.decor === 'algae') {
      for (let blob = pick.int(3, 5); blob > 0; blob--) {
        const radius = pick.range(DECOR_MM.algae[0], DECOR_MM.algae[1]);
        kit.add('signGreen', cyl(x + pick.range(-1.2, 1.2), y + pick.range(-1.2, 1.2), water - 0.02, water + DECOR_MM.algae[2], radius, radius, 7));
      }
    } else if (spare.decor === 'buoy') {
      const [radius, rise] = DECOR_MM.buoy;
      kit.add('accentRed', cyl(x, y, water - 0.15, water + rise, radius, radius * 0.6, 10));
      kit.add('concreteStub', cyl(x, y, water + rise * 0.4, water + rise * 0.65, radius * 0.86, radius * 0.78, 10));
    } else {
      const [halfLong, halfWide, tall] = DECOR_MM.floater;
      const [a, b] = axis === 0 ? [halfLong, halfWide] : [halfWide, halfLong];
      kit.add('hazardStub', box(x - a, y - b, water - 0.1, x + a, y + b, water + tall));
    }
  });
  const joinBarrels = (draw) => asRole(kit, 'pipe', draw);
  const looks = {
    corrugated: (sign) => corrugated(sign, -length, length),
    barrels(sign) {
      const { centres, radius, spare } = plan.sides.get(sign);
      centres.forEach((along, index) => {
        const paint = rng.pick(PAINTS);
        round(paint, along, sign * middle, 0, rim, radius);
        // Hoops are drawn only; inside they sit hidden under the water
        for (const share of [0.3, 0.8]) round('steelStub', along, sign * middle, rim * share - 0.12, rim * share + 0.12, radius + 0.1);
        round(paint, along, sign * middle, 0.3, rim + 1, radius - 0.3, true);
        round('water', along, sign * middle, 0.3, water, radius - 0.3);
        if (index > 0) joinBarrels(() => tubeAlong('linePipe', sign * middle, 0.8, 0.3, centres[index - 1] + radius - 0.3, along - radius + 0.3));
      });
      for (const each of spare) decor(each, sign * middle);
      return { bottomAt: () => 0 };
    },
    sink(sign) {
      const { flip, containers: [[sinkFrom, sinkTo], [tubFrom, tubTo]] } = plan.sides.get(sign);
      const enamel = rng.pick(ENAMELS);
      const base = rim - 1.8;
      support(() => { for (const along of [sinkFrom + 0.6, sinkTo - 0.6]) for (const across of [low + 0.6, high - 0.6]) part('steel', [along - 0.25, along + 0.25], [sign * (across - 0.25), sign * (across + 0.25)], 0, base + 0.05); });
      part(enamel, [sinkFrom, sinkTo], [sign * low, sign * high], base, rim);
      part(enamel, [sinkFrom + 0.35, sinkTo - 0.35], [sign * (low + 0.35), sign * (high - 0.35)], base + 0.3, rim + 1, true);
      part('water', [sinkFrom + 0.35, sinkTo - 0.35], [sign * (low + 0.35), sign * (high - 0.35)], base + 0.3, water);
      const tapAlong = (sinkFrom + sinkTo) / 2;
      part('steel', [tapAlong - 0.25, tapAlong + 0.25], [sign * (high - 0.3), sign * (high + 0.05)], rim - 0.1, rim + 0.12);
      corrugated(sign, tubFrom, tubTo);
      // A drain from the sink into the tub beside it
      const [near, far] = flip > 0 ? [tubTo, sinkFrom] : [sinkTo, tubFrom];
      joint(sign, near, far, base + BH_JOINT_MM[2] * 0.4);
      return { bottomAt: (end) => (end === flip ? base : 0.45) };
    },
    bathtub(sign) {
      const enamel = rng.pick(ENAMELS);
      const feet = 0.6;
      support(() => { for (const along of [-length + 1.2, length - 1.2]) for (const across of [low + 1, high - 1]) part('steel', [along - 0.35, along + 0.35], [sign * (across - 0.35), sign * (across + 0.35)], 0, feet + 0.1); });
      rounded(enamel, [-length, length], [sign * low, sign * high], feet, rim, 1.4);
      rounded(enamel, [-length + 0.45, length - 0.45], [sign * (low + 0.45), sign * (high - 0.45)], feet + 0.4, rim + 1, 1.0, true);
      rounded('water', [-length + 0.45, length - 0.45], [sign * (low + 0.45), sign * (high - 0.45)], feet + 0.4, water, 1.0);
      const end = rng.chance(0.5) ? 1 : -1;
      part('steel', [end * (length - 0.45) - 0.2, end * (length - 0.45) + 0.2], [sign * (middle - 0.2), sign * (middle + 0.2)], rim - 0.1, rim + 0.05);
      return { bottomAt: () => feet };
    },
    crates(sign) {
      const [[firstFrom, firstTo], [secondFrom, secondTo]] = plan.sides.get(sign).containers;
      crate(sign, firstFrom, firstTo, rng.pick(['woodPale', 'wood']));
      const made = crate(sign, secondFrom, secondTo, rng.pick(['woodPale', 'wood', 'woodGrey']));
      joint(sign, firstTo, secondFrom, BH_JOINT_MM[2]);
      return made;
    },
    tank(sign) {
      rounded('pvc', [-length + 0.2, length - 0.2], [sign * (low + 0.2), sign * (high - 0.2)], 0, rim, 1.0);
      rounded('pvc', [-length + 0.5, length - 0.5], [sign * (low + 0.5), sign * (high - 0.5)], 0.3, rim + 1, 0.7, true);
      rounded('water', [-length + 0.5, length - 0.5], [sign * (low + 0.5), sign * (high - 0.5)], 0.3, water, 0.7);
      for (let bar = -length + 1.2; bar <= length - 1.1; bar += 2.4) part('steel', [bar - 0.1, bar + 0.1], [sign * (low + 0.05), sign * (low + 0.3)], 0, rim);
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
        support(() => {
          part('steel', [along - 0.25, along + 0.25], [sign * (middle - 0.25), sign * (middle + 0.25)], 0, bottom - 0.25);
          part('steel', [along - 0.25, along + 0.25], [sign * (from - 0.2), sign * (to + 0.2)], bottom - 0.3, bottom + 0.02);
        });
      }
      return { bottomAt: () => bottom };
    },
    trough(sign) {
      const tone = rng.pick(['tinGrey', 'woodGrey', 'concrete']);
      const legTop = 1.6;
      support(() => { for (const along of [-length + 0.8, length - 0.8]) for (const across of [middle - 1.6, middle + 1.6]) part('woodDark', [along - 0.3, along + 0.3], [sign * (across - 0.3), sign * (across + 0.3)], 0, legTop + 0.05); });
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
      const [radius, under] = PVC_PIPE_MM.bridge;
      const pipeZ = water - under;
      const top = pipeZ - radius;
      asRole(kit, 'table', () => part('steel', [-length, length], [sign * low, sign * high], top - 0.3, top));
      support(() => { for (const along of [-length + 0.6, length - 0.6]) for (const across of [low + 0.6, high - 0.6]) part('steel', [along - 0.25, along + 0.25], [sign * (across - 0.25), sign * (across + 0.25)], 0, top - 0.25); });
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
  const bottoms = new Map([-1, 1].map((sign) => [sign, looks[plan.look](sign, sign === plan.tableSide)]));
  // Pipe and wire along the deck across the walkway, into the base of each container's end
  const { end } = plan;
  const [pipe, wire] = [BH_LINK_MM[0], BH_LINK_MM[1]];
  const run = end * BH_LINK_MM[2];
  const into = end * (length - BH_LINK_MM[3]);
  const wireZ = 2 * pipe + wire - 0.05;
  const lay = (group, radius, z) => {
    const [x, y] = at(run, 0);
    kit.add(group, turnedTube(x, y, walkTurn + Math.PI / 2, 0, z, radius, -middle, middle));
    for (const sign of [-1, 1]) tubeAlong(group, sign * middle, z, radius, Math.min(run, into), Math.max(run, into));
  };
  asRole(kit, 'pipe', () => lay('linePipe', pipe, pipe));
  asRole(kit, 'wire', () => lay('darkStub', wire, wireZ));
  for (const sign of [-1, 1]) {
    const bottom = bottoms.get(sign).bottomAt(end);
    if (bottom > 2 * pipe - 0.3) asRole(kit, 'pipe', () => round('linePipe', into, sign * middle, 0, bottom + 0.3, pipe));
  }
  // A small water tank and power box at the feed end where the containers have no flat end for a port (Run M10)
  if (BRIDGE_CARRIER_LOOKS.includes(plan.look)) {
    for (const [sign, power] of [[plan.side, false], [-plan.side, true]]) {
      const [halfWidth, depth, top] = power ? CARRIER_MM.box : CARRIER_MM.tank;
      part(power ? 'tinGrey' : 'tinBlue', [end * (length - CARRIER_MM.into), end * (length - CARRIER_MM.into + depth)], [sign * middle - halfWidth, sign * middle + halfWidth], 0, top);
    }
  }
  // Linked along the walkway (Run M10): the pipe down the middle of the deck and the wire beside it, from the crossing to the cell edge;
  // hl bits 4 to 7 keep the wire on one world side, so the neighbour's half lines up
  const links = kit.variant.hl || 0;
  for (let side = 0; side < 4; side++) {
    if (!(links & (1 << side)) || (side & 1) !== axis) continue;
    const toward = side < 2 ? 1 : -1;
    const beside = (links & (1 << (side + 4)) ? -1 : 1) * (side === 0 || side === 3 ? 1 : -1) * WIRE_BESIDE_MM;
    const edge = toward * EDGE_MM;
    asRole(kit, 'pipe', () => tubeAlong('linePipe', 0, pipe, pipe, Math.min(run, edge), Math.max(run, edge)));
    const step = run + toward * (pipe + wire + BH_LINK_MM[3]);
    const points = [[run, beside, wireZ], [step, beside, wireZ], [step, beside, wire], [edge, beside, wire]].map(([along, across, z]) => [...at(along, across), z]);
    asRole(kit, 'wire', () => runPath(kit, 'darkStub', points, wire));
  }
  kit.role = was;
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
    for (const x of [left, right]) post(x, far, 0, top);
    string([left, far], [right, far], top - 0.15);
  } else if (kind === 'bulb') {
    // A bent post with one bulb under a tin shade over the bed
    post(left, far, 0, top);
    const reach = [centerX - corner * 0.4, centerY + corner * 0.4];
    bar('steelStub', [left, far], [reach[0], far], top - 0.2, arm);
    bar('steelStub', [reach[0], far], reach, top - 0.2, arm);
    bulb(reach[0], reach[1], top - 0.2);
    add('steelStub', cyl(reach[0], reach[1], top - 0.8, top - 0.3, 1.0, 0.3, 10));
  } else if (kind === 'desk') {
    // An old desk lamp on a crate in the corner, its head over the pipes
    const [x, y] = [left + 0.6, far - 0.6];
    const crateTop = DESK_CRATE_TOP_MM;
    add('woodStub', box(x - 1.3, y - 1.3, 0, x + 1.3, y + 1.3, crateTop));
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
      post(x, far, 0, top + 0.2);
      bar('steelStub', [x, far], [x, centerY], top, arm);
    }
    add('steelStub', box(left, centerY - 0.7, top - 0.5, right, centerY + 0.7, top + 0.25));
    add('growLamp', box(left + 1.2, centerY - 0.55, top - 0.65, right - 1.2, centerY + 0.55, top - 0.48));
  }
  return { kind, ops };
}
