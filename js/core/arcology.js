import { joinOf } from './mainjoin.js';
import { forgivenOf } from './wantpairs.js';
import {
  ARCOLOGY_RENT, ARCOLOGY_DREAM_RENT, RENT_FULL_PERCENT, RENT_LEAST, HAPPY_SCORE_FILED_MAX, ARCOLOGY_RENT_PERK_STEP, ARCOLOGY_RENT_PERK_LIMIT, ARCOLOGY_BRICKS_PER_CELL, ARCOLOGY_UTILITY_FAMILIES,
  ARCOLOGY_UTILITY_PER_CELL, ARCOLOGY_SHELTER_PER_SLOT, ARCOLOGY_OWNED_PRICE, ARCOLOGY_STARTER_LIMIT, ARCOLOGY_BASE_BRICKS, ARCOLOGY_BASIC, ARCOLOGY_BASIC_COUNT, ARCOLOGY_STARTER_MIX_SHARE,
  ARCOLOGY_STARTER_FILLERS, ARCOLOGY_STARTER_STAIR, ARCOLOGY_STARTER_TRIES, ARCOLOGY_HALF_SHARE, ARCOLOGY_PLAN_PIECES, COMMON_DEPART_SHARE,
  COMMON_DEPART_MIN, COMMON_TEMPERAMENT, DEFAULT_RESIDENT_RARITY, HAPPY_SEGMENTS, PIECE_ID_BASE, HAPPY_BOOST_MAX, PERK_SAVE_RARITIES,
  ARCOLOGY_CORE, ARCOLOGY_DECOR_BRICKS, PLOT_TYPES, ARCOLOGY_SOURCE_BRICKS, ARCOLOGY_SCRAPPY_BRICKS, SCRAP_LAMP, ARCOLOGY_MID_BRICKS, ARCOLOGY_CORE_SEARCH, ARCOLOGY_CORE_TRIES, ARCOLOGY_PLAN_PORTS, ARCOLOGY_FIRST_PORTS,
  ARCOLOGY_PLINTH_CELLS, ARCOLOGY_SCENE_CELLS, LOOK_ERA, LOOK_SPAN, PORT_ERA, AMENITY_PRICE_MIN, SERVICE_RENT, SIGNATURE_SOURCES,
} from '../config.js';
import { FAMILIES, normalizeVariant, residentCapacity } from './catalog.js';
import { variantKey, FOOTPRINTS, cellInPlinth, worldFromModules } from './grid.js';
import { checkPlacement } from './placement.js';
import { pieceVariant, acceptingFaces, perkSize } from './owned.js';
import { createBuild } from './build.js';
import { makeRng, mixSeed, hashString } from './rng.js';
import { serviceBase, emptyWiring, parseWiring, mapWiring, checkWiring } from './wiring.js';
import { structureResults } from './residents.js';
import { prewire, keepPassing } from './prewire.js';
import { computeEffects, homeFits } from './perkeffects.js';
import { attachFx, isScrappy, isMidSource, basicSourceId, isScrapLamp } from './fx.js';
import { specialOf } from './specials.js';
import { groupFunction, supplyNeeds, serviceCategory, assignServices, serviceCapacity, rollEntrance, rollModifier, rollExtraNeeds, isSignature, calmIds, lightIds } from './modfunctions.js';
import { SV_WATER, SV_POWER, SV_RELAY, SV_SOURCE, variantMounts } from './mounts.js';
import { cleanPlotFields, plotIdsUnique } from './garden.js';
import { cleanConditions } from './gardenbook.js';
import { happinessScore, rentPercent, filedScore } from './happyscore.js';
import { MAKEOVER_ERA, HOME_LOOK_FAMILIES, LEGACY_STYLES } from './homelooks.js';

const PERCENT = 100; // perk rent shares are in percent

const STARTER_SALT = 0xa2c0; // keeps starter rolls apart from other rolls
const STARTER_MIX_SALT = 0x5e7d; // the starter's piece mix, rolled once per seed
const RESIDENT_PREFIX = 'o'; // resident ids in a plan: o and the owned row id
const STARTER_HOMES = 2; // resident room the starter always has
const FILLER_IDS = ['block', 'slab']; // plain basic pieces the starter fills with
const FALLBACK = [['block', 0, -1, 0], ['home', 0, 1, 0], ['farm', -1, 0, 0]]; // a starter known to serve everything beside the Core: id, cell, turn
const SOURCE_PRICES = { tank: 'water', generator: 'power' }; // basic sources with a fixed price, by family
const SERVED = 'full'; // service status of a fully served module
const FULL_FACADE = 15; // mask with every side a facade, where home ports sit

export const residentKey = (ownedId) => `${RESIDENT_PREFIX}${ownedId}`;
export const ownedIdOf = (key) => (typeof key === 'string' && /^o\d+$/.test(key) ? Number(key.slice(1)) : null);
export const arcologySeedText = (seed) => `arcology:${seed >>> 0}`;

// Starter seed from the player id and the Eastern date it was made
export const starterSeed = (playerId, date) => mixSeed(hashString(String(playerId)), hashString(String(date))) >>> 0;

// Volume in cells: footprint cells times stories
export const cellsOf = (variant) => (FOOTPRINTS[variant.fp] || [[0, 0]]).length * Math.max(1, variant.h | 0);

// The Arcology Core: a fixed piece at its cell, never moved, removed or skinned
export function coreInstance(cell = ARCOLOGY_CORE.cell) {
  const variant = normalizeVariant({ family: ARCOLOGY_CORE.family, fp: ARCOLOGY_CORE.fp, h: ARCOLOGY_CORE.h, seed: ARCOLOGY_CORE.seed, mask: FULL_FACADE, hub: 1, ps: ARCOLOGY_CORE.ports });
  return { ...variant, id: ARCOLOGY_CORE.id, x: cell[0], y: cell[1], z: 0, rot: ARCOLOGY_CORE.rot };
}
export const isCore = (instance) => !!instance && !!instance.hub;
// Why the scene on show is not this player's loaded Arcology plan, or null
export function sceneProblem({ mode, world, shown, own, modules, user, owner, seed }) {
  if (!user) return 'signed out';
  if (owner !== user) return `plan loaded for account ${owner}, signed in as ${user}`;
  if (mode !== 'arcology' || world !== 'arcology') return `screen is ${mode} with world ${world}`;
  if (!own || shown !== own) return 'the puzzle on show is not the loaded Arcology plan';
  if (own.id !== 'arcology' || own.seed !== arcologySeedText(seed)) return 'the plan on show has another seed';
  if (!Array.isArray(modules) || modules.filter(isCore).length !== 1) return 'the scene has no Arcology Core';
  return null;
}
// Cell of a plan's Core; plans from before the Core have none
export const coreCellOf = (plan) => (plan && Array.isArray(plan.core) ? plan.core : null);

// Bricks a basic piece uses while built: per cell of volume, utilities dearer, basic sources at a fixed price
export function brickCost(variant) {
  if (isScrappy(variant)) return ARCOLOGY_SCRAPPY_BRICKS;
  if (isScrapLamp(variant)) return SCRAP_LAMP.bricks;
  if (isMidSource(variant)) return ARCOLOGY_MID_BRICKS;
  if (SOURCE_PRICES[variant.family]) return ARCOLOGY_SOURCE_BRICKS[SOURCE_PRICES[variant.family]];
  const perCell = ARCOLOGY_UTILITY_FAMILIES.includes(variant.family) ? ARCOLOGY_UTILITY_PER_CELL : ARCOLOGY_BRICKS_PER_CELL;
  return cellsOf(variant) * perCell + shelterCost(variant);
}

// Shelter costs something: extra Bricks per resident a housing piece holds
export const shelterCost = (variant) => residentCapacity(variant) * ARCOLOGY_SHELTER_PER_SLOT;

// A Standard amenity's price: half its full-capacity rent, rounded down, at least 1
export function amenityPrice(variant, rarity) {
  const capacity = serviceCapacity({ rarity: rarity || DEFAULT_RESIDENT_RARITY, cells: (FOOTPRINTS[variant.fp] || [[0, 0]]).length });
  return Math.max(AMENITY_PRICE_MIN, Math.floor((SERVICE_RENT * capacity) / 2));
}

// Bricks an owned piece uses while built: amenities by their rent, others by rarity, volume and shelter
export function ownedBrickCost(variant, rarity) {
  if (serviceCategory(variant.family)) return amenityPrice(variant, rarity);
  const price = ARCOLOGY_OWNED_PRICE[rarity] || ARCOLOGY_OWNED_PRICE[DEFAULT_RESIDENT_RARITY];
  return price.base + cellsOf(variant) * price.perCell + shelterCost(variant);
}

let basicCache = null;
// Always available pieces: id, variant, key and Bricks
export function basicPieces() {
  if (!basicCache) {
    basicCache = ARCOLOGY_BASIC.map((entry) => {
      const variant = normalizeVariant({ family: entry.family, fp: entry.fp, h: entry.h, seed: entry.seed, mask: entry.mask ?? FULL_FACADE, roof: false, ps: entry.ports });
      return { id: entry.id, variant, key: variantKey(variant), bricks: entry.plot ? PLOT_TYPES[entry.plot].bricks : entry.tab === 'decor' ? ARCOLOGY_DECOR_BRICKS : brickCost(variant), tab: entry.tab || 'basic' };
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

// Extra rent while a resident's dream is met, by rarity
export const dreamRentOf = (rarity) => ARCOLOGY_DREAM_RENT[rarity] ?? ARCOLOGY_DREAM_RENT[DEFAULT_RESIDENT_RARITY];

// Rent percent a last filing's score sets; full before any filing
export const paidPercent = (score) => (score === null || score === undefined ? RENT_FULL_PERCENT : rentPercent(score));

// Rent: base at the score's percent, perk rent, kept share, dream; rounded once
// score: last filing's score or null; mods: perk rent {pct, flat, share, least}
export function rentOf(rarity, { score = null, perk = null, mods = null, dream = false } = {}) {
  const base = ARCOLOGY_RENT[rarity] ?? ARCOLOGY_RENT[DEFAULT_RESIDENT_RARITY];
  const perkRent = Math.max(base * (rentShift(perk) + (mods ? mods.pct / PERCENT : 0)), mods && mods.least ? mods.least : 0) + (mods ? mods.flat : 0);
  const share = mods ? mods.share : 1;
  const rent = Math.round(((base * paidPercent(score)) / PERCENT + perkRent) * share + (dream ? dreamRentOf(rarity) : 0));
  // At least 1, except a perk that keeps no share (Rat King)
  return share > 0 ? Math.max(RENT_LEAST, rent) : rent;
}

// Last filing's score per plan key, for residents it scored
export const filedScores = (facts) => Object.fromEntries(Object.entries(facts && typeof facts === 'object' ? facts : {}).map(([key, entry]) => [key, filedScore(entry)]).filter(([, score]) => score !== null));

// One payer's whole rent, dream bonus in: a rarity, or {rarity, score, perk, mods, dream}
export const payerRent = (payer) => (typeof payer === 'string' ? rentOf(payer) : rentOf(payer.rarity, payer));
// Capacity: base allowance plus rent from each deployed resident (a rarity, or {rarity, score, perk, dream})
export function capacityOf(payers) {
  const rent = payers.reduce((sum, payer) => sum + payerRent(payer), 0);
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
    // A Free module function sets the price outright
    const set = effects && effects.bricks.set ? effects.bricks.set[id] : undefined;
    // A Bargain halves its price, rounded down, and may reach 0
    const half = !!(effects && effects.bricks.half && effects.bricks.half[id]);
    const after = set !== undefined ? set : half ? Math.floor(price / 2) : price > 0 && cut > 0 ? Math.max(1, price - cut) : price;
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
  const core = coreCellOf(plan) ? [coreInstance(plan.core)] : [];
  return core.concat(plan.pieces.map((piece, index) => (variants.has(piece.key) ? { ...variants.get(piece.key), id: PIECE_ID_BASE + index, x: piece.cell[0], y: piece.cell[1], z: piece.cell[2], rot: piece.rot & 3, ...eraOf(piece), ...joinOf(piece) } : null)).filter(Boolean));
}

// What the effects need to know of each placed piece: owned or basic, rarity, seed, special
export function pieceInfo(plan, groups = []) {
  const byKey = new Map(groups.map((group) => [group.key, group]));
  const info = new Map();
  plan.pieces.forEach((piece, index) => {
    const group = byKey.get(piece.key);
    info.set(PIECE_ID_BASE + index, group ? { owned: true, rarity: group.rarity, seed: group.plain.seed, special: group.special !== undefined ? group.special : undefined, fn: group.fn || null, extra: group.extra || [], mod: group.mod || null } : { owned: false });
  });
  return (id) => info.get(id) || { owned: false };
}

// Service port flag of an amenity family from its supply needs
const serviceFlag = (family, extra = []) => supplyNeeds(family, extra).reduce((flag, need) => flag | (need === 'water' ? SV_WATER : SV_POWER), 0);

// Service rent of a plan: owned amenities serve housed residents; supplied(id, need): a need came in through its ports
export function planServiceRent(plan, groups, deployed, supplied = () => false) {
  const modules = planModules(plan, groups);
  const byId = new Map(modules.map((instance) => [instance.id, instance]));
  const info = pieceInfo(plan, groups);
  const homes = deployed.filter((key) => byId.has(plan.residents[key])).map((key) => ({ key, at: byId.get(plan.residents[key]) }));
  const amenities = modules.filter((instance) => info(instance.id).owned && serviceCategory(instance.family)).map((instance) => ({ instance, rarity: info(instance.id).rarity, fn: info(instance.id).fn || null, extra: info(instance.id).extra || [], mod: info(instance.id).mod || null }));
  return assignServices({ amenities, homes, modules, supplied, calm: calmIds(modules, (id) => info(id).fn), lights: lightIds(modules, (id) => info(id).fn) });
}

// Amenity ids with every supply need met through their ports, as File plans sends them
export const workingAmenities = (services, supplied) => Object.entries(services.amenities).filter(([id, entry]) => supplyNeeds(entry.family, entry.extra).length > 0 && supplyNeeds(entry.family, entry.extra).every((need) => supplied(Number(id), need))).map(([id]) => Number(id));

// Effects of a plan from its deployed residents: by key {rarity, perks, notice, wants}
export function planEffects(plan, groups, residents, previous = {}, { unlimited = false, floorRule } = {}) {
  const modules = planModules(plan, groups);
  const list = Object.entries(plan.residents).filter(([key]) => residents[key] && residents[key].status !== 'former').map(([key, home]) => ({ key, home, rarity: residents[key].rarity, perks: residents[key].perks || null, notice: !!residents[key].notice, wants: residents[key].wants || [], hates: residents[key].hates || [] }));
  return computeEffects({ modules, residents: list, info: pieceInfo(plan, groups), previous, arcology: true, unlimited, floorRule });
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

// Basic pieces that may wear a saved design: all but the sources, which have bodies of their own
export function skinnableBasic(key) {
  const basic = basicByKey(key);
  return basic && !basicSourceId(basic.variant) ? basic : null;
}

// A basic piece as a skin group: every copy on the plinth wears one design, by look only
export function basicSkinGroup(key, skins = {}) {
  const basic = skinnableBasic(key);
  return basic ? { base: key, key, plain: basic.variant, variant: basic.variant, skin: skins[key] || null, basic: true, id: basic.id } : null;
}

// A placed basic piece (not the Core, not owned)
export const isBasicPiece = (instance) => !!instance && !instance.hub && !!basicByKey(variantKey(instance));

// Skin role for a selected Arcology piece: 'owned' or 'basic' wear skins, null shows none
export function skinRole(selected, groups) {
  if (!selected || selected.hub) return null;
  const key = variantKey(selected);
  if (groups.some((group) => group.key === key)) return 'owned';
  return skinnableBasic(key) ? 'basic' : null;
}

// Groups a saved design fits, same family and footprint: owned groups, then basic pieces on the plinth
export function skinTargetsOf(design, groups, placedKeys = [], skins = {}) {
  if (!design) return [];
  const fits = (plain) => plain.family === design.family && plain.fp === design.fp;
  const basics = [...new Set(placedKeys)].map((key) => basicSkinGroup(key, skins)).filter((group) => group && fits(group.plain));
  return [...groups.filter((group) => fits(group.plain)), ...basics];
}

// Every skin sits on an owned group that wears it, or on a basic piece whose family and size the design fits
export function skinsOk(skins, groups, designs) {
  return Object.entries(skins).every(([base, id]) => groups.some((group) => group.skin === id) || (!!skinnableBasic(base) && !!skinVariant(skinnableBasic(base).variant, designs[id])));
}

// Plain variant a piece's own skin goes on: a skinnable basic piece or an owned group's plain piece
const skinBaseOf = (key, groups) => (skinnableBasic(key) || {}).variant || (groups.find((group) => group.key === key) || {}).plain || null;

// Each piece's own skin is a design the player has, of the piece's family and footprint
export function pieceSkinsOk(pieces, groups, designs) {
  return pieces.every((piece) => piece.skin === undefined || !!skinVariant(skinBaseOf(piece.key, groups), designs[piece.skin]));
}

// Design ids a plan's skins name, old type-wide ones and each piece's own
export const planSkinIds = (plan) => [...new Set([...Object.values(plan.skins || {}), ...plan.pieces.filter((piece) => piece.skin).map((piece) => piece.skin)])];

// Older plans skinned every basic piece of a kind; each such piece now carries the skin itself
export function liftBasicSkins(plan) {
  const lifted = Object.fromEntries(Object.entries(plan.skins || {}).filter(([base]) => skinnableBasic(base)));
  if (Object.keys(lifted).length === 0) return plan;
  const skins = Object.fromEntries(Object.entries(plan.skins).filter(([base]) => !lifted[base]));
  return { ...plan, skins, pieces: plan.pieces.map((piece) => (lifted[piece.key] && piece.skin === undefined ? { ...piece, skin: lifted[piece.key] } : piece)) };
}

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
  // Module function from the oldest copy's id; its cost class moves the price through the effects
  // Amenities take water and power through Arcology service ports (sv, never part of the key)
  for (const group of groups.values()) {
    group.fn = groupFunction(group);
    // Amenities: a range modifier and extra requirements from the oldest copy's id; a special keeps neither
    const oldest = group.ids.length > 0 ? Math.min(...group.ids) : null;
    const amenity = !group.special && serviceCategory(group.plain.family);
    group.mod = amenity ? rollModifier({ family: group.plain.family, rarity: group.rarity, id: oldest }) : null;
    group.extra = amenity ? rollExtraNeeds({ family: group.plain.family, rarity: group.rarity, id: oldest, mod: group.mod }) : [];
    // A Relay core carries a relay port of its own
    const sv = serviceFlag(group.plain.family, group.extra) | (group.fn === 'relaycore' ? SV_RELAY : 0) | (group.fn === 'selfcleaning' ? SV_WATER : 0) | (SIGNATURE_SOURCES.includes(group.fn) ? SV_SOURCE : 0);
    if (sv) {
      group.plain = { ...group.plain, sv };
      group.variant = { ...group.variant, sv };
    }
    // A signature trait rides on the variant for its look and local rules, never in the key
    if (isSignature(group.fn)) group.variant = { ...group.variant, tr: group.fn };
    // The entrance face, render only and never in the key; a side with a port weighs a little more
    if (serviceCategory(group.plain.family)) {
      group.ent = rollEntrance(oldest, [...new Set(variantMounts(group.plain).filter((port) => !port.roof && Number.isInteger(port.side)).map((port) => port.side))]);
      if (group.ent !== null) group.variant = { ...group.variant, ent: group.ent };
    }
  }
  return [...groups.values()];
}

// Effects spec for the scorer: residents' perks and notices, owned pieces' rarity and special, last filing's wants
// owned: residents by plan key {rarity, perks, notice}; wantsMet: keys whose last filing met every want
export function effectsSpec(groups, owned = {}, wantsMet = []) {
  return {
    arcology: true,
    residents: Object.fromEntries(Object.entries(owned).map(([key, entry]) => [key, { rarity: entry.rarity, perks: entry.perks || null, notice: !!entry.notice }])),
    owned: Object.fromEntries(groups.map((group) => [group.key, { rarity: group.rarity, seed: group.plain.seed, special: group.special, fn: group.fn || null, extra: group.extra || [], mod: group.mod || null }])),
    previous: Object.fromEntries(wantsMet.map((key) => [key, { wants: true }])),
  };
}

// Scoring stand-in for the shared puzzle rules: no site, the owned and basic pieces as the tray, drawn lines only
// core: the Core's cell; it is the one site piece, an anchor the player cannot move
export function arcologyPuzzle({ seed, groups, residents, effects = null, core = ARCOLOGY_CORE.cell, floorRule = null }) {
  return {
    ...(floorRule ? { floorRule } : {}),
    ...(effects ? { effects } : {}),
    id: 'arcology',
    seed: arcologySeedText(seed),
    site: [coreInstance(core)],
    stream: null,
    wires: emptyWiring(),
    par: null,
    tray: [...groups.map((group) => ({ key: group.key, variant: group.variant, count: group.copies })), ...basicPieces().map((entry) => ({ key: entry.key, variant: entry.variant, count: ARCOLOGY_BASIC_COUNT }))],
    residents,
  };
}

const cellOk = (piece) => piece && typeof piece.key === 'string' && Array.isArray(piece.cell) && piece.cell.length === 3 && piece.cell.every(Number.isInteger) && Number.isInteger(piece.rot);

// A plan's pieces the tray still knows; homes and lines follow the kept ones
export function knownPart(plan, known) {
  const remap = new Map();
  const pieces = [];
  plan.pieces.forEach((piece, index) => {
    if (!known.has(piece.key)) return;
    remap.set(PIECE_ID_BASE + index, PIECE_ID_BASE + pieces.length);
    pieces.push(piece);
  });
  const residents = Object.fromEntries(Object.entries(plan.residents).filter(([, home]) => remap.has(home)).map(([key, home]) => [key, remap.get(home)]));
  // Lines to the Core keep its fixed id
  return { ...plan, pieces, residents, wires: mapWiring(plan.wires || emptyWiring(), (id) => (id < PIECE_ID_BASE ? id : remap.get(id) ?? null)) };
}

// Checked plan or null: pieces, residents to homes, drawn lines, skins
// A locked piece look: a whole number that fits in 32 bits
const lookOk = (look) => Number.isInteger(look) && look >= 0 && look < (LOOK_ERA + 1) * LOOK_SPAN;
// A piece's port era stamp, when it has one
export const eraOf = (piece) => (Number.isInteger(piece.pe) && piece.pe >= 0 && piece.pe <= PORT_ERA ? { pe: piece.pe } : {});

// A legacy look pick: 0 asks for the new look, 1 and up a legacy style
const LEGACY_MOST = Math.max(...Object.values(LEGACY_STYLES).map((styles) => styles.length));
const legacyOk = (lg) => Number.isInteger(lg) && lg >= 0 && lg <= LEGACY_MOST;

// A plan piece that is a basic Home or Studio
const homeLookPiece = (piece) => {
  const basic = basicByKey(piece.key);
  return !!basic && HOME_LOOK_FAMILIES.includes(basic.variant.family);
};

// True when a plan holds a Studio or Home the player placed since the makeover (its look from the new era)
export const makeoverPlaced = (plan) => plan.pieces.some((piece) => homeLookPiece(piece) && Number.isInteger(piece.look) && Math.floor(piece.look / LOOK_SPAN) >= MAKEOVER_ERA);

// Without the Home Makeover badge no Studio or Home keeps a legacy pick (lg 1 and up becomes 0)
export const withoutLegacy = (plan) => ({ ...plan, pieces: plan.pieces.map((piece) => (homeLookPiece(piece) && piece.lg > 0 ? { ...piece, lg: 0 } : piece)) });

// When the badge is earned, Studios and Homes it never showed as legacy keep the new look (lg 0)
const olderLook = (piece) => !Number.isInteger(piece.look) || Math.floor(piece.look / LOOK_SPAN) < MAKEOVER_ERA;
export const newLooksKept = (plan) => ({ ...plan, pieces: plan.pieces.map((piece) => (homeLookPiece(piece) && piece.lg === undefined && olderLook(piece) ? { ...piece, lg: 0 } : piece)) });

export function cleanPlan(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.pieces) || raw.pieces.length > ARCOLOGY_PLAN_PIECES || !raw.pieces.every(cellOk)) return null;
  const residents = raw.residents && typeof raw.residents === 'object' ? raw.residents : {};
  if (!Object.entries(residents).every(([key, home]) => ownedIdOf(key) !== null && (home === null || Number.isInteger(home)))) return null;
  const wires = raw.wires === undefined ? emptyWiring() : parseWiring(raw.wires);
  if (!wires) return null;
  const skins = raw.skins && typeof raw.skins === 'object' ? raw.skins : {};
  if (!Object.values(skins).every((value) => typeof value === 'string' && value.length > 0)) return null;
  // The Core's cell: two whole numbers on the plinth, or none in a plan from before it
  const core = raw.core === undefined ? null : raw.core;
  if (core !== null && !(Array.isArray(core) && core.length === 2 && core.every(Number.isInteger) && cellInPlinth(core[0], core[1]))) return null;
  // Plots: a unique id each, their slots and pause
  const gardens = raw.pieces.map(cleanPlotFields);
  if (gardens.includes(null) || !plotIdsUnique(raw.pieces)) return null;
  return {
    pieces: raw.pieces.map((piece, index) => ({ key: piece.key, cell: [...piece.cell], rot: piece.rot & 3, ...(lookOk(piece.look) ? { look: piece.look } : {}), ...(typeof piece.skin === 'string' && piece.skin.length > 0 ? { skin: piece.skin } : {}), ...(legacyOk(piece.lg) ? { lg: piece.lg } : {}), ...eraOf(piece), ...joinOf(piece), ...gardens[index] })),
    residents: Object.fromEntries(Object.entries(residents).filter(([, home]) => home !== null)),
    wires,
    skins: { ...skins },
    ...(core ? { core: [...core] } : {}),
    ...(Number.isInteger(raw.ports) && raw.ports >= ARCOLOGY_FIRST_PORTS && raw.ports <= ARCOLOGY_PLAN_PORTS ? { ports: raw.ports } : {}),
    // Growth conditions the player has seen on a plot
    ...(cleanConditions(raw.cd).length > 0 ? { cd: cleanConditions(raw.cd) } : {}),
  };
}

// Plan checks the server makes on every filing; ctx: groups, residents by key {rarity, status, score, perk, perks}, previous facts
// Returns the problems, Bricks used and capacity, with the perk effects and the Bricks breakdown
// served: keys whose water and power are met, the only ones paying rent; none given counts every resident
// dreamed: keys whose dream is met, who pay the dream bonus too
// working: piece ids whose water and power came in through their ports, for service rent
export function planProblems(plan, { groups, residents, previous = {}, served = null, dreamed = null, working = null, floorRule }) {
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
  const effects = planEffects({ ...plan, residents: Object.fromEntries(deployed.map((key) => [key, plan.residents[key]])) }, groups, residents, previous, { floorRule });
  // Wards and packed rooms add room; wards take Commons only
  for (const [home, { variant, rarities }] of room) if (!homeFits({ ...variant, id: home }, rarities, effects.homes)) problems.push('home-full');
  const bricks = bricksBreakdown(plan.pieces, groups, effects);
  const capacity = capacityOf(deployed.filter((key) => !served || served.has(key)).map((key) => ({ ...residents[key], mods: (effects.residents[key] || {}).rent || null, dream: !!dreamed && dreamed.has(key) })));
  // Service rent: amenities earn per resident they serve, counted like rent
  const services = planServiceRent({ ...plan, residents: Object.fromEntries(deployed.map((key) => [key, plan.residents[key]])) }, groups, deployed, (id) => !!working && working.has(id));
  // Module rent (Billboards) joins the Services line
  const moduleRent = services.rent + (effects.moduleRent || 0);
  if (moduleRent > 0) Object.assign(capacity, { services: moduleRent, total: capacity.total + moduleRent });
  if (effects.capacity > 0) Object.assign(capacity, { perks: effects.capacity, total: capacity.total + effects.capacity });
  if (bricks.used > capacity.total) problems.push('over-bricks');
  return { problems: [...new Set(problems)], used: bricks.used, capacity, deployed, effects, bricks, services };
}

// Plan layout for the shared puzzle scorer
export const planLayout = (plan) => ({ pieces: plan.pieces, residents: { ...plan.residents }, ...(plan.wires && plan.wires.connections.length + plan.wires.cuts.length > 0 ? { wires: plan.wires } : {}) });

// Water and power both met at home: only then does a resident pay rent (Ken)
export const servedBy = (evaluation) => !!evaluation && evaluation.needs.every((need) => need.met);

// What a filing claims per resident: needs and wants, hates, perfectly happy, meter, score
export function residentFacts(evaluation, segments) {
  const asked = evaluation.needs.length + evaluation.wants.length;
  // The failing half of an impossible pair never counts toward a notice; happy and rent stay as they are
  const spare = forgivenOf(evaluation);
  const unmet = evaluation.wants.filter((want) => !want.met).length - spare.wants;
  const triggered = evaluation.hates.filter((hate) => hate.triggered).length;
  const met = evaluation.needs.filter((need) => need.met).length + evaluation.wants.filter((want) => want.met).length + spare.wants;
  const calm = !evaluation.happy && evaluation.home !== null && evaluation.home !== undefined && unmet === 0 && triggered - spare.hates === 0 && (!evaluation.dream || evaluation.dream.met || spare.dream);
  const graded = happinessScore(evaluation);
  const facts = { asked, met, hates: triggered - spare.hates, happy: !!evaluation.happy, segments: Math.max(0, Math.min(HAPPY_SEGMENTS, segments | 0)), ...(evaluation.dream ? { dream: !!evaluation.dream.met } : {}), ...(calm ? { calm: true } : {}), ...(graded ? { score: Math.min(HAPPY_SCORE_FILED_MAX, graded.score) } : {}) };
  // With effects: the boost and whether every want was met (Landlord)
  if (evaluation.boost === undefined) return facts;
  return { ...facts, boost: Math.max(-HAPPY_BOOST_MAX, Math.min(HAPPY_BOOST_MAX, evaluation.boost)), wants: evaluation.wants.every((want) => want.met) };
}

// Checked facts or null; boost and wants are optional (filings before perks)
export function cleanFacts(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const { asked, met, hates, happy, segments } = raw;
  if (![asked, met, hates, segments].every((value) => Number.isInteger(value) && value >= 0) || met > asked || segments > HAPPY_SEGMENTS || typeof happy !== 'boolean') return null;
  // needs: water and power met; filings from before it leave it out
  if (raw.needs !== undefined && typeof raw.needs !== 'boolean') return null;
  const needs = raw.needs === undefined ? {} : { needs: raw.needs };
  // dream: whether a resident's dream was met, for the dream rent; residents without one leave it out
  if (raw.dream !== undefined && typeof raw.dream !== 'boolean') return null;
  if (raw.dream !== undefined) needs.dream = raw.dream;
  // calm: happy but for the impossible half of a pair (Weirdo); only ever true
  if (raw.calm !== undefined && raw.calm !== true) return null;
  if (raw.calm === true) needs.calm = true;
  // score: the graded happiness score (Run M6); older filings leave it out
  if (raw.score !== undefined && !(Number.isFinite(raw.score) && raw.score >= 0 && raw.score <= HAPPY_SCORE_FILED_MAX)) return null;
  if (raw.score !== undefined) needs.score = raw.score;
  if (raw.boost === undefined && raw.wants === undefined) return { asked, met, hates, happy, segments, ...needs };
  const boost = raw.boost === undefined ? 0 : raw.boost;
  if (!Number.isFinite(boost) || Math.abs(boost) > HAPPY_BOOST_MAX) return null;
  if (raw.wants !== undefined && typeof raw.wants !== 'boolean') return null;
  return { asked, met, hates, happy, segments, boost, wants: raw.wants === undefined ? happy : raw.wants, ...needs };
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
  if (temperament === 'perfectly-happy') return facts.happy || facts.calm === true;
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
  const picks = [...fillers, ...homes, 'farm', ...stair];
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

// Cells beside the Core first, then beside or on what stands, seeded
function candidateCells(rng, modules) {
  const near = besideOf(modules.filter(isCore));
  return [...rng.shuffle(near), ...rng.shuffle(besideOf(modules))];
}

// Arcology rules on a structure's modules, so supply is judged as the player will see it
export function withArcologyRules(modules) {
  return attachFx(modules, computeEffects({ modules, arcology: true }));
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
  const ruled = withArcologyRules(modules.map((instance) => ({ ...instance })));
  const base = serviceBase(ruled);
  withArcologyRules(base.modules);
  const wires = keepPassing(base, prewire(base, structureResults(ruled, seedText, {}, { base }).services, seedText));
  const served = structureResults(ruled, seedText, {}, { wiring: wires, base, auto: false, decor: false });
  return starterServed(modules, served) ? { modules, wires } : null;
}

const starterBuild = () => {
  const core = coreInstance();
  const build = createBuild([core], { cap: Infinity });
  build.setRules({ locked: new Set([core.id]), keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true, arcology: true });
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
  // The mix holds across tries so a harder one is not traded away; late tries roll a new one
  const mixRng = attempt < ARCOLOGY_STARTER_TRIES * ARCOLOGY_STARTER_MIX_SHARE ? makeRng(mixSeed(seed, STARTER_MIX_SALT)) : rng;
  for (const id of starterPicks(mixRng)) {
    const { variant } = basicById(id);
    let placed = false;
    for (const [cellX, cellY] of candidateCells(rng, build.modules)) {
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

// The first Arcology: a few basic pieces round the Core under the starter limit, room for exactly two, lines from the Core that serve them
export function starterPlan(seed) {
  for (let attempt = 0; attempt <= ARCOLOGY_STARTER_TRIES; attempt++) {
    const found = attempt < ARCOLOGY_STARTER_TRIES ? tryStarter(seed >>> 0, attempt) : fallbackStarter(seed >>> 0);
    if (!found) continue;
    const ordered = found.modules.filter((instance) => instance.id >= PIECE_ID_BASE).sort((first, second) => first.id - second.id);
    const pieces = ordered.map((instance) => ({ key: variantKey(instance), cell: [instance.x, instance.y, instance.z], rot: instance.rot & 3 }));
    return { pieces, residents: {}, wires: found.wires, skins: {}, core: [...ARCOLOGY_CORE.cell], ports: ARCOLOGY_PLAN_PORTS, attempt };
  }
  return null;
}

// Faces a basic or owned piece accepts neighbours on, for the skin drawer
export const facesOf = (variant) => acceptingFaces(variant);

// The Arcology's plinth: a ring wider, the starting scene's cells kept clear
export function arcologyPlinth() {
  const [[fromX, fromY], [toX, toY]] = ARCOLOGY_SCENE_CELLS;
  const clear = [];
  for (let cellY = fromY; cellY <= toY; cellY++) for (let cellX = fromX; cellX <= toX; cellX++) clear.push([cellX, cellY]);
  return { diameter: ARCOLOGY_PLINTH_CELLS, clear };
}

// Cells round the plinth centre, nearest ring first
function coreCells() {
  const cells = [];
  for (let ring = 0; ring <= ARCOLOGY_CORE_SEARCH; ring++) {
    for (let cellY = -ring; cellY <= ring; cellY++) for (let cellX = -ring; cellX <= ring; cellX++) if (Math.max(Math.abs(cellX), Math.abs(cellY)) === ring && cellInPlinth(cellX, cellY)) cells.push([cellX, cellY]);
  }
  return cells.map((cell) => [cell[0] + ARCOLOGY_CORE.cell[0], cell[1] + ARCOLOGY_CORE.cell[1]]);
}

// Indices of the lines that pass on a structure
const passingLines = (modules, wiring) => new Set(checkWiring(serviceBase(modules), wiring).connections.map((result, index) => (result.ok ? index : -1)).filter((index) => index >= 0));

// Free cells for the Core that keep every passing line passing: the given cells first, then nearest the centre; at most limit of them
export function coreSpots(modules, wiring, first = [], limit = ARCOLOGY_CORE_TRIES) {
  const world = worldFromModules(modules);
  const before = passingLines(modules, wiring);
  const found = [];
  const seen = new Set();
  for (const cell of [...first, ...coreCells()]) {
    if (seen.has(cell.join(','))) continue;
    seen.add(cell.join(','));
    if (found.length >= limit) break;
    const core = coreInstance(cell);
    if (!checkPlacement(world, core, { ignoreCap: true }).ok) continue;
    const after = passingLines([core, ...modules], wiring);
    if ([...before].every((index) => after.has(index))) found.push(cell);
  }
  return found;
}

// Lines from a Core at this cell to what the removed sources fed: added and missed targets
function coreLines(modules, wiring, cell, targets, seed) {
  const ruled = withArcologyRules([coreInstance(cell), ...modules.map((instance) => ({ ...instance }))]);
  const base = serviceBase(ruled);
  const seedText = arcologySeedText(seed);
  const offered = prewire(base, structureResults(ruled, seedText, {}, { base }).services, seedText).connections;
  // Each target's shortest chain of offered lines from the Core, of its own type
  const chosen = new Set();
  for (const target of targets) {
    const path = chainFrom(offered.filter((line) => line.type === target.type), ARCOLOGY_CORE.id, target.module);
    if (path) for (const line of path) chosen.add(line);
  }
  let added = offered.filter((line) => chosen.has(line));
  // New lines that break a rule drop out; the player's own lines stay as they were
  for (;;) {
    const checked = checkWiring(base, { connections: [...wiring.connections, ...added], cuts: wiring.cuts }).connections.slice(wiring.connections.length);
    if (checked.every((result) => result.ok)) break;
    added = added.filter((line, index) => checked[index].ok);
  }
  const reached = (target) => !!chainFrom(added.filter((line) => line.type === target.type), ARCOLOGY_CORE.id, target.module);
  return { cell, added, missed: targets.filter((target) => !reached(target)) };
}

// Lines on the shortest chain between two modules, or null; repeated lines between the same ports come along
export function chainFrom(lines, start, goal) {
  const via = new Map([[start, null]]);
  const queue = [start];
  while (queue.length > 0 && !via.has(goal)) {
    const id = queue.shift();
    for (const line of lines) {
      const other = line.a.module === id ? line.b.module : line.b.module === id ? line.a.module : null;
      if (other === null || via.has(other)) continue;
      via.set(other, line);
      queue.push(other);
    }
  }
  if (!via.has(goal)) return null;
  const path = [];
  for (let id = goal; via.get(id); ) {
    const line = via.get(id);
    path.push(...lines.filter((other) => sameEnds(other, line)));
    id = line.a.module === id ? line.b.module : line.a.module;
  }
  return path;
}
const endText = (end) => `${end.module}.${end.index}`;
const sameEnds = (first, second) => [endText(first.a), endText(first.b)].sort().join() === [endText(second.a), endText(second.b)].sort().join();

// An Arcology plan from before the Core, with the Core added: the starter's basic tank and generator (the first of each) taken out,
// their lines redrawn from the Core, everything else kept. Returns {plan, removed, cell, redrawn, missed} or null
export function migratePlan(raw, seed) {
  const plan = cleanPlan(raw);
  if (!plan) return null;
  if (coreCellOf(plan)) return { plan, removed: [], cell: plan.core, redrawn: 0, missed: [] };
  const sources = ['water', 'power'].map((id) => plan.pieces.findIndex((piece) => piece.key === basicById(id).key)).filter((index) => index >= 0);
  const removed = new Set(sources.map((index) => PIECE_ID_BASE + index));
  const remap = new Map();
  const pieces = [];
  plan.pieces.forEach((piece, index) => {
    if (removed.has(PIECE_ID_BASE + index)) return;
    remap.set(PIECE_ID_BASE + index, PIECE_ID_BASE + pieces.length);
    pieces.push(piece);
  });
  const mapId = (id) => (id < PIECE_ID_BASE ? id : remap.has(id) ? remap.get(id) : null);
  // What the removed sources fed: the other end and type of each of their lines
  const targets = [];
  for (const line of plan.wires.connections) {
    const gone = [line.a, line.b].find((end) => removed.has(end.module));
    const other = [line.a, line.b].find((end) => !removed.has(end.module));
    if (gone && other && !targets.some((entry) => entry.module === mapId(other.module) && entry.type === line.type)) targets.push({ module: mapId(other.module), type: line.type });
  }
  const residents = Object.fromEntries(Object.entries(plan.residents).map(([key, home]) => [key, mapId(home)]).filter(([, home]) => home !== null));
  const kept = { ...plan, pieces, residents, wires: mapWiring(plan.wires, mapId) };
  const modules = planModules(kept);
  // Where the starter's sources stood on the plinth first, then nearest the centre; the first spot that redraws every line, else the one that misses fewest
  const groundCells = sources.map((index) => plan.pieces[index]).filter((piece) => piece.cell[2] === 0).map((piece) => [piece.cell[0], piece.cell[1]]);
  let best = null;
  for (const cell of coreSpots(modules, kept.wires, groundCells)) {
    const tried = coreLines(modules, kept.wires, cell, targets, seed);
    if (!best || tried.missed.length < best.missed.length) best = tried;
    if (best.missed.length === 0) break;
  }
  if (!best) return null;
  const wires = { connections: [...kept.wires.connections, ...best.added], cuts: kept.wires.cuts };
  return { plan: { ...kept, wires, core: best.cell }, removed: sources, cell: best.cell, redrawn: best.added.length, missed: best.missed };
}
