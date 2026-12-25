import { PIECE_ID_BASE, RENT_FULL_PERCENT, RESIDENT_RARITIES, ARCOLOGY_CORE, ARCOLOGY_PLAN_PORTS, ARCOLOGY_SLOT_DEMAND, ARCOLOGY_TRAY_ORDER, PLOT_TYPES, ARCOLOGY_BASIC, GARDEN_TICK_MS, ARCOLOGY_BASIC_COUNT, DELIVERY_FAMILIES, SERVICE_CATEGORIES } from '../config.js';
import { residentCapacity, FAMILIES } from '../core/catalog.js';
import { unitsText, floorRuleOn } from '../core/residents.js';
import { easternDate } from '../core/daily.js';
import { needsPorts } from '../core/portmigrate.js';
import { COPY } from './copy.js';
import { confirmAt } from './confirm.js';
import { showNote, showToast } from './toast.js';
import { bricksLeft, overdrawn, canPlace } from '../core/overdraft.js';
import { openArcologyHelp, bricksText, ownedPriceText } from './arcologyhelp.js';
import { makeThumb } from './collection.js';
import {
  arcologyPuzzle, ownedGroups, basicPieces, basicByKey, bricksOfKey, capacityOf, rentOf, planProblems, planServiceRent, planLayout, residentFacts, residentKey, cleanPlan, servedBy,
  planEffects, bricksBreakdown, effectsSpec, dreamRentOf, payerRent, coreCellOf, knownPart, skinTargetsOf, liftBasicSkins, skinRole, arcologyPlinth, sceneProblem, workingAmenities, paidPercent,
} from '../core/arcology.js';
import { liveWants } from '../core/nextto.js';
import { homeFits } from '../core/perkeffects.js';
import { streamFrom } from '../core/stream.js';
import { renderActivePerks } from './perkpanel.js';
import { trayLeft, layoutOf, submitStatus, layoutDiff } from '../core/puzzleplay.js';
import { countText } from './cards.js';
import { problemText } from './puzzle.js';
import { layoutModules } from '../core/puzzle.js';
import { assignmentsOf, happiness } from '../core/roster.js';
import { rarityOf } from '../core/rarity.js';
import { designOf } from '../core/owned.js';
import { variantKey } from '../core/grid.js';
import { stampLook, withLooks } from '../core/basiclooks.js';
import { meshKey } from '../core/amenityfit.js';
import { trayLook, HOME_LOOK_FAMILIES, MAKEOVER_ERA, LEGACY_STYLES, legacyIndexOf } from '../core/homelooks.js';
import { legacyCards, toggleMark, drawerOffer } from './skincards.js';
import { SLAB_SKINS, RELAY_SKINS, relayLookOf } from '../core/slabskins.js';
import { showBadgeEarned } from './badgepopup.js';
import { skinShows, skinProblem, wornMask, wornShape } from '../core/skinfit.js';
import { skinBlockedFace } from '../core/frontage.js';
import { stampPorts } from '../core/mounts.js';
import { stampPortEras } from '../core/portera.js';
import { emptyWiring, parseWiring, withoutCoveredLines } from '../core/wiring.js';
import { isPlot } from '../core/plots.js';
import { createFarm } from './farm.js';
import { likeOf, withLikeBoosts } from '../core/likes.js';
import { happinessScore } from '../core/happyscore.js';
import { happyLines } from './happylines.js';
import { unfiledKeys, homePiece, residentMood } from '../core/unfiled.js';
import { sharedLoad } from '../core/screens.js';
import { cardFacts, amenityInfo, pieceLines as functionLines } from './functiontext.js';
import { functionBricks, serviceCategory } from '../core/modfunctions.js';

const WORLD = 'arcology'; // world name beside the sandbox and puzzles
const DRAFT_SAVE_MS = 1500; // quiet time before the draft goes to the server
const DATE_STYLE = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }; // filed time
const FILE_SCORE_MS = 30000; // longest wait for a fresh score when filing (a full plinth takes 10 s or more)
const FILE_SEND_MS = 15000; // longest wait for the server to file
const BRICKS_COUNT_MS = 300; // the Bricks counter counts to a new value
const BRICKS_HOLD_MS = 4000; // longest a recalculation holds the old value
// A promise's value, or null once the time runs out
const withinTime = (promise, ms) => Promise.race([Promise.resolve(promise).catch(() => null), new Promise((resolve) => { setTimeout(() => resolve(null), ms); })]);

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));

// Build state for a plan: the Core locked, kept masks, pieces from 1000, drawn lines cut with their pieces
const buildState = (modules, wiring, stamp, covered, stream = null) => ({
  modules,
  wiring,
  undoStack: [],
  redoStack: [],
  cap: Infinity,
  stream: streamFrom(stream),
  rules: { locked: new Set([ARCOLOGY_CORE.id]), keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true, arcology: true, stamp, covered },
});

// The Arcology tab: its own world, Bricks, filing, notices and skins
// hooks: api, puzzleUi, builder, residents, collection (saved designs), moduleView, starter(seed), select(id), selected(), countsChanged(counts)
// hooks.scoreLayout(puzzle, layout): a score report; hooks.pressResident(id): as a press on the drawer card
// hooks.test: module test page options {unlimited, instant}: no locks, Bricks or copy limits
export function setupArcology(app, hooks) {
  const test = hooks.test || null;
  const query = (selector) => document.querySelector(selector);
  const fileButton = query('#arcologyFile');
  const revertButton = query('#arcologyRevert');
  const stateLine = query('#arcologyState');
  let overdraft = false; // Bricks below 0 at the last count
  const statusWrap = query('#arcologyStatusWrap');
  const statusButton = query('#arcologyStatus');
  const breakdown = query('#arcologyBreakdown');
  const skinPanel = query('#skinPanel');
  let data = null;
  let dataOwner = null;
  let loading = false;
  let installing = false;
  let skins = {};
  let legacyOpen = false; // Skin drawer: the Legacy card group shown open
  let groups = [];
  let puzzle = null;
  let saveTimer = 0;
  let lastSaved = '';
  let filing = false;
  let message = '';
  // New owned residents or pieces wait for the parked world to show
  let ownedStale = false;
  let coreCell = ARCOLOGY_CORE.cell;
  let pendingSkin = null;
  // Plot slots and pauses by plot id; modules carry only the id, so undo never loses a planting
  const farm = createFarm({ instant: () => !!test && test.instant });
  // A new piece locks its look; a new plot takes the next plot id
  const stampPiece = (instance) => ({ ...stampLook(instance), ...stampPorts(instance), ...(isPlot(instance) ? { pid: farm.newPlotId(modulesNow()) } : {}) });
  // Lines taken out because a neighbour covered their port
  const coveredNote = (count) => showNote(fill(count === 1 ? COPY.linesCoveredOne : COPY.linesCovered, { count }));

  const here = () => app.mode === WORLD && app.world === WORLD && !!puzzle;
  // The loaded data belongs to the account signed in now
  const ownerNow = () => !!data && !!hooks.api.user() && hooks.api.user().id === dataOwner;
  // Writes go out only while the scene is this player's loaded plan; otherwise nothing is sent
  function ownScene(action, { quiet = false } = {}) {
    const user = hooks.api.user();
    const problem = !data ? 'no plan loaded' : sceneProblem({ mode: app.mode, world: app.world, shown: app.puzzle, own: puzzle, modules: app.structure ? app.structure.modules : null, user: user ? user.id : null, owner: dataOwner, seed: data.arcology.seed });
    if (problem && !quiet) console.warn(`Arcology ${action} not sent: ${problem}`);
    return !problem;
  }
  const liveResidents = () => (data ? data.residents : []);
  const residentByKey = (key) => liveResidents().find((entry) => residentKey(entry.id) === key) || null;
  const designs = () => Object.fromEntries(hooks.collection.list().map((entry) => [entry.key, { ...designOf(entry.variant), mask: entry.variant.mask | 0, roof: !!entry.variant.roof, h: entry.variant.h }]));
  // A design the player removed from the Collection; pieces wearing it go back to their own look
  const designGone = (key) => !!key && !designs()[key] && (hooks.designGone ? hooks.designGone(key) : false);
  const modulesNow = () => (here() && app.structure ? app.structure.modules : []);
  const housed = (records = hooks.residents.list()) => records.filter((record) => record.home !== null);
  // Owned residents as the effects read them: rarity, perks, notice, wants
  const ownedSpec = () => Object.fromEntries(liveResidents().map((entry) => [residentKey(entry.id), { rarity: entry.rarity, perks: entry.perks || null, notice: !!entry.notice, status: entry.status, wants: entry.record.wants || [], hates: entry.record.hates || [] }]));
  const previousFacts = () => Object.fromEntries(((data && data.arcology.wantsMet) || []).map((key) => [key, { wants: true }]));
  // The account's floor rule today, as the Worker's filing check uses it
  const floorNow = () => floorRuleOn(!!(hooks.api.user() && hooks.api.user().oldFloor), easternDate());
  // Perk effects of the plan on show (or with records moved), keyed by plan ids, with the id maps
  function effectsFor(records = hooks.residents.list()) {
    const { layout, toLayout, fromLayout } = layoutOf(modulesNow(), assignmentsOf(records), [], null);
    const plan = { pieces: layout.pieces, residents: Object.fromEntries(Object.entries(layout.residents).filter(([, home]) => home !== null)), core: coreCell };
    return { plan, toLayout, fromLayout, effects: planEffects(plan, groups, ownedSpec(), previousFacts(), { unlimited: !!test && test.unlimited, floorRule: floorNow() }) };
  }
  // Only residents with water and power met at home pay rent, filed or not
  const served = (record) => servedBy(hooks.residents.evaluation(record.id));
  // A housed resident's dream met now, for the dream rent
  const dreamMet = (record) => {
    const evaluation = record.home === null ? null : hooks.residents.evaluation(record.id);
    return !!evaluation && !!evaluation.dream && !!evaluation.dream.met;
  };
  // A dream met now that the last filing did not count; it takes effect at the next filing
  const dreamPending = (record) => dreamMet(record) && !!data && !(data.arcology.dreamsMet || []).includes(record.id);
  // Rent terms: rarity, the last filing's score, perk rent from the effects, the dream bonus
  const payerOf = (record, effects = null) => ({ rarity: rarityOf(record), score: data ? (data.arcology.scores || {})[record.id] ?? null : null, perk: (residentByKey(record.id) || {}).perk || null, mods: effects && effects.residents[record.id] ? effects.residents[record.id].rent : null, dream: dreamMet(record) });
  // Service rent of the plan on show, by plan id; supplied reads the live flows through the id maps
  function servicesFor(records = hooks.residents.list()) {
    const { plan, fromLayout, toLayout } = effectsFor(records);
    const flows = hooks.flows ? hooks.flows() : null;
    const supplied = (id, need) => {
      const table = flows && flows.services && flows.services[need] ? flows.services[need].consumers : null;
      const report = table ? table[fromLayout.get(id) ?? id] : null;
      return !!report && report.status === 'full';
    };
    const services = planServiceRent(plan, groups, Object.keys(plan.residents), supplied);
    // Amenities with every supply need met, as the server takes them on File plans
    const working = workingAmenities(services, supplied);
    return { services, working, fromLayout, toLayout };
  }
  const capacity = (records = hooks.residents.list()) => {
    const { effects } = effectsFor(records);
    const base = capacityOf(housed(records).filter(served).map((record) => payerOf(record, effects)));
    const rent = servicesFor(records).services.rent + (effectsFor(records).effects.moduleRent || 0);
    const withRent = rent > 0 ? { ...base, services: rent, total: base.total + rent } : base;
    const perks = effectsFor(records).effects.capacity || 0;
    return perks > 0 ? { ...withRent, perks, total: withRent.total + perks } : withRent;
  };
  // The card shows the whole rent, dream bonus in; the breakdown lists the bonus on its own line
  // marked: the breakdown adds the percent after the figure when it is not full rent
  const rentText = (record, effects, { withDream = false, marked = true } = {}) => {
    if (!served(record)) return COPY.arcologyNoRentYet;
    const payer = payerOf(record, effects);
    const text = `+${bricksText(withDream ? payerRent(payer) : rentOf(payer.rarity, { ...payer, dream: false }))}`;
    const percent = Math.round(paidPercent(payer.score));
    return marked && percent !== RENT_FULL_PERCENT ? fill(COPY.arcologyRentPercent, { rent: text, percent }) : text;
  };
  // Happiness now with its lines, and the rent percent the last filing set
  const happinessOf = (record) => {
    const graded = record.home === null ? null : happinessScore(hooks.residents.evaluation(record.id));
    if (!graded) return null;
    const paid = paidPercent(payerOf(record).score);
    const pieceName = (id) => {
      const instance = modulesNow().find((item) => item.id === id);
      return instance ? FAMILIES[instance.family].label : String(id);
    };
    const nameOf = (key) => (residentByKey(key) || { record: { name: key } }).record.name;
    return { graded, paid, lines: happyLines(graded, paid, { nameOf, pieceName }) };
  };
  // Tray card and drawer extras: rent while housed here, perk ids; effects once per resident list
  let cardEffects = { list: null, effects: null, services: null };
  // Every service category for a resident: the serving amenity's name and build id, or empty
  const servedByOf = (record) => {
    const { services, fromLayout } = cardEffects.services;
    const own = services.residents[record.id] || {};
    return Object.keys(SERVICE_CATEGORIES).map((category) => {
      const label = COPY.serviceCategoryNames[category];
      if (own[category] === undefined) return { category, label, id: null, name: '' };
      const id = fromLayout.get(own[category]) ?? own[category];
      const instance = modulesNow().find((item) => item.id === id);
      return { category, label, id, name: instance ? FAMILIES[instance.family].label : label };
    });
  };
  function cardInfo(record) {
    if (!here()) return null;
    const list = hooks.residents.list();
    if (cardEffects.list !== list) cardEffects = { list, effects: effectsFor(list).effects, services: servicesFor(list) };
    const entry = residentByKey(record.id);
    // Each rolled perk with whether it is at work now, and why not; a housing preference joins when it counts
    const live = cardEffects.effects.perks.filter((perk) => perk.key === record.id);
    const filed = !!data && !!data.arcology.filed && Object.hasOwn(data.arcology.filed.residents || {}, record.id);
    const noteOf = (perk) => (!perk.active ? '' : !filed ? COPY.perkNextFiling : perk.notice ? COPY.perkUntilMidnight : '');
    const rolled = ((entry && entry.perks && entry.perks.perks) || []).map((perk) => {
      const shown = live.find((item) => item.id === perk.id);
      return shown ? { id: perk.id, values: shown.values, active: shown.active, reason: shown.reason, note: noteOf(shown) } : { id: perk.id, values: perk.values, active: false, reason: 'not-deployed' };
    });
    const extra = live.filter((perk) => !rolled.some((item) => item.id === perk.id)).map((perk) => ({ id: perk.id, values: perk.values, active: perk.active, reason: perk.reason, note: noteOf(perk) }));
    return { servedBy: record.home !== null ? servedByOf(record) : [], rent: record.home !== null ? rentText(record, cardEffects.effects, { withDream: true, marked: false }) : null, happiness: happinessOf(record), cut: record.home !== null && served(record) && paidPercent(payerOf(record).score) < RENT_FULL_PERCENT, perks: [...rolled, ...extra], supply: supplyOf(record), dreamPending: dreamPending(record) };
  }
  // Perks of a resident housed in the stored plan, judged as the Arcology judges them; null when not housed or not loaded
  let storedPerks = { text: null, effects: null };
  function perksAt(key) {
    if (!data || here()) return null;
    const plan = cleanPlan(data.arcology.draft || data.arcology.filed);
    const entry = residentByKey(key);
    if (!plan || !entry || plan.residents[key] === undefined || plan.residents[key] === null) return null;
    const text = JSON.stringify(plan) + floorNow();
    if (storedPerks.text !== text) storedPerks = { text, effects: planEffects(plan, ownedGroups(data.pieces, plan.skins || {}, designs()), ownedSpec(), previousFacts(), { floorRule: floorNow() }) };
    const live = storedPerks.effects.perks.filter((perk) => perk.key === key);
    const perks = ((entry.perks && entry.perks.perks) || []).map((perk) => {
      const shown = live.find((item) => item.id === perk.id);
      return shown ? { id: perk.id, values: shown.values, active: shown.active, reason: shown.reason } : { id: perk.id, values: perk.values, active: false, reason: 'not-deployed' };
    });
    return { perks: [...perks, ...live.filter((perk) => !perks.some((item) => item.id === perk.id)).map((perk) => ({ id: perk.id, values: perk.values, active: perk.active, reason: perk.reason }))] };
  }
  // A resident's own water and power: the home's supply shared over its slots, live from the flows
  function supplyOf(record) {
    const flows = hooks.flows ? hooks.flows() : null;
    const home = record.home === null ? null : modulesNow().find((instance) => instance.id === record.home) || null;
    const slots = home ? Math.max(1, residentCapacity(home)) : 1;
    const amounts = (need) => {
      const report = home && flows && flows.services && flows.services[need] && flows.services[need].consumers ? flows.services[need].consumers[home.id] : null;
      const demand = report ? report.demand / slots : ARCOLOGY_SLOT_DEMAND[need];
      const got = report ? Math.min(report.received, report.demand) / slots : 0;
      return { got: unitsText(got, got < demand), need: unitsText(demand) };
    };
    return { water: amounts('water'), power: amounts('power') };
  }
  // Bricks of a piece key; an owned piece's function may make it Free or Premium
  const costOf = (variant) => {
    const group = groups.find((item) => item.key === variantKey(variant));
    return group ? functionBricks(group.fn, group.bricks) : bricksOfKey(variantKey(variant), groups);
  };
  // Bricks with perk discounts, from the plan on show
  const bricksNow = (records = hooks.residents.list()) => {
    const { plan, effects } = effectsFor(records);
    return bricksBreakdown(plan.pieces, groups, effects);
  };
  const usedOf = () => bricksNow().used;

  // Residents as records with plan keys; homes from the plan
  function recordsFor(plan) {
    return liveResidents().map((entry) => {
      const key = residentKey(entry.id);
      return { ...entry.record, rarity: entry.rarity, id: key, start: null, home: plan.residents[key] ?? null };
    });
  }

  function makePuzzle(records) {
    groups = ownedGroups(data.pieces, skins, designs());
    // The test page offers every owned piece without limit
    if (test) groups = groups.map((group) => ({ ...group, copies: ARCOLOGY_BASIC_COUNT }));
    const effects = { ...effectsSpec(groups, ownedSpec(), data.arcology.wantsMet || []), ...(test && test.unlimited ? { unlimited: true } : {}) };
    puzzle = arcologyPuzzle({ seed: data.arcology.seed, groups, residents: records.map((record) => ({ ...record, home: undefined })), effects, core: coreCell, floorRule: floorNow() });
    return puzzle;
  }

  // Discoveries the server counts; pieces with an unlock wait for them
  const foundCount = () => farm.found().length;
  const lockedUntil = (id) => {
    if (test) return 0;
    const entry = ARCOLOGY_BASIC.find((item) => item.id === id);
    if (entry && entry.later) return Infinity;
    const unlock = entry ? (entry.plot ? PLOT_TYPES[entry.plot].unlock || 0 : entry.unlock || 0) : 0;
    return unlock > foundCount() ? unlock : 0;
  };
  const lockText = (unlock) => (unlock === Infinity ? COPY.pieceLater : fill(COPY.plotLocked, { count: unlock }));

  // Basic tab order from config; owned pieces keep theirs, ahead of it
  const trayRank = (key) => {
    const basic = basicByKey(key);
    return basic ? 1 + ARCOLOGY_TRAY_ORDER.indexOf(basic.id) : 0;
  };

  // Tray: owned pieces with their copies and Bricks, basic pieces with their Bricks; a piece that will not fit says so
  function trayEntries(modules) {
    if (!puzzle) return [];
    const spare = bricksLeft(usedOf(), capacity().total);
    // Rent each owned design earns from its placed amenity copies
    const { services, toLayout } = servicesFor();
    const outputOf = (key) => modules.filter((instance) => variantKey(instance) === key).reduce((sum, instance) => {
      const entry = services.amenities[toLayout.get(instance.id) ?? instance.id];
      return sum + (entry && entry.rent ? entry.rent : 0);
    }, 0);
    return trayLeft(puzzle, modules).map((entry) => {
      const basic = basicByKey(entry.key);
      const thumb = hooks.puzzleUi.thumbOf(trayLook(entry.variant));
      const cost = costOf(entry.variant);
      const unlock = basic ? lockedUntil(basic.id) : 0;
      const refused = test ? '' : unlock > 0 ? lockText(unlock) : !canPlace(cost, spare) ? fill(COPY.arcologyNoBricks, { cost: bricksText(cost), spare: bricksText(Math.max(0, spare)) }) : '';
      if (!basic) {
        const group = groups.find((item) => item.key === entry.key);
        if (test && !group) return { ...entry, tab: DELIVERY_FAMILIES.includes(entry.variant.family) ? 'owned' : 'sandbox', countLabel: countText(Infinity), refused, rarity: 'common', thumb };
        const output = group && serviceCategory(group.plain.family) ? outputOf(entry.key) : 0;
        return { ...entry, tab: 'owned', module: true, countLabel: test ? countText(Infinity) : '', cost, output, refused, rarity: group ? group.rarity : 'common', thumb, facts: group ? cardFacts(group.fn, group.plain.family, group.rarity, group.special, group.plain.fp, { extra: group.extra || [], mod: group.mod || null }) : null };
      }
      return { ...entry, tab: basic.tab, module: true, rarity: null, cost, refused, locked: unlock > 0 ? lockText(unlock) : '', thumb };
    }).sort((first, second) => trayRank(first.key) - trayRank(second.key));
  }

  // Plan pieces' locked looks onto their modules; older basic pieces lock the look of the cell they stand on
  const withPlanLooks = (modules, pieces) => modules.map((instance) => {
    const piece = instance.id >= PIECE_ID_BASE ? pieces[instance.id - PIECE_ID_BASE] : null;
    if (!piece) return instance;
    const looked = Number.isInteger(piece.look) ? { ...instance, look: piece.look } : { ...instance, ...stampLook(instance, 0) };
    if (piece.pid !== undefined) looked.pid = piece.pid;
    if (piece.pe !== undefined) looked.pe = piece.pe;
    if (Array.isArray(piece.mj)) looked.mj = [...piece.mj];
    // Legacy looks only with the Home Makeover badge (Run M7)
    if (HOME_LOOK_FAMILIES.includes(instance.family)) {
      if (!legacyHeld()) looked.lg = 0;
      else if (Number.isInteger(piece.lg)) looked.lg = piece.lg;
    }
    // The basic slab's built-in skin (Run M8)
    if ((slabBasic(instance) || relayBasic(instance)) && Number.isInteger(piece.lg)) looked.lg = piece.lg;
    return piece.skin && !designGone(piece.skin) ? dressed(looked, piece.skin) : looked;
  });
  const legacyHeld = () => !!(data && data.legacy);


  // Default on a basic Studio or Home is its made-over look; a design leaves the look pick as it was
  const withDefaultLook = (instance, designKey) => (!designKey && (HOME_LOOK_FAMILIES.includes(instance.family) || slabBasic(instance)) && skinRole(instance, groups) === 'basic' ? { ...instance, lg: 0 } : instance);

  // The Arcology's basic slab, the piece with built-in skins
  const slabBasic = (instance) => skinRole(instance, groups) === 'basic' && (basicByKey(variantKey(instance)) || {}).id === 'slab';
  // The Arcology's basic relay, the piece with a plain and a tower skin (Run M13)
  const relayBasic = (instance) => skinRole(instance, groups) === 'basic' && (basicByKey(variantKey(instance)) || {}).id === 'relay';

  // A piece wearing a saved design: its id, and its seed for the look while the design is still saved
  const dressed = (instance, designKey) => {
    const { skin, ws, wm, wd, ...plain } = instance;
    if (!designKey) return plain;
    const design = designs()[designKey];
    const faces = wornMask(plain, design);
    const shape = design && Number.isInteger(design.seed) ? wornShape(plain, design) : null;
    return { ...plain, skin: designKey, ...(design && Number.isInteger(design.seed) ? { ws: design.seed >>> 0 } : {}), ...(faces === null ? {} : { wm: faces }), ...(shape ? { wd: shape } : {}) };
  };

  // Puts a plan on the plinth as the Arcology world
  function install(raw) {
    const cleaned = cleanPlan(raw);
    const plan = cleaned ? liftBasicSkins(cleaned) : { pieces: [], residents: {}, wires: emptyWiring(), skins: {} };
    skins = { ...plan.skins };
    // A design picked in the Collection goes on one piece of its kind as the world opens
    const picked = pendingSkin;
    pendingSkin = null;
    const pickedAt = picked ? plan.pieces.findIndex((piece) => piece.key === picked.base) : -1;
    if (pickedAt >= 0) plan.pieces = plan.pieces.map((piece, index) => (index === pickedAt ? { ...piece, skin: picked.key } : piece));
    coreCell = coreCellOf(plan) || ARCOLOGY_CORE.cell;
    const records = recordsFor(plan);
    makePuzzle(records);
    const known = new Set(puzzle.tray.map((entry) => entry.key));
    // Pieces from before port eras get the era that keeps most of their lines, saved at once
    const eras = stampPortEras(knownPart(plan, known), groups);
    const kept = eras.plan;
    const modules = withPlanLooks(layoutModules(test && test.stream ? { ...puzzle, stream: test.stream } : puzzle, planLayout(kept)), kept.pieces);
    const newPlots = farm.load(modules, kept.pieces, kept.cd);
    const homes = recordsFor(kept);
    // A line on a port a neighbour covers comes out as the plan opens
    const checked = withoutCoveredLines(parseWiring(kept.wires) || emptyWiring(), modules);
    installing = true;
    try {
      hooks.puzzleUi.openWorld(WORLD, { puzzle, tray: trayEntries, build: buildState(modules, checked.wiring, stampPiece, coveredNote, test && test.stream), records: homes, plinth: arcologyPlinth(), stream: (test && test.stream) || null });
    } finally {
      installing = false;
    }
    hooks.moduleView.prepare(puzzle.tray.flatMap((entry) => [entry.variant, trayLook(entry.variant)])).then(() => here() && hooks.puzzleUi.refreshTray(), () => {});
    const stamped = eras.stamped.length > 0;
    lastSaved = pickedAt >= 0 || newPlots || checked.removed > 0 || stamped ? '' : JSON.stringify(kept);
    if ((newPlots || checked.removed > 0 || stamped) && pickedAt < 0) queueSave();
    if (checked.removed > 0) coveredNote(checked.removed);
    render();
    if (pickedAt >= 0) {
      hooks.select(PIECE_ID_BASE + kept.pieces.findIndex((piece) => piece.key === picked.base));
      queueSave();
    }
  }

  // The plans on show now, as the server stores them
  function currentPlan() {
    const { layout, toLayout } = layoutOf(modulesNow(), assignmentsOf(hooks.residents.list()), [], hooks.builder.wiring());
    const residents = Object.fromEntries(Object.entries(layout.residents).filter(([, home]) => home !== null));
    // Locked looks ride along with their pieces
    const pieces = layout.pieces.map((piece) => ({ ...piece }));
    for (const instance of modulesNow()) {
      if (!toLayout.has(instance.id)) continue;
      const piece = pieces[toLayout.get(instance.id) - PIECE_ID_BASE];
      if (Number.isInteger(instance.look)) piece.look = instance.look;
      if (Number.isInteger(instance.lg)) piece.lg = instance.lg;
      if (instance.skin) piece.skin = instance.skin;
      // Plots carry their id, slots and pause
      Object.assign(piece, farm.pieceFields(instance));
    }
    return { pieces, residents, wires: layout.wires || emptyWiring(), skins: { ...skins }, core: [...coreCell], ports: ARCOLOGY_PLAN_PORTS, ...farm.planFields() };
  }

  // The draft follows every change, a moment after the last one; taken now, so leaving the tab still saves it
  function queueSave() {
    // A scene mid-install queues nothing quietly; install queues the plan itself
    if (!here() || !data || !ownScene('draft save', { quiet: installing })) return;
    const plan = currentPlan();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      const text = JSON.stringify(plan);
      if (text === lastSaved || !ownScene('draft save')) return;
      const result = await hooks.api.saveArcologyDraft(plan);
      if (result.ok) {
        lastSaved = text;
        farm.applyTimes(plan, result.data.times, result.data.now);
        badgeFrom(result.data);
      }
    }, DRAFT_SAVE_MS);
  }

  // Home Makeover earned by this plan: the pop-up, and legacy looks from now on
  function badgeFrom(answer) {
    if (!answer || !data) return;
    if (answer.legacy === true) data.legacy = true;
    if (answer.badge) {
      showBadgeEarned(answer.badge);
      renderSkins();
    }
  }

  // Server copy; the first visit lays out the starter and shows how it works
  // The server copy, kept only while the same account is signed in
  async function readData() {
    const asked = hooks.api.user() ? hooks.api.user().id : null;
    const result = await hooks.api.arcology();
    const user = hooks.api.user();
    if (!result.ok || !user || user.id !== asked) return false;
    data = result.data;
    // A next-to want whose resident has left reads as the generic neighbour want
    const live = new Set((data.residents || []).map((entry) => residentKey(entry.id)));
    for (const entry of data.residents || []) if (entry.record) entry.record = { ...entry.record, wants: liveWants(entry.record.wants, live) };
    dataOwner = asked;
    farm.setCrops(data.crops, data.now);
    return true;
  }
  // The first visit lays out the starter and shows how it works
  async function showData() {
    let plan = data.arcology.draft || data.arcology.filed;
    if (!plan) {
      stateLine.textContent = COPY.arcologyStarting;
      plan = await hooks.starter(data.arcology.seed);
      if (plan && ownerNow()) hooks.api.saveArcologyDraft(plan);
    } else if (!coreCellOf(plan) || needsPorts(plan)) {
      // An older Arcology gets the Core and the new ports now, kept as the draft
      stateLine.textContent = coreCellOf(plan) ? COPY.arcologyUpdatingPorts : COPY.arcologyAddingCore;
      plan = await withCore(plan);
      if (coreCellOf(plan) && !needsPorts(plan) && ownerNow()) {
        hooks.api.saveArcologyDraft(plan);
        data.arcology.draft = plan;
      }
    }
    if (app.mode !== WORLD || !ownerNow()) return true;
    if (!here()) install(plan);
    if (!data.arcology.helpSeen) {
      data.arcology.helpSeen = true;
      openArcologyHelp({ onClose: () => hooks.api.arcologySeen() });
    }
    return true;
  }
  const loads = sharedLoad(readData, showData);
  // A shown load always ends with the plan on the plinth, even behind a quiet one
  async function load({ show = true } = {}) {
    if (!show) return loads.quiet();
    loading = true;
    stateLine.textContent = COPY.arcologyLoading;
    try {
      if (!(await loads.shown())) stateLine.textContent = COPY.arcologyLoadFailed;
    } finally {
      loading = false;
      render();
    }
  }

  // Housed and on notice, shown beside the module count
  const counts = () => ({ housed: housed().length, pending: liveResidents().filter((entry) => entry.notice).length });

  // Bricks counter: the value on screen and the one it counts toward
  let shownBricks = null;
  let goalBricks = null;
  let countFrame = 0;
  let holdTimer = 0;
  function drawBricks(used, total) {
    shownBricks = { used, total };
    query('#arcologyBricks').textContent = `${used} / ${total}`;
    query('#arcologyBarFill').style.width = `${Math.min(100, (used / Math.max(1, total)) * 100).toFixed(1)}%`;
    statusWrap.classList.toggle('is-over', used > total);
  }
  function countBricks(used, total) {
    if (goalBricks && goalBricks.used === used && goalBricks.total === total) return;
    cancelAnimationFrame(countFrame);
    goalBricks = { used, total };
    const from = shownBricks;
    const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!from || still) {
      drawBricks(used, total);
      return;
    }
    const started = performance.now();
    const step = (now) => {
      const share = Math.min(1, (now - started) / BRICKS_COUNT_MS);
      drawBricks(Math.round(from.used + (used - from.used) * share), Math.round(from.total + (total - from.total) * share));
      if (share < 1) countFrame = requestAnimationFrame(step);
    };
    countFrame = requestAnimationFrame(step);
  }

  // Top centre: Bricks used of capacity, held while scores are worked out again; counts in the inspector line
  function renderStatus(force = false) {
    const records = hooks.residents.list();
    clearTimeout(holdTimer);
    if (!force && shownBricks && hooks.residents.settled && !hooks.residents.settled()) holdTimer = setTimeout(() => renderStatus(true), BRICKS_HOLD_MS);
    else {
      const used = usedOf();
      const total = capacity(records).total;
      overdraft = !test && overdrawn(used, total);
      countBricks(used, total);
    }
    gateFiling();
    hooks.countsChanged && hooks.countsChanged(counts());
    if (!breakdown.hidden) renderBreakdown();
    renderPerks();
  }

  // Active perks: every perk at work, grouped by kind, with its source; off ones greyed with the reason
  function renderPerks() {
    const panel = query('#arcologyPerks');
    if (!panel) return;
    if (!here() || !data) {
      panel.replaceChildren();
      return;
    }
    const { effects, fromLayout } = effectsFor();
    const filed = new Set(Object.keys((data.arcology.filed && data.arcology.filed.residents) || {}));
    const nameOfKey = (key) => (residentByKey(key) || { record: { name: key } }).record.name;
    const moduleOf = (id) => modulesNow().find((instance) => instance.id === (fromLayout.get(id) ?? id)) || null;
    const pickResident = (key) => hooks.pressResident && hooks.pressResident(key);
    const rarityOfKey = (key) => (residentByKey(key) || {}).rarity || 'common';
    renderActivePerks(panel, effects, { nameOfKey, rarityOfKey, moduleOf, filed, pickResident, onHelp: () => openArcologyHelp() });
  }

  // Breakdown: base allowance, rent per housed resident, used, and the basic piece prices
  function renderBreakdown() {
    const records = housed();
    const cap = capacity();
    const { effects } = effectsFor();
    const bricks = bricksNow();
    const rows = node('dl');
    const row = (label, value, total = false) => {
      const term = node('dt', total ? 'is-total' : '', label);
      const detail = node('dd', total ? 'is-total' : '', value);
      rows.append(term, detail);
    };
    row(COPY.arcologyBase, bricksText(cap.base));
    for (const record of records) {
      row(fill(COPY.arcologyRentLine, { name: record.name }), rentText(record, effects));
      rows.lastChild.title = COPY.arcologyRentNote;
      if (served(record) && dreamMet(record)) row(fill(COPY.arcologyDreamRentLine, { name: record.name }), `+${bricksText(dreamRentOf(rarityOf(record)))}`);
    }
    row(COPY.bricksServices, `+${bricksText(cap.services || 0)}`);
    if (cap.perks > 0) row(COPY.bricksPerks, `+${bricksText(cap.perks)}`);
    row(COPY.arcologyCapacity, bricksText(cap.total), true);
    // Perk discounts per piece, extra Bricks, then the Foreman's share off the basic total
    if (bricks.saved > 0) row(COPY.arcologyDiscounts, `-${bricksText(bricks.saved)}`);
    if (bricks.added > 0) row(COPY.arcologyExtraBricks, `+${bricksText(bricks.added)}`);
    if (bricks.foreman > 0) row(COPY.arcologyForeman, `-${bricksText(bricks.foreman)}`);
    row(COPY.arcologyUsed, bricksText(bricks.used));
    const costs = node('dl');
    for (const entry of basicPieces()) costs.append(node('dt', '', COPY.arcologyBasicNames[entry.id] || entry.id), node('dd', '', bricksText(entry.bricks)));
    const rent = node('dl');
    for (const rarity of RESIDENT_RARITIES) rent.append(node('dt', '', COPY.rarityNames[rarity] || rarity), node('dd', '', `+${bricksText(rentOf(rarity))}`));
    const owned = node('dl');
    for (const rarity of RESIDENT_RARITIES) owned.append(node('dt', '', COPY.rarityNames[rarity] || rarity), node('dd', '', ownedPriceText(rarity)));
    breakdown.replaceChildren(node('h3', '', COPY.arcologyBreakdownTitle), rows, node('h3', '', COPY.arcologyRentTitle), rent, node('h3', '', COPY.arcologyCostsTitle), costs, node('h3', '', COPY.arcologyOwnedTitle), owned);
  }

  function renderNotices() {
    const list = query('#arcologyNotices');
    const noticed = liveResidents().filter((entry) => entry.notice);
    // No notices: no heading and no box, so Active perks comes first
    query('#arcologyNoticeBox').hidden = noticed.length === 0;
    if (noticed.length === 0) {
      list.replaceChildren();
      return;
    }
    list.replaceChildren(...noticed.map((entry) => {
      const item = node('li');
      item.append(node('span', '', entry.record.name), node('span', 'arcology-notice-when', COPY.arcologyLeaves));
      return item;
    }));
  }

  // File plans waits while Bricks are below 0, and says so
  function gateFiling() {
    const ready = here() && !!data;
    fileButton.disabled = !ready || filing || overdraft;
    if (ready && !loading) stateLine.textContent = overdraft ? COPY.arcologyOverdrawn : message || (data.arcology.filedAt ? fill(COPY.arcologyFiledAt, { date: new Date(data.arcology.filedAt).toLocaleString('en-US', DATE_STYLE) }) : COPY.arcologyDraft);
  }

  function render() {
    const ready = here() && !!data;
    revertButton.disabled = !ready || !data.arcology.filed;
    gateFiling();
    renderNotices();
    renderStatus();
    renderUnfiled();
    renderBlocked();
  }

  // Blocked drawn lines: a count under File plans, the first one lit on the plinth
  let blockedLines = [];
  let blockedLit = 0;
  let blockedReport = null;
  function renderBlocked() {
    const button = query('#arcologyBlocked');
    if (!button) return;
    const report = hooks.residents.report();
    const fresh = here() && !!data && !!report && report.puzzle === app.puzzle && layoutDiff(report.layout, currentPlan()) === null;
    if (here() && !fresh) return;
    const lines = (fresh && report.blocked) || [];
    // A new report re-lights the line, since a structure change clears it
    const changed = (fresh ? report : null) !== blockedReport;
    const same = JSON.stringify(lines.map((line) => line.index)) === JSON.stringify(blockedLines.map((line) => line.index));
    blockedReport = fresh ? report : null;
    blockedLines = lines;
    button.hidden = lines.length === 0;
    button.textContent = ['water', 'power', 'line'].map((type) => [type, lines.filter((line) => line.type === type).length]).filter(([, count]) => count > 0).map(([type, count]) => fill(COPY.arcologyBlocked[type][count === 1 ? 0 : 1], { count })).join(', ');
    if (!same) blockedLit = 0;
    if (changed && hooks.flagLine) hooks.flagLine(lines.length > 0 ? lines[blockedLit].points : null);
  }

  // The last filed plan scored by today's rules, so a rule change never leaves an old result
  let filedScore = { text: null, puzzle: null, plan: null, evaluations: null };
  let filedEras = { raw: null, plan: null };
  function filedBaseline() {
    // The filed plan's unstamped pieces take eras the same way, worked out once per filing
    const raw = data && data.arcology.filed ? data.arcology.filed : null;
    if (filedEras.raw !== raw) {
      const cleaned = raw ? cleanPlan(raw) : null;
      filedEras = { raw, plan: cleaned ? stampPortEras(cleaned, groups).plan : null };
    }
    const filed = filedEras.plan;
    if (!filed) return { plan: null, evaluations: [] };
    const kept = knownPart(filed, new Set(puzzle.tray.map((entry) => entry.key)));
    const text = JSON.stringify(kept);
    if (filedScore.text === text && filedScore.puzzle === puzzle) return filedScore.evaluations ? filedScore : null;
    const asked = { text, puzzle, plan: kept, evaluations: null };
    filedScore = asked;
    const done = (evaluations) => {
      if (filedScore !== asked) return;
      asked.evaluations = evaluations;
      renderUnfiled();
    };
    hooks.scoreLayout(puzzle, planLayout(kept)).then((report) => done((report && report.evaluations) || []), (error) => {
      console.error('Scoring the filed plans failed', error);
      done([]);
    });
    return null;
  }

  // Unfiled residents beside File plans: new, moved or any result changed since the last filing
  let unfiled = [];
  let unfiledMoods = new Map();
  function renderUnfiled() {
    const box = query('#arcologyUnfiled');
    if (!box) return;
    if (!here() || !data || test || !hooks.scoreLayout) {
      box.hidden = true;
      return;
    }
    const plan = currentPlan();
    const report = hooks.residents.report();
    const fresh = !!report && report.puzzle === app.puzzle && layoutDiff(report.layout, plan) === null;
    const baseline = filedBaseline();
    // Kept as it was until both scores belong to the plans on show
    if (fresh) unfiledMoods = new Map((report.evaluations || []).map((entry) => [entry.id, residentMood(entry)]));
    if (fresh && baseline) unfiled = unfiledKeys(liveResidents().map((entry) => residentKey(entry.id)), { plan, evaluations: report.evaluations }, baseline.plan ? baseline : null);
    // Listed and counted: only residents housed in the Arcology now
    unfiled = unfiled.filter((key) => homePiece(plan, key) !== null);
    box.hidden = unfiled.length === 0;
    query('#arcologyUnfiledCount').textContent = fill(unfiled.length === 1 ? COPY.arcologyUnfiledOne : COPY.arcologyUnfiled, { count: unfiled.length });
    const items = unfiled.map((key) => {
      const mood = unfiledMoods.get(key) || null;
      const item = node('li', mood ? `mood-${mood}` : '');
      const button = node('button', 'plain arcology-unfiled-name', (residentByKey(key) || { record: { name: key } }).record.name);
      button.type = 'button';
      // State icon and its words, matching the row's colour
      if (mood) {
        const icon = node('span', 'arcology-unfiled-mood', COPY.unfiledMoodIcons[mood]);
        icon.setAttribute('aria-hidden', 'true');
        button.prepend(icon);
        button.title = COPY.unfiledMoods[mood];
        button.setAttribute('aria-label', `${button.textContent.slice(icon.textContent.length)}: ${COPY.unfiledMoods[mood]}`);
      }
      button.addEventListener('click', () => hooks.pressResident && hooks.pressResident(key));
      item.append(button);
      return item;
    });
    query('#arcologyUnfiledList').replaceChildren(...items);
  }

  // Clear: every resident back in the tray, even when Bricks then fall below 0
  function clearResidents() {
    if (!here()) return '';
    const records = hooks.residents.list();
    if (housed(records).length === 0) return '';
    const moved = records.map((entry) => ({ ...entry, home: null }));
    hooks.residents.setRecords(moved);
    return COPY.residentsCleared;
  }
  // Tray filter traits: a rolled perk, a liked crop
  function traitsOf(record) {
    const entry = residentByKey(record.id);
    return { perk: !!entry && !!entry.perks && (entry.perks.perks || []).length > 0, like: !!entry && !!likeOf(entry.likes) };
  }

  // File plans: the browser's happiness goes with them; the server checks the rest and gives notices
  async function file() {
    if (filing || overdraft || !ownScene('filing')) return;
    const plan = currentPlan();
    const isFresh = (given) => !!given && given.puzzle === app.puzzle && layoutDiff(given.layout, plan) === null;
    let report = hooks.residents.report();
    // No current score: score now, within a time limit; a failure names its step and keeps the plan unfiled
    if (!isFresh(report)) {
      filing = true;
      say(COPY.arcologyScoring);
      const late = Symbol('late');
      const scored = await Promise.race([hooks.residents.scoreNow().catch((error) => ({ error })), new Promise((resolve) => { setTimeout(() => resolve(late), FILE_SCORE_MS); })]);
      filing = false;
      report = scored === late || (scored && scored.error) ? null : scored;
      if (!isFresh(report)) {
        const error = scored === late ? null : (scored && scored.error) || hooks.residents.lastError();
        if (scored === late) console.error(`Filing stopped: the resident check took over ${FILE_SCORE_MS} ms`);
        else if (error) console.error('Filing stopped: the resident check failed', error);
        else console.error('Filing stopped: the resident check does not match the plan', report ? layoutDiff(report.layout, plan) : 'no report', report && report.puzzle !== app.puzzle ? '(other puzzle)' : '');
        say(scored === late ? fill(COPY.arcologyScoreSlow, { seconds: FILE_SCORE_MS / 1000 }) : error ? COPY.arcologyScoreError : COPY.arcologyScoreChanged);
        return;
      }
    }
    if (!report.valid) {
      const state = submitStatus(report);
      say(problemText(state));
      if (hooks.flagLine && state.problem === 'bad-wire' && state.detail) hooks.flagLine(state.detail.points);
      return;
    }
    const spec = ownedSpec();
    const people = Object.fromEntries(liveResidents().map((entry) => {
      const key = residentKey(entry.id);
      return [key, { ...payerOf({ ...entry.record, rarity: entry.rarity, id: key }), ...spec[key] }];
    }));
    const dreamed = new Set(report.evaluations.filter((evaluation) => evaluation.dream && evaluation.dream.met).map((evaluation) => evaluation.id));
    const { working } = servicesFor();
    const local = planProblems(plan, { groups, residents: people, previous: previousFacts(), served: new Set(report.evaluations.filter(servedBy).map((evaluation) => evaluation.id)), dreamed, working: new Set(working), floorRule: floorNow() });
    if (local.problems.length > 0) {
      say(COPY.arcologyErrors[local.problems[0]] || local.problems[0]);
      return;
    }
    const facts = Object.fromEntries(report.evaluations.filter((evaluation) => plan.residents[evaluation.id] !== undefined).map((evaluation) => [evaluation.id, { ...residentFacts(evaluation, happiness(evaluation).segments), needs: servedBy(evaluation) }]));
    filing = true;
    render();
    // Designs saved a moment ago reach the account before the plan that wears them
    if (plan.pieces.some((piece) => piece.skin) && hooks.syncNow) await withinTime(hooks.syncNow().catch(() => null), FILE_SEND_MS);
    const result = (await withinTime(hooks.api.fileArcology(plan, facts, working).catch((error) => { console.error('Filing failed to reach the server', error); return null; }), FILE_SEND_MS)) || { ok: false, error: 'server' };
    filing = false;
    if (!result.ok) {
      console.error('Filing refused', result.error);
      say(COPY.arcologyErrors[result.error] || COPY.arcologyErrors.server);
      return;
    }
    lastSaved = JSON.stringify(plan);
    badgeFrom(result.data);
    await load({ show: false });
    // New notices and last-filing facts feed the effects, so every resident is scored again
    if (here()) takeOwned();
    const nameOf = (key) => (residentByKey(key) || { record: { name: key } }).record.name;
    const names = result.data.notices.map((notice) => nameOf(notice.key));
    // A clinic's grace or a warning reads after the filing line
    const saved = [...(result.data.graced || []).map((key) => fill(COPY.arcologyGraced, { name: nameOf(key) })), ...(result.data.warned || []).map((key) => fill(COPY.arcologyWarned, { name: nameOf(key) }))];
    say([names.length > 0 ? fill(COPY.arcologyFiledNotices, { names: names.join(', ') }) : COPY.arcologyFiled, ...saved].join(' '));
  }

  function say(text) {
    message = text;
    render();
  }

  // An older plan with the Core and the new ports, else the plan as it was
  async function withCore(plan) {
    if (coreCellOf(plan) && !needsPorts(plan)) return plan;
    const migrated = await hooks.migrate(plan, data.arcology.seed);
    return migrated && migrated.plan ? migrated.plan : plan;
  }

  // Revert: the last filed plans back as the draft
  async function revert() {
    if (!data || !data.arcology.filed || !(await confirmAt(revertButton, COPY.arcologyConfirmRevert, COPY.arcologyRevert))) return;
    message = '';
    install(await withCore(data.arcology.filed));
    if (ownScene('revert')) hooks.api.saveArcologyDraft(currentPlan());
  }

  // Skin drawer: saved designs of the same family and footprint, plus Default
  function renderSkins() {
    const selected = here() ? hooks.selected() : null;
    const group = selected ? groupOf(selected) : null;
    skinPanel.hidden = !group;
    if (!group) return;
    const list = query('#skinCards');
    const choices = hooks.collection.list().filter((entry) => entry.variant.family === group.plain.family && entry.variant.fp === group.plain.fp);
    const card = (label, thumb, chosen, onPick, extra = '') => {
      const item = node('li', `card ${extra}`);
      const image = node('img');
      image.alt = '';
      if (thumb) image.src = thumb;
      item.append(image, node('small', 'card-size', label));
      item.tabIndex = 0;
      item.setAttribute('role', 'button');
      item.setAttribute('aria-pressed', String(chosen));
      item.addEventListener('click', onPick);
      item.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onPick();
      });
      return item;
    };
    // A piece with no skins says only that (Run M8); the slab has its built-in skins
    const slabLook = slabBasic(selected);
    const designsFit = skinShows(selected);
    const relayLook = relayBasic(selected);
    const offer = drawerOffer({ designsFit, slab: slabLook || relayLook });
    query('#skinNote').hidden = offer === 'none';
    if (offer === 'none') {
      list.replaceChildren(node('li', 'hint', COPY.arcologySkinNoneHere));
      return;
    }
    const plainPart = hooks.moduleView.partOf(variantKey(group.plain));
    // A basic Studio or Home: Default is its own made-over look; badge holders get the legacy looks too (Run M7)
    const homeLook = HOME_LOOK_FAMILIES.includes(selected.family) && skinRole(selected, groups) === 'basic';
    const [shown] = withLooks([{ ...selected, skin: undefined, ws: undefined, wm: undefined, wd: undefined }]);
    const lookOf = (lg) => ({ ...group.plain, lk: shown.lk, le: MAKEOVER_ERA, lg });
    const slabPick = slabLook && Number.isInteger(selected.lg) && selected.lg >= 1 && selected.lg <= SLAB_SKINS.length ? selected.lg : 0;
    const worn = !selected.skin && homeLook ? legacyIndexOf(shown) : slabPick;
    const defaultThumb = homeLook ? lookThumb(lookOf(0)) : plainPart ? makeThumb(plainPart, group.plain) : '';
    // Only the selected piece changes; others of its kind keep their own look
    const items = relayLook ? [] : [card(COPY.arcologySkinDefault, defaultThumb, !selected.skin && worn === 0, () => wear(selected.id, null), defaultThumb ? '' : 'card-default')];
    // The relay's two built-in skins, free for everyone; no pick wears the tower it always had
    RELAY_SKINS.forEach((name, index) => {
      const chosen = !selected.skin && (relayLookOf(selected) === null ? name === 'tower' : relayLookOf(selected) === index);
      if (relayLook) items.push(card(COPY.arcologyRelaySkins[name], lookThumb({ ...group.plain, lk: shown.lk, le: shown.le, lg: index + 1 }), chosen, () => wearLegacy(selected.id, index + 1)));
    });
    SLAB_SKINS.forEach((name, index) => {
      if (slabLook) items.push(card(COPY.arcologySlabSkins[name], lookThumb({ ...group.plain, lk: shown.lk, le: shown.le, lg: index + 1 }), slabPick === index + 1, () => wearLegacy(selected.id, index + 1)));
    });
    if (designsFit) choices.forEach((entry, index) => items.push(card(fill(COPY.arcologySkinDesign, { number: index + 1 }), entry.thumb, selected.skin === entry.key, () => wear(selected.id, entry.key))));
    const legacy = homeLook && legacyHeld() ? legacyCards({ count: LEGACY_STYLES[selected.family].length, open: legacyOpen, chosen: worn }) : [];
    for (const entry of legacy) {
      const item = card('', lookThumb(lookOf(entry.index)), entry.chosen, () => wearLegacy(selected.id, entry.index), 'card-legacy');
      const label = item.querySelector('.card-size');
      label.append(node('b', 'legacy-mark', COPY.arcologySkinLegacy));
      if (entry.number) label.append(` ${entry.number}`);
      const toggle = node('button', 'plain card-toggle', toggleMark(entry.toggle));
      toggle.type = 'button';
      toggle.setAttribute('aria-label', entry.toggle === 'open' ? COPY.arcologySkinLegacyOpen : COPY.arcologySkinLegacyClose);
      toggle.setAttribute('aria-expanded', String(entry.toggle === 'close'));
      toggle.addEventListener('click', (event) => {
        event.stopPropagation();
        legacyOpen = entry.toggle === 'open';
        renderSkins();
      });
      toggle.addEventListener('keydown', (event) => event.stopPropagation());
      item.append(toggle);
      items.push(item);
    }
    list.replaceChildren(...items);
    if (designsFit && choices.length === 0) list.append(node('li', 'hint', COPY.arcologySkinNone));
  }

  // A card picture of a look, built once; the drawer draws again when it arrives
  const lookThumbs = new Map();
  function lookThumb(variant) {
    const key = meshKey(variant);
    if (lookThumbs.has(key)) return lookThumbs.get(key);
    const part = hooks.moduleView.partOf(key);
    if (part) {
      lookThumbs.set(key, makeThumb(part, variant));
      return lookThumbs.get(key);
    }
    lookThumbs.set(key, '');
    hooks.moduleView.prepare([variant]).then(() => {
      lookThumbs.delete(key);
      if (here()) renderSkins();
    }, () => {});
    return '';
  }

  // Only this Studio or Home takes a legacy look, or this slab a built-in skin; a worn design comes off
  function wearLegacy(id, index) {
    hooks.builder.swap(modulesNow().map((instance) => (instance.id === id ? { ...dressed(instance, null), lg: index } : { ...instance })));
    hooks.select(id);
    renderSkins();
    queueSave();
  }

  // Skin group of a selected piece: its owned group, or the basic piece it is
  const groupOf = (selected) => groups.find((item) => item.key === variantKey(selected)) || (skinRole(selected, groups) === 'basic' ? { plain: basicByKey(variantKey(selected)).variant } : null);

  // Groups a saved design can go on, owned or basic pieces in the plan, loading the Arcology quietly when needed
  async function skinTargets(designKey) {
    if (!hooks.api.user()) return [];
    if (!data) await load({ show: false });
    if (!data) return [];
    const plan = here() ? currentPlan() : cleanPlan(data.arcology.draft || data.arcology.filed);
    const fitting = skinTargetsOf(designs()[designKey], ownedGroups(data.pieces, skins, designs()), plan ? plan.pieces.map((piece) => piece.key) : []);
    const shows = fitting.filter((group) => skinShows(group.plain));
    // Pieces of the right kind that a skin can't change: the Collection says so
    if (shows.length === 0 && fitting.length > 0) shows.fixed = true;
    return shows;
  }

  // Collection Apply as skin: the selected piece of that kind wears it, else the first one; the Arcology opens on it
  function skinFromCollection(base, designKey) {
    if (!here()) {
      pendingSkin = { base, key: designKey };
      hooks.goArcology();
      return;
    }
    skinOneOf(base, designKey);
    hooks.goArcology();
  }

  // The selected piece of a kind wears the design, else the first one placed
  function skinOneOf(base, designKey) {
    const selected = hooks.selected();
    const pieces = modulesNow().filter((instance) => instance.id >= PIECE_ID_BASE && variantKey(instance) === base).sort((first, second) => first.id - second.id);
    const target = selected && variantKey(selected) === base ? selected : pieces[0];
    if (target) wear(target.id, designKey);
  }

  // Only this piece wears the design (or none); its key, price, ports and lines stay
  function wear(id, designKey) {
    const target = modulesNow().find((instance) => instance.id === id);
    const problem = designKey && target ? skinProblem(target, designs()[designKey]) : '';
    if (problem) {
      showToast(COPY.arcologySkinRefused[problem]);
      return;
    }
    // A balcony or inset needs its face clear: refused while something stands against it
    const blocked = designKey && target ? skinBlockedFace(modulesNow(), dressed(target, designKey)) : null;
    if (blocked !== null) {
      showToast(fill(COPY.arcologySkinBlocked, { face: COPY.faceNames[blocked] }));
      return;
    }
    hooks.builder.swap(modulesNow().map((instance) => (instance.id === id ? withDefaultLook(dressed(instance, designKey), designKey) : { ...instance })));
    hooks.select(id);
    renderSkins();
    queueSave();
  }

  // A design removed from the Collection comes off every piece wearing it, in one undo step
  function designRemoved(key) {
    if (!here() || !modulesNow().some((instance) => instance.skin === key)) return;
    hooks.builder.swap(modulesNow().map((instance) => (instance.skin === key ? dressed(instance, null) : { ...instance })));
    renderSkins();
    queueSave();
  }

  fileButton.addEventListener('click', file);
  revertButton.addEventListener('click', revert);
  // Each click lights the next blocked line
  query('#arcologyBlocked').addEventListener('click', () => {
    if (blockedLines.length === 0 || !hooks.flagLine) return;
    blockedLit = (blockedLit + 1) % blockedLines.length;
    hooks.flagLine(null);
    hooks.flagLine(blockedLines[blockedLit].points);
  });
  statusButton.addEventListener('click', () => {
    breakdown.hidden = !breakdown.hidden;
    statusButton.setAttribute('aria-expanded', String(!breakdown.hidden));
    if (!breakdown.hidden) renderBreakdown();
  });
  document.addEventListener('pointerdown', (event) => {
    if (!breakdown.hidden && !statusWrap.contains(event.target)) {
      breakdown.hidden = true;
      statusButton.setAttribute('aria-expanded', 'false');
    }
  });

  app.modeListeners.push((mode) => {
    if (mode !== WORLD) {
      skinPanel.hidden = true;
      return;
    }
    if (!hooks.api.user()) return;
    // Drawers start as the player left them, closed the first time (Ken, Run F3)
    // A parked Arcology comes back as it was, undo included
    // Until the plan is on the plinth the Arcology shows its own empty plinth, never the last screen's build
    if (!data || !puzzle || !ownerNow()) {
      hooks.puzzleUi.holdWorld(WORLD, arcologyPlinth());
      load();
    } else if (!hooks.puzzleUi.showWorld(WORLD)) install(data.arcology.draft || data.arcology.filed);
    else if (ownedStale && here()) takeOwned();
    // A parked world takes a design picked in the Collection now
    if (pendingSkin && here()) {
      const { base, key } = pendingSkin;
      pendingSkin = null;
      skinOneOf(base, key);
    }
    render();
  });
  app.structureListeners.push((result, phase) => {
    if (phase !== 'start' || !here()) return;
    message = '';
    queueSave();
    render();
  });
  hooks.residents.onChange(() => {
    if (!here()) return;
    queueSave();
    render();
    hooks.puzzleUi.refreshTray();
  });
  app.selectListeners.push(renderSkins);
  // Another account, or none: the next visit loads afresh
  let owner = hooks.api.user() ? hooks.api.user().id : null;
  hooks.api.onChange((user) => {
    const id = user ? user.id : null;
    if (id === owner) return;
    owner = id;
    data = null;
    dataOwner = null;
    puzzle = null;
  });
  render();

  // Bricks a placed piece uses, for the inspector; null outside the Arcology
  const bricksOf = (variant) => (here() && variant ? costOf(variant) : null);
  // Preview of an owned piece held in the tray: name, rarity, cost, what it does, its function and what it needs
  function previewOf(variant) {
    if (!here() || !variant) return null;
    const group = groups.find((item) => item.key === variantKey(variant));
    if (!group) return null;
    const { family, fp } = group.plain;
    const amenity = amenityInfo(group.fn, family, group.rarity, fp, null, { extra: group.extra || [], mod: group.mod || null });
    const lines = amenity ? [{ amenity }] : functionLines(group.fn, family, group.rarity, group.special, fp);
    return { name: FAMILIES[family].label, rarity: group.rarity, rarityName: COPY.rarityNames[group.rarity] || group.rarity, cost: fill(COPY.previewCost, { bricks: bricksText(costOf(variant)) }), lines };
  }
  // Inspector lines of an owned piece: its function or boost; null outside the Arcology
  function pieceLines(variant) {
    if (!here() || !variant) return null;
    const group = groups.find((item) => item.key === variantKey(variant));
    if (!group) return null;
    const { family, fp } = group.plain;
    // An amenity: Service with its serving bar, Function, Output (rent or the requirement it misses)
    if (serviceCategory(family)) {
      let live = null;
      if (variant.id !== undefined) {
        const { services, toLayout } = servicesFor();
        const entry = services.amenities[toLayout.get(variant.id) ?? variant.id];
        const records = hooks.residents.list();
        const served = entry ? entry.served.map((key) => records.find((record) => record.id === key)).filter(Boolean).map((record) => ({ name: record.name, home: record.home })) : [];
        if (entry) live = { parts: entry.parts, served, rent: entry.rent, reason: entry.reason, missing: entry.missing };
      }
      return [{ amenity: amenityInfo(group.fn, family, group.rarity, fp, live, { extra: group.extra || [], mod: group.mod || null }) }];
    }
    return functionLines(group.fn, family, group.rarity, group.special, fp);
  }

  // Effects keyed by the build's module ids, for the line tool and the flow display
  function buildEffects() {
    if (!here() || !data) return null;
    const { effects, fromLayout } = effectsFor();
    const back = (table) => Object.fromEntries(Object.entries(table).map(([id, value]) => [fromLayout.get(Number(id)) ?? Number(id), value]));
    return { rules: effects.rules, fx: back(effects.fx), extra: { water: back(effects.extra.water), power: back(effects.extra.power) } };
  }

  // A home's room with wards and packed rooms; null outside the Arcology (plain capacity)
  function fits(instance, occupants) {
    if (!here() || !data) return null;
    const ids = new Set(occupants.map((record) => record.id));
    const moved = hooks.residents.list().map((record) => (ids.has(record.id) ? { ...record, home: instance.id } : record));
    const { effects, toLayout } = effectsFor(moved);
    const layoutId = toLayout.get(instance.id) ?? instance.id;
    return homeFits({ ...instance, id: layoutId }, occupants.map((record) => rarityOf(record)), effects.homes);
  }

  // Resident keys housed in the Arcology's draft (or filed plan); a first call loads quietly, then calls back
  function housedKeys(onReady = () => {}) {
    if (!hooks.api.user()) return new Set();
    if (!data) {
      load({ show: false }).then(() => data && onReady(), () => {});
      return new Set();
    }
    const plan = here() ? currentPlan() : cleanPlan(data.arcology.draft || data.arcology.filed);
    return new Set(plan ? Object.entries(plan.residents).filter(([, home]) => home !== null).map(([key]) => key) : []);
  }

  // A grown "?" seedling: the server checks the recipe and rolls the chance; found crops go in the Field Journal
  let claiming = false;
  async function claim(instance, index) {
    if (!here() || !data || claiming || instance.pid === undefined || !ownScene('crop claim')) return null;
    claiming = true;
    clearTimeout(saveTimer);
    const plan = currentPlan();
    const result = await hooks.api.claimCrop(plan, instance.pid, index);
    claiming = false;
    if (!result.ok) {
      stateLine.textContent = COPY.claimRefused[result.error] || COPY.claimFailed;
      queueSave();
      return null;
    }
    lastSaved = '';
    farm.applyTimes(plan, result.data.times, result.data.now);
    badgeFrom(result.data);
    farm.setSlot(instance.pid, index, result.data.slot);
    farm.setCrops(result.data.crops, result.data.now);
    stateLine.textContent = fill(result.data.found ? COPY.claimFound : COPY.claimMissed, { name: (COPY.crops[result.data.crop] || {}).name || result.data.crop });
    if (result.data.found) hooks.puzzleUi.refreshTray();
    if (hooks.claimed) hooks.claimed(result.data);
    queueSave();
    return result.data;
  }

  // Likes: a met like counts as half a want in the boost; the scorer's report comes back with it added
  function withLikes(report, modules) {
    if (!here() || !report || !report.evaluations) return report;
    const evaluations = withLikeBoosts(report.evaluations, (key) => likeOf((residentByKey(key) || {}).likes), modules, farm.plantsOf(modules));
    return { ...report, evaluations };
  }
  // Liked crops grown now, as text, so a change is cheap to spot
  const likesRipe = (modules) => {
    const liked = new Set(liveResidents().map((entry) => likeOf(entry.likes)).filter(Boolean));
    return farm.plantsOf(modules).filter((plant) => liked.has(plant.crop) && !plant.sprout && plant.share >= 1).map((plant) => `${plant.pid}.${plant.crop}`).sort().join(',');
  };
  // Residents who like a crop, by name
  const likedBy = (crop) => liveResidents().filter((entry) => likeOf(entry.likes) === crop).map((entry) => entry.record.name);

  // Growth: pauses follow water, seedlings sprout; a change goes to the draft
  function growTick() {
    if (!here() || !data) return;
    const grew = farm.tick(modulesNow(), hooks.flows ? hooks.flows() : null);
    if (farm.noteConditions(modulesNow()) || grew) queueSave();
  }
  setInterval(growTick, GARDEN_TICK_MS);

  // Module test page: an empty plinth again, or the same plan under the new options
  function testReset(plan = null) {
    if (!test || !data) return;
    install(plan || data.arcology.draft);
  }
  // Owned residents and pieces again: new ones join the trays, the build stays
  async function ownedChanged() {
    if (!data || !hooks.api.user()) return;
    await load({ show: false });
    if (!puzzle) return;
    if (!here()) {
      ownedStale = true;
      return;
    }
    takeOwned();
  }
  function takeOwned() {
    ownedStale = false;
    const records = hooks.residents.list();
    const known = new Set(records.map((record) => record.id));
    const fresh = liveResidents().filter((entry) => !known.has(residentKey(entry.id))).map((entry) => ({ ...entry.record, rarity: entry.rarity, id: residentKey(entry.id), start: null, home: null }));
    const merged = [...records, ...fresh];
    hooks.puzzleUi.setWorldPuzzle(WORLD, makePuzzle(merged));
    hooks.moduleView.prepare(puzzle.tray.flatMap((entry) => [entry.variant, trayLook(entry.variant)])).then(() => here() && hooks.puzzleUi.refreshTray(), () => {});
    // Scored again under the new puzzle's effects, never left on the old ones
    hooks.residents.setRecords(merged, modulesNow());
    hooks.puzzleUi.refreshTray();
    render();
  }

  function testChanged() {
    if (!test || !here()) return;
    if (test.instant) farm.ripen();
    hooks.puzzleUi.setWorldPuzzle(WORLD, makePuzzle(hooks.residents.list()));
    hooks.builder.swap(modulesNow().map((instance) => ({ ...instance })));
    hooks.puzzleUi.refreshTray();
  }

  return {
    testReset, testChanged,
    clearResidents, traitsOf, load, ownedChanged, bricksOf, pieceLines, previewOf, buildEffects, fits, cardInfo, perksAt, skinTargets, skinFromCollection, designRemoved, housedKeys, farm, here, growTick, claim, withLikes, likesRipe, likedBy,
    gardenChanged: () => queueSave(),
    refreshSupply: () => {
      if (!here()) return;
      growTick();
    },
    state: () => data,
    counts,
  };
}
