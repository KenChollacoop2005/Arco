import { joinOf } from './mainjoin.js';
import {
  PUZZLE_FORMAT_VERSION, PUZZLE_GENERATOR_VERSION, PUZZLE_MAX_PIECES, PUZZLE_ANSWER, PUZZLE_PRESET_RESIDENTS, PUZZLE_REMOVED,
  PUZZLE_SPLIT_TRIES, PUZZLE_SITE, PUZZLE_TRAY_PIECES, PUZZLE_DECOYS, PUZZLE_DECOY_TRIES, PUZZLE_AMENITY_TYPES, PUZZLE_CAPS, PUZZLE_WEEK, PUZZLE_TRAIT_SHARE, PUZZLE_TRAIT_TRIES, PUZZLE_REROLLS, PAR_STEPS, PAR_MAX_BUILDS, PAR_PIECE_SHARE, PAR_PLACE_TRIES, PAR_CLIMB_BUILDS, PAR_RESIDENT_ROUNDS, PAR_PRUNE_ROUNDS, PAR_REPLANS, PAR_NEAR_ROUNDS, PAR_NEAR_BUILDS,
  PAR_POINTS, PAR_START_SHARE, PAR_SHARE, PAR_HATE_EASE, PAR_SHARE_FLOOR, RARITY_EXTRAS, COMMUNITY_PEOPLE_FROM, PIECE_ID_BASE, WATER_SOURCE_FAMILIES, DAILY_NEED_SHARE_AFTER, DAILY_POWER_FIX_AFTER, DAILY_POWER_SUM_AFTER, DAILY_GLARE_SIGHT_AFTER, DAILY_CABLE_CLUTTER_AFTER, BRIDGE_FAMILIES, FARM_FAMILIES, EXOTICS,
} from '../config.js';
import { FAMILIES, FAMILY_IDS, hasPump, normalizeVariant, rollExtraPorts, rollPassThrough, residentCapacity, categoryOn, CATEGORIES, ARCH_FAMILY } from './catalog.js';
import { archEnds } from './supports.js';
import { variantKey, worldFromModules, toBody, plinthCells, instanceCells, moduleAt } from './grid.js';
import { checkPlacement, supportsUnder, validateStructure } from './placement.js';
import { computeEffects, homeFits, mergeExtra, effectsKey } from './perkeffects.js';
import { attachFx } from './fx.js';
import { facingProblem, CLIMB_FAMILIES, LEAN_FAMILIES } from './climbs.js';
import { capKinds, isUtility, overCaps, weekIndex, weekRow, UTILITY_KIND } from './puzzlecaps.js';
import { checkStability } from './stability.js';
import { streamFrom, markArch } from './stream.js';
import { generate } from './generator.js';
import { restLevel } from './build.js';
import { powerRole } from './power.js';
import { makeRng, mixSeed, hashString } from './rng.js';
import { residentRarity } from './rarity.js';
import { rollResident, evaluateResidents, structureResults, residentExtras, traitsOf, isHome, EXOTIC_DREAM_FAMILIES, FLOOR_RULES } from './residents.js';
import { impossiblePairs } from './wantpairs.js';
import { scoreLayout } from './scoring.js';
import { parseWiring, wiringEmpty, wiringProblems, serviceBase, baseFrom, emptyWiring, mapWiring } from './wiring.js';
import { prewire, keepPassing } from './prewire.js';

const STRUCTURE_PROBLEMS = ['over-count', 'placement', 'site-broken', 'unstable']; // with these, lines are not judged

// Puzzles with stored lines use drawn lines only; older files keep automatic ones
export const autoFor = (puzzle) => !puzzle.wires;

const PUZZLE_SALT = 0x9a221e; // keeps puzzle rolls apart from the generator
const PAR_SALT = 0x9a2; // keeps par search rolls apart
const ADDED_SALT = 0xadd; // keeps added piece seeds apart
const TRIM_SALT = 0x7a1; // keeps cap trimming rolls apart
const AMENITY_SALT = 0xa3e; // keeps the puzzle's amenity picks apart
const EXOTIC_SALT = 0xe0d1; // orders the named Exotics and their dreams for a Daily Exotic
const DECOY_SALT = 0xdec0; // decoy rolls for each Exotic dream tried
const EXOTIC_IDS = Object.keys(EXOTICS);
const DREAM_PLACE_CELLS = 2; // cells around the Exotic's home tried for a dream piece
const DREAM_PLACE_BUILDS = 24; // most new structures the dream step may score

const isWaterSource = (instance) => WATER_SOURCE_FAMILIES.includes(instance.family);
const isPowerSource = (instance) => (powerRole(instance) || {}).kind === 'source';
const byOrder = (first, second) => first.z - second.z || first.y - second.y || first.x - second.x || first.id - second.id;

// Content rules of an answer: sources, a pump, enough homes; amenities come from traits
export function answerProblems(modules, residents) {
  const problems = [];
  if (modules.length > PUZZLE_MAX_PIECES) problems.push('too-many-pieces');
  if (!modules.some(isWaterSource)) problems.push('no-water-source');
  if (!modules.some(isPowerSource)) problems.push('no-power-source');
  if (!modules.some(hasPump)) problems.push('no-pump');
  if (modules.reduce((sum, instance) => sum + residentCapacity(instance), 0) < residents) problems.push('too-few-homes');
  return problems;
}

const variantOf = (instance) => {
  const { id, x, y, z, rot, ...variant } = instance;
  return variant;
};

// Anchors: cores, ground-floor modules, and whatever holds one up; never moved
const anchorCache = new WeakMap();
export function anchorIds(site) {
  if (anchorCache.has(site)) return anchorCache.get(site);
  const world = worldFromModules(site);
  const byId = new Map(site.map((instance) => [instance.id, instance]));
  const anchors = new Set(site.filter((instance) => instance.z === 0 || instance.family === 'core').map((instance) => instance.id));
  const queue = [...anchors];
  while (queue.length > 0) {
    for (const below of supportsUnder(world, byId.get(queue.pop()))) {
      if (!below || below === 'plinth' || anchors.has(below.id)) continue;
      anchors.add(below.id);
      queue.push(below.id);
    }
  }
  anchorCache.set(site, anchors);
  return anchors;
}

// Site pieces the layout returned to the tray, by key
function returnedKeys(puzzle, layout) {
  const counts = new Map();
  for (const instance of puzzle.site) if (layout.site && layout.site[instance.id] === null) counts.set(variantKey(instance), (counts.get(variantKey(instance)) || 0) + 1);
  return counts;
}

// Tray pieces left unused; placed pieces count first against returned site pieces of their key
export function unusedTrayPieces(puzzle, layout) {
  const returned = returnedKeys(puzzle, layout);
  const placed = new Map();
  for (const piece of layout.pieces) placed.set(piece.key, (placed.get(piece.key) || 0) + 1);
  let fromTray = 0;
  for (const [key, count] of placed) fromTray += Math.max(0, count - (returned.get(key) || 0));
  return trayTotal(puzzle) - fromTray;
}

// Site pieces returned to the tray; placing one back refunds nothing
export function demolishedCount(puzzle, layout) {
  let count = 0;
  for (const total of returnedKeys(puzzle, layout).values()) count += total;
  return count;
}

// Site pieces moved to a new spot; a returned one is demolition instead
export function movedSiteCount(puzzle, layout) {
  const ids = new Set(puzzle.site.map((instance) => instance.id));
  return Object.entries(layout.site || {}).filter(([id, move]) => move !== null && ids.has(Number(id))).length;
}

// Modules of a layout: the site with its moves and returns, then placed pieces
export function layoutModules(puzzle, layout) {
  const variants = new Map(puzzle.tray.map((entry) => [entry.key, entry.variant]));
  for (const instance of puzzle.site) if (!variants.has(variantKey(instance))) variants.set(variantKey(instance), variantOf(instance));
  const moves = layout.site || {};
  const site = [];
  for (const instance of puzzle.site) {
    const move = moves[instance.id];
    if (move === null) continue;
    site.push(move ? { ...instance, x: move.cell[0], y: move.cell[1], z: move.cell[2], rot: move.rot & 3, siteMoved: 1 } : instance);
  }
  const pieces = layout.pieces.map((piece, index) => ({ ...variants.get(piece.key), id: PIECE_ID_BASE + index, x: piece.cell[0], y: piece.cell[1], z: piece.cell[2], rot: piece.rot & 3, ...(piece.pe !== undefined ? { pe: piece.pe } : {}), ...joinOf(piece) }));
  // An arch over the stream is marked wet where it stands
  const arched = pieces.filter((instance) => instance.family === ARCH_FAMILY);
  const stream = arched.length > 0 && puzzle.stream ? streamFrom(puzzle.stream) : null;
  for (const instance of arched) {
    markArch(stream, instance);
  }
  return [...site, ...pieces].sort(byOrder);
}

// A site move that keeps the piece on its own cell (a turn in place)
export const sameSpot = (instance, move) => !!instance && move.cell[0] === instance.x && move.cell[1] === instance.y && move.cell[2] === instance.z;
const cellOk = (entry) => Array.isArray(entry.cell) && entry.cell.length === 3 && entry.cell.every(Number.isInteger) && Number.isInteger(entry.rot);

const byIdOf = (modules, id) => modules.find((instance) => instance.id === id) || null;

// Validity of a submitted layout: anchors kept, tray counts, placement, stability, homes with room
// baseOf: makes or finds the serviceBase of the layout's modules
// effectsOf(modules): perk and amenity effects for this layout (Arcology and Infinite), or none
export function validateLayout(puzzle, layout, { baseOf = serviceBase, effectsOf = null } = {}) {
  const problems = [];
  if (!layout || !Array.isArray(layout.pieces) || !layout.residents || typeof layout.residents !== 'object') return { ok: false, problems: ['bad-layout'] };
  const wiring = parseWiring(layout.wires);
  if (!wiring) return { ok: false, problems: ['bad-layout'] };
  if (layout.site !== undefined && (!layout.site || typeof layout.site !== 'object')) return { ok: false, problems: ['bad-layout'] };
  const siteById = new Map(puzzle.site.map((instance) => [instance.id, instance]));
  const anchors = anchorIds(puzzle.site);
  for (const [id, move] of Object.entries(layout.site || {})) {
    if (!siteById.has(Number(id)) || (move !== null && !cellOk(move))) return { ok: false, problems: ['unknown-piece'] };
    if (anchors.has(Number(id))) problems.push('anchor-moved');
    // A moved site piece rests on another module; turning in place is allowed
    else if (move !== null && move.cell[2] === 0 && !sameSpot(siteById.get(Number(id)), move)) problems.push('site-on-plinth');
  }
  // Pieces returned from the site join the tray
  const left = new Map(puzzle.tray.map((entry) => [entry.key, entry.count]));
  for (const [key, count] of returnedKeys(puzzle, layout)) left.set(key, (left.get(key) || 0) + count);
  for (const piece of layout.pieces) {
    if (!cellOk(piece) || !left.has(piece.key)) return { ok: false, problems: ['unknown-piece'] };
    left.set(piece.key, left.get(piece.key) - 1);
    if (left.get(piece.key) < 0) problems.push('over-count');
  }
  const modules = layoutModules(puzzle, layout);
  const effects = effectsOf ? effectsOf(modules) : null;
  if (effects) attachFx(modules, effects);
  const stream = streamFrom(puzzle.stream);
  // Pieces and moved site pieces first, then site
  const moved = (instance) => instance.id >= PIECE_ID_BASE || !!(layout.site && layout.site[instance.id]);
  const ordered = [...modules.filter(moved), ...modules.filter((instance) => !moved(instance))];
  // Site pieces indexed last keep their cells, so an overlap is the new piece's fault; the Core, an anchor, breaks instead
  const world = worldFromModules([...ordered.filter((instance) => instance.hub), ...ordered.filter((instance) => !instance.hub)]);
  // Details name the failing check's module or line for the Submit message
  const details = {};
  const arcology = puzzle.id === 'arcology';
  const broken = ordered.find((instance) => !checkPlacement(world, instance, { stream, ignoreCap: true, freeSides: true, arcology }).ok);
  if (broken) {
    problems.push(moved(broken) ? 'placement' : 'site-broken');
    details[moved(broken) ? 'placement' : 'site-broken'] = { module: broken.id, family: broken.family, reason: checkPlacement(world, broken, { stream, ignoreCap: true, freeSides: true, arcology }).reason };
  }
  if (problems.length === 0) {
    const stability = checkStability(modules.map(toBody));
    if (stability.status !== 'pass') {
      problems.push('unstable');
      const fallen = [...stability.modules].find(([, entry]) => entry.status === 'fail');
      const id = fallen ? Number(fallen[0]) : null;
      if (id !== null && byIdOf(modules, id)) details.unstable = { module: id, family: byIdOf(modules, id).family };
    }
  }
  const byId = new Map(modules.map((instance) => [instance.id, instance]));
  const known = new Map(puzzle.residents.map((resident) => [resident.id, resident]));
  const count = new Map();
  for (const [resident, home] of Object.entries(layout.residents)) {
    if (!known.has(resident)) problems.push('unknown-resident');
    if (home === null) continue;
    const instance = byId.get(home);
    if (!instance || !isHome(instance)) {
      problems.push('not-a-home');
      continue;
    }
    if (!count.has(home)) count.set(home, []);
    count.get(home).push(known.has(resident) ? known.get(resident).rarity : undefined);
    if (!effects && count.get(home).length > residentCapacity(instance)) problems.push('home-full');
  }
  // With effects: wards and packed rooms add room, wards for Commons only
  if (effects) for (const [home, rarities] of count) if (!homeFits(byId.get(home), rarities, effects.homes)) problems.push('home-full');
  // Lines re-checked by the drawing rules, on a structure that is itself sound
  const unsound = problems.some((problem) => STRUCTURE_PROBLEMS.includes(problem));
  if (!unsound && !wiringEmpty(wiring)) {
    const base = baseOf(modules);
    if (effects) attachFx(base.modules, effects);
    const lines = wiringProblems(base, wiring);
    if (lines.length > 0) {
      problems.push('bad-wire');
      details['bad-wire'] = lines[0];
    }
  }
  return { ok: problems.length === 0, problems: [...new Set(problems)], ...(Object.keys(details).length > 0 ? { details } : {}), ...(effects ? { effects } : {}) };
}

// Perk and amenity effects of a layout; puzzle.effects: {arcology, residents: {id: {rarity, perks, notice}}, owned: {pieceKey: {rarity, seed, special}}, previous}
export function layoutEffects(puzzle, layout, modules) {
  const spec = puzzle.effects;
  const keyOfPiece = new Map(layout.pieces.map((piece, index) => [PIECE_ID_BASE + index, piece.key]));
  const owned = spec.owned || {};
  const info = (id) => {
    const entry = owned[keyOfPiece.get(id)];
    return entry ? { owned: true, ...entry } : { owned: false };
  };
  const residents = puzzle.residents.map((resident) => {
    const extra = (spec.residents || {})[resident.id] || {};
    const home = layout.residents[resident.id];
    return { key: resident.id, home: home === undefined ? null : home, rarity: extra.rarity || resident.rarity, perks: extra.perks || null, notice: !!extra.notice, wants: resident.wants, hates: resident.hates || [] };
  });
  return computeEffects({ modules, residents, info, previous: spec.previous || {}, arcology: !!spec.arcology, unlimited: !!spec.unlimited, floorRule: floorRuleOf(puzzle) });
}

// Assignments with every resident listed, unplaced as null
const assignmentsOf = (puzzle, layout) => Object.fromEntries(puzzle.residents.map((resident) => [resident.id, layout.residents[resident.id] === undefined ? null : layout.residents[resident.id]]));
const trayTotal = (puzzle) => puzzle.tray.reduce((sum, entry) => sum + entry.count, 0);

// Cache key of a structure with its residents' extra demand
export const layoutKey = (layout, extra) => JSON.stringify([layout.pieces, layout.site || null, extra, layout.wires || null]);
// Cache key of the structure alone, for its service base
export const structureKey = (layout) => JSON.stringify([layout.pieces, layout.site || null]);
const keyOf = (puzzle, layout) => layoutKey(layout, residentExtras(puzzle.residents, assignmentsOf(puzzle, layout)));

// Dailies before the people count keep counting lived-in homes for the community want
const legacyCache = new WeakMap();
export function scoringResidents(puzzle) {
  if (!puzzle.date || puzzle.date >= COMMUNITY_PEOPLE_FROM) return puzzle.residents;
  if (!legacyCache.has(puzzle)) legacyCache.set(puzzle, puzzle.residents.map((resident) => ({ ...resident, wants: resident.wants.map((want) => (want.id === 'community' ? { ...want, homes: true } : want)) })));
  return legacyCache.get(puzzle);
}

// True when a puzzle judges basic needs without extra wants: effects on, or a Daily after the cutoff
export const sharesNeeds = (puzzle) => !!puzzle.effects || (typeof puzzle.date === 'string' && puzzle.date > DAILY_NEED_SHARE_AFTER);
// Today's and past Dailies keep power passing along chains, so their par never moves
export const oldPowerOn = (date) => typeof date === 'string' && date <= DAILY_POWER_FIX_AFTER;
// Glare needs a clear line from the floodlight: the Arcology and Dailies after the rule change
export const glareSightOn = (puzzle) => !!puzzle.effects || typeof puzzle.date !== 'string' || puzzle.date > DAILY_GLARE_SIGHT_AFTER;
// Floor rule a puzzle is scored with: the browser stamps an old-rule account's puzzles
export const floorRuleOf = (puzzle) => (Object.values(FLOOR_RULES).includes(puzzle.floorRule) ? puzzle.floorRule : FLOOR_RULES.covered);
export const cableClutterOn = (puzzle) => !!puzzle.effects || typeof puzzle.date !== 'string' || puzzle.date > DAILY_CABLE_CLUTTER_AFTER;
export const oldPowerFor = (puzzle) => !puzzle.effects && oldPowerOn(puzzle.date);
// Today's and past Dailies link one drawn wire per powered piece, so their scores never move
export const oneFeedOn = (date) => typeof date === 'string' && date <= DAILY_POWER_SUM_AFTER;
export const oneFeedFor = (puzzle) => !puzzle.effects && oneFeedOn(puzzle.date);

// Scores a layout; cache maps a structure and extras key to its results
export function scorePuzzleLayout(puzzle, layout, { cache = null, par = puzzle.par ? puzzle.par.points : 0 } = {}) {
  const baseOf = (modules) => baseFrom(cache, structureKey(layout), modules);
  // The Daily has no effects; the Arcology and Infinite set puzzle.effects
  const effectsOf = puzzle.effects ? (modules) => layoutEffects(puzzle, layout, modules) : null;
  const validity = validateLayout(puzzle, layout, { baseOf, effectsOf });
  if (!validity.ok) return { valid: false, problems: validity.problems, details: validity.details || {}, score: null, evaluations: [] };
  const effects = validity.effects || null;
  return { valid: true, problems: [], ...scoreChecked(puzzle, layout, effects, { cache, par }), ...(effects ? { effects } : {}) };
}

// Arcology plan with a broken rule: blocked lines carry nothing, the rest keeps the Arcology rules
export function scoreArcologyLoose(puzzle, layout, { cache = null, blocked = null } = {}) {
  const modules = layoutModules(puzzle, layout);
  const effects = layoutEffects(puzzle, layout, modules);
  const wiring = parseWiring(layout.wires);
  let lines = blocked || [];
  if (!blocked && wiring && !wiringEmpty(wiring)) {
    const base = baseFrom(cache, structureKey(layout), attachFx(modules, effects));
    attachFx(base.modules, effects);
    lines = wiringProblems(base, wiring);
  }
  const dropped = new Set(lines.map((line) => line.index));
  const kept = dropped.size > 0 ? { ...layout, wires: { ...layout.wires, connections: layout.wires.connections.filter((connection, index) => !dropped.has(index)) } } : layout;
  return { ...scoreChecked(puzzle, kept, effects, { cache, par: puzzle.par ? puzzle.par.points : 0 }), blocked: lines };
}

// Score and evaluations of a layout under its effects
function scoreChecked(puzzle, layout, effects, { cache, par }) {
  const baseOf = (modules) => baseFrom(cache, structureKey(layout), modules);
  const modules = attachFx(layoutModules(puzzle, layout), effects);
  const base = layout.wires ? baseOf(modules) : null;
  if (base && effects) attachFx(base.modules, effects);
  const assignments = assignmentsOf(puzzle, layout);
  const extra = mergeExtra(residentExtras(puzzle.residents, assignments), effects);
  const key = layoutKey(layout, extra) + effectsKey(effects);
  let results = cache && cache.get(key);
  if (!results) {
    results = structureResults(modules, puzzle.seed, extra, { wiring: layout.wires || null, base, auto: autoFor(puzzle), decor: false, oldPower: oldPowerFor(puzzle), oneFeed: oneFeedFor(puzzle) });
    if (cache) cache.set(key, results);
  }
  const evaluations = evaluateResidents(modules, results, scoringResidents(puzzle), assignments, effects, { needShare: sharesNeeds(puzzle), glareSight: glareSightOn(puzzle), cableClutter: cableClutterOn(puzzle), floorRule: floorRuleOf(puzzle) });
  const score = scoreLayout(evaluations, { unused: unusedTrayPieces(puzzle, layout), par, demolished: demolishedCount(puzzle, layout), moved: movedSiteCount(puzzle, layout) });
  return { score, evaluations };
}

// Modules nothing else rests on
function freeTops(modules) {
  const world = worldFromModules(modules);
  const carrying = new Set();
  for (const instance of modules) for (const below of supportsUnder(world, instance)) if (below && below !== 'plinth') carrying.add(below.id);
  // An arch's end walls carry it
  for (const instance of modules) {
    if (instance.family !== ARCH_FAMILY) continue;
    for (const [cellX, cellY] of archEnds(instanceCells(instance), instance.rot)) {
      const wall = moduleAt(world, cellX, cellY, instance.z);
      if (wall) carrying.add(wall.id);
    }
  }
  return modules.filter((instance) => !carrying.has(instance.id));
}

// Site: the answer less a few pieces taken off the top, while the rest still stands
function splitSite(rng, modules) {
  for (let attempt = 0; attempt < PUZZLE_SPLIT_TRIES; attempt++) {
    let site = [...modules];
    const rest = [];
    for (let count = rng.int(...PUZZLE_REMOVED); count > 0 && site.length > 1; count--) {
      // Arches stay in the site, never in the tray
      const free = freeTops(site);
      const open = free.filter((instance) => instance.family !== ARCH_FAMILY);
      if (open.length === 0) break;
      const taken = rng.pick(open);
      site = site.filter((instance) => instance !== taken);
      rest.push(taken);
    }
    // A climb or lean piece left facing nothing goes to the tray too
    const world = worldFromModules(site);
    const stranded = site.filter((instance) => [...CLIMB_FAMILIES, ...LEAN_FAMILIES].includes(instance.family) && facingProblem(world, instance));
    site = site.filter((instance) => !stranded.includes(instance));
    rest.push(...stranded);
    if (checkStability(site.map(toBody)).status === 'pass') return { site: site.sort(byOrder), rest: rest.sort(byOrder) };
  }
  return null;
}

// Amenity types and the family that brings each
const AMENITY_FAMILY = Object.fromEntries(FAMILY_IDS.filter((id) => FAMILIES[id].amenity && !FAMILIES[id].disabled).reverse().map((id) => [FAMILIES[id].amenity, id]));
export const AMENITY_TYPES = Object.keys(AMENITY_FAMILY).sort();
const LIGHT_FAMILIES = ['floodlight', 'lamppost']; // the last is added for the dark or a lit area
const OPEN_BRIDGES = BRIDGE_FAMILIES.filter((id) => FAMILIES[id] && !FAMILIES[id].disabled); // the last is added for a bridge dream

// Families a trait names, any one of which will do
function neededFamilies(residents) {
  const needs = [];
  for (const resident of residents) {
    for (const trait of traitsOf(resident)) {
      const tagText = `${trait.kind}:${trait.id}`;
      if (tagText === 'want:amenity') needs.push([AMENITY_FAMILY[trait.type]]);
      if (tagText === 'want:lit' || tagText === 'hate:dark') needs.push(LIGHT_FAMILIES);
      if (tagText === 'want:farm') needs.push(FARM_FAMILIES);
      if (tagText === 'dream:market') needs.push(['market']);
      if (tagText === 'dream:garden') needs.push(['garden']);
      if (tagText === 'dream:bridge') needs.push(OPEN_BRIDGES);
      if (trait.kind === 'dream' && EXOTIC_DREAM_FAMILIES[trait.id]) needs.push(...EXOTIC_DREAM_FAMILIES[trait.id]);
    }
  }
  return needs;
}

export const WANT_HOMES = { neighbour: 2, nextto: 2, community: 3, roommate: 1 }; // homes a want needs in the puzzle
export const WANT_OTHERS = { neighbour: 1, nextto: 1, community: 2, roommate: 1 }; // other residents a want needs
export const WANT_SHARED = ['roommate']; // wants that need a home for two or more
const ADDED_HOME = 'housing'; // home added for count wants, room for two

// Homes and a shared home the count wants need, from the residents' wants
export function homeNeeds(residents) {
  const wants = residents.flatMap((resident) => resident.wants.map((trait) => trait.id));
  return { homes: Math.max(0, ...wants.map((id) => WANT_HOMES[id] || 0)), shared: wants.some((id) => WANT_SHARED.includes(id)) };
}

// Pieces to add so every trait finds what it names in the puzzle, homes included
export function missingPieces(rng, residents, modules) {
  const present = new Set(modules.map((instance) => instance.family));
  const added = [];
  const variantOfFamily = (family) => {
    const seed = rng.int(1, 0x7fffffff);
    return normalizeVariant({ family: family.id, fp: family.footprints[0], h: family.minStories, seed, mask: 15, roof: false, xp: rollExtraPorts(family.id, seed), pt: rollPassThrough(family.id, seed, 15) });
  };
  for (const need of neededFamilies(residents)) {
    if (need.some((id) => present.has(id))) continue;
    const family = FAMILIES[need[need.length - 1]];
    present.add(family.id);
    added.push(variantOfFamily(family));
  }
  // Count wants: enough homes, and one with room for two for a roommate
  const homes = [...modules, ...added].filter(isHome);
  const need = homeNeeds(residents);
  let count = homes.length;
  let shared = homes.some((instance) => residentCapacity(instance) >= 2);
  while (count < need.homes || (need.shared && !shared)) {
    added.push(variantOfFamily(FAMILIES[ADDED_HOME]));
    count += 1;
    shared = true;
  }
  return added;
}

// Homes with room left, in id order
function roomyHomes(modules, assignments, only = null) {
  const used = new Map();
  for (const home of Object.values(assignments)) if (home !== null) used.set(home, (used.get(home) || 0) + 1);
  return modules.filter((instance) => isHome(instance) && (!only || only.has(instance.id)) && (used.get(instance.id) || 0) < residentCapacity(instance)).map((instance) => instance.id);
}

// A plausible stand-in: another seed, size or family of the same group
function decoyOf(rng, base) {
  const family = FAMILIES[base.family];
  const siblings = FAMILY_IDS.filter((id) => FAMILIES[id].group === family.group && !FAMILIES[id].disabled && categoryOn(id, CATEGORIES) && !FAMILIES[id].spanning && id !== ARCH_FAMILY);
  const pickFamily = FAMILIES[rng.chance(0.5) ? base.family : rng.pick(siblings.length > 0 ? siblings : [base.family])];
  const fp = rng.pick(pickFamily.footprints);
  const h = rng.int(pickFamily.minStories, Math.min(pickFamily.maxStories, pickFamily.minStories + 2));
  const seed = rng.int(1, 0x7fffffff);
  return normalizeVariant({ family: pickFamily.id, fp, h, seed, mask: base.mask, roof: !!base.roof, xp: rollExtraPorts(pickFamily.id, seed), pt: rollPassThrough(pickFamily.id, seed, base.mask) });
}

function addToTray(tray, variant, count = 1) {
  const key = variantKey(variant);
  const entry = tray.find((item) => item.key === key);
  if (entry) entry.count += count;
  else tray.push({ key, variant, count });
}

// Share of traits the answer satisfies: wants met, hates clear, dreams met
function traitShare(evaluations) {
  let good = 0;
  let total = 0;
  for (const result of evaluations) {
    for (const want of result.wants) good += want.met ? 1 : 0;
    for (const hate of result.hates) good += hate.met ? 0 : 1;
    if (result.dream) good += result.dream.met ? 1 : 0;
    total += result.wants.length + result.hates.length + (result.dream ? 1 : 0);
  }
  return total > 0 ? good / total : 0;
}

// One step of the par search
function mutate(rng, puzzle, layout) {
  const next = { pieces: layout.pieces.map((piece) => ({ ...piece, cell: [...piece.cell] })), residents: { ...layout.residents } };
  if (layout.site) next.site = { ...layout.site };
  // Lines stay, but a piece moved, returned or taken away loses its own
  if (layout.wires) next.wires = layout.wires;
  const dropLines = (goneId, shift) => {
    if (!next.wires) return;
    const kept = mapWiring(next.wires, (id) => (id === goneId ? null : shift && id > goneId ? id - 1 : id));
    if (wiringEmpty(kept)) delete next.wires;
    else next.wires = kept;
  };
  if (!rng.chance(PAR_PIECE_SHARE)) {
    const modules = layoutModules(puzzle, next);
    const resident = rng.pick(puzzle.residents).id;
    const homes = roomyHomes(modules, { ...next.residents, [resident]: null });
    if (homes.length === 0) return null;
    next.residents[resident] = rng.pick(homes);
    return next;
  }
  const choice = rng.int(0, 3);
  // A movable site piece returns; anything resting on it makes the step fail its checks
  if (choice === 3) {
    const anchors = anchorIds(puzzle.site);
    const movable = puzzle.site.filter((instance) => !anchors.has(instance.id) && !(next.site && next.site[instance.id] === null));
    if (movable.length === 0) return null;
    const gone = rng.pick(movable).id;
    next.site = { ...(next.site || {}), [gone]: null };
    dropLines(gone, false);
    for (const [resident, home] of Object.entries(next.residents)) if (home === gone) next.residents[resident] = null;
    return next;
  }
  const pool = new Map(puzzle.tray.map((entry) => [entry.key, entry.count]));
  for (const [key, count] of returnedKeys(puzzle, next)) pool.set(key, (pool.get(key) || 0) + count);
  const used = new Map();
  for (const piece of next.pieces) used.set(piece.key, (used.get(piece.key) || 0) + 1);
  const spare = [...pool].filter(([key, count]) => (used.get(key) || 0) < count).map(([key]) => ({ key }));
  // Taking a piece away moves later pieces down one id, so homes follow
  const dropPiece = (index) => {
    const goneId = PIECE_ID_BASE + index;
    next.pieces.splice(index, 1);
    dropLines(goneId, true);
    for (const [resident, home] of Object.entries(next.residents)) {
      if (home === goneId) next.residents[resident] = null;
      else if (home !== null && home > goneId) next.residents[resident] = home - 1;
    }
  };
  if (choice === 0 && next.pieces.length > 0) {
    dropPiece(rng.int(0, next.pieces.length - 1));
    return next;
  }
  let key = null;
  if (choice === 1 && next.pieces.length > 0) {
    const index = rng.int(0, next.pieces.length - 1);
    key = next.pieces[index].key;
    dropPiece(index);
  } else if (spare.length > 0) {
    key = rng.pick(spare).key;
  }
  if (!key) return null;
  const trayEntry = puzzle.tray.find((entry) => entry.key === key);
  const variant = trayEntry ? trayEntry.variant : variantOf(puzzle.site.find((instance) => variantKey(instance) === key));
  const world = worldFromModules(layoutModules(puzzle, next));
  const stream = streamFrom(puzzle.stream);
  const cells = plinthCells();
  for (let attempt = 0; attempt < PAR_PLACE_TRIES; attempt++) {
    const [x, y] = rng.pick(cells);
    const rot = rng.int(0, 3);
    const z = restLevel(world, variant.fp, rot, x, y);
    const instance = { ...variant, id: PIECE_ID_BASE + next.pieces.length, x, y, z, rot };
    if (!checkPlacement(world, instance, { stream, ignoreCap: true, freeSides: true }).ok || facingProblem(world, instance)) continue;
    next.pieces.push({ key, cell: [x, y, z], rot });
    return next;
  }
  return null;
}

// True when every climb and lean piece faces what it needs
const facingSound = (modules) => {
  const world = worldFromModules(modules);
  return modules.every((instance) => !facingProblem(world, instance));
};

// Every resident tried in every home with room, then pairs swapped, until nothing scores higher
function residentPass(search, best, replanLimit = PAR_REPLANS) {
  const { puzzle, sound } = search;
  let replans = 0;
  for (let round = 0; round < PAR_RESIDENT_ROUNDS; round++) {
    let improved = false;
    const modules = layoutModules(puzzle, best.layout);
    const ids = puzzle.residents.map((resident) => resident.id);
    const tries = [];
    for (const id of ids) for (const home of roomyHomes(modules, { ...best.layout.residents, [id]: null })) tries.push({ ...best.layout.residents, [id]: home });
    for (let first = 0; first < ids.length; first++) {
      for (let second = first + 1; second < ids.length; second++) tries.push({ ...best.layout.residents, [ids[first]]: best.layout.residents[ids[second]], [ids[second]]: best.layout.residents[ids[first]] });
    }
    for (const residents of tries) {
      let layout = { ...best.layout, residents };
      let scored = search.score(layout);
      // A move the lines do not serve gets lines planned for it
      if (scored && scored.valid && !sound(scored) && replans < replanLimit) {
        replans += 1;
        layout = plannedLines(puzzle, layout);
        scored = search.score(layout);
      }
      if (sound(scored) && scored.score.points > best.points) {
        best = { layout, points: scored.score.points };
        improved = true;
      }
    }
    if (!improved) break;
  }
  return best;
}

// Same pieces and site moves: only residents differ
const sameStructure = (first, second) => JSON.stringify([first.pieces, first.site || null]) === JSON.stringify([second.pieces, second.site || null]);

// A new structure gets its lines from the planner that wired the answer
function plannedLines(puzzle, layout) {
  const modules = layoutModules(puzzle, layout);
  const base = serviceBase(modules);
  const extra = residentExtras(puzzle.residents, assignmentsOf(puzzle, layout));
  const oldPower = oldPowerFor(puzzle);
  const oneFeed = oneFeedFor(puzzle);
  const wires = prewire(base, structureResults(modules, puzzle.seed, extra, { base, oldPower, oneFeed }).services, puzzle.seed, { oldPower, oneFeed });
  const next = { ...layout };
  if (wiringEmpty(wires)) delete next.wires;
  else next.wires = wires;
  return next;
}

// Each placed piece taken away in turn, residents rehoused and lines planned again; kept when par rises
function prunePass(search, best) {
  const { puzzle, sound } = search;
  for (let round = 0; round < PAR_PRUNE_ROUNDS; round++) {
    let improved = false;
    for (let index = best.layout.pieces.length - 1; index >= 0 && search.left() > 0; index--) {
      const goneId = PIECE_ID_BASE + index;
      const pieces = best.layout.pieces.filter((piece, at) => at !== index);
      const residents = Object.fromEntries(Object.entries(best.layout.residents).map(([id, home]) => [id, home === goneId ? null : home !== null && home > goneId ? home - 1 : home]));
      const bare = { ...best.layout, pieces, residents };
      delete bare.wires;
      if (!validateLayout(puzzle, bare).ok || !facingSound(layoutModules(puzzle, bare))) continue;
      // Residents who lost their home take the first home with room
      const modules = layoutModules(puzzle, bare);
      for (const [id, home] of Object.entries(bare.residents)) {
        if (home !== null) continue;
        const homes = roomyHomes(modules, bare.residents);
        if (homes.length > 0) bare.residents[id] = homes[0];
      }
      const candidate = plannedLines(puzzle, bare);
      const scored = search.score(candidate);
      const settled = residentPass(search, { layout: candidate, points: sound(scored) ? scored.score.points : -Infinity }, 0);
      if (settled.points > best.points) {
        best = settled;
        improved = true;
        break;
      }
    }
    if (!improved) break;
  }
  return best;
}

// Spare tray pieces tried on and beside residents' homes, lines planned again; kept when par rises
function nearPass(search, best) {
  const { puzzle, sound } = search;
  let builds = 0;
  for (let round = 0; round < PAR_NEAR_ROUNDS && builds < PAR_NEAR_BUILDS; round++) {
    let improved = false;
    const modules = layoutModules(puzzle, best.layout);
    const world = worldFromModules(modules);
    const stream = streamFrom(puzzle.stream);
    const used = new Map();
    for (const piece of best.layout.pieces) used.set(piece.key, (used.get(piece.key) || 0) + 1);
    const spare = puzzle.tray.filter((entry) => (used.get(entry.key) || 0) < entry.count);
    const homes = [...new Set(Object.values(best.layout.residents).filter((home) => home !== null))].map((id) => modules.find((instance) => instance.id === id)).filter(Boolean);
    const spots = [];
    for (const home of homes) for (const [x, y] of instanceCells(home)) for (const [stepX, stepY] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) spots.push([x + stepX, y + stepY]);
    search: for (const entry of spare) {
      for (const [x, y] of spots) {
        for (let rot = 0; rot < 4; rot++) {
          if (builds >= PAR_NEAR_BUILDS || search.left() <= 0) break search;
          const z = restLevel(world, entry.variant.fp, rot, x, y);
          const instance = { ...entry.variant, id: PIECE_ID_BASE + best.layout.pieces.length, x, y, z, rot };
          if (!checkPlacement(world, instance, { stream, ignoreCap: true, freeSides: true }).ok || facingProblem(world, instance)) continue;
          const bare = { ...best.layout, pieces: [...best.layout.pieces, { key: entry.key, cell: [x, y, z], rot }] };
          delete bare.wires;
          // A new piece may not block a climb or a lean already standing
          if (!validateLayout(puzzle, bare).ok || !facingSound(layoutModules(puzzle, bare))) continue;
          builds += 1;
          const candidate = plannedLines(puzzle, bare);
          const scored = search.score(candidate);
          if (sound(scored) && scored.score.points > best.points) {
            best = { layout: candidate, points: scored.score.points };
            improved = true;
            break search;
          }
        }
      }
    }
    if (!improved) break;
  }
  return best;
}

// Par: a seeded hill-climb from the answer, then resident moves, pieces taken away and pieces added by homes
// Every resident housed with water and power; at most PAR_MAX_BUILDS new layouts scored in all
export function findPar(puzzle, start, cache = new Map()) {
  const rng = makeRng(mixSeed(hashString(puzzle.seed), PAR_SALT));
  let left = PAR_MAX_BUILDS;
  // Sound layouts seen on the way, for a stated par under the best
  const found = [];
  const search = {
    puzzle,
    sound: (scored) => !!scored && scored.valid && needsMet(scored.evaluations),
    left: () => left,
    // A layout not scored before uses one of the budget, or is skipped once it runs out
    score(layout) {
      if (!cache.has(keyOf(puzzle, layout))) {
        if (left <= 0) return null;
        left -= 1;
      }
      const scored = scorePuzzleLayout(puzzle, layout, { cache, par: 0 });
      if (search.sound(scored)) found.push({ layout, points: scored.score.points });
      return scored;
    },
  };
  let best = { layout: start, points: scorePuzzleLayout(puzzle, start, { cache, par: 0 }).score.points };
  let builds = 0;
  for (let step = 0; step < PAR_STEPS; step++) {
    let candidate = mutate(rng, puzzle, best.layout);
    if (!candidate) continue;
    if (!sameStructure(candidate, best.layout)) {
      if (builds >= PAR_CLIMB_BUILDS || !validateLayout(puzzle, { ...candidate, wires: undefined }).ok || !facingSound(layoutModules(puzzle, candidate))) continue;
      builds += 1;
      candidate = plannedLines(puzzle, candidate);
    }
    const scored = search.score(candidate);
    if (search.sound(scored) && scored.score.points > best.points) best = { layout: candidate, points: scored.score.points };
  }
  const pruned = prunePass(search, residentPass(search, best));
  return { ...residentPass(search, nearPass(search, pruned)), found };
}

// Share of the best par states on a day: the weekday's, eased for each extra hate rarer residents bring
export function parShare(weekIndex, residents) {
  const extraHates = residents.reduce((sum, resident) => sum + ((RARITY_EXTRAS[resident.rarity] || {}).hates || 0), 0);
  return Math.max(PAR_SHARE_FLOOR, (PAR_SHARE[weekIndex] ?? PAR_SHARE.at(-1)) - extraHates * PAR_HATE_EASE);
}

// Stated par: the lowest sound layout the search saw at or over the share of its best, so par never drops under it; the best when none is
// keep(layout) must hold too, such as a named Exotic's dream being met
export function statedPar(best, found, share, keep = () => true) {
  const target = best.points * share;
  const pick = [...found].sort((first, second) => first.points - second.points).find((entry) => entry.points >= target && entry.points <= best.points && keep(entry.layout));
  return pick ? { layout: pick.layout, points: pick.points } : { layout: best.layout, points: best.points };
}

// Par for named Exotics: the climb's best, improved by moving the Exotic or placing a dream piece by their home
// Only a layout that scores higher and meets the dream replaces it
function dreamPar(puzzle, best, ids, cache) {
  let builds = 0;
  const dreamMet = (layout, id) => {
    const scored = scorePuzzleLayout(puzzle, layout, { cache, par: 0 });
    const result = scored.valid ? scored.evaluations.find((entry) => entry.id === id) : null;
    return { points: scored.valid ? scored.score.points : -Infinity, met: !!(result && result.dream && result.dream.met) };
  };
  const better = (layout, id) => {
    const scored = dreamMet(layout, id);
    if (scored.met && scored.points > best.points) best = { layout, points: scored.points };
    return scored.met;
  };
  for (const id of ids) {
    const resident = puzzle.residents.find((entry) => entry.id === id);
    if (!resident || !resident.dream || dreamMet(best.layout, id).met) continue;
    // Another home with room, on the same structure
    const modules = layoutModules(puzzle, best.layout);
    for (const home of roomyHomes(modules, { ...best.layout.residents, [id]: null })) better({ ...best.layout, residents: { ...best.layout.residents, [id]: home } }, id);
    if (dreamMet(best.layout, id).met) continue;
    // A spare tray piece the dream names, placed near their home
    const home = modules.find((instance) => instance.id === best.layout.residents[id]);
    const families = (EXOTIC_DREAM_FAMILIES[resident.dream.id] || []).flat();
    if (!home || families.length === 0) continue;
    const used = new Map();
    for (const piece of best.layout.pieces) used.set(piece.key, (used.get(piece.key) || 0) + 1);
    const spare = puzzle.tray.filter((entry) => families.includes(entry.variant.family) && (used.get(entry.key) || 0) < entry.count);
    const world = worldFromModules(modules);
    const stream = streamFrom(puzzle.stream);
    const near = plinthCells().filter(([x, y]) => x >= home.x - DREAM_PLACE_CELLS && x <= home.x + DREAM_PLACE_CELLS + 1 && y >= home.y - DREAM_PLACE_CELLS && y <= home.y + DREAM_PLACE_CELLS + 1);
    for (const entry of spare) {
      for (const [x, y] of near) {
        if (builds >= DREAM_PLACE_BUILDS) break;
        const rot = 0;
        const z = restLevel(world, entry.variant.fp, rot, x, y);
        const instance = { ...entry.variant, id: PIECE_ID_BASE + best.layout.pieces.length, x, y, z, rot };
        if (!checkPlacement(world, instance, { stream, ignoreCap: true, freeSides: true }).ok || facingProblem(world, instance)) continue;
        const layout = { ...best.layout, pieces: [...best.layout.pieces, { key: entry.key, cell: [x, y, z], rot }] };
        if (!validateLayout(puzzle, layout).ok) continue;
        builds += 1;
        if (better(layout, id)) break;
      }
    }
  }
  return best;
}

// Answer cut to the caps, or null
function trimToCaps(rng, modules, residents) {
  let list = modules.map((instance) => ({ ...instance }));
  for (let round = 0; round <= modules.length * 2; round++) {
    const over = overCaps(list, residents);
    if (over.length === 0) return list;
    const flagOver = over.find((kind) => PUZZLE_CAPS[kind] && PUZZLE_CAPS[kind].flag && list.some((instance) => instance[PUZZLE_CAPS[kind].flag]));
    if (flagOver) {
      const flag = PUZZLE_CAPS[flagOver].flag;
      const holder = rng.pick(list.filter((instance) => instance[flag]));
      list = list.map((instance) => {
        if (instance !== holder) return instance;
        const kept = { ...instance };
        delete kept[flag];
        return kept;
      });
      continue;
    }
    const counts = (instance) => capKinds(instance).some((kind) => over.includes(kind)) || (over.includes(UTILITY_KIND) && isUtility(instance));
    const sound = (rest) => validateStructure(worldFromModules(rest)).length === 0 && checkStability(rest.map(toBody)).status === 'pass';
    const next = rng.shuffle(freeTops(list).filter(counts)).map((taken) => list.filter((instance) => instance !== taken)).find(sound);
    if (!next) return null;
    list = next;
  }
  return null;
}

// Every resident housed with full water and power
const needsMet = (evaluations) => evaluations.every((result) => result.home !== null && result.needs.every((need) => need.met));

// Named Exotic and dream pairs to try for a Daily Exotic, in seeded order: an Exotic's dreams, then the next Exotic's
export function exoticChoices(seed, id) {
  const rng = makeRng(mixSeed(hashString(String(seed)), EXOTIC_SALT + hashString(String(id))));
  return rng.shuffle([...EXOTIC_IDS]).flatMap((exotic) => rng.shuffle([...EXOTICS[exotic].dreams]).map((dream) => ({ exotic, dream })));
}

// An Exotic as its named character: fixed name, the chosen dream in place of any other
export const namedExotic = (resident, choice) => ({ ...resident, name: EXOTICS[choice.exotic].name, exotic: choice.exotic, dream: { id: choice.dream } });

// One try at a puzzle from a seed: {puzzle} or {problems}
// week: row of the weekly ramp (residents, hates, dream chance); rarityWeek: weekday for Daily rarity, or null
function tryPuzzle(seed, week, rarityWeek = null, date = null) {
  const rng = makeRng(mixSeed(hashString(seed), PUZZLE_SALT));
  const count = week.residents;
  const generated = generate({ seed, scale: 'block', ...PUZZLE_ANSWER, cap: PUZZLE_MAX_PIECES, noArches: true });
  const trimmed = trimToCaps(makeRng(mixSeed(hashString(seed), TRIM_SALT)), generated.modules, count);
  if (!trimmed) return { problems: ['caps'] };
  const answer = { ...generated, modules: trimmed };
  if (!facingSound(answer.modules)) return { problems: ['facing'] };
  const problems = answerProblems(answer.modules, count);
  if (problems.length > 0) return { problems };
  if (answer.modules.some((instance) => instance.id >= PIECE_ID_BASE)) return { problems: ['ids'] };
  const split = splitSite(rng, answer.modules);
  if (!split) return { problems: ['no-site'] };
  if (split.site.length < PUZZLE_SITE[0] || split.site.length > PUZZLE_SITE[1]) return { problems: ['site-size'] };
  const siteIds = new Set(split.site.map((instance) => instance.id));
  const removed = [];
  for (const instance of split.rest) addToTray(removed, instance);
  const pieceIds = new Map(split.rest.map((instance, index) => [instance.id, PIECE_ID_BASE + index]));
  const layoutId = (id) => (siteIds.has(id) ? id : pieceIds.get(id));
  const pieces = split.rest.map((instance) => ({ key: variantKey(instance), cell: [instance.x, instance.y, instance.z], rot: instance.rot & 3 }));
  // The answer's own services, scored once and kept for every later score of it
  const cache = new Map();
  const plain = { pieces, residents: {} };
  const answerModules = layoutModules({ site: split.site, tray: removed }, plain);
  // The answer's automatic lines become drawn lines a player could draw
  const answerBase = serviceBase(answerModules);
  const oldPower = oldPowerOn(date);
  const oneFeed = oneFeedOn(date);
  const wires = prewire(answerBase, structureResults(answerModules, seed, {}, { base: answerBase, oldPower, oneFeed }).services, seed, { oldPower, oneFeed });
  const wired = wiringEmpty(wires) ? plain : { ...plain, wires };
  const served = structureResults(answerModules, seed, {}, { wiring: wired.wires || null, base: answerBase, auto: false, decor: false, oldPower, oneFeed });
  cache.set(layoutKey(wired, residentExtras([], {})), served);
  const fullyServed = (id) => ['water', 'power'].every((need) => ((served.services[need] && served.services[need].consumers) || {})[layoutId(id)]?.status === 'full');
  const servedIds = new Set(answer.modules.filter((instance) => fullyServed(instance.id)).map((instance) => instance.id));
  // As many residents as the served homes hold, never under the minimum
  const servedRoom = answer.modules.filter((instance) => servedIds.has(instance.id)).reduce((sum, instance) => sum + residentCapacity(instance), 0);
  if (servedRoom < count) return { problems: ['too-few-homes'] };
  const ids = Array.from({ length: count }, (unused, index) => `r${index + 1}`);
  const rarities = Object.fromEntries(ids.map((id) => [id, rarityWeek === null ? null : residentRarity(seed, id, rarityWeek)]));
  // Answer homes, all with water and power
  const assignments = {};
  const siteRoom = roomyHomes(split.site, {}, servedIds);
  const presets = Math.min(rng.int(...PUZZLE_PRESET_RESIDENTS), siteRoom.length);
  for (const [index, id] of ids.entries()) {
    const homes = roomyHomes(answer.modules, assignments, index < presets ? new Set([...siteIds].filter((siteId) => servedIds.has(siteId))) : servedIds);
    if (homes.length === 0) return { problems: ['too-few-homes'] };
    assignments[id] = rng.pick(homes);
  }
  const answerLayout = { pieces, residents: Object.fromEntries(ids.map((id) => [id, layoutId(assignments[id])])), ...(wired.wires ? { wires: wired.wires } : {}) };
  // The site arrives with the lines between its own pieces
  const siteWires = keepPassing(serviceBase(split.site), { connections: wiringEmpty(wires) ? [] : wires.connections.filter((connection) => siteIds.has(connection.a.module) && siteIds.has(connection.b.module)), cuts: [] });
  const base = { format: PUZZLE_FORMAT_VERSION, generator: PUZZLE_GENERATOR_VERSION, seed, site: split.site, stream: answer.stream, wires: siteWires, ...(date ? { date } : {}) };
  const exoticIds = ids.filter((id) => rarities[id] === 'exotic');
  const tail = (choices, decoyRng) => puzzleTail({ seed, week, ids, rarities, presets, answer, answerLayout, split, removed, base, cache, siteWires, count, choices, rng: decoyRng });
  if (exoticIds.length === 0) return tail(null, rng);
  // Each Exotic is a named character with a dream par reaches; tried in seeded order
  const lists = exoticIds.map((id) => exoticChoices(seed, id));
  for (let index = 0; index < lists[0].length; index++) {
    const choices = Object.fromEntries(exoticIds.map((id, slot) => [id, lists[slot][index % lists[slot].length]]));
    if (new Set(Object.values(choices).map((choice) => choice.exotic)).size < exoticIds.length) continue;
    const result = tail(choices, makeRng(mixSeed(hashString(seed), DECOY_SALT + index)));
    if (result.puzzle) return result;
  }
  return { problems: ['exotic-dream'] };
}

// Traits, tray, decoys and par for one try; choices: named Exotics by resident id, or null
function puzzleTail({ seed, week, ids, rarities, presets, answer, answerLayout, split, removed, base, cache, siteWires, count, choices, rng }) {
  const name = (resident) => (choices && choices[resident.id] ? namedExotic(resident, choices[resident.id]) : resident);
  // Traits roll from amenity types and the week
  let chosen = null;
  for (let attempt = 0; attempt < PUZZLE_TRAIT_TRIES && !chosen; attempt++) {
    const amenities = makeRng(mixSeed(hashString(seed), attempt + AMENITY_SALT)).shuffle([...AMENITY_TYPES]).slice(0, PUZZLE_AMENITY_TYPES).sort();
    const residents = [];
    for (const [index, id] of ids.entries()) residents.push(name(rollResident(mixSeed(hashString(seed), attempt), id, { amenities, hates: week.hates, dream: week.dream, others: ids.filter((other) => other !== id), names: residents.map((resident) => resident.name), start: index < presets ? answerLayout.residents[id] : null, rarity: rarities[id] })));
    if (!residents.every((resident) => traitsOf(resident).length > 0)) continue;
    // Never a pair no layout can meet, a named Exotic's dream included (Ken, Run F2)
    if (residents.some((resident) => impossiblePairs(resident).length > 0)) continue;
    // A count want needs enough other residents to be met
    if (residents.some((resident) => resident.wants.some((want) => (WANT_OTHERS[want.id] || 0) > ids.length - 1))) continue;
    const added = missingPieces(makeRng(mixSeed(hashString(seed), attempt + ADDED_SALT)), residents, answer.modules);
    if (split.rest.length + added.length + PUZZLE_DECOYS[0] > PUZZLE_TRAY_PIECES[1]) continue;
    if (overCaps([...answer.modules, ...added], count).length > 0) continue;
    const scored = scorePuzzleLayout({ ...base, tray: removed, residents }, answerLayout, { cache, par: 0 });
    if (!scored.valid) return { problems: ['answer-invalid', ...scored.problems] };
    const share = traitShare(scored.evaluations);
    if (share >= PUZZLE_TRAIT_SHARE[0] && share <= PUZZLE_TRAIT_SHARE[1]) chosen = { residents, added };
  }
  if (!chosen) return { problems: ['trait-share'] };
  // Tray: removed pieces, trait pieces, then decoys
  const tray = removed.map((entry) => ({ ...entry }));
  for (const variant of chosen.added) addToTray(tray, variant);
  const parts = [...answer.modules, ...chosen.added];
  const trayPieces = () => tray.reduce((sum, entry) => sum + entry.count, 0);
  const wanted = Math.min(rng.int(...PUZZLE_DECOYS), PUZZLE_TRAY_PIECES[1] - trayPieces());
  let decoys = 0;
  for (let decoy = 0; decoy < wanted; decoy++) {
    for (let tries = 0; tries < PUZZLE_DECOY_TRIES; tries++) {
      const variant = decoyOf(rng, rng.pick(split.rest));
      // Amenities come only from traits, so a decoy is never one
      if (FAMILIES[variant.family].amenity || overCaps([...parts, variant], count).length > 0) continue;
      addToTray(tray, variant);
      parts.push(variant);
      decoys += 1;
      break;
    }
  }
  if (decoys < PUZZLE_DECOYS[0]) return { problems: ['decoys'] };
  if (trayPieces() < PUZZLE_TRAY_PIECES[0] || trayPieces() > PUZZLE_TRAY_PIECES[1]) return { problems: ['tray-size'] };
  const puzzle = { ...base, tray, residents: chosen.residents };
  const searched = findPar(puzzle, answerLayout, cache);
  const best = choices ? dreamPar(puzzle, searched, Object.keys(choices), cache) : searched;
  // Par states a share of the best by weekday, so a strong day is beatable and Monday more so
  const dreamsKept = (layout) => !choices || scorePuzzleLayout(puzzle, layout, { cache, par: 0 }).evaluations.every((result) => !choices[result.id] || (result.dream && result.dream.met));
  const par = statedPar(best, searched.found, parShare(PUZZLE_WEEK.indexOf(week), chosen.residents), dreamsKept);
  const parEvaluations = scorePuzzleLayout(puzzle, par.layout, { cache, par: 0 }).evaluations;
  if (!needsMet(parEvaluations)) return { problems: ['par-needs'] };
  // A named Exotic's dream must be one par meets
  if (choices && !parEvaluations.every((result) => !choices[result.id] || (result.dream && result.dream.met))) return { problems: ['exotic-dream'] };
  const startLayout = { pieces: [], residents: Object.fromEntries(chosen.residents.filter((resident) => resident.start !== null).map((resident) => [resident.id, resident.start])), ...(siteWires.connections.length > 0 ? { wires: siteWires } : {}) };
  const startPoints = scorePuzzleLayout(puzzle, startLayout, { cache, par: 0 }).score.points;
  // The healthy range reads the search's best; the empty tray stays under half of the stated par
  if (best.points < PAR_POINTS[0] || best.points > PAR_POINTS[1]) return { problems: ['par-range'] };
  if (startPoints > par.points * PAR_START_SHARE) return { problems: ['start-too-close'] };
  return { puzzle: { ...puzzle, par: { layout: par.layout, points: par.points }, start: { points: startPoints }, decoys } };
}

// Puzzle from a seed; the next seeds are tried until one passes every rule
// onTry(tries) is told after each failed try, for a progress bar
// Weekly row from date, else week, else seed
export function generatePuzzle(seedText, { id = null, onTry = null, date = null, week: givenWeek = null } = {}) {
  const tried = [];
  const week = date ? weekIndex(date) : Number.isInteger(givenWeek) && PUZZLE_WEEK[givenWeek] ? givenWeek : hashString(String(seedText)) % PUZZLE_WEEK.length;
  for (let reroll = 0; reroll < PUZZLE_REROLLS; reroll++) {
    if (onTry && reroll > 0) onTry(reroll);
    const seed = reroll === 0 ? String(seedText) : `${seedText}#${reroll}`;
    const result = tryPuzzle(seed, weekRow(week), date ? week : null, date);
    if (result.puzzle) return { ...result.puzzle, id: id || seed, rerolls: reroll, week, ...(date ? { date } : {}) };
    tried.push({ seed, problems: result.problems });
  }
  throw new Error(`no puzzle from ${seedText}: ${JSON.stringify(tried)}`);
}
