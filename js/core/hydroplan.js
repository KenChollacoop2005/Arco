import { PLOT_LOOK, PLOT_BED } from '../config.js';
import { makeRng, mixSeed } from './rng.js';

// Hydroponic plans shared by the build and the slot layout: PVC tables and the two-sided bridge containers; pure
export const PVC_LOOK_ERA = 3; // first look era that may roll the PVC table look
const PVC_SALT = 0x9c01; // keeps the PVC roll apart from the vessel roll
const PVC_SHARE = 0.25; // draft: chance a new hydroponic is the PVC table setup
export const PVC_PIPE_MM = { hydro: [1.0, 0.6], hydrofull: [0.9, 0.55], bridge: [1.0, 0.6] }; // pipe radius and how far its centre sits under the water line
export const PVC_FACE_MM = { hydro: 8.0, hydrofull: PLOT_LOOK.hydrofull.half[1] - PLOT_LOOK.hydrofull.wall[0] + PLOT_BED.hydrofull.keep + PLOT_BED.hydrofull.wall }; // PVC tables' outer face from the middle: the vessel face, and the full tank's frame face
export const PVC_PLANT_LIFT_MM = 0.35; // a plant in a PVC hole stands this far over the pipe top
export const BRIDGE_HYDRO_LOOKS = ['corrugated', 'barrels', 'sink', 'bathtub', 'crates', 'tank', 'gutters', 'trough', 'pvc']; // draft: two-sided looks on a bridge
const BRIDGE_HYDRO_SALT = 0xb4d0; // keeps the bridge look roll apart
const BRIDGE_LAYOUT_SALT = 0xb4d1; // keeps the container layout roll apart (Run M9B)
export const BH_ALONG_MM = 8.8; // containers run this far each way along the walkway
export const BH_KEEP_MM = [0.4, 0.1]; // containers stay this far off the walkway edge and the railing
export const BH_SINK_MM = [6, 0.3]; // a sink's length along the walkway and its gap to the tub beside it
export const BH_CRATE_GAP_MM = 0.15; // half the gap between two crates
export const SPARE_DECOR = ['algae', 'lilypad', 'buoy', 'floater']; // draft: what floats in a container with no slot

// True when a hydroponic of this look seed and era is the PVC table setup
export const isPvcLook = (seed, era) => (era || 0) >= PVC_LOOK_ERA && makeRng(mixSeed(seed >>> 0, PVC_SALT)).chance(PVC_SHARE);

// A two-sided hydroponic's plan from its look seed and container span across ([inner edge, railing face]):
// look, feed end, port layout, each side's containers and which hold the two slots
export function bridgeHydroPlanOf(seed, [inEdge, railFace]) {
  const rng = makeRng(mixSeed(seed >>> 0, BRIDGE_HYDRO_SALT));
  const look = BRIDGE_HYDRO_LOOKS[rng.int(0, BRIDGE_HYDRO_LOOKS.length - 1)];
  const side = rng.chance(0.5) ? 1 : -1;
  const end = rng.chance(0.5) ? 1 : -1;
  const span = [inEdge + BH_KEEP_MM[0], railFace - BH_KEEP_MM[1]];
  const plan = { look, side, end, span, seed: rng.int(0, 0xffff) };
  const layout = makeRng(mixSeed(seed >>> 0, BRIDGE_LAYOUT_SALT));
  plan.ports = layout.chance(0.5) ? 'together' : 'split';
  plan.tableSide = layout.chance(0.5) ? 1 : -1;
  plan.sides = new Map([-1, 1].map((sign) => [sign, sideLayout(look, span, layout)]));
  return plan;
}

// One side's containers along the walkway ([from, to, middle]), the two slot spots and the spare containers' decor
function sideLayout(look, [low, high], rng) {
  const length = BH_ALONG_MM;
  const half = (high - low) / 2;
  const whole = { containers: [[-length, length]], slots: null, spare: [] };
  if (look === 'barrels') {
    const count = rng.int(2, 3);
    const radius = Math.min(half, length / count - 0.15);
    const centres = Array.from({ length: count }, (unused, index) => -length + radius + (index * (2 * (length - radius))) / (count - 1));
    // Two barrels hold the slots; a third gets a small decoration
    const empty = count === 3 ? rng.int(0, 2) : -1;
    const held = centres.filter((unused, index) => index !== empty);
    return { containers: centres.map((at) => [at - radius, at + radius]), radius, centres, slots: held, spare: empty >= 0 ? [{ at: centres[empty], decor: SPARE_DECOR[rng.int(0, SPARE_DECOR.length - 1)], seed: rng.int(0, 0xffff) }] : [] };
  }
  if (look === 'sink') {
    const flip = rng.chance(0.5) ? 1 : -1;
    const sink = flip > 0 ? [length - BH_SINK_MM[0], length] : [-length, -length + BH_SINK_MM[0]];
    const tub = flip > 0 ? [-length, length - BH_SINK_MM[0] - BH_SINK_MM[1]] : [-length + BH_SINK_MM[0] + BH_SINK_MM[1], length];
    const centre = ([from, to]) => (from + to) / 2;
    return { containers: [sink, tub], flip, slots: [centre(tub), centre(sink)].sort((first, second) => first - second), spare: [] };
  }
  if (look === 'crates') {
    const crates = [[-length, -BH_CRATE_GAP_MM], [BH_CRATE_GAP_MM, length]];
    return { containers: crates, slots: crates.map(([from, to]) => (from + to) / 2), spare: [] };
  }
  return whole;
}

// Slot spots along the walkway on each side (by across sign), or null where the usual spacing applies
export function bridgeHydroSlots(plan) {
  return new Map([-1, 1].map((sign) => [sign, plan.sides.get(sign).slots]));
}

const PVC_TABLE_MM = [0.35, 0.45, 0.6]; // table top thickness, leg half width, leg inset
const PVC_TABLE_KEEP_MM = 1.5; // a table stops this far inside its face
const PVC_GAP_MM = 0.6; // gap between two tables
const PVC_TURN_DEG = { hydro: [2, 4], hydrofull: [0.8, 1.4] }; // how far the second table turns, home-made and neat
const PVC_CAP_MM = 0.4; // end cap length

// PVC table layout from the look and its wear roll: tables, pipe rows, tape wraps and every plant hole, mm off the middle
// face: the tables' outer face from the middle; rng is used in the order the build has always rolled it
export function pvcLayout(type, look, rng, face) {
  const neat = type === 'hydrofull';
  const across = neat ? 3 : 2;
  const inner = look.half - look.wall;
  const pitch = (inner * 2) / across;
  const rows = Array.from({ length: across }, (unused, index) => -inner + (index + 0.5) * pitch);
  const [radius, under] = PVC_PIPE_MM[type];
  const pipeZ = look.soil - under;
  const halfA = face - PVC_TABLE_KEEP_MM;
  const reach = halfA - PVC_CAP_MM;
  const edge = rows[rows.length - 1] + radius + PVC_TABLE_MM[2];
  const tones = neat ? ['steel', 'steel'] : [rng.pick(['woodPale', 'tinGrey', 'wood']), rng.pick(['woodGrey', 'tinBlue', 'woodDark'])];
  const legs = neat ? ['steel', 'steel'] : [rng.pick(['steel', 'woodDark']), rng.pick(['steel', 'woodDark', 'rust'])];
  const two = rng.chance(0.5);
  // Rows each table carries: all on one, or split at the widest gap
  const split = two ? Math.ceil(rows.length / 2) : rows.length;
  const groups = two ? [rows.slice(0, split), rows.slice(split)] : [rows];
  const tables = [];
  const holes = [];
  groups.forEach((carried, index) => {
    const low = index === 0 ? -edge : (rows[split - 1] + rows[split]) / 2 + PVC_GAP_MM / 2;
    const high = index === groups.length - 1 ? edge : (rows[split - 1] + rows[split]) / 2 - PVC_GAP_MM / 2;
    const middle = (low + high) / 2;
    const turn = index === 1 ? (rng.chance(0.5) ? 1 : -1) * rng.range(...PVC_TURN_DEG[type]) * (Math.PI / 180) : 0;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const pipes = carried.map((row) => {
      const offset = row - middle;
      for (let column = 0; column < across; column++) {
        const along = -inner + (column + 0.5) * pitch;
        holes.push({ row: rows.indexOf(row), column, at: [along * cos - offset * sin, middle + along * sin + offset * cos] });
      }
      // Home-made: a wrap of tape on the pipe
      const tape = !neat && rng.chance(0.5) ? rng.range(-reach * 0.6, reach * 0.6) : null;
      return { offset, tape };
    });
    tables.push({ middle, low, high, turn, pipes });
  });
  return { neat, across, rows, radius, pipeZ, top: pipeZ - radius, halfA, reach, edge, tones, legs, two, tables, holes };
}
