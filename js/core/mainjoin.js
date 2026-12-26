import { CELL_MM, PIPE_BENDS, JOINED_MAIN_BENDS } from '../config.js';
import { SIDES, instancePose } from './grid.js';
import { isBasicPump, isBasicTank, builtInLift, tierLines } from './fx.js';
import { MAIN_PORT_SPOTS_MM } from './salvage.js';

// A basic pump placed against a Water main outlet joins it: the outlet runs straight into the pump (Run M13)
// The stamp mj = [main side, along, height] in the pump's own frame, set only when a player places, moves or turns one of the two
export const PUMP_OUTLET_SIDE = 1; // the basic pump's water outlet faces its own north
const ROUND_MM = 1000; // stamps keep three decimals
const MATCH_MM = 2e-3; // a stamp still matches its main within this
const CLEAR_MM = 3; // pump body clear of its cell edge
const TANK_MM = [4.5, 0.5, 11, 1, 4]; // tank radius, gap from the near clear, body height, cap, base height under the body
const OUTLET_MM = [1.2, 2.576532870531082]; // outlet pipe radius, height
const HOUSING_MM = [1, 3.9, 6, 2.5313]; // housing overlap into the tank, half width, height above the base, power port height
export const MAIN_JOIN_PIPE_MM = 1.4; // the main's outlet pipe radius, carried into the pump

const round = (value) => Math.round(value * ROUND_MM) / ROUND_MM;
const opposite = (side) => (side + 2) & 3;

// World point into a piece's own frame
function toLocal(instance, point) {
  const pose = instancePose(instance);
  const dx = point[0] - pose.x;
  const dy = point[1] - pose.y;
  const turns = pose.turns;
  const cos = [1, 0, -1, 0][turns];
  const sin = [0, 1, 0, -1][turns];
  return [dx * cos + dy * sin, -dx * sin + dy * cos, point[2] - pose.z];
}

// World point of a local one
function toWorld(instance, point) {
  const pose = instancePose(instance);
  const cos = [1, 0, -1, 0][pose.turns];
  const sin = [0, 1, 0, -1][pose.turns];
  return [pose.x + point[0] * cos - point[1] * sin, pose.y + point[0] * sin + point[1] * cos, pose.z + point[2]];
}

// The main's outlet facing a world side, with its world spot, or null
export function mainOutletToward(main, worldSide) {
  const local = (worldSide - main.rot) & 3;
  const spot = MAIN_PORT_SPOTS_MM.find(([side]) => side === local);
  return spot ? { local, position: toWorld(main, spot[1]) } : null;
}

// The stamp a pump would take against this main, or null when they cannot join
export function joinSpec(pump, main) {
  if (!isBasicPump(pump) || !isBasicTank(main) || pump.z !== main.z) return null;
  const worldSide = SIDES.findIndex(([dx, dy]) => pump.x + dx === main.x && pump.y + dy === main.y);
  if (worldSide < 0) return null;
  const side = (worldSide - pump.rot) & 3;
  // An outlet facing the main would pour back into it
  if (side === PUMP_OUTLET_SIDE) return null;
  const outlet = mainOutletToward(main, opposite(worldSide));
  if (!outlet) return null;
  const local = toLocal(pump, outlet.position);
  return [side, round(side === 0 || side === 2 ? local[1] : local[0]), round(local[2])];
}

const cellKey = (x, y, z) => `${x},${y},${z}`;
const mainsByCell = (modules) => new Map(modules.filter(isBasicTank).map((main) => [cellKey(main.x, main.y, main.z), main]));

// The main a stamped pump names, when the stamp still matches it
function stampedMain(pump, mains) {
  if (!Array.isArray(pump.mj)) return null;
  const [dx, dy] = SIDES[(pump.mj[0] + pump.rot) & 3];
  const main = mains.get(cellKey(pump.x + dx, pump.y + dy, pump.z));
  const spec = main ? joinSpec(pump, main) : null;
  return spec && spec[0] === pump.mj[0] && Math.abs(spec[1] - pump.mj[1]) <= MATCH_MM && Math.abs(spec[2] - pump.mj[2]) <= MATCH_MM ? main : null;
}

// First main a pump may join, in side order, or null
function firstJoin(pump, mains) {
  for (const [dx, dy] of SIDES) {
    const main = mains.get(cellKey(pump.x + dx, pump.y + dy, pump.z));
    const spec = main ? joinSpec(pump, main) : null;
    if (spec) return spec;
  }
  return null;
}

// Stamps after a change: touched pumps and pumps beside touched mains join or part; others keep theirs
export function settleJoins(modules, touchedIds) {
  const touched = new Set(touchedIds);
  const mains = mainsByCell(modules);
  const nearTouched = (pump) => SIDES.some(([dx, dy]) => {
    const main = mains.get(cellKey(pump.x + dx, pump.y + dy, pump.z));
    return !!main && touched.has(main.id);
  });
  let changed = false;
  const next = modules.map((instance) => {
    if (!isBasicPump(instance)) return instance;
    const kept = stampedMain(instance, mains);
    if (kept && !touched.has(instance.id) && !touched.has(kept.id)) return instance;
    const lost = Array.isArray(instance.mj) && !kept;
    if (!touched.has(instance.id) && !nearTouched(instance) && !lost) return instance;
    const spec = touched.has(instance.id) || nearTouched(instance) ? firstJoin(instance, mains) : null;
    const { mj, ...plain } = instance;
    if (spec && mj && spec.every((value, index) => value === mj[index])) return instance;
    changed = true;
    return spec ? { ...plain, mj: spec } : plain;
  });
  return changed ? next : modules;
}

// Joins that hold now: pump and main ids, the world side from the pump to the main, the main's lift
export function mainJoins(modules) {
  const mains = mainsByCell(modules);
  const joins = [];
  for (const pump of modules) {
    if (!isBasicPump(pump) || !Array.isArray(pump.mj)) continue;
    const main = stampedMain(pump, mains);
    if (main) joins.push({ pump: pump.id, main: main.id, side: (pump.mj[0] + pump.rot) & 3, lift: builtInLift(main) });
  }
  return joins;
}

// A clean stamp from a saved piece, or nothing
export const joinOf = (piece) => (Array.isArray(piece.mj) && piece.mj.length === 3 && Number.isInteger(piece.mj[0]) && piece.mj[0] >= 0 && piece.mj[0] <= 3 && piece.mj[0] !== PUMP_OUTLET_SIDE && piece.mj.slice(1).every((value) => Number.isFinite(value) && value >= 0 && value <= CELL_MM) ? { mj: [...piece.mj] } : {});

// Joined pump layout in its own frame: tank toward the main, outlet north out of the tank, housing on the south (Run M13B)
export function joinedPumpLayout(mj) {
  const [side, along, height] = mj;
  const [radius, gap, body, cap, base] = TANK_MM;
  const [pipe, outletZ] = OUTLET_MM;
  const [overlap, halfWidth, housingTall, powerZ] = HOUSING_MM;
  const far = CELL_MM - CLEAR_MM;
  // u runs from the main's face into the pump, v along that face
  const at = (u, v) => (side === 2 ? [u, v] : side === 0 ? [CELL_MM - u, v] : [v, u]);
  const alongU = side !== 3;
  const tankU = CLEAR_MM + radius + gap;
  const tankV = Math.min(far - radius, Math.max(CLEAR_MM + radius, along));
  const tankAt = at(tankU, tankV);
  const inletEnd = tankU - Math.sqrt(Math.max(0, radius * radius - (along - tankV) ** 2));
  // Housing opposite the outlet: along the south face, or beside the tank when the main is south
  const wide = halfWidth * 2;
  const east = tankAt[0] <= CELL_MM / 2;
  const housing = side === 3
    ? [tankAt[0] + radius - overlap, CLEAR_MM, far, CLEAR_MM + wide]
    : [east ? tankAt[0] : tankAt[0] - wide, CLEAR_MM, east ? tankAt[0] + wide : tankAt[0], tankAt[1] - radius + overlap];
  const power = side === 3
    ? { side: 0, position: [far, (housing[1] + housing[3]) / 2, powerZ] }
    : { side: 3, position: [(housing[0] + housing[2]) / 2, CLEAR_MM, powerZ] };
  return {
    side,
    alongU,
    tank: { at: tankAt, radius, base, top: base + body, cap },
    inlet: { from: -CLEAR_MM, to: inletEnd, along, height, radius: MAIN_JOIN_PIPE_MM },
    outlet: { at: tankAt, from: tankAt[1] + radius, to: far, height: outletZ, radius: pipe },
    housing: { box: housing, top: base + housingTall },
    ports: [
      { type: 'water-in', side, position: [...at(CLEAR_MM, along), height], joined: true },
      { type: 'water-out', side: PUMP_OUTLET_SIDE, position: [tankAt[0], far, outletZ] },
      { type: 'power', ...power },
    ],
  };
}

// Floors a joined outlet lifts: the main's built-in lift and the pump's own
export const joinedLift = (mainLift, pumpHead, headPerStory) => mainLift + Math.floor(pumpHead / headPerStory);

// A pump stamped as joined: its outlet is a pumped water source
export const isJoinedPump = (instance) => isBasicPump(instance) && Array.isArray(instance.mj);

// The main a pump is joined to now, or null
export function joinedMainOf(modules, instance) {
  if (!isJoinedPump(instance)) return null;
  const join = mainJoins(modules).find((entry) => entry.pump === instance.id);
  return join ? modules.find((entry) => entry.id === join.main) || null : null;
}

// Extra pipe bends a joined outlet gives: the main's own and two more
export function joinedBends(modules, instance) {
  const main = joinedMainOf(modules, instance);
  return main ? (tierLines(main) || { pipeBends: PIPE_BENDS }).pipeBends - PIPE_BENDS + JOINED_MAIN_BENDS : 0;
}
