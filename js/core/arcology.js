import {
  ARCOLOGY_RENT, ARCOLOGY_HALF_RENT, ARCOLOGY_RENT_PERK_STEP, ARCOLOGY_RENT_PERK_LIMIT, ARCOLOGY_BRICKS_PER_CELL, ARCOLOGY_UTILITY_FAMILIES,
  ARCOLOGY_UTILITY_PER_CELL, ARCOLOGY_SHELTER_PER_SLOT, ARCOLOGY_OWNED_PRICE, ARCOLOGY_STARTER_LIMIT, ARCOLOGY_BASE_BRICKS, ARCOLOGY_BASIC, ARCOLOGY_BASIC_COUNT,
  ARCOLOGY_STARTER_FILLERS, ARCOLOGY_STARTER_STAIR, ARCOLOGY_STARTER_TRIES, ARCOLOGY_HALF_SHARE, ARCOLOGY_PLAN_PIECES, COMMON_DEPART_SHARE,
  COMMON_DEPART_MIN, COMMON_TEMPERAMENT, DEFAULT_RESIDENT_RARITY, HAPPY_SEGMENTS, PIECE_ID_BASE, HAPPY_BOOST_MAX, PERK_SAVE_RARITIES,
} from '../config.js';
import { FAMILIES, normalizeVariant, residentCapacity } from './catalog.js';
import { variantKey, FOOTPRINTS } from './grid.js';
import { pieceVariant, acceptingFaces, perkSize } from './owned.js';
import { createBuild } from './build.js';
import { makeRng, mixSeed, hashString } from './rng.js';
import { serviceBase, emptyWiring, parseWiring } from './wiring.js';
import { structureResults } from './residents.js';
import { prewire, keepPassing } from './prewire.js';
import { computeEffects, homeFits } from './perkeffects.js';
import { specialOf } from './specials.js';

const PERCENT = 100; // perk rent shares are in percent

const STARTER_SALT = 0xa2c0; // keeps starter rolls apart from other rolls
const RESIDENT_PREFIX = 'o'; // resident ids in a plan: o and the owned row id
const STARTER_HOMES = 2; // resident room the starter always has
const FILLER_IDS = ['block', 'slab']; // plain basic pieces the starter fills with
const FILLER_FAMILIES = ['core', 'deck']; // their families
const RAISED = ['water']; // gravity water stands on a filler so it can fall to the homes
const WATER_FAMILY = 'tank'; // family of the basic water source
const FALLBACK = [['block', 0, 0, 0], ['water', 0, 0, 0], ['home', 0, 1, 0], ['farm', -1, 0, 0], ['power', 1, 0, 0]]; // a starter known to serve everything: id, cell, turn
const SERVED = 'full'; // service status of a fully served module
const FULL_FACADE = 15; // mask with every side a facade, where home ports sit

export const residentKey = (ownedId) => `${RESIDENT_PREFIX}${ownedId}`;
export const ownedIdOf = (key) => (typeof key === 'string' && /^o\d+$/.test(key) ? Number(key.slice(1)) : null);
export const arcologySeedText = (seed) => `arcology:${seed >>> 0}`;

// Starter seed from the player id and the Eastern date it was made
export const starterSeed = (playerId, date) => mixSeed(hashString(String(playerId)), hashString(String(date))) >>> 0;

// Volume in cells: footprint cells times stories
export const cellsOf = (variant) => (FOOTPRINTS[variant.fp] || [[0, 0]]).length * Math.max(1, variant.h | 0);

// Bricks a basic piece uses while built: per cell of volume, utilities dearer
export function brickCost(variant) {
  const perCell = ARCOLOGY_UTILITY_FAMILIES.includes(variant.family) ? ARCOLOGY_UTILITY_PER_CELL : ARCOLOGY_BRICKS_PER_CELL;
  return cellsOf(variant) * perCell + shelterCost(variant);
}

// Shelter costs something: extra Bricks per resident a housing piece holds
export const shelterCost = (variant) => residentCapacity(variant) * ARCOLOGY_SHELTER_PER_SLOT;

// Bricks an owned piece uses while built: by rarity, per cell of volume plus a base, plus shelter
export function ownedBrickCost(variant, rarity) {
  const price = ARCOLOGY_OWNED_PRICE[rarity] || ARCOLOGY_OWNED_PRICE[DEFAULT_RESIDENT_RARITY];
  return price.base + cellsOf(variant) * price.perCell + shelterCost(variant);
}

let basicCache = null;
// Always available pieces: id, variant, key and Bricks
export function basicPieces() {
  if (!basicCache) {
    basicCache = ARCOLOGY_BASIC.map((entry) => {
      const variant = normalizeVariant({ family: entry.family, fp: entry.fp, h: entry.h, seed: entry.seed, mask: entry.mask ?? FULL_FACADE, roof: false });
      return { id: entry.id, variant, key: variantKey(variant), bricks: brickCost(variant) };
    });
  }
  return basicCache;
}
export const basicById = (id) => basicPieces().find((entry) => entry.id === id) || null;
export const basicByKey = (key) => basicPieces().find((entry) => entry.key === key) || null;

// Perk hook: share a resident's rent moves, held within the limit either way
export function rentShift(perk) {
  const shift = perkSize(perk, 'rent') * ARCOLOGY_RENT_PERK_STEP;
  return Math.max(-ARCOLOGY_RENT_PERK_LIMIT, Math.min(ARCOLOGY_RENT_PERK_LIMIT, shift));
}

// Rent by rarity, moved by a rent perk, halved while unhappy at the last filing
// mods: perk rent from the effects, {pct, flat, share}: percent added, Bricks added, then a share kept
export function rentOf(rarity, { half = false, perk = null, mods = null } = {}) {
  const pct = mods ? mods.pct / PERCENT : 0;
  const full = Math.round((ARCOLOGY_RENT[rarity] ?? ARCOLOGY_RENT[DEFAULT_RESIDENT_RARITY]) * (1 + rentShift(perk) + pct)) + (mods ? mods.flat : 0);
  const kept = mods && mods.share !== 1 ? Math.floor(full * mods.share) : full;
  return half ? Math.floor(kept * ARCOLOGY_HALF_RENT) : kept;
}

// Residents a filing found unhappy, by plan key; they pay half rent until a later filing finds them happy
export const unhappyKeys = (facts) => new Set(Object.entries(facts && typeof facts === 'object' ? facts : {}).filter(([, entry]) => entry && entry.happy === false).map(([key]) => key));

// Capacity: base allowance plus rent from each deployed resident (a rarity, or {rarity, half, perk})
export function capacityOf(payers) {
  const rent = payers.reduce((sum, payer) => sum + (typeof payer === 'string' ? rentOf(payer) : rentOf(payer.rarity, payer)), 0);
  return { base: ARCOLOGY_BASE_BRICKS, rent, total: ARCOLOGY_BASE_BRICKS + rent };
}

// Bricks a piece key uses: basic by its price, owned by its group's
export function bricksOfKey(key, groups = []) {
  const basic = basicByKey(key);
  if (basic) return basic.bricks;
  const group = groups.find((entry) => entry.key === key);
  return group ? group.bricks : 0;
}

// Bricks a plan's pieces use, basic and owned
export function bricksUsed(pieces, groups = []) {
  return pieces.reduce((sum, piece) => sum + bricksOfKey(piece.key, groups), 0);
}

// Bricks with perk discounts: per piece at least 1, then the Foreman's share off the basic total, rounded down
export function bricksBreakdown(pieces, groups = [], effects = null) {
  let basic = 0;
  let owned = 0;
  let saved = 0;
  let added = 0;
  pieces.forEach((piece, index) => {
    const id = PIECE_ID_BASE + index;
    const price = bricksOfKey(piece.key, groups);
    const cut = effects ? effects.bricks.cut[id] || 0 : 0;
    const more = effects ? effects.bricks.add[id] || 0 : 0;
    const after = price > 0 && cut > 0 ? Math.max(1, price - cut) : price;
    saved += price - after;
    added += more;
    if (basicByKey(piece.key)) basic += after + more;
    else owned += after + more;
  });
  const share = effects ? effects.bricks.share : 0;
  const foreman = share > 0 ? basic - Math.floor(basic * (1 - share / PERCENT)) : 0;
  return { used: basic + owned - foreman, gross: bricksUsed(pieces, groups), basic: basic - foreman, owned, saved, added, foreman };
}

// Plan pieces as module instances, ids from 1000
export function planModules(plan, groups = []) {
  const variants = new Map([...groups.map((group) => [group.key, group.variant]), ...basicPieces().map((entry) => [entry.key, entry.variant])]);
  return plan.pieces.map((piece, index) => (variants.has(piece.key) ? { ...variants.get(piece.key), id: PIECE_ID_BASE + index, x: piece.cell[0], y: piece.cell[1], z: piece.cell[2], rot: piece.rot & 3 } : null)).filter(Boolean);
}

// What the effects need to know of each placed piece: owned or basic, rarity, seed, special
export function pieceInfo(plan, groups = []) {
  const byKey = new Map(groups.map((group) => [group.key, group]));
  const info = new Map();
  plan.pieces.forEach((piece, index) => {
    const group = byKey.get(piece.key);
    info.set(PIECE_ID_BASE + index, group ? { owned: true, rarity: group.rarity, seed: group.plain.seed, special: group.special !== undefined ? group.special : undefined } : { owned: false });
  });
  return (id) => info.get(id) || { owned: false };
}

// Effects of a plan from its deployed residents: by key {rarity, perks, notice, wants}
export function planEffects(plan, groups, residents, previous = {}) {
  const modules = planModules(plan, groups);
  const list = Object.entries(plan.residents).filter(([key]) => residents[key] && residents[key].status !== 'former').map(([key, home]) => ({ key, home, rarity: residents[key].rarity, perks: residents[key].perks || null, notice: !!residents[key].notice, wants: residents[key].wants || [] }));
  return computeEffects({ modules, residents: list, info: pieceInfo(plan, groups), previous, arcology: true });
}

// A worn design: the piece keeps its seed, so ports and function stay; sk is the look, the mask the accepting faces
export function skinVariant(variant, design) {
  if (!variant || !design || design.family !== variant.family || design.fp !== variant.fp || !Number.isInteger(design.seed)) return null;
  const family = FAMILIES[variant.family];
  const mask = family.rails && Number.isInteger(design.faces) ? ~design.faces & 15 : variant.mask;
  return normalizeVariant({ ...variant, mask, sk: design.seed >>> 0 });
}

// The plain variant a skinned piece reads its ports from
export const portVariant = (variant) => (variant.sk === undefined ? variant : normalizeVariant({ ...variant, sk: undefined, mask: 0 }));

// Owned pieces grouped by their plain key: copies, ids and the variant worn now
// skins: plain key to design id; designs: design id to {family, fp, seed, faces}
export function ownedGroups(pieces, skins = {}, designs = {}) {
  const groups = new Map();
  for (const piece of pieces) {
    const plain = pieceVariant(piece);
    if (!plain) continue;
    const base = variantKey(plain);
    if (!groups.has(base)) {
      const skin = skins[base] && designs[skins[base]] ? skinVariant(plain, designs[skins[base]]) : null;
      const variant = skin || plain;
      const rarity = piece.rarity || DEFAULT_RESIDENT_RARITY;
      groups.set(base, { base, key: variantKey(variant), variant, plain, skin: skin ? skins[base] : null, copies: 0, ids: [], rarity, bricks: ownedBrickCost(plain, rarity), special: specialOf({ family: piece.family, rarity, seed: piece.seed || 0 }) });
    }
    const group = groups.get(base);
    group.copies += 1;
    group.ids.push(piece.id);
  }
  return [...groups.values()];
}

// Effects spec for the scorer: residents' perks and notices, owned pieces' rarity and special, last filing's wants
// owned: residents by plan key {rarity, perks, notice}; wantsMet: keys whose last filing met every want
export function effectsSpec(groups, owned = {}, wantsMet = []) {
  return {
    arcology: true,
    residents: Object.fromEntries(Object.entries(owned).map(([key, entry]) => [key, { rarity: entry.rarity, perks: entry.perks || null, notice: !!entry.notice }])),
    owned: Object.fromEntries(groups.map((group) => [group.key, { rarity: group.rarity, seed: group.plain.seed, special: group.special }])),
    previous: Object.fromEntries(wantsMet.map((key) => [key, { wants: true }])),
  };
}

// Scoring stand-in for the shared puzzle rules: no site, the owned and basic pieces as the tray, drawn lines only
export function arcologyPuzzle({ seed, groups, residents, effects = null }) {
  return {
    ...(effects ? { effects } : {}),
    id: 'arcology',
    seed: arcologySeedText(seed),
    site: [],
    stream: null,
    wires: emptyWiring(),
    par: null,
    tray: [...groups.map((group) => ({ key: group.key, variant: group.variant, count: group.copies })), ...basicPieces().map((entry) => ({ key: entry.key, variant: entry.variant, count: ARCOLOGY_BASIC_COUNT }))],
    residents,
  };
}

const cellOk = (piece) => piece && typeof piece.key === 'string' && Array.isArray(piece.cell) && piece.cell.length === 3 && piece.cell.every(Number.isInteger) && Number.isInteger(piece.rot);

// Checked plan or null: pieces, residents to homes, drawn lines, skins
export function cleanPlan(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.pieces) || raw.pieces.length > ARCOLOGY_PLAN_PIECES || !raw.pieces.every(cellOk)) return null;
  const residents = raw.residents && typeof raw.residents === 'object' ? raw.residents : {};
  if (!Object.entries(residents).every(([key, home]) => ownedIdOf(key) !== null && (home === null || Number.isInteger(home)))) return null;
  const wires = raw.wires === undefined ? emptyWiring() : parseWiring(raw.wires);
  if (!wires) return null;
  const skins = raw.skins && typeof raw.skins === 'object' ? raw.skins : {};
  if (!Object.values(skins).every((value) => typeof value === 'string' && value.length > 0)) return null;
  return {
    pieces: raw.pieces.map((piece) => ({ key: piece.key, cell: [...piece.cell], rot: piece.rot & 3 })),
    residents: Object.fromEntries(Object.entries(residents).filter(([, home]) => home !== null)),
    wires,
    skins: { ...skins },
  };
}

// Plan checks the server makes on every filing; ctx: groups, residents by key {rarity, status, half, perk, perks}, previous facts
// Returns the problems, Bricks used and capacity, with the perk effects and the Bricks breakdown
export function planProblems(plan, { groups, residents, previous = {} }) {
  const problems = [];
  const left = new Map(groups.map((group) => [group.key, group.copies]));
  const variants = new Map([...groups.map((group) => [group.key, group.variant]), ...basicPieces().map((entry) => [entry.key, entry.variant])]);
  for (const piece of plan.pieces) {
    if (!variants.has(piece.key)) {
      problems.push('unknown-piece');
      continue;
    }
    if (!left.has(piece.key)) continue;
    left.set(piece.key, left.get(piece.key) - 1);
    if (left.get(piece.key) < 0) problems.push('over-copies');
  }
  const deployed = [];
  const room = new Map();
  for (const [key, home] of Object.entries(plan.residents)) {
    const owned = residents[key];
    if (!owned || owned.status === 'former') {
      problems.push('not-owned');
      continue;
    }
    const index = home - PIECE_ID_BASE;
    const piece = plan.pieces[index];
    const variant = piece ? variants.get(piece.key) : null;
    if (!variant || residentCapacity(variant) <= 0) {
      problems.push('not-a-home');
      continue;
    }
    if (!room.has(home)) room.set(home, { variant, rarities: [] });
    room.get(home).rarities.push(owned.rarity);
    deployed.push(key);
  }
  const effects = planEffects({ ...plan, residents: Object.fromEntries(deployed.map((key) => [key, plan.residents[key]])) }, groups, residents, previous);
  // Wards and packed rooms add room; wards take Commons only
  for (const [home, { variant, rarities }] of room) if (!homeFits({ ...variant, id: home }, rarities, effects.homes)) problems.push('home-full');
  const bricks = bricksBreakdown(plan.pieces, groups, effects);
  const capacity = capacityOf(deployed.map((key) => ({ ...residents[key], mods: (effects.residents[key] || {}).rent || null })));
  if (bricks.used > capacity.total) problems.push('over-bricks');
  return { problems: [...new Set(problems)], used: bricks.used, capacity, deployed, effects, bricks };
}

// Plan layout for the shared puzzle scorer
export const planLayout = (plan) => ({ pieces: plan.pieces, residents: { ...plan.residents }, ...(plan.wires && plan.wires.connections.length + plan.wires.cuts.length > 0 ? { wires: plan.wires } : {}) });

// What a filing claims per resident: needs and wants asked and met, hates triggered, perfectly happy, meter
export function residentFacts(evaluation, segments) {
  const asked = evaluation.needs.length + evaluation.wants.length;
  const met = evaluation.needs.filter((need) => need.met).length + evaluation.wants.filter((want) => want.met).length;
  const facts = { asked, met, hates: evaluation.hates.filter((hate) => hate.triggered).length, happy: !!evaluation.happy, segments: Math.max(0, Math.min(HAPPY_SEGMENTS, segments | 0)) };
  // With effects: the boost and whether every want was met (Landlord)
  if (evaluation.boost === undefined) return facts;
  return { ...facts, boost: Math.max(-HAPPY_BOOST_MAX, Math.min(HAPPY_BOOST_MAX, evaluation.boost)), wants: evaluation.wants.every((want) => want.met) };
}

// Checked facts or null; boost and wants are optional (filings before perks)
export function cleanFacts(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const { asked, met, hates, happy, segments } = raw;
  if (![asked, met, hates, segments].every((value) => Number.isInteger(value) && value >= 0) || met > asked || segments > HAPPY_SEGMENTS || typeof happy !== 'boolean') return null;
  if (raw.boost === undefined && raw.wants === undefined) return { asked, met, hates, happy, segments };
  const boost = raw.boost === undefined ? 0 : raw.boost;
  if (!Number.isFinite(boost) || Math.abs(boost) > HAPPY_BOOST_MAX) return null;
  if (raw.wants !== undefined && typeof raw.wants !== 'boolean') return null;
  return { asked, met, hates, happy, segments, boost, wants: raw.wants === undefined ? happy : raw.wants };
}

// Needs and wants a Common must have met: half, rounded down, at least one
export const commonsNeed = (asked) => Math.max(COMMON_DEPART_MIN, Math.floor(asked * COMMON_DEPART_SHARE));

// Met with happiness boosts counted as wants met, never past what was asked
const metWithBoost = (facts) => Math.max(0, Math.min(facts.asked, facts.met + (facts.boost || 0)));
const shareMet = (facts) => (facts.asked === 0 ? 1 : metWithBoost(facts) / facts.asked);

// Departure rule: true when the resident stays after this filing
export function staysOn(temperament, facts) {
  if (temperament === COMMON_TEMPERAMENT) return facts.asked === 0 || metWithBoost(facts) >= commonsNeed(facts.asked);
  if (temperament === 'all-needs') return facts.met === facts.asked;
  if (temperament === 'perfectly-happy') return facts.happy;
  if (temperament === 'no-hates') return facts.hates === 0;
  if (temperament === 'half-met') return shareMet(facts) >= ARCOLOGY_HALF_SHARE;
  return true;
}

// Deployed residents who get a notice now: a failed rule and no notice yet; a notice is never taken back
export function newNotices(deployed, factsByKey) {
  return deployed.filter((entry) => !entry.notice && !staysOn(entry.temperament, factsByKey[entry.key] || { asked: 1, met: 0, hates: 0, happy: false, segments: 0 })).map((entry) => entry.key);
}

const NO_FACTS = { asked: 1, met: 0, hates: 0, happy: false, segments: 0 }; // facts of a resident nobody reported

// One filing's outcome: notices, a clinic grace or a Superintendent warning instead, and who recovers or reveals their rule
// deployed: [{key, rarity, temperament, notice, graceUsed, warned}]; effects: the plan's perk effects
export function filingOutcome(deployed, factsByKey, effects = null) {
  const covered = new Set(effects ? effects.clinic : []);
  let saves = effects ? effects.saves : 0;
  const outcome = { notices: [], graced: [], warned: [], recovered: [], revealed: [] };
  for (const entry of deployed) {
    const facts = factsByKey[entry.key] || NO_FACTS;
    if (facts.happy) outcome.recovered.push(entry.key);
    if (entry.notice || staysOn(entry.temperament, facts)) continue;
    if (covered.has(entry.key) && !entry.graceUsed) outcome.graced.push(entry.key);
    else if (saves > 0 && PERK_SAVE_RARITIES.includes(entry.rarity) && !entry.warned) {
      saves -= 1;
      outcome.warned.push(entry.key);
    } else outcome.notices.push(entry.key);
  }
  outcome.revealed = deployed.filter((entry) => (factsByKey[entry.key] || NO_FACTS).happy || outcome.notices.includes(entry.key)).map((entry) => entry.key);
  return outcome;
}

// Starter pieces in placement order: fillers first so others may stand on them
function starterPicks(rng) {
  const homes = rng.next() < 0.5 ? ['home'] : ['studio', 'studio'];
  const fillers = Array.from({ length: rng.int(...ARCOLOGY_STARTER_FILLERS) }, () => rng.pick(FILLER_IDS));
  const stair = rng.next() < ARCOLOGY_STARTER_STAIR ? ['stair'] : [];
  const picks = [...fillers, 'water', ...homes, 'farm', 'power', ...stair];
  // Extras drop out until the limit is met
  const cost = (list) => list.reduce((sum, id) => sum + basicById(id).bricks, 0);
  while (cost(picks) > ARCOLOGY_STARTER_LIMIT) {
    const drop = picks.lastIndexOf('stair') >= 0 ? picks.lastIndexOf('stair') : picks.findIndex((id) => FILLER_IDS.includes(id));
    if (drop < 0) break;
    picks.splice(drop, 1);
  }
  return picks;
}

const NEXT_CELLS = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]; // a cell and its four neighbours
const besideOf = (list) => [...new Map(list.flatMap((instance) => NEXT_CELLS.map(([dx, dy]) => [`${instance.x + dx},${instance.y + dy}`, [instance.x + dx, instance.y + dy]]))).values()];

// Cells beside or on what stands, seeded; water tries filler tops first, the rest the cells by the water
function candidateCells(rng, modules, id) {
  if (modules.length === 0) return [[0, 0], [-1, 0], [0, -1], [-1, -1]];
  const near = RAISED.includes(id)
    ? modules.filter((instance) => FILLER_FAMILIES.includes(instance.family)).map((instance) => [instance.x, instance.y])
    : besideOf(modules.filter((instance) => instance.family === WATER_FAMILY));
  return [...rng.shuffle(near), ...rng.shuffle(besideOf(modules))];
}

// Homes with room for the starter's residents get water and power; the farm gets water
function starterServed(modules, served) {
  const status = (need, id) => ((served.services[need] && served.services[need].consumers) || {})[id]?.status;
  const homes = modules.filter((instance) => residentCapacity(instance) > 0);
  const farm = modules.find((instance) => instance.family === 'farm');
  return homes.every((instance) => status('water', instance.id) === SERVED && status('power', instance.id) === SERVED) && !!farm && status('water', farm.id) === SERVED;
}

// Served starter from placed pieces: drawn lines added, or null
function servedStarter(seed, build) {
  const modules = build.modules;
  const room = modules.reduce((sum, instance) => sum + residentCapacity(instance), 0);
  if (room !== STARTER_HOMES) return null;
  const seedText = arcologySeedText(seed);
  const base = serviceBase(modules);
  const wires = keepPassing(base, prewire(base, structureResults(modules, seedText, {}, { base }).services, seedText));
  const served = structureResults(modules, seedText, {}, { wiring: wires, base, auto: false, decor: false });
  return starterServed(modules, served) ? { modules, wires } : null;
}

const starterBuild = () => {
  const build = createBuild([], { cap: Infinity });
  build.setRules({ keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true });
  return build;
};

// The fixed starter, used when no seeded try serves everything
function fallbackStarter(seed) {
  const build = starterBuild();
  for (const [id, cellX, cellY, rot] of FALLBACK) {
    const ghost = build.ghostCell(basicById(id).variant, cellX, cellY, rot);
    if (!ghost.ok || !build.place(ghost.instance).ok) return null;
  }
  return servedStarter(seed, build);
}

// One starter try: placed pieces with drawn lines that serve them, or null
function tryStarter(seed, attempt) {
  const rng = makeRng(mixSeed(seed, STARTER_SALT + attempt));
  const build = starterBuild();
  for (const id of starterPicks(rng)) {
    const { variant } = basicById(id);
    let placed = false;
    for (const [cellX, cellY] of candidateCells(rng, build.modules, id)) {
      const ghost = build.ghostCell(variant, cellX, cellY, rng.int(0, 3));
      if (!ghost.ok) continue;
      if (build.place(ghost.instance).ok) {
        placed = true;
        break;
      }
    }
    // The stair is the one piece that may stay out
    if (!placed && id !== 'stair') return null;
  }
  return servedStarter(seed, build);
}

// The first Arcology: a few basic pieces under the starter limit, room for exactly two, lines that serve them
export function starterPlan(seed) {
  for (let attempt = 0; attempt <= ARCOLOGY_STARTER_TRIES; attempt++) {
    const found = attempt < ARCOLOGY_STARTER_TRIES ? tryStarter(seed >>> 0, attempt) : fallbackStarter(seed >>> 0);
    if (!found) continue;
    const ordered = found.modules.slice().sort((first, second) => first.id - second.id);
    const pieces = ordered.map((instance) => ({ key: variantKey(instance), cell: [instance.x, instance.y, instance.z], rot: instance.rot & 3 }));
    return { pieces, residents: {}, wires: found.wires, skins: {}, attempt };
  }
  return null;
}

// Faces a basic or owned piece accepts neighbours on, for the skin drawer
export const facesOf = (variant) => acceptingFaces(variant);
