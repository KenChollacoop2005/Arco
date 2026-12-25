import { CELL_MM, STORY_MM, BRIDGE_FAMILIES, FARM_FAMILIES, AMENITY_NEAR_CELLS, OUTWARD_REACH_CELLS, EXOTIC_DREAM_RULES } from '../config.js';
import { FAMILIES, residentCapacity } from './catalog.js';
import { EMITTER_FAMILIES } from './emitters.js';
import { INDUSTRY_FAMILIES, cellGap, FIRST_FLOOR, EXOTIC_DREAM_FAMILIES } from './residents.js';
import { instanceCells } from './grid.js';
import { bridgeArchIds } from './archbridge.js';
import { isNoisy } from './fx.js';

const NEAREST_SHOWN = 3; // most modules shown when none is in range

// Modules of these families within cells of the home, or the nearest few when none is
function near(modules, home, families, cells) {
  const ranked = modules.filter((other) => other.id !== home.id && families.includes(other.family)).map((other) => ({ id: other.id, gap: cellGap(home, other) })).sort((first, second) => first.gap - second.gap);
  const inRange = ranked.filter((entry) => entry.gap <= cells);
  return (inRange.length > 0 ? inRange : ranked.slice(0, NEAREST_SHOWN)).map((entry) => entry.id);
}

const neighbours = (analysis, id) => {
  const entry = analysis && analysis.modules && analysis.modules[id];
  return entry ? [...new Set([...entry.side, ...entry.above, ...entry.below])] : [];
};

// Light sources as rings: centre and radius in mm
const rings = (lights, kinds = null) => ((lights && lights.sources) || []).filter((source) => source.lit && (!kinds || kinds.includes(source.kind))).map((source) => ({ point: source.point, radius: source.radius * CELL_MM, module: source.module }));

// Power: blocked cable routes into the home, what blocks them, and the nearest relay
function powerFocus(flows, home) {
  const services = flows && flows.services;
  const out = { modules: [], lines: [] };
  if (!services) return out;
  for (const wire of services.blocked || []) {
    if (wire.type !== 'wire' || !wire.to || wire.to.module !== home.id) continue;
    out.lines.push(wire.points);
    if (wire.blocked && wire.blocked.module !== null && wire.blocked.module !== undefined) out.modules.push(wire.blocked.module);
  }
  const report = services.power && services.power.consumers && services.power.consumers[home.id];
  if (report && report.nearestRelay) out.modules.push(report.nearestRelay.module);
  return out;
}

// Range preview of each condition, as its rule measures: sphere (straight-line cells), box (cells on every axis),
// touch (face to face), view (free cells out from a side wall), light (a lit light's reach), plane (a floor)
export const TRAIT_VISUALS = {
  'need:water': [], 'need:power': [],
  'want:high': ['plane'], 'want:low': ['plane'], 'want:outward': ['view'], 'want:calm': ['box'], 'want:amenity': ['sphere'], 'want:farm': ['sphere'],
  'want:stepfree': ['route'], 'want:alone': [], 'want:roommate': [], 'want:neighbour': ['touch'], 'want:community': ['touch'], 'want:nextto': ['touch'],
  'want:water': [], 'want:power': [], 'want:lit': ['light'], 'want:stay': [], 'want:move': [],
  'hate:industry': ['box'], 'hate:noise': ['touch'], 'hate:disposal': ['box'], 'hate:heights': ['plane'], 'hate:ground': ['plane'], 'hate:stairs': ['route'],
  'hate:walk': ['route'], 'hate:dark': ['light'], 'hate:glare': ['light'], 'hate:cables': [], 'hate:crowding': ['touch'], 'hate:view': ['view'],
  'hate:amenity': ['sphere'], 'hate:feud': ['touch'],
  'dream:tall': ['plane'], 'dream:bridge': [], 'dream:garden': [], 'dream:market': [],
  'dream:mentorlibrary': ['sphere'], 'dream:mentorschool': ['sphere'], 'dream:collectorrarities': ['sphere'], 'dream:collectorfamilies': ['sphere'],
  'dream:hermittower': ['sphere', 'plane'], 'dream:hermitretreat': ['sphere'], 'dream:alchemistsprings': ['sphere'], 'dream:alchemistbaths': ['sphere'],
  'dream:mayorhomes': ['sphere'], 'dream:mayornightlife': ['sphere'], 'dream:ratundercroft': ['sphere', 'plane'], 'dream:ratshanties': ['sphere'],
  'dream:cartovista': ['sphere', 'view'], 'dream:cartosummit': ['plane'],
};
export const traitVisuals = (kind, id) => TRAIT_VISUALS[`${kind}:${id}`];

// Exotic dream radii, by their rule keys, all straight-line cells
const EXOTIC_RADII = {
  mentorlibrary: ['library', 'residentCells'], mentorschool: ['school', 'lookout'], collectorrarities: ['cells'], collectorfamilies: ['cells'],
  hermittower: ['shrine'], hermitretreat: ['farm', 'alone'], alchemistsprings: ['cells'], alchemistbaths: ['bathhouse', 'well'], mayorhomes: ['cells'],
  mayornightlife: ['cells'], ratundercroft: ['amenity'], ratshanties: ['cells'], cartovista: ['lookout'],
};
// Exotic dream floor rules: the plane's height in mm
const EXOTIC_FLOORS = {
  hermittower: () => (EXOTIC_DREAM_RULES.hermittower.floor - FIRST_FLOOR) * STORY_MM,
  cartosummit: () => (EXOTIC_DREAM_RULES.cartosummit.floor - FIRST_FLOOR) * STORY_MM,
  ratundercroft: () => STORY_MM,
};

// The home's box in mm
function homeBox(home) {
  const cells = instanceCells(home);
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  return { min: [Math.min(...xs) * CELL_MM, Math.min(...ys) * CELL_MM, home.z * STORY_MM], max: [(Math.max(...xs) + 1) * CELL_MM, (Math.max(...ys) + 1) * CELL_MM, (home.z + home.h) * STORY_MM] };
}
const HALF = [CELL_MM / 2, CELL_MM / 2, STORY_MM / 2]; // cell centre offset per axis
const STEP = [CELL_MM, CELL_MM, STORY_MM]; // one cell per axis
// Straight-line cells from any home cell centre: the centres' box grown by a radius
const sphereOf = (box, cells) => ({ type: 'sphere', core: { min: box.min.map((value, axis) => value + HALF[axis]), max: box.max.map((value, axis) => value - HALF[axis]) }, radius: cells * CELL_MM });
// Cells on every axis: the home's box grown that many cells, never under the plinth
const boxOf = (box, cells) => ({ type: 'box', min: box.min.map((value, axis) => Math.max(axis === 2 ? 0 : -Infinity, value - cells * STEP[axis])), max: box.max.map((value, axis) => value + cells * STEP[axis]) });
const slab = (min, max) => ({ type: 'box', min, max });
// Face to face: one cell beside each side, above and below
function touchOf(box) {
  const [x0, y0, z0] = box.min;
  const [x1, y1, z1] = box.max;
  const out = [slab([x0 - CELL_MM, y0, z0], [x0, y1, z1]), slab([x1, y0, z0], [x1 + CELL_MM, y1, z1]), slab([x0, y0 - CELL_MM, z0], [x1, y0, z1]), slab([x0, y1, z0], [x1, y1 + CELL_MM, z1]), slab([x0, y0, z1], [x1, y1, z1 + STORY_MM])];
  if (z0 > 0) out.push(slab([x0, y0, z0 - STORY_MM], [x1, y1, z0]));
  return out;
}
// Free cells out from each side wall, as far as the rule looks
function viewOf(box, cells) {
  const [x0, y0, z0] = box.min;
  const [x1, y1, z1] = box.max;
  const reach = cells * CELL_MM;
  return [slab([x0 - reach, y0, z0], [x0, y1, z1]), slab([x1, y0, z0], [x1 + reach, y1, z1]), slab([x0, y0 - reach, z0], [x1, y0, z1]), slab([x0, y1, z0], [x1, y1 + reach, z1])];
}
const lightSpheres = (rings) => rings.map((ring) => ({ type: 'sphere', core: { min: ring.point, max: ring.point }, radius: ring.radius }));

// Range shapes in mm for a trait at its home
function shapesOf(kind, trait, home, focus) {
  const id = trait.id;
  const visuals = traitVisuals(kind, id) || [];
  const box = homeBox(home);
  const shapes = [];
  if (visuals.includes('box')) shapes.push(boxOf(box, trait.cells));
  if (visuals.includes('touch')) shapes.push(...touchOf(box));
  if (visuals.includes('light')) shapes.push(...lightSpheres(focus.rings));
  if (visuals.includes('sphere')) {
    const radii = kind === 'dream' ? EXOTIC_RADII[id].map((key) => EXOTIC_DREAM_RULES[id][key]) : [trait.cells === undefined ? AMENITY_NEAR_CELLS : trait.cells];
    for (const cells of [...new Set(radii)].sort((first, second) => second - first)) shapes.push(sphereOf(box, cells));
  }
  if (visuals.includes('view')) shapes.push(...viewOf(box, kind === 'dream' ? EXOTIC_DREAM_RULES[id].reach : OUTWARD_REACH_CELLS));
  if (visuals.includes('plane')) shapes.push({ type: 'plane', z: kind === 'dream' && EXOTIC_FLOORS[id] ? EXOTIC_FLOORS[id]() : focus.level });
  return shapes;
}

// Perk reaches as one focus: the pieces and residents they reach lit, a cell box (or the faces it touches) round each home (Run M13)
// reaches: [{reach (perkReach), home (instance)}]
export function perkFocus(reaches) {
  const focus = { modules: [], residents: [], level: null, rings: [], lines: [], shapes: [], tone: 'want' };
  for (const { reach, home } of reaches) {
    const box = homeBox(home);
    if (reach.cells !== null) focus.shapes.push(boxOf(box, reach.cells));
    if (reach.touch) focus.shapes.push(...touchOf(box));
    focus.modules.push(...reach.modules);
    focus.residents.push(...reach.residents);
  }
  focus.modules = [...new Set(focus.modules)];
  focus.residents = [...new Set(focus.residents)];
  return focus;
}

// An amenity's service range: its own box and a straight-line cell sphere round it
export function rangeFocus(instance, cells) {
  return { modules: [instance.id], residents: [], level: null, rings: [], lines: [], shapes: [sphereOf(homeBox(instance), cells)], tone: 'want' };
}

// What a trait highlights
// ctx: {modules, home (instance), homeOf(residentId), analysis ({modules, flows, walking, lights}), start (home id)}
export function traitFocus(kind, trait, ctx) {
  const focus = { modules: [], residents: [], level: null, rings: [], lines: [], shapes: [], tone: kind === 'need' ? trait.id : kind };
  const { modules, home, analysis } = ctx;
  if (!home) {
    if (trait.resident) focus.residents.push(trait.resident);
    return focus;
  }
  const tagText = `${kind}:${trait.id}`;
  const byFamily = (families) => modules.filter((other) => families.includes(other.family)).map((other) => other.id);
  const homesNext = () => neighbours(analysis, home.id).filter((id) => {
    const other = modules.find((instance) => instance.id === id);
    return other && residentCapacity(other) > 0;
  });
  if (tagText === 'want:calm' || tagText === 'hate:industry') focus.modules = near(modules, home, kind === 'hate' ? [...new Set([...INDUSTRY_FAMILIES, ...EMITTER_FAMILIES])] : INDUSTRY_FAMILIES, trait.cells);
  else if (tagText === 'hate:disposal') focus.modules = near(modules, home, ['disposal'], trait.cells);
  else if (tagText === 'hate:noise') focus.modules = neighbours(analysis, home.id).filter((id) => isNoisy(modules.find((instance) => instance.id === id)));
  else if (tagText === 'want:farm') focus.modules = byFamily(FARM_FAMILIES);
  else if (trait.id === 'amenity') focus.modules = modules.filter((other) => FAMILIES[other.family].amenity === trait.type).map((other) => other.id);
  else if (trait.id === 'nextto' || trait.id === 'feud') {
    focus.residents.push(trait.resident);
    const theirs = ctx.homeOf(trait.resident);
    if (theirs !== null && theirs !== undefined) focus.modules.push(theirs);
  } else if (tagText === 'want:lit' || tagText === 'hate:dark') focus.rings = rings(analysis.lights);
  else if (tagText === 'hate:glare') focus.rings = rings(analysis.lights, ['floodlight']);
  else if (tagText === 'want:stepfree' || tagText === 'hate:stairs' || tagText === 'hate:walk') {
    const route = analysis.walking && analysis.walking.routes && analysis.walking.routes[home.id];
    if (route) focus.lines.push(route);
  } else if (tagText === 'want:high') focus.level = (trait.floor - FIRST_FLOOR) * STORY_MM;
  else if (tagText === 'want:low' || tagText === 'hate:heights') focus.level = trait.floor * STORY_MM;
  else if (tagText === 'hate:ground') focus.level = STORY_MM;
  else if (tagText === 'dream:tall') focus.level = trait.floors * STORY_MM;
  else if (tagText === 'want:neighbour' || tagText === 'want:community' || tagText === 'hate:crowding') focus.modules = homesNext();
  else if (tagText === 'dream:bridge') focus.modules = [...byFamily(BRIDGE_FAMILIES), ...bridgeArchIds(modules)];
  else if (tagText === 'dream:garden' || tagText === 'dream:market') focus.modules = byFamily([trait.id]);
  else if (kind === 'dream' && EXOTIC_DREAM_FAMILIES[trait.id]) focus.modules = byFamily(EXOTIC_DREAM_FAMILIES[trait.id].flat());
  else if (tagText === 'want:power' || tagText === 'need:power') Object.assign(focus, powerFocus(analysis.flows, home));
  else if ((tagText === 'want:stay' || tagText === 'want:move') && ctx.start !== null && ctx.start !== undefined) focus.modules = [ctx.start];
  focus.shapes = shapesOf(kind, trait, home, focus);
  if (focus.modules.length === 0 && focus.lines.length === 0 && focus.rings.length === 0 && focus.level === null) focus.modules = [home.id];
  focus.modules = [...new Set(focus.modules)];
  return focus;
}
