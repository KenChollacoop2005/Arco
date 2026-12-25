import { ARCOLOGY_BASIC, PLOT_TYPES, PLOT_OWNED_SLOTS, PLOT_LOOK, PLOT_BOARD_TURN_DEG, PLOT_WEAR_MAX, PLOT_TONES, CELL_MM, STORY_MM, FARM_FAMILIES, PLOT_PORT_SPOTS, PLOT_PORT_KINDS, PLOT_PORT_ALONG, PLOT_PORT_MAX, BRIDGE_BED_RAIL_MM, BRIDGE_BED_WALL_MM, LOOK_SPAN, SIGNATURE_PLANTERS, PLANTER_BOX_MM, PLANTER_BOX_AT, PLANTER_BOX_SLOTS, PLANTER_BOX_READS } from '../config.js';
import { FOOTPRINTS, instancePose, poseApply, instanceCells } from './grid.js';
import { makeRng, mixSeed, hashString } from './rng.js';
import { isPvcLook, PVC_PIPE_MM, PVC_PLANT_LIFT_MM, PVC_FACE_MM, bridgeHydroPlanOf, bridgeHydroSlots, pvcLayout } from './hydroplan.js';

// Farming plots: plot type by piece, slot layout, the seeded bed look; pure, shared with the Worker
const BASIC_PLOTS = ARCOLOGY_BASIC.filter((entry) => entry.plot); // basic pieces that are plots
const LOOK_SALT = 0x9107; // keeps bed looks apart from shape rolls
const OWNED_BED = { half: 6.6, soil: 5.2 }; // a farm recipe's bed inner half width and soil top (owned farms, plain planters)
const SAME = ['family', 'fp', 'h', 'seed'];
const JOIN_SALT = 0x4a01; // keeps seam details apart from bed looks
const SIDE_STEPS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // world sides east, north, west, south
const CORNER_STEPS = [[1, 1], [-1, 1], [-1, -1], [1, -1]]; // world corners between each side and the next
const BED_SALT = 0xbed5; // keeps bed shape seeds apart from looks
export const PLANTER_BOX = 'planterbox'; // plot type of a built-in planter box trait

// Basic plot entry of a piece by its fixed family, size and seed, or null
export const basicPlotOf = (instance) => (instance && BASIC_PLOTS.find((entry) => SAME.every((field) => instance[field] === entry[field]))) || null;

// Plot type of a piece: a basic plot's own, an owned farm's by height (3x3 on the plinth, 2x2 raised), else null
export function plotTypeOf(instance) {
  if (!instance) return null;
  const basic = basicPlotOf(instance);
  if (basic) return basic.plot;
  if (SIGNATURE_PLANTERS.includes(instance.tr)) return PLANTER_BOX;
  return FARM_FAMILIES.includes(instance.family) ? (instance.z > 0 ? 'planter' : 'farmplot') : null;
}
export const isPlot = (instance) => plotTypeOf(instance) !== null;

// Port spots of a plot type in index order: [type, side, share along]; the low x side first, so older lines keep a port of their type
export function plotPortSpots(type) {
  if (PLOT_PORT_SPOTS[type]) return PLOT_PORT_SPOTS[type];
  const kinds = PLOT_PORT_KINDS[type] || [];
  return [...kinds.map((kind) => [kind, 2, PLOT_PORT_ALONG[kind]]), ...kinds.flatMap((kind) => [0, 1, 3].map((side) => [kind, side, PLOT_PORT_ALONG[kind]]))];
}

// True for a plot type that holds water, where wet crops grow
export const isWetType = (type) => !!type && !!PLOT_TYPES[type] && PLOT_TYPES[type].wet;

// Plot type a recipe reads: both hydroponic tiers read as the hydroponic
export const recipeTypeOf = (type) => (type === PLANTER_BOX ? PLANTER_BOX_READS : (type && PLOT_TYPES[type] && PLOT_TYPES[type].kind) || type);

// Slots across one cell: the type's own, or an owned farm's by height
export function slotsAcross(instance) {
  if (plotTypeOf(instance) === PLANTER_BOX) return PLANTER_BOX_SLOTS;
  if (basicPlotOf(instance)) return PLOT_TYPES[basicPlotOf(instance).plot].slots;
  return instance.z > 0 ? PLOT_OWNED_SLOTS.raised : PLOT_OWNED_SLOTS.ground;
}

// Slot count of a plot: per footprint cell, across times along
export const slotCount = (instance) => (isPlot(instance) ? slotCells(instance).length * slotsAcross(instance) ** 2 : 0);

// Footprint cells that hold slots: a planter box sits in the first cell only
export const slotCells = (instance) => (plotTypeOf(instance) === PLANTER_BOX ? [(FOOTPRINTS[instance.fp] || [[0, 0]])[0]] : FOOTPRINTS[instance.fp] || [[0, 0]]);

// Built-in planter box of a piece in its own frame: middle x, y, floor, rim top, soil top, half size, wall
export function planterBoxOf(instance) {
  const [half, wall, tall, drop] = PLANTER_BOX_MM;
  const [x, y, floor] = PLANTER_BOX_AT[instance.family] || [CELL_MM / 2, CELL_MM / 2, 0];
  return { x, y, floor, top: floor + tall, soil: floor + tall - drop, half, wall };
}

// Seeded bed look from a look seed: half width, wall, rim top, soil top, board turn, tone, worn notches
export function plotLook(type, seed) {
  const ranges = PLOT_LOOK[type] || PLOT_LOOK.planter;
  const rng = makeRng(mixSeed(seed >>> 0, LOOK_SALT));
  const pick = ([low, high]) => low + (high - low) * rng.next();
  const look = { half: pick(ranges.half), wall: pick(ranges.wall), top: pick(ranges.top), soil: pick(ranges.soil) };
  look.soil = Math.min(look.soil, look.top - 0.4);
  look.turn = (rng.next() * 2 - 1) * PLOT_BOARD_TURN_DEG;
  look.tone = PLOT_TONES[rng.int(0, PLOT_TONES.length - 1)];
  look.wear = rng.int(0, PLOT_WEAR_MAX);
  look.wearSeed = rng.int(0, 0xffff);
  return look;
}

// Look seed a placed basic piece shows: its render seed, a worn design's, its locked look, or none
export const lookOf = (instance) => (instance.lk !== undefined ? instance.lk : Number.isInteger(instance.ws) ? instance.ws : Number.isInteger(instance.look) ? instance.look % LOOK_SPAN : null);


// Bed of a placed plot: inner half width and soil top, matching the body the recipe draws
export function bedOf(instance) {
  if (plotTypeOf(instance) === PLANTER_BOX) {
    const box = planterBoxOf(instance);
    return { inner: box.half - box.wall, soil: box.soil };
  }
  const basic = basicPlotOf(instance);
  const look = basic ? lookOf(instance) : null;
  if (!basic) return { inner: OWNED_BED.half, soil: OWNED_BED.soil };
  const shown = plotLook(basic.plot, look !== null ? look : instance.seed);
  return { inner: shown.half - shown.wall, soil: shown.soil };
}

// A bridge bed's inner edge and railing face, mm off the walkway's middle; width share in hundredths
export function bridgeBedSpan(share) {
  return [CELL_MM / 2 - (share / 100) * CELL_MM, CELL_MM / 2 - BRIDGE_BED_RAIL_MM];
}
const BRIDGE_CUT_NONE = 5; // a side code's cut when its bed runs whole through the cell
const BRIDGE_SIDE_CODES = 96; // span of one side's code: cut times 16, plus two rim steps

// A bridge planter's bed code from its two local sides (low across first): cut in quarter cells off the middle or null, rim steps below and above it
export function bridgeCode(sides) {
  return 1 + sides.reduce((code, { cut, rims }, slot) => code + ((cut === null ? BRIDGE_CUT_NONE : cut + 2) * 16 + rims[0] * 4 + rims[1]) * BRIDGE_SIDE_CODES ** slot, 0);
}

// The two local sides of a bridge bed code, cut in mm off the cell middle along the walkway; null when there is no code
export function bridgeSides(code) {
  if (!code) return null;
  return [0, 1].map((slot) => {
    const side = Math.floor((code - 1) / BRIDGE_SIDE_CODES ** slot) % BRIDGE_SIDE_CODES;
    const cut = Math.floor(side / 16);
    return { cut: cut === BRIDGE_CUT_NONE ? null : ((cut - 2) * CELL_MM) / 4, rims: [Math.floor(side / 4) % 4, side % 4] };
  });
}

// A bridge bed's soil, inner wall face to railing face, mm off the walkway's middle
export function bridgeSoilSpan(share) {
  const [inEdge, railFace] = bridgeBedSpan(share);
  return [inEdge + BRIDGE_BED_WALL_MM.reduce((sum, value) => sum + value, 0), railFace];
}
const BRIDGE_SOIL_SALT = 0x5011; // keeps each side's soil roll apart
const BRIDGE_SOIL_MM = [3.3, 4.6]; // a bridge bed side's soil top range, held under its lowest slanted rim and its crops

// Soil top of one side's bridge bed: its own seed, so the two sides never rise and fall together along a row
export function bridgeSoilTop(seed, sideIndex) {
  return makeRng(mixSeed(seed >>> 0, BRIDGE_SOIL_SALT + sideIndex)).range(...BRIDGE_SOIL_MM);
}
export const bridgeBedMiddle = (share) => (bridgeSoilSpan(share)[0] + bridgeSoilSpan(share)[1]) / 2;

// Hydroponic slots: PVC holes raise their plants and hold them still; a two-sided one centres them in its containers (Run M9B)
// Returns null for any other plot, and for a full hydroponic joined to another (it draws as a tank)
function hydroSlots(instance, soil) {
  const basic = basicPlotOf(instance);
  if (!basic || (basic.plot !== 'hydro' && basic.plot !== 'hydrofull')) return null;
  const seed = lookOf(instance) ?? instance.seed;
  if (instance.bp) {
    if (basic.plot !== 'hydro') return null;
    const plan = bridgeHydroPlanOf(seed, bridgeBedSpan(instance.bw));
    const [radius, under] = PVC_PIPE_MM.bridge;
    const onTable = (sign) => plan.look === 'pvc' && sign === plan.tableSide;
    const bySide = (value) => new Map([-1, 1].map((sign) => [sign, value(sign)]));
    return { middle: (plan.span[0] + plan.span[1]) / 2, along: bridgeHydroSlots(plan), height: bySide((sign) => (onTable(sign) ? soil - under + radius + PVC_PLANT_LIFT_MM : soil)), snug: bySide(onTable) };
  }
  if (!isPvcLook(seed, instance.le) || (basic.plot === 'hydrofull' && instance.bm)) return null;
  const look = plotLook(basic.plot, seed);
  const layout = pvcLayout(basic.plot, look, makeRng(look.wearSeed), PVC_FACE_MM[basic.plot]);
  return { height: layout.pipeZ + layout.radius + PVC_PLANT_LIFT_MM, snug: true, holes: layout.holes };
}

// Slots of a placed plot in world mm, index order fixed in the piece's own frame so a turned plot keeps its plants
// Each: index, x, y, z (soil top), cell [x, y], pitch (mm between slot centres)
export function slotLayout(instance) {
  if (!isPlot(instance)) return [];
  const across = slotsAcross(instance);
  const { inner, soil } = bedOf(instance);
  const pitch = (inner * 2) / across;
  const pose = instancePose(instance);
  const slots = [];
  const box = plotTypeOf(instance) === PLANTER_BOX ? planterBoxOf(instance) : null;
  const hydro = hydroSlots(instance, soil);
  for (const [cellX, cellY] of slotCells(instance)) {
    const middle = box ? [cellX * CELL_MM + box.x, cellY * CELL_MM + box.y] : [(cellX + 0.5) * CELL_MM, (cellY + 0.5) * CELL_MM];
    for (let row = 0; row < across; row++) {
      for (let column = 0; column < across; column++) {
        const local = [middle[0] - inner + (column + 0.5) * pitch, middle[1] - inner + (row + 0.5) * pitch];
        // On a bridge arch each row of slots sits in the bed on its side of the walkway
        let height = soil;
        let sign = 0;
        if (instance.bp) {
          const across = 2 - instance.bp;
          sign = Math.sign(local[across] - middle[across]);
          // A two-sided hydroponic's slots sit centred in its containers (Run M9B)
          local[across] = middle[across] + sign * (hydro ? hydro.middle : bridgeBedMiddle(instance.bw));
          if (hydro && hydro.along.get(sign)) local[1 - across] = middle[1 - across] + hydro.along.get(sign)[across === 1 ? column : row];
          if (hydro) height = hydro.height.get(sign);
        } else if (hydro) {
          height = hydro.height;
          // A PVC hole's centre, on a turned table too
          const hole = hydro.holes.find((entry) => entry.row === row && entry.column === column);
          if (hole) [local[0], local[1]] = [middle[0] + hole.at[0], middle[1] + hole.at[1]];
        }
        const [x, y, z] = poseApply(pose, local[0], local[1], height);
        const slot = { index: slots.length, x, y, z, cell: [Math.floor(x / CELL_MM), Math.floor(y / CELL_MM)], pitch };
        if (hydro && (instance.bp ? hydro.snug.get(sign) : hydro.snug)) slot.snug = true;
        slots.push(slot);
      }
    }
  }
  return slots;
}

// Height band of a plot: ground on the plinth, low at levels 1 to 3, high from 4
export const heightOf = (instance) => (instance.z === 0 ? 'ground' : instance.z <= 3 ? 'low' : 'high');

// Story top of a plot in mm, where its bed stands
export const plotBase = (instance) => instance.z * STORY_MM;

// Plot type a piece joins as: a basic plot of a joining type, else null
export const joinTypeOf = (instance) => {
  const basic = basicPlotOf(instance);
  return basic && PLOT_TYPES[basic.plot].joins ? basic.plot : null;
};

// True when two plots join: the same joining type at the same level
export const joinsWith = (first, second) => first.id !== second.id && first.z === second.z && !!joinTypeOf(first) && joinTypeOf(first) === joinTypeOf(second);

// Touching plots of one joining type at one level, as beds (lists of plots), each in id order
export function plotBeds(modules) {
  const joins = plotJoins(modules);
  const byCell = new Map();
  for (const instance of modules) if (joinTypeOf(instance)) for (const [cellX, cellY] of instanceCells(instance)) byCell.set(`${cellX},${cellY},${instance.z}`, instance);
  const seen = new Set();
  const beds = [];
  for (const start of modules) {
    if (!joinTypeOf(start) || seen.has(start.id)) continue;
    const bed = [];
    const queue = [start];
    seen.add(start.id);
    while (queue.length > 0) {
      const instance = queue.shift();
      bed.push(instance);
      if (!joins.has(instance.id)) continue;
      for (const [cellX, cellY] of instanceCells(instance)) {
        for (const [stepX, stepY] of SIDE_STEPS) {
          const other = byCell.get(`${cellX + stepX},${cellY + stepY},${instance.z}`);
          if (other && !seen.has(other.id) && joinsWith(instance, other)) {
            seen.add(other.id);
            queue.push(other);
          }
        }
      }
    }
    beds.push(bed.sort((first, second) => first.id - second.id));
  }
  return beds;
}

// World sides of each joining plot that touch a plot of its own type at its level, by id
export function plotJoins(modules) {
  const byCell = new Map();
  for (const instance of modules) {
    const type = joinTypeOf(instance);
    if (type) for (const [cellX, cellY] of instanceCells(instance)) byCell.set(`${cellX},${cellY},${instance.z}`, { id: instance.id, type });
  }
  const joins = new Map();
  for (const instance of modules) {
    const type = joinTypeOf(instance);
    if (!type) continue;
    let mask = 0;
    for (const [cellX, cellY] of instanceCells(instance)) {
      SIDE_STEPS.forEach(([stepX, stepY], side) => {
        const other = byCell.get(`${cellX + stepX},${cellY + stepY},${instance.z}`);
        if (other && other.id !== instance.id && other.type === type) mask |= 1 << side;
      });
    }
    if (mask > 0) joins.set(instance.id, mask);
  }
  return joins;
}

// Looked plots with their joined sides in their own frame (jn) and a seam seed from their cell (js); render only
export function withJoins(modules) {
  const joins = plotJoins(modules.filter((instance) => instance.lk !== undefined));
  if (joins.size === 0) return modules;
  return modules.map((instance) => {
    const mask = joins.get(instance.id);
    if (!mask) return instance;
    const turns = instance.rot & 3;
    let local = 0;
    // Low bits: joined sides; high bits: seams it draws details on (world east and north), so each seam is drawn once
    for (let side = 0; side < 4; side++) if (mask & (1 << side)) local |= (1 << ((side - turns + 4) & 3)) | (side < 2 ? 1 << (((side - turns + 4) & 3) + 4) : 0);
    return { ...instance, jn: local, js: mixSeed(hashString(`${instance.x},${instance.y},${instance.z}`), JOIN_SALT) >>> 0 };
  });
}

// Looked joining plots with their bed: neighbour cells in their own frame (bm), cell seed (bs), group seed (bg), the group's lowest slot height (bz); render only
// Hydroponics never join into one bed (Run M10); they still share water as one
export function withBeds(modules) {
  const looked = modules.filter((instance) => instance.lk !== undefined && joinTypeOf(instance) && joinTypeOf(instance) !== 'hydrofull');
  if (looked.length === 0) return modules;
  const beds = new Map();
  for (const bed of plotBeds(looked)) {
    const cells = new Set(bed.flatMap((instance) => instanceCells(instance).map(([cellX, cellY]) => `${cellX},${cellY}`)));
    const group = mixSeed(hashString(`${[...cells].sort().join(';')}|${bed[0].z}`), BED_SALT) >>> 0;
    const soil = Math.round(Math.min(...bed.map((instance) => bedOf(instance).soil)) * 100) / 100;
    for (const instance of bed) {
      const [[cellX, cellY]] = instanceCells(instance);
      const turns = instance.rot & 3;
      let mask = 0;
      SIDE_STEPS.forEach(([stepX, stepY], side) => {
        if (cells.has(`${cellX + stepX},${cellY + stepY}`)) mask |= 1 << ((side - turns + 4) & 3);
      });
      CORNER_STEPS.forEach(([stepX, stepY], corner) => {
        if (cells.has(`${cellX + stepX},${cellY + stepY}`)) mask |= 1 << (4 + ((corner - turns + 4) & 3));
      });
      beds.set(instance.id, { bm: mask, bs: mixSeed(hashString(`${cellX},${cellY},${instance.z}`), BED_SALT) >>> 0, bg: group, bz: soil });
    }
  }
  return modules.map((instance) => (beds.has(instance.id) ? { ...instance, ...beds.get(instance.id) } : instance));
}

// Ports of one kind a bed shows: the rounded-up root of its cells, capped
export const bedPortCount = (cells) => Math.min(PLOT_PORT_MAX, Math.ceil(Math.sqrt(Math.max(1, cells))));

// Scrappy hydroponics side by side at one level link through their facing ports (Run M8)
// Any looked Scrappy hydroponic: a plan piece carries its look as look, a shown one as lk (Run M10: the game's pieces link too)
export const isScrappy = (instance) => lookOf(instance) !== null && (basicPlotOf(instance) || {}).plot === 'hydro';
// Look seed and era of a looked piece, from lk and le or its stored look
export const lookEraOf = (instance) => (instance.le !== undefined ? instance.le : Number.isInteger(instance.look) && instance.lk === undefined ? Math.floor(instance.look / LOOK_SPAN) : 0);
// World sides of each looked Scrappy hydroponic that touch another, by id
export function scrappyLinks(modules) {
  const byCell = new Map();
  for (const instance of modules) if (isScrappy(instance)) for (const [cellX, cellY] of instanceCells(instance)) byCell.set(`${cellX},${cellY},${instance.z}`, instance);
  const links = new Map();
  for (const instance of byCell.values()) {
    let mask = 0;
    const [[cellX, cellY]] = instanceCells(instance);
    SIDE_STEPS.forEach(([stepX, stepY], side) => {
      const other = byCell.get(`${cellX + stepX},${cellY + stepY},${instance.z}`);
      if (other && other.id !== instance.id) mask |= 1 << side;
    });
    if (mask) links.set(instance.id, mask);
  }
  return links;
}
// Linked Scrappy hydroponics as groups that share water and power, each in id order
export function scrappyGroups(modules) {
  const links = scrappyLinks(modules);
  const byCell = new Map();
  for (const instance of modules) if (links.has(instance.id)) byCell.set(`${instanceCells(instance)[0].join(',')},${instance.z}`, instance);
  const seen = new Set();
  const groups = [];
  for (const start of modules) {
    if (!links.has(start.id) || seen.has(start.id)) continue;
    const group = [];
    const queue = [start];
    seen.add(start.id);
    while (queue.length > 0) {
      const instance = queue.shift();
      group.push(instance);
      const [[cellX, cellY]] = instanceCells(instance);
      SIDE_STEPS.forEach(([stepX, stepY], side) => {
        if (!(links.get(instance.id) & (1 << side))) return;
        const other = byCell.get(`${cellX + stepX},${cellY + stepY},${instance.z}`);
        if (other && !seen.has(other.id)) {
          seen.add(other.id);
          queue.push(other);
        }
      });
    }
    groups.push(group.sort((first, second) => first.id - second.id));
  }
  return groups;
}
// Beds that share water and power: joined beds and linked Scrappy hydroponics
export const serviceBeds = (modules) => [...plotBeds(modules), ...scrappyGroups(modules)];
// Linked sides in each Scrappy hydroponic's own frame (hl), render only; bits 4 to 7 mark sides whose wire runs right of the pipe,
// so a link's wire keeps to world north of an east-west run and world east of a north-south one on both halves (Run M10)
export const wireRight = (worldSide) => worldSide === 1 || worldSide === 2;
export function withLinks(modules) {
  const links = scrappyLinks(modules);
  if (links.size === 0) return modules;
  return modules.map((instance) => {
    const mask = links.get(instance.id);
    if (!mask) return instance;
    let local = 0;
    for (let side = 0; side < 4; side++) {
      if (!(mask & (1 << side))) continue;
      const own = (side - (instance.rot & 3) + 4) & 3;
      local |= (1 << own) | (wireRight(side) ? 1 << (own + 4) : 0);
    }
    return { ...instance, hl: local };
  });
}
