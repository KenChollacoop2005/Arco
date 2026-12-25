import { GARDEN_TICK_MS, GARDEN_FOCUS, TUTOR_FOCUS, CONNECTOR_CLEARANCE_MM, STORY_MM, TIMES, WINDOW_GLOW, WALKING_ENABLED, RARITY_COLOURS, VERSION, SYNC_CAPS, DEBUG_HASH, DEBUG_OFFLINE, MODULE_TEST_HASH } from './config.js';
import { quickClick } from './core/pointer.js';
import { rangeFocus, perkFocus } from './core/focus.js';
import { perkReach } from './core/perkeffects.js';
import { rarityOf } from './core/rarity.js';
import { cardPortraitOf } from './ui/portrait.js';
import { figureKey } from './core/figure.js';
import { COPY } from './ui/copy.js';
import { FAMILIES } from './core/catalog.js';
import { setupLegend } from './ui/legend.js';
import { setupGenerate } from './ui/generate.js';
import { createScene } from './render/scene.js';
import { createCameraRig } from './render/camera.js';
import { createModuleView } from './render/modules.js';
import { createDrawing } from './render/drawing.js';
import { createSection } from './render/section.js';
import { createDecor } from './render/decor.js';
import { createCoreSite, POND_VIEW_AZIMUTH_DEG } from './render/coresite.js';
import { createStrings } from './render/strings.js';
import { createPicker } from './render/picking.js';
import { STATE_NORMAL, STATE_SELECTED, STATE_HIGHLIGHT, STATE_GARDEN_FOCUS, STATE_GARDEN_PLOT, STATE_GARDEN_REST, sharedUniforms } from './render/materials.js';
import { setupGarden } from './ui/garden.js';
import { setupJournal } from './ui/journal.js';
import { setupFarmCorner } from './ui/farmcorner.js';
import { setupTagTips } from './ui/tagtips.js';
import { createDailyClock } from './ui/dailyclock.js';
import { createPlants } from './render/plants.js';
import { createBedClutter } from './render/bedclutter.js';
import { createHydroLights } from './render/hydrolights.js';
import { bridgeBeds, withBridgeFields } from './core/archbridge.js';
import { isPlot, basicPlotOf } from './core/plots.js';
import * as THREE from '../vendor/three/three.module.min.js';
import { setupLines } from './ui/lines.js';
import { withCut, cutLine } from './core/wiring.js';
import { stringContext } from './core/strings.js';
import { shownLights } from './core/lights.js';
import { worldBodies } from './core/pipes.js';
import { portStem, tipEnds, playablePort } from './core/portview.js';
import { createPortMarks } from './render/portmarks.js';
import { createInspector, showCounts } from './ui/inspector.js';
import { setupExport } from './ui/exportpanel.js';
import { setupCollection } from './ui/collection.js';
import { confirmAt, confirmWithCheck } from './ui/confirm.js';
import { setupBuild } from './ui/build.js';
import { setupPhysics } from './ui/physics.js';
import { setupToggles, bindToggle } from './ui/toggles.js';
import { createCollection, parseCollection, serializeCollection, COLLECTION_KEY } from './core/collection.js';
import { createTombstones, residentSyncId } from './core/sync.js';
import { withLooks, savedLook } from './core/basiclooks.js';
import { meshKey } from './core/amenityfit.js';
import { setupSync } from './ui/sync.js';
import { openApplication } from './ui/application.js';
import { openSignaturePicker } from './ui/signpicker.js';
import { avatarFigure } from './core/avatar.js';
import { playMoveIn as playMoveInMoment } from './ui/movein.js';
import { createMoveInView, MOVE_IN_MS, MOVE_IN_BUMP_MS } from './render/moveinview.js';
import { growOptions, grownIds } from './core/build.js';
import { structureHash, variantKey } from './core/grid.js';
import { SECTION_STEPS, sectionShare } from './core/section.js';
import { freezeDeep } from './core/analysis.js';
import { decorItems } from './core/decor.js';
import { createWorkerClient } from './workers/client.js';
import { drawnPorts } from './core/services.js';
import { streamFrom } from './core/stream.js';
import { createWaterworks } from './render/waterworks.js';
import { createNightLights } from './render/nightlights.js';
import { createParticles } from './render/particles.js';
import { warmUp } from './render/warmup.js';
import { growLimits, placeCap } from './core/budget.js';
import { setupDrawers, setDrawer, storedOpen } from './ui/drawers.js';
import { setupGrowTool } from './ui/growtool.js';
import { createZone } from './render/zone.js';
import { createShowroom } from './render/showroom.js';
import { setupArchive } from './ui/archive.js';
import { readSetting, writeSetting, setSettingScope } from './ui/legend.js';
import { openingOptions } from './core/generator.js';
import { randomSeedText } from './core/rng.js';
import { setupSlideovers } from './ui/slideover.js';
import { createResidentMarks } from './render/residents.js';
import { createHighlight } from './render/highlight.js';
import { setupResidents } from './ui/residents.js';
import { setupResidentPanel } from './ui/residentpanel.js';
import { setupDrawerFit, grabScrollbar } from './ui/drawerfit.js';
import { createRagdoll } from './ui/ragdoll.js';
import { createResidentStore, parseResidents, serializeResidents, RESIDENTS_KEY } from './core/roster.js';
import { GUEST_SCOPE, UNCLAIMED_SCOPE, PLAYER_SETTINGS, scopeOf, scopedKey, sessionPlayer, playerNumberOf, moveSharedKeys, holdGuestItems, claimHeld, createScopedStorage, offeredIds, guestOffer, markOffered } from './core/devicescope.js';
import { setupResidentArchive, visitorsOf } from './ui/residentarchive.js';
import { setupOwnedArchive } from './ui/ownedarchive.js';
import { darkenScreen, REVEAL_DARK_MS } from './ui/revealview.js';
import { setupPuzzle } from './ui/puzzle.js';
import { setupScoreTab } from './ui/scoretab.js';
import { setupResults } from './ui/results.js';
import { createPuzzleStore } from './core/puzzlestore.js';
import { easternDate } from './core/daily.js';
import { layoutOf } from './core/puzzleplay.js';
import { oldPowerFor, oneFeedFor } from './core/puzzle.js';
import { unitScaleFor, NO_SCALE } from './core/units.js';
import { residentExtras, floorRuleOn, FLOOR_RULES } from './core/residents.js';
import { createFirstDaily } from './ui/firstdaily.js';
import { setupHelpButtons, openHelp } from './ui/helpwiki.js';
import { useOldFloorWords } from './ui/perktext.js';
import { uiScale } from './core/uiscale.js';
import { setupLoadingCard } from './ui/loadingcard.js';
import { createApi } from './ui/api.js';
import { createErrorReporter, browserOf } from './core/errorreport.js';
import { setupRecoveryCodes } from './ui/recoverycode.js';
import { openFeedback } from './ui/feedback.js';
import { setupPhoneCard, isSmallTouch } from './ui/phonecard.js';
import { setupTutorial } from './ui/tutorial.js';
import { setupAccount } from './ui/account.js';
import { setupBoard } from './ui/board.js';
import { setupProfilePage } from './ui/profilepage.js';
import { setupBoardsPage } from './ui/boardspage.js';
import { setupPages } from './ui/pages.js';
import { setupSettingsPage } from './ui/settingspage.js';
import { createControlsSetting, setupScreenControls } from './ui/screencontrols.js';
import { setupFriendsPage } from './ui/friendspage.js';
import { setupTitleScreen, lockIcon } from './ui/titlescreen.js';
import { showToast } from './ui/toast.js';
import { setCategoryStandIn, effectHates, triggerText } from './ui/residentview.js';
import { setupTimePopover } from './ui/timepop.js';
import { setupArcology } from './ui/arcology.js';
import { memoryStore, cutOffApi, testStream } from './ui/moduletest.js';
import { parseRoute, playerHash, boardsHash } from './core/route.js';
import { createTutorialSession } from './tutorial/session.js';
import { screenSteps, runListeners } from './core/screens.js';
import { residentKey, isBasicPiece } from './core/arcology.js';
import { TUTOR_COPY } from './ui/tutorialcopy.js';
import { BASICS_TUTORIAL, BASICS_LESSONS, lessonTutorial } from './tutorial/basics.js';
import { flattenChapters, chapterStarts } from './tutorial/engine.js';
import { readProgress, markChapter, markFinished, markOffered as markBasicsOffered, offerDue, lessonState, lessonResume, markLessonStarted, markLessonDone } from './tutorial/progress.js';
import { showBasicsOffer } from './tutorial/offer.js';
import { letterOf } from './ui/keys.js';

// One UI scale for every box, from the window height
function applyUiScale() {
  document.documentElement.style.setProperty('--ui', String(uiScale(window.innerHeight)));
}
applyUiScale();
window.addEventListener('resize', applyUiScale);
// Resident rarity colours as CSS tokens
for (const [rarity, colour] of Object.entries(RARITY_COLOURS)) document.documentElement.style.setProperty(`--resident-${rarity}`, colour);

const query = (selector) => document.querySelector(selector);

// Module test page: a page-only store and no server, so no save or setting is read or written
const moduleTestRoute = location.hash === MODULE_TEST_HASH;
const moduleTestOptions = { unlimited: true, instant: false, stream: testStream() };
const pageStore = moduleTestRoute ? memoryStore() : null;
if (pageStore) Object.defineProperty(window, 'localStorage', { value: pageStore, configurable: true });

// Page errors go to the feedback table; queued until the accounts client exists
const pendingErrors = [];
let sendError = (entry) => {
  pendingErrors.push(entry);
  return Promise.resolve();
};
const reportError = createErrorReporter({
  send: (entry) => sendError(entry),
  tab: () => (document.body.dataset.mode || 'unknown').replace(/[^a-z-]/g, '') || 'unknown',
  version: VERSION,
  browser: browserOf(navigator.userAgent),
  origin: location.origin,
});
window.addEventListener('error', (event) => {
  // Cross-origin scripts give no detail worth sending
  if (event.error || (event.message && event.message !== 'Script error.')) reportError(event.error || event.message);
});
window.addEventListener('unhandledrejection', (event) => reportError(event.reason));

for (const element of document.querySelectorAll('[data-copy]')) {
  element.textContent = COPY[element.dataset.copy];
}
for (const element of document.querySelectorAll('[data-copy-title]')) {
  element.title = COPY[element.dataset.copyTitle];
}
for (const element of document.querySelectorAll('[data-copy-placeholder]')) {
  element.placeholder = COPY[element.dataset.copyPlaceholder];
}
for (const element of document.querySelectorAll('[data-help][data-copy-title]')) element.setAttribute('aria-label', element.title);
setupHelpButtons(document);
// Storage access can throw, so it stays lazy
const deviceStore = moduleTestRoute ? pageStore : {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: (key) => localStorage.removeItem(key),
};
// Saved items, deletions, results and play settings are kept per player, plus a guest store
const drawerKeys = [...document.querySelectorAll('[data-drawer-key]')].map((element) => element.dataset.drawerKey);
const heldSettingKeys = [...new Set([...drawerKeys, ...PLAYER_SETTINGS])];
const firstScope = scopeOf(sessionPlayer(deviceStore));
moveSharedKeys(deviceStore, firstScope);
holdGuestItems(deviceStore, heldSettingKeys);
const firstClaim = claimHeld(deviceStore, firstScope, heldSettingKeys);
const browserStore = createScopedStorage(deviceStore, firstScope);
setSettingScope(firstScope);
setupDrawers();

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = query('#scene');
const view = createScene(canvas);
const rig = createCameraRig(canvas, reducedMotion);
view.setCamera(rig.camera);
view.onResize((width, height) => rig.resize(width, height));
view.onFrame((delta) => rig.update(delta));
rig.onChange(() => view.requestRender());

setupLegend(query('#legend'));
setupTagTips();

const MODES = ['generate', 'puzzle', 'collection', 'drawing', 'arcology']; // top bar tabs
const MODE_SETTING = 'arco.mode'; // tab open at the last visit
const ACCOUNT_MODES = ['collection', 'arcology']; // tabs that need an account
const PLAY_MODES = ['puzzle', 'arcology']; // tabs that build by the puzzle rules
const playing = () => PLAY_MODES.includes(app.mode);
const TIME_SETTING = 'arco.timeOfDay'; // time of day stop, one for every tab
const TYPING_TAGS = ['INPUT', 'TEXTAREA', 'SELECT']; // keys go to these instead
const PIN_HIT_PX = 12; // right-click reach around a resident pin
const RIGHT_CLICK_SLOP_PX = 5; // a right press that moves further is a pan
const RIGHT_TAP_MS = 200; // a right press released sooner, unmoved, is a click

const generator = createWorkerClient(new URL('./workers/generate.worker.js', import.meta.url));
const solids = createWorkerClient(new URL('./workers/solids.worker.js', import.meta.url));
const modules = createModuleView(view, (variants, onPart) =>
  solids.call({ variants, clearance: CONNECTOR_CLEARANCE_MM }, onPart)
);

const checker = createWorkerClient(new URL('./workers/checks.worker.js', import.meta.url));
const analyst = createWorkerClient(new URL('./workers/analysis.worker.js', import.meta.url));
// In a puzzle each new selection opens with only the main section and Needs
const inspector = createInspector(query('#inspectorBody'), undefined, { fresh: () => playing() });
let arcology = null;
let garden = null;
// Module shaders compile while the first structure is still in the workers
warmUp(view, rig.camera, modules.warm);
const drawing = createDrawing(view, rig, modules, query('#overlay'), query('#titleBlock'));
const section = createSection(view, modules);
const decor = createDecor(view);
const strings = createStrings(view);
const waterworks = createWaterworks(view, () => !!app.toggles && app.toggles.light);
const SPINNING = ['turbine', 'wheel', 'wheelup']; // families that turn with Effects on

export const app = {
  view,
  rig,
  modules,
  mode: 'generate',
  reducedMotion,
  structure: null,
  checks: null,
  analysis: null,
  selection: [],
  fit: null,
  modeListeners: [],
  structureListeners: [],
  analysisListeners: [],
  selectListeners: [],
};

// The Arcology's pond and solar array, with their lines to wherever its Core stands
const coreSite = createCoreSite(view);
const showCoreSite = () => {
  const core = app.mode === 'arcology' && app.structure ? app.structure.modules.find((instance) => instance.hub) : null;
  coreSite.set(core ? [core.x, core.y] : null);
};
app.structureListeners.push(showCoreSite);
app.modeListeners.push(showCoreSite);

// Deletions are kept so they reach the account; changes go up while signed in
const tombstones = createTombstones(browserStore);
let syncer = null;
const syncChanged = () => syncer && syncer.changed();
const collection = createCollection(browserStore, {
  removed: (key) => {
    tombstones.add('collection', key);
    if (arcology) arcology.designRemoved(key);
  },
  changed: syncChanged,
});
const collectionPanel = setupCollection(collection);
collectionPanel.useParts(modules);

const printOf = (instance) => {
  const part = modules.partFor(instance);
  return part ? part.print : null;
};
const socketsOf = (instance) => {
  const part = modules.partFor(instance);
  return part ? part.sockets : null;
};

// The Collection needs an account; signed out, saving opens sign in
const saveModule = async (instance) => {
  if (!api.user()) {
    account.open('signin');
    showToast(COPY.saveNeedsAccount);
    return;
  }
  // Saved thumbnail shows the module alone, unfitted; the design keeps the look the piece shows
  const [shown] = withLooks([instance]);
  await modules.prepare([shown]);
  collectionPanel.save(savedLook(instance), modules.partOf(meshKey(shown)));
};

const selectedModule = () => {
  const lastId = app.selection[app.selection.length - 1];
  return app.structure && lastId ? app.structure.modules.find((instance) => instance.id === lastId) || null : null;
};


// Duplicate reads Unselect while a copy is held
function refreshDuplicate() {
  const button = query('#duplicateModule');
  const holding = builder.duplicating();
  button.textContent = holding ? COPY.unselect : app.mode === 'arcology' ? COPY.placeAnother : COPY.duplicate;
  // The Arcology's Core has no second copy
  button.disabled = !holding && (!selectedModule() || !!selectedModule().hub);
}

// Connections drawer: Connect from here opens the wiring tool, Cut cuts that string
const wireHooks = { connectFrom: (end) => lineTool.startFrom(end), cut: (group) => cutFromInspector(group) };
// Residents' extra water and power wants by home, as the scorer adds them
const wantedNow = () => {
  const records = app.residents ? app.residents.list() : [];
  return residentExtras(records, Object.fromEntries(records.map((record) => [record.id, record.home])));
};
let shownWanted = null; // wanted extras the shown flows were planned with
const shownWant = () => {
  const want = wantedNow();
  shownWanted = JSON.stringify(want);
  return want;
};

let previewEntry = null; // tray card held now, previewed while nothing is selected
// A piece by its family's name, for hate trigger lines
const pieceNameOf = (id) => {
  const instance = app.structure ? app.structure.modules.find((item) => item.id === id) : null;
  return instance && FAMILIES[instance.family] ? FAMILIES[instance.family].label : String(id);
};
const residentNameOf = (id) => (residents.list().find((record) => record.id === id) || { name: id }).name;
// Residents of a home; one an effect hates shows HATE with what triggers it
const occupantsOf = (id) => residents.list().filter((record) => record.home === id).map((record) => {
  const hated = effectHates(residents.evaluation(record.id)).filter((group) => group.triggered);
  return hated.length === 0 ? record.name : `${record.name}: ${COPY.traitHate}. ${hated.map((group) => triggerText(group, { nameOf: residentNameOf, pieceName: pieceNameOf })).join('. ')}`;
});
// Residents a piece makes hate a line, by name
const hatedBy = (id) => residents.list().filter((record) => record.home !== null && effectHates(residents.evaluation(record.id)).some((group) => group.triggered && group.modules.includes(id))).map((record) => record.name);
function showInspector() {
  const selected = selectedModule();
  const preview = !selected && previewEntry && arcology && app.mode === 'arcology' ? arcology.previewOf(previewEntry.variant) : null;
  // A name under Who's served lights its home while hovered
  const serveHover = (id) => { for (const instance of app.structure ? app.structure.modules : []) modules.setState(instance.id, instance.id === id ? STATE_HIGHLIGHT : app.selection.includes(instance.id) ? STATE_SELECTED : STATE_NORMAL); };
  // Range N cells while hovered: the range shape round the selected amenity, like a resident's ranges
  const rangeHover = (cells) => traitHighlight.set(cells && selected ? rangeFocus(selected, cells) : null);
  inspector.render({ units: unitsNow(), wanted: wantedNow(), anchored: !!selected && app.mode === 'puzzle' && builder.isLocked(selected.id), site: !!selected && app.mode === 'puzzle' && !!app.puzzle && app.puzzle.site.some((instance) => instance.id === selected.id), structure: app.structure, checks: app.checks, flows: app.analysis && app.analysis.flows, walking: app.analysis && app.analysis.walking, lights: app.analysis && app.analysis.lights, printOf, socketsOf, fit: app.fit, wire: app.mode === 'generate' || app.mode === 'puzzle' ? wireHooks : null, bricks: arcology ? arcology.bricksOf(selected) : null, pieceLines: arcology ? arcology.pieceLines(selected) : null, serveHover, rangeHover, preview, plotBlock: garden && arcology && arcology.here() ? garden.block : null, play: playing(), arcology: app.mode === 'arcology', isPlot: (id) => !!app.structure && app.structure.modules.some((instance) => instance.id === id && isPlot(instance)), occupantsOf, hatedBy, counts: arcology && app.mode === 'arcology' ? arcology.counts() : null, printDrawer: query('#printDrawer') }, selected);
  query('#saveModule').disabled = !selected || !!selected.hub;
  // Arcology: Save skin and Place another are for basic pieces only
  const ownedHere = app.mode === 'arcology' && !!selected && !selected.hub && !isBasicPiece(selected);
  query('#saveModule').hidden = ownedHere;
  query('#duplicateModule').hidden = ownedHere && !builder.duplicating();
  // Puzzle anchors can be looked at but not turned or returned
  // The Arcology's Core is locked like a puzzle anchor
  const anchored = !!selected && playing() && builder.isLocked(selected.id);
  for (const id of ['#buildRotate', '#buildDelete', '#buildReturn']) query(id).disabled = !selected || anchored;
  query('#actionNote').hidden = !anchored;
  query('#actionNote').textContent = anchored ? (selected.hub ? COPY.arcologyCoreNote : COPY.anchorNote) : '';
  refreshDuplicate();
  query('#exportModule').disabled = !selected;
  query('#exportSelected').disabled = app.selection.length === 0;
  query('#exportAll').disabled = !app.structure || app.structure.modules.length === 0;
}

// Click selects, shift click adds or removes
function select(id, extend) {
  exporter.closeSteps();
  const keep = extend ? app.selection.filter((selectedId) => selectedId !== id) : [];
  const next = id && !(extend && app.selection.includes(id)) ? [...keep, id] : keep;
  for (const selectedId of app.selection) {
    if (!next.includes(selectedId)) modules.setState(selectedId, STATE_NORMAL);
  }
  for (const selectedId of next) modules.setState(selectedId, STATE_SELECTED);
  app.selection = next;
  if (next.length === 0) builder.endDuplicate();
  showInspector();
  for (const listener of app.selectListeners) listener(next);
}

const picker = createPicker(canvas, rig, modules, {
  onPick(id, extend, event) {
    if ((garden && garden.click(id, event)) || lineTool.click(event) || growTool.click(event) || residentPanel.click(id) || builder.click(event)) return;
    select(id, extend);
  },
  onDouble(id) {
    const box = id ? modules.boxOf(id) : null;
    if (app.tutorial) app.tutorial.did(box ? { kind: 'frame', id } : { kind: 'home-view' });
    if (box) rig.frame(box);
    else rig.home(false);
  },
});

app.structureListeners.push(async (result, phase) => {
  if (phase === 'ready') {
    showInspector();
    drawing.update(app.structure, app.checks);
    return;
  }
  section.setStructure(result.modules);
  app.checks = null;
  app.selection = [];
  showInspector();
  drawing.update(result, null);
  const checks = await checker.call({ modules: result.modules, options: { arcology: app.mode === 'arcology' } });
  if (app.structure !== result) return;
  app.checks = checks;
  showInspector();
  drawing.update(result, checks);
});

// One analysis per structure, read-only for every layer
app.structureListeners.push(async (result, phase) => {
  if (phase !== 'start') return;
  app.analysis = null;
  drawing.setServices(null);
  for (const listener of app.analysisListeners) listener(null, result);
  const effects = arcology && app.mode === 'arcology' ? arcology.buildEffects() : null;
  const analysis = await analyst.call({ modules: result.modules, seed: result.seed, wiring: builder.wiring(), auto: autoLines(), decor: !playing(), oldPower: oldPowerNow(), oneFeed: oneFeedNow(), effects, want: shownWant() }).catch(() => null);
  if (app.structure !== result || !analysis) return;
  app.analysis = freezeDeep(analysis);
  const flows = app.analysis.flows;
  if (flows) {
    const shown = new Set(drawnPorts(flows.ports, flows.services));
    drawing.setServices(flows.services, flows.ports.filter((port) => playablePort(port) && !shown.has(port)));
  } else drawing.setServices(null);
  showInspector();
  for (const listener of app.analysisListeners) listener(app.analysis, result);
});

// The action box follows the mode, anchors only lock in puzzles
app.modeListeners.push(() => showInspector());
app.modeListeners.push((mode) => {
  drawing.setActive(mode === 'drawing');
  if (mode !== 'drawing' && !query('input[name="drawingView"][value="axon"]').checked) {
    query('input[name="drawingView"][value="axon"]').checked = true;
    rig.setView('axon');
  }
});

// The Arcology's home view puts the pond at the front left; its first visit starts there
let arcologyHomed = false;
app.modeListeners.push((mode) => {
  rig.setHomeAzimuth(mode === 'arcology' ? POND_VIEW_AZIMUTH_DEG : null);
  if (mode !== 'arcology' || arcologyHomed) return;
  arcologyHomed = true;
  rig.home(true);
});

for (const input of document.querySelectorAll('input[name="drawingView"]')) {
  input.addEventListener('change', () => rig.setView(input.value));
}
app.analysisListeners.push(() => drawing.setWalking(app.analysis && app.analysis.walking ? app.analysis.walking.lines : null));
// The Walking layer hides while walking is off
query('#showWalking').closest('label').hidden = !WALKING_ENABLED;
for (const [id, layer] of [['#showLoads', 'loads'], ['#showCenters', 'centers'], ['#showConnectors', 'connectors'], ['#showServices', 'services'], ['#showWalking', 'walking']]) {
  query(id).addEventListener('change', (event) => drawing.setLayer(layer, event.target.checked));
}

let generateToken = 0;
let showToken = 0;

// Puts a structure on the plinth, options.only animates those ids
async function showStructure(result, options = {}) {
  const token = ++showToken;
  app.structure = result;
  const heightMm = Math.max(0, ...result.modules.map((instance) => instance.z + instance.h)) * STORY_MM;
  if (options.follow) rig.follow();
  rig.setModelHeight(heightMm, false);
  view.fitLight(heightMm);
  for (const listener of app.structureListeners) listener(result, 'start');
  await modules.setStructure(result.modules, { animate: !reducedMotion && !query('#skipAnimation').checked, only: options.only, stream: result.stream || null });
  if (token !== showToken) return false;
  for (const listener of app.structureListeners) listener(result, 'ready');
  return true;
}

// Runs the generator and shows the result
async function generateStructure(options) {
  const token = ++generateToken;
  const result = await generator.call({ options });
  if (token !== generateToken) return null;
  app.stream = result.stream;
  builder.adopt(result.modules, streamFrom(result.stream));
  return (await showStructure(result, { follow: true })) ? result : null;
}

// Shows the hand edited build as the structure
function showBuild(list, options = {}) {
  generateToken++;
  // A puzzle's services follow its seed, as when it is scored
  const result = { modules: list, seed: app.puzzle ? app.puzzle.seed : COPY.buildSeed, options: null, capped: false, hash: structureHash(list), stream: app.stream || null };
  showStructure(result, { only: options.only || new Set() });
}

// Generator run that keeps every current module; a zone limits new ones
// A zone that only cleared clutter changes nothing and leaves no undo step
async function growStructure(base, zone = null, removed = []) {
  const token = ++generateToken;
  const choices = generatePanel.readOptions();
  const result = await generator.call({ options: { ...growOptions(choices, base, zone), ...growLimits(generatePanel.readBudget(), choices.seed, base.length) } });
  if (token !== generateToken) return null;
  const only = grownIds(base, result.modules, removed);
  if (!only) return { added: 0, seed: result.seed, skipped: true };
  app.stream = result.stream;
  builder.adopt(result.modules, streamFrom(result.stream));
  showStructure(result, { only });
  return { added: only.size, seed: result.seed };
}

// Demolition question: once per puzzle per load, never again that day once ticked
const DEMOLISH_SKIP_KEY = 'arco.demolish.skip'; // puzzle id to the Eastern date its question was turned off
const demolishAsked = new Set();
async function confirmRemove(ids, anchor) {
  const puzzle = app.mode === 'puzzle' ? app.puzzle : null;
  if (!puzzle || !ids.some((id) => puzzle.site.some((instance) => instance.id === id))) return true;
  const today = easternDate(new Date());
  let skips = {};
  try {
    skips = JSON.parse(readSetting(DEMOLISH_SKIP_KEY) || '{}') || {};
  } catch {
    skips = {};
  }
  if (skips[puzzle.id] === today || demolishAsked.has(puzzle.id)) return true;
  const answer = await confirmWithCheck(anchor, COPY.demolishTitle, COPY.demolishOk, COPY.demolishSkip);
  if (!answer.ok) return false;
  demolishAsked.add(puzzle.id);
  if (answer.checked) writeSetting(DEMOLISH_SKIP_KEY, JSON.stringify({ ...skips, [puzzle.id]: today }));
  return true;
}

// Screen point at the top of the first piece, for questions about it
function anchorOfPieces(ids) {
  const box = ids.length > 0 ? modules.boxOf(ids[0]) : null;
  if (!box) return null;
  const point = box.getCenter(box.min.clone());
  point.z = box.max.z;
  point.project(rig.camera);
  if (point.z > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1) return null;
  const rect = canvas.getBoundingClientRect();
  return { x: rect.left + ((point.x + 1) / 2) * rect.width, y: rect.top + ((1 - point.y) / 2) * rect.height };
}

const builder = setupBuild(app, canvas, modules, collectionPanel, {
  confirmRemove,
  // An owned card held in the Arcology tray previews in the inspector until placed or put down
  picked: (entry) => {
    previewEntry = entry;
    showInspector();
  },
  anchorOf: anchorOfPieces,
  show: showBuild,
  grow: growStructure,
  targetAt: (event) => picker.targetAt(event),
  rayAt: (event) => picker.rayAt(event),
  surfaceAt: (event) => picker.surfaceAt(event),
  idAt: (event) => picker.idAt(event),
  moved: (id, instance) => residents.follow(id, instance),
  rewire: () => rewire(),
  allow: (action) => !app.tutorial || app.tutorial.allow(action),
});
setupSlideovers(app);
const growTool = setupGrowTool(app, canvas, { pointAt: (event, back) => picker.pointAt(event, back), zone: createZone(view), builder });

export function setMode(next) {
  const mode = MODES.includes(next) ? next : 'generate';
  app.mode = mode;
  setCategoryStandIn(mode === 'arcology');
  writeSetting(MODE_SETTING, mode);
  document.body.dataset.mode = mode;
  for (const tab of document.querySelectorAll('.tabs button')) {
    tab.setAttribute('aria-selected', String(tab.dataset.mode === mode));
  }
  // Every listener runs, so a switch never stops half way; a fault is still reported
  for (const error of runListeners(app.modeListeners, mode)) setTimeout(() => { throw error; });
  view.requestRender();
}

// Tabs go through the one screen switch; Drawing is a view of the Sandbox
const TAB_SCREENS = { generate: 'sandbox', collection: 'collection', arcology: 'arcology' }; // tab mode to its screen
for (const tab of document.querySelectorAll('.tabs button')) {
  tab.addEventListener('click', () => {
    const mode = tab.dataset.mode;
    if (mode === 'drawing') setMode(mode);
    else goTo(mode === 'puzzle' ? query('input[name="puzzleKind"]:checked').value : TAB_SCREENS[mode]);
  });
}

// Perspective box in Show; orthographic when off
query('#perspectiveToggle').addEventListener('change', (event) => {
  rig.setProjection(event.target.checked ? 'persp' : 'ortho');
  view.setCamera(rig.camera);
});
const sectionPosition = query('#sectionPosition');
sectionPosition.max = String(SECTION_STEPS);
const readSection = () => ({
  on: query('#sectionToggle').checked,
  axis: query('input[name="sectionAxis"]:checked').value,
  share: sectionShare(Number(sectionPosition.value)),
});
for (const input of [query('#sectionToggle'), sectionPosition, ...document.querySelectorAll('input[name="sectionAxis"]')]) {
  input.addEventListener('input', () => section.set(readSection()));
}
section.set(readSection());
// Section tools follow the open tab's panel; Collection has none
const sectionTools = query('#sectionTools');
function placeSection(mode) {
  const slot = document.querySelector(`[data-section-slot="${mode}"]`);
  if (slot && sectionTools.parentElement !== slot) slot.append(sectionTools);
}
app.modeListeners.push(placeSection);
placeSection(app.mode);
setupPhysics(app, modules, query('#physicsToggle'));
// Physics lives in the Sandbox only; leaving it stops the run
app.modeListeners.push((mode) => {
  const physics = query('#physicsToggle');
  if (mode === 'generate' || !physics.checked) return;
  physics.checked = false;
  physics.dispatchEvent(new Event('change'));
});

const toggles = setupToggles();
app.toggles = toggles;
bindToggle(toggles, query('#effectsToggle'), { id: 'effects', on: true, lightOn: false });

// Effects turn and flow; reduced motion stays still
function applyEffects() {
  sharedUniforms.uEffects.value = toggles.get('effects') && !reducedMotion ? 1 : 0;
  view.requestRender();
}
toggles.watch('effects', applyEffects);
applyEffects();
view.onFrame(() => sharedUniforms.uEffects.value > 0 && (waterworks.flowing() || strings.flowing() || (!!app.structure && app.structure.modules.some((instance) => SPINNING.includes(instance.family)))));

// Stream, pours and junction boxes follow the structure and its analysis
app.structureListeners.push((result, phase) => {
  if (phase !== 'start') return;
  waterworks.setStream(result.stream || null);
  waterworks.setPours([]);
});
app.analysisListeners.push(() => waterworks.setPours(app.analysis && app.analysis.flows ? app.analysis.flows.pours || [] : []));
app.modeListeners.push(() => waterworks.setShown(app.mode !== 'drawing'));

// Decor shows on a finished, still structure only
let builtResult = null;
function refreshDecor() {
  const still = app.structure && builtResult === app.structure && app.analysis;
  decor.set(still ? decorItems(app.analysis, app.structure.modules, app.structure.seed) : []);
  decor.setShown(toggles.get('decor') && app.mode !== 'drawing' && !query('#physicsToggle').checked);
}
bindToggle(toggles, query('#decorToggle'), { id: 'decor', on: false });
toggles.watch('decor', refreshDecor);
app.analysisListeners.push(refreshDecor);
app.modeListeners.push(refreshDecor);
app.structureListeners.push((result, phase) => {
  builtResult = phase === 'ready' ? result : null;
  refreshDecor();
});
query('#physicsToggle').addEventListener('change', refreshDecor);

// Lines show with Show lines, while drawing, and always in a puzzle
// Plain lines (Arcology): no line colours, stripes or idle port rings
const plainLines = () => app.mode === 'arcology' && !!toggles.get('plainLines');
function linesShown() {
  return !!toggles.get('flows') || app.tool === 'line' || playing();
}
// Puzzle mode never wires on its own; the sandbox does
const autoLines = () => !playing();
// Today's and past Dailies keep their old power rule on screen too
const oldPowerNow = () => app.mode === 'puzzle' && !!app.puzzle && oldPowerFor(app.puzzle);
const oneFeedNow = () => app.mode === 'puzzle' && !!app.puzzle && oneFeedFor(app.puzzle);
// Shown water and power units: whole units in newer puzzles
const unitsNow = () => (app.mode === 'puzzle' && app.puzzle ? unitScaleFor(app.puzzle) : NO_SCALE);

// Collision context for drawing, made once per structure
let drawContext = { structure: null, context: null };
function contextNow() {
  if (drawContext.structure !== app.structure) drawContext = { structure: app.structure, context: stringContext(app.structure ? app.structure.modules : []) };
  return drawContext.context;
}
// Port stems, worked out once per structure
let stemCache = { context: null, bodies: [], stems: new Map() };
function stemOf(port) {
  const context = contextNow();
  if (stemCache.context !== context) stemCache = { context, bodies: worldBodies(app.structure ? app.structure.modules : [], context), stems: new Map() };
  const key = `${port.module}:${port.index}@${port.position.join(',')}`;
  if (!stemCache.stems.has(key)) stemCache.stems.set(key, portStem(port, stemCache.bodies));
  return stemCache.stems.get(key);
}

// Strings show on a finished, still structure only
function refreshFlows() {
  const still = app.structure && builtResult === app.structure && app.analysis && app.analysis.flows;
  const services = still ? app.analysis.flows.services : null;
  const { pipes, wires, lines, sheets, laundry, tarps } = services || {};
  const tipped = (list) => (list || []).map((string) => tipEnds(string, stemOf));
  strings.set(services ? { pipes: tipped(pipes), wires: tipped(wires), lines: tipped(lines), sheets, laundry, tarps } : {}, toggles.light, plainLines());
  strings.setShown(linesShown() && app.mode !== 'drawing' && !query('#physicsToggle').checked);
}
bindToggle(toggles, query('#flowsToggle'), { id: 'flows', on: false, remember: false });
toggles.register({ id: 'plainLines', on: false });
toggles.watch('flows', refreshFlows);
app.analysisListeners.push(refreshFlows);
app.modeListeners.push(refreshFlows);
app.structureListeners.push(() => refreshFlows());
query('#physicsToggle').addEventListener('change', refreshFlows);

// Time of day: light only, never power, water or checks
const nightLights = createNightLights(view, toggles.light);
let timeOfDay = TIMES[0];
let lightMotion = false;
const TIME_COPY = { day: COPY.timeDay, dusk: COPY.timeDusk, night: COPY.timeNight };
const timeSlider = query('#timeOfDay');
const savedTime = TIMES.indexOf(readSetting(TIME_SETTING, TIMES[0]));
timeSlider.value = String(Math.max(0, savedTime));
function applyTime() {
  timeOfDay = TIMES[Number(timeSlider.value)] || TIMES[0];
  document.body.dataset.time = timeOfDay;
  view.setTime(timeOfDay);
  sharedUniforms.uGlow.value = WINDOW_GLOW[timeOfDay];
  nightLights.setTime(timeOfDay);
  if (app.showroom) app.showroom.setTime(timeOfDay);
  for (const stop of document.querySelectorAll('.time-stop')) stop.classList.toggle('is-current', stop.dataset.stop === timeSlider.value);
  timeSlider.setAttribute('aria-valuetext', TIME_COPY[timeOfDay]);
}
timeSlider.addEventListener('input', () => {
  applyTime();
  writeSetting(TIME_SETTING, timeOfDay);
});
// A stop's label sets the slider there
for (const stop of document.querySelectorAll('.time-stop')) {
  stop.addEventListener('click', () => {
    timeSlider.value = stop.dataset.stop;
    timeSlider.dispatchEvent(new Event('input'));
  });
}
applyTime();
setupTimePopover(query('#timeButton'), query('#timePopover'));

// Windows, lamps and beacons follow each module's power
// While an edit is analysed, modules still standing keep their lights, so no window blinks
let shownLightMap = new Map();
function refreshLights() {
  const plan = app.analysis && app.analysis.lights;
  const still = plan && app.structure && builtResult === app.structure;
  shownLightMap = shownLights(plan, shownLightMap, app.structure ? app.structure.modules : []);
  modules.setLights(shownLightMap);
  nightLights.set(still ? plan : null);
  nightLights.setShown(app.mode !== 'drawing' && !query('#physicsToggle').checked);
  lightMotion = !!plan && (Object.values(plan.modules).some((entry) => entry.window[1] > 0) || plan.beacons.some((beacon) => beacon.lit));
}
app.analysisListeners.push(refreshLights);
app.modeListeners.push(refreshLights);
app.structureListeners.push(() => refreshLights());
query('#physicsToggle').addEventListener('change', refreshLights);
view.onFrame(() => lightMotion && sharedUniforms.uEffects.value > 0);

// Smoke, steam and droplets: Effects on, still structure, not Drawing
const particles = createParticles(view, toggles.light);
function refreshParticles() {
  const still = app.analysis && app.structure && builtResult === app.structure;
  particles.set(still ? app.analysis.emitters : null, still ? waterworks.falls() : []);
  particles.setShown(sharedUniforms.uEffects.value > 0 && app.mode !== 'drawing' && !query('#physicsToggle').checked);
}
app.analysisListeners.push(refreshParticles);
app.modeListeners.push(refreshParticles);
app.structureListeners.push(() => refreshParticles());

// Residents: pins and scores from their own worker
const residentMarks = createResidentMarks(view, reducedMotion);
const traitHighlight = createHighlight(view);
const scoreWorker = createWorkerClient(new URL('./workers/analysis.worker.js', import.meta.url));
// Floor rule of the signed-in account for a day; old-rule wording follows it
let floorUser = null;
const floorRuleFor = (day) => floorRuleOn(!!(floorUser && floorUser.oldFloor), typeof day === 'string' ? day : easternDate());
const floorRuled = (message) => {
  const rule = message.puzzle ? message.puzzle.floorRule || floorRuleFor(message.puzzle.date) : floorRuleFor(null);
  useOldFloorWords(rule !== FLOOR_RULES.covered);
  if (rule === FLOOR_RULES.covered) return message;
  return message.puzzle ? { ...message, puzzle: { ...message.puzzle, floorRule: rule } } : { ...message, floorRule: rule };
};
// Every score request carries the account's floor rule
const scorer = { ...scoreWorker, call: (message, onPart) => scoreWorker.call(floorRuled(message), onPart) };
// In a puzzle the shared puzzle rules score the layout, ids mapped both ways
async function scoreResidents(payload) {
  const puzzle = app.puzzle;
  if (!puzzle) return scorer.call({ kind: 'residents', ...payload });
  const { layout, toLayout, fromLayout } = layoutOf(payload.modules, payload.assignments, puzzle.site, payload.wiring);
  const preview = payload.preview ? { resident: payload.preview.resident, homes: payload.preview.homes.map((home) => toLayout.get(home) || home) } : null;
  const report = await scorer.call({ kind: 'puzzle', puzzle, layout, preview });
  const back = (home) => (home === null ? null : fromLayout.get(home) || home);
  const previews = Object.fromEntries(Object.entries(report.previews).map(([home, value]) => [back(Number(home)), value]));
  // An effect hate's source pieces map back too, for the card's trigger line
  const hatesBack = (hates) => hates.map((hate) => (hate.modules ? { ...hate, modules: hate.modules.map(back) } : hate));
  const evaluations = report.evaluations.map((entry) => ({ ...entry, home: back(entry.home), hates: entry.hates ? hatesBack(entry.hates) : entry.hates }));
  const details = Object.fromEntries(Object.entries(report.details || {}).map(([problem, detail]) => [problem, detail.module !== undefined ? { ...detail, module: back(detail.module) } : detail]));
  return { ...report, details, puzzle, layout, evaluations, previews, points: report.score ? report.score.points : 0, raw: report.score ? report.score.raw : 0 };
}
// The Arcology's homes take wards and packed rooms
const fitsHome = (instance, occupants) => (arcology ? arcology.fits(instance, occupants) : null);
// Arcology likes: a liked crop grown near home adds to the boost after scoring
const scoreWithLikes = (payload) => scoreResidents(payload).then((report) => (arcology && app.mode === 'arcology' ? arcology.withLikes(report, payload.modules) : report));
// Arcology Pins button hides or shows the home pins, on by default
toggles.register({ id: 'arcologyPins', on: true });
const pinsOn = () => app.mode !== 'arcology' || !!toggles.get('arcologyPins');
const residents = setupResidents(app, { marks: residentMarks, scorer: scoreWithLikes, wiring: () => builder.wiring(), fits: fitsHome, pinsOn });
app.residents = residents;
// A resident with an extra want moving in or out changes the shown flows
residents.onChange(() => {
  if (app.analysis && JSON.stringify(wantedNow()) !== shownWanted) rewire();
  // New scores may change a home's or a trigger piece's hate lines
  if (app.mode === 'arcology') showInspector();
});
// Trait or perk focus: modules lit up, level lines, light rings, routes, and the pins of the residents it reaches
function showFocus(focus) {
  traitHighlight.set(focus);
  residents.setFocus(focus ? focus.residents : []);
  const lit = new Set(focus ? focus.modules : []);
  for (const instance of app.structure ? app.structure.modules : []) modules.setState(instance.id, lit.has(instance.id) ? STATE_HIGHLIGHT : app.selection.includes(instance.id) ? STATE_SELECTED : STATE_NORMAL);
}

// A perk's range from each named resident's home, as its effect measures it; false when it has none (Run M13)
function showPerkReach(id, keys) {
  const placed = app.structure ? app.structure.modules : [];
  const byId = new Map(placed.map((instance) => [instance.id, instance]));
  const housed = residents.list().filter((record) => record.home !== null && byId.has(record.home)).map((record) => ({ key: record.id, at: byId.get(record.home), rarity: rarityOf(record), record }));
  const reaches = keys.map((key) => housed.find((entry) => entry.key === key)).filter(Boolean).map((resident) => {
    const values = ((resident.record.perks && resident.record.perks.perks) || []).find((perk) => perk.id === id);
    const reach = perkReach(id, values ? values.values : {}, resident, housed, placed);
    return reach ? { reach, home: resident.at } : null;
  }).filter(Boolean);
  if (reaches.length === 0) return false;
  showFocus(perkFocus(reaches));
  return true;
}

// Hovering a perk anywhere it is listed (cards, Active perks) shows its range until the hover ends
let perkHovered = null;
function perkHoverAt(target) {
  const element = target && target.closest ? target.closest('[data-perk][data-perk-of]') : null;
  if (element === perkHovered) return;
  if (perkHovered) showFocus(null);
  perkHovered = element && showPerkReach(element.dataset.perk, element.dataset.perkOf.split(',')) ? element : null;
}
document.addEventListener('pointerover', (event) => perkHoverAt(event.target));
document.addEventListener('focusin', (event) => perkHoverAt(event.target));
document.addEventListener('pointerleave', () => perkHoverAt(null));

const ragdoll = createRagdoll(reducedMotion);
const residentPanel = setupResidentPanel(app, residents, {
  fits: fitsHome,
  allow: (action) => !app.tutorial || app.tutorial.allow(action),
  // Arcology cards and drawer: rent while deployed, perk tags
  extraOf: (record) => {
    const info = arcology && app.mode === 'arcology' ? arcology.cardInfo(record) : null;
    // A Served by chip lights its amenity while hovered
    if (info) info.hover = (id) => { for (const instance of app.structure ? app.structure.modules : []) modules.setState(instance.id, instance.id === id ? STATE_HIGHLIGHT : app.selection.includes(instance.id) ? STATE_SELECTED : STATE_NORMAL); };
    return info;
  },
  select: (id) => select(id, false),
  face: (id) => {
    const box = modules.boxOf(id);
    if (box) rig.face(box);
  },
  // Arcology tray: frame a home, filter traits, Clear
  frame: (id) => {
    const box = modules.boxOf(id);
    if (box) rig.frame(box);
  },
  traitsOf: (record) => (arcology ? arcology.traitsOf(record) : { perk: false, like: false }),
  clearAll: () => (arcology ? arcology.clearResidents() : ''),
  idAt: (event) => picker.idAt(event),
  setState: (id, state) => modules.setState(id, state),
  canvas,
  // Trait focus: modules lit up, plus level lines, light rings and routes
  focus: (focus) => showFocus(focus),
  // A hovered perk line in the resident detail: its range in the scene (Run M13)
  perkFocus: (id, key) => showPerkReach(id, [key]),
  // Carrying a resident: the pin hides and the figure hangs from the cursor
  carry: (record) => {
    residents.hide(record.id);
    ragdoll.start(residents.figureOf(record), record.looks);
  },
  drop: () => {
    residents.hide(null);
    ragdoll.stop();
  },
  // Save resident: kept in the Collection's Residents section
  save: (record) => {
    if ((app.mode === 'puzzle' && app.world === 'daily') || app.mode === 'arcology') return '';
    if (!api.user()) {
      account.open('signin');
      return COPY.saveNeedsAccount;
    }
    const result = residentStore.add(record, Date.now(), app.mode === 'puzzle' && app.world !== 'sandbox' ? app.world : 'sandbox');
    residentArchive.refresh();
    if (!result.stored) return COPY.residentStoreFull;
    if (result.full) return COPY.residentStoreCapped;
    return result.added ? COPY.residentSaved : COPY.residentAlreadySaved;
  },
});

// Pins button state follows the saved toggle
const pinsButton = query('#residentPins');
function refreshPinsButton() {
  pinsButton.setAttribute('aria-pressed', String(!!toggles.get('arcologyPins')));
  residents.refresh();
}
pinsButton.addEventListener('click', () => toggles.set('arcologyPins', !toggles.get('arcologyPins')));
toggles.watch('arcologyPins', refreshPinsButton);
refreshPinsButton();

// Right-click picks up; Shift removes; drag pans
let rightDown = null;
canvas.addEventListener('pointerdown', (event) => {
  if (event.button === 2) rightDown = { x: event.clientX, y: event.clientY, time: performance.now() };
});
// Housed resident whose pin is under the pointer
function pinAt(event) {
  const rect = canvas.getBoundingClientRect();
  let best = null;
  for (const spot of residents.pinSpots()) {
    const ndc = new THREE.Vector3(...spot.point).project(rig.camera);
    const gap = Math.hypot(rect.left + ((ndc.x + 1) / 2) * rect.width - event.clientX, rect.top + ((1 - ndc.y) / 2) * rect.height - event.clientY);
    if (gap <= PIN_HIT_PX && (!best || gap < best.gap)) best = { id: spot.id, gap };
  }
  return best ? best.id : null;
}
// Arcology: a resident under the pointer shows their rarity ring
canvas.addEventListener('pointermove', (event) => {
  if (app.mode === 'arcology' && app.tool !== 'garden') residents.hover(pinAt(event));
});
canvas.addEventListener('contextmenu', (event) => {
  const start = rightDown;
  rightDown = null;
  // Tending: a still right click takes out a plant, nothing else
  if (garden && garden.active()) {
    if (quickClick(start, [event.clientX, event.clientY], performance.now(), RIGHT_TAP_MS, RIGHT_CLICK_SLOP_PX)) garden.rightClick(event);
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  if (lineTool.drawing()) {
    // A quick still click undoes a bend; a held or dragged right button only moves the camera
    if (quickClick(start, [event.clientX, event.clientY], performance.now(), RIGHT_TAP_MS, RIGHT_CLICK_SLOP_PX)) lineTool.rightClick();
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  if (builder.holding() || residentPanel.placing() !== null || app.mode === 'drawing' || app.mode === 'collection') return;
  if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > RIGHT_CLICK_SLOP_PX) return;
  // Shift takes the module away at once instead of carrying it
  if (event.shiftKey) {
    const id = picker.idAt(event);
    if (id) {
      builder.takeAway(id, { x: event.clientX, y: event.clientY });
      event.stopPropagation();
    }
    return;
  }
  // A port with a drawn line gives up that line's end
  if (lineTool.pickUp(event)) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  const pin = pinAt(event);
  if (pin !== null && residentPanel.move(pin)) {
    event.stopPropagation();
    return;
  }
  const id = picker.idAt(event);
  if (id && builder.lift(id)) event.stopPropagation();
});

// Strings again after a wiring change: the worker keeps the structure's graphs, so only routing reruns
let rewireToken = 0;
async function rewire() {
  const structure = app.structure;
  if (!structure || !app.analysis) return;
  const token = ++rewireToken;
  const started = performance.now();
  const effects = arcology && app.mode === 'arcology' ? arcology.buildEffects() : null;
  const want = shownWant();
  const report = await analyst.call({ kind: 'flows', modules: structure.modules, seed: structure.seed, wiring: builder.wiring(), auto: autoLines(), decor: !playing(), oldPower: oldPowerNow(), oneFeed: oneFeedNow(), effects, want }).catch(() => null);
  if (token !== rewireToken || app.structure !== structure || !report || !app.analysis) return;
  app.rewireWorkerMs = Math.round(performance.now() - started);
  app.rewireSolve = { ms: report.solveMs, reused: report.reused };
  app.analysis = freezeDeep({ ...app.analysis, flows: { ...app.analysis.flows, services: report.services }, lights: report.lights });
  const flows = app.analysis.flows;
  const shown = new Set(drawnPorts(flows.ports, flows.services));
  drawing.setServices(flows.services, flows.ports.filter((port) => playablePort(port) && !shown.has(port)));
  showInspector();
  for (const listener of app.analysisListeners) listener(app.analysis, structure);
  app.rewireMs = Math.round(performance.now() - started);
}

// Segment builds skip under reduced motion and Skip animation
const portMarks = createPortMarks(view, () => reducedMotion || query('#skipAnimation').checked);
const lineTool = setupLines(app, {
  canvas,
  allow: (action) => !app.tutorial || app.tutorial.allow(action),
  did: (action) => app.tutorial && app.tutorial.did(action),
  project: (point) => {
    const projected = new THREE.Vector3(...point).project(rig.camera);
    return [projected.x, projected.y];
  },
  eye: () => rig.camera.position.toArray(),
  picker,
  marks: portMarks,
  flows: () => app.analysis && app.analysis.flows,
  units: () => unitsNow(),
  modules: () => (app.structure ? app.structure.modules : []),
  // The Arcology's perks change wire reach, head and bends
  effects: () => (arcology && app.mode === 'arcology' ? arcology.buildEffects() : null),
  wiring: () => builder.wiring(),
  setWiring: (next) => (builder.setWiring(next) ? rewire() : Promise.resolve()),
  holdWiring: (next) => builder.holdWiring(next) && (rewire(), true),
  releaseWiring: () => builder.releaseWiring() && (rewire(), true),
  context: contextNow,
  stemOf,
  autoLines,
  // Puzzles always show ports; the sandbox only with Ports or Show lines on
  portsShown: () => (playing() || !!toggles.get('ports')) && app.tool !== 'garden',
  linesShown,
  plainLines,
  // Carrying a resident or a module: lines and ports stand aside
  blocked: () => residentPanel.placing() !== null || builder.carrying(),
  // Refused lines light their blocker; null puts every module back
  setStates: (map) => {
    for (const instance of app.structure ? app.structure.modules : []) modules.setState(instance.id, map && map.has(instance.id) ? map.get(instance.id) : app.selection.includes(instance.id) ? STATE_SELECTED : STATE_NORMAL);
  },
  onDrawing: (on) => {
    app.tool = on ? 'line' : null;
    if (on) {
      builder.cancel();
      residentPanel.cancel();
      modules.setGhost(null, false);
    }
    document.body.classList.toggle('wiring', on);
    refreshFlows();
  },
});
// Show lines: every port and line, from the action box or the L key; in the Arcology the same button is Plain lines
const showLinesButton = query('#showLines');
const lineToggle = () => (app.mode === 'arcology' ? 'plainLines' : 'flows');
function refreshShowLines() {
  const arc = app.mode === 'arcology';
  showLinesButton.textContent = arc ? COPY.plainLines : COPY.showLines;
  showLinesButton.title = arc ? COPY.plainLinesTitle : COPY.showLinesTitle;
  showLinesButton.setAttribute('aria-pressed', String(!!toggles.get(lineToggle())));
}
showLinesButton.addEventListener('click', () => {
  toggles.set(lineToggle(), !toggles.get(lineToggle()));
});
toggles.watch('flows', refreshShowLines);
toggles.watch('plainLines', refreshShowLines);
toggles.watch('plainLines', refreshFlows);
toggles.watch('plainLines', () => lineTool.render());
app.modeListeners.push(refreshShowLines);
toggles.watch('flows', () => lineTool.render());
bindToggle(toggles, query('#portsToggle'), { id: 'ports', on: false, remember: false });
toggles.watch('ports', () => lineTool.render());
app.modeListeners.push(() => lineTool.render());
app.selectListeners.push(() => lineTool.render());
// Puzzle selections start with Print closed; the sandbox gets its stored state back
const printDrawer = query('#printDrawer');
let lastSelected = null;
app.selectListeners.push((next) => {
  const id = next.length > 0 ? next[next.length - 1] : null;
  if (playing() && id !== null && id !== lastSelected) setDrawer(printDrawer, false);
  lastSelected = id;
});
app.modeListeners.push((mode) => {
  if (!PLAY_MODES.includes(mode)) setDrawer(printDrawer, storedOpen(printDrawer));
});
refreshShowLines();
window.addEventListener('keydown', (event) => {
  if (letterOf(event) !== 'l' || event.ctrlKey || event.metaKey || event.altKey || TYPING_TAGS.includes(event.target.tagName)) return;
  if (app.mode !== 'generate' && !playing()) return;
  toggles.set(lineToggle(), !toggles.get(lineToggle()));
  event.preventDefault();
});
function cutFromInspector(group) {
  const next = autoLines() ? cutLine(builder.wiring(), group.from, group.to, group.type, group.manual) : withCut(builder.wiring(), group.from, group.to, group.type, group.manual);
  if (builder.setWiring(next)) rewire();
}


// Layer shaders compile while the first build animation plays
let layersWarm = null;
function warmLayers() {
  if (!layersWarm) layersWarm = warmUp(view, rig.camera, [...strings.warm, ...waterworks.warm, ...particles.warm, ...nightLights.warm, ...decor.warm, ...residentMarks.warm]);
  return layersWarm;
}
app.structureListeners.push((result, phase) => {
  if (phase === 'start') warmLayers();
});
query('#physicsToggle').addEventListener('change', refreshParticles);
toggles.watch('effects', refreshParticles);
view.onFrame(() => particles.moving());

// Home resets the view, like a double click on empty space
window.addEventListener('keydown', (event) => {
  if (event.key !== 'Home' || app.mode === 'collection' || TYPING_TAGS.includes(event.target.tagName)) return;
  event.preventDefault();
  rig.home(false);
});

const exportWorker = createWorkerClient(new URL('./workers/export.worker.js', import.meta.url));
const exporter = setupExport(app, exportWorker, (fit) => {
  app.fit = fit;
  showInspector();
});
// Action box: Save to the Collection, or Duplicate as the placement tool
query('#saveModule').addEventListener('click', () => {
  const selected = selectedModule();
  if (selected) saveModule(selected);
});
query('#duplicateModule').addEventListener('click', () => {
  // Unselect drops the copy and the selection
  if (builder.duplicating()) {
    select(null, false);
    return;
  }
  const selected = selectedModule();
  if (!selected) return;
  if (app.mode !== 'generate' && !playing()) setMode(app.world === 'sandbox' ? 'generate' : app.world === 'arcology' ? 'arcology' : 'puzzle');
  builder.duplicate(selected);
});
builder.onDuplicate(refreshDuplicate);

// Collection page; Place in Build picks the module up on the main screen
const showroom = createShowroom(query('#showroom'), reducedMotion);
// Collection previews take the same time of day
app.showroom = showroom;
showroom.setTime(timeOfDay);
const residentStore = createResidentStore(browserStore, { removed: (record) => tombstones.add('residents', residentSyncId(record)), changed: syncChanged });
residentStore.load();
// Owned items live on the server; set up once the accounts client exists
let ownedArchive = null;
const ownedState = () => (ownedArchive ? ownedArchive.state() : { residents: [], caps: null });
const archive = setupArchive(app, {
  collectionPanel,
  moduleView: modules,
  showroom,
  residentCount: () => visitorsOf(residentStore.list()).length + (ownedArchive ? ownedArchive.count() : 0),
  onModule: () => residentArchive.leave(),
  exporter,
  readSetting,
  writeSetting,
  skinTargets: (key) => (arcology ? arcology.skinTargets(key) : Promise.resolve([])),
  applySkin: (base, key) => arcology && arcology.skinFromCollection(base, key),
  signedIn: () => !!api.user(),
  onPlace(entry) {
    setMode('generate');
    query('#buildDrawer').open = true;
    return builder.pickKey(entry.key);
  },
});
const residentArchive = setupResidentArchive(app, { store: residentStore, showroom, archive, owned: ownedState, housed: (onReady) => (arcology ? arcology.housedKeys(onReady) : new Set()), perksAt: (id) => (arcology ? arcology.perksAt(residentKey(String(id).replace(/^owned-/, ''))) : null), account: { user: () => api.user(), setAvatar: (avatar) => api.setAvatar(avatar) } });
archive.render();

// Puzzle tab: daily files and live puzzles come from their own worker
const puzzleWorker = createWorkerClient(new URL('./workers/puzzle.worker.js', import.meta.url));
// Spare puzzles build on their own worker, so a Daily or Arcology load never waits behind one
const spareWorker = createWorkerClient(new URL('./workers/puzzle.worker.js', import.meta.url));
// Loading card: generation, the site's build and shader warm-up fill its bar
const loadingCard = setupLoadingCard({ warm: () => warmLayers() });
loadingCard.setTab(app.mode === 'puzzle');
app.modeListeners.push((mode) => loadingCard.setTab(mode === 'puzzle'));
app.analysisListeners.push(() => {
  if (app.puzzle && app.mode === 'puzzle') loadingCard.built(app.puzzle);
});
// A blocked Submit lights the line it names; null clears only that light
let lineFlagged = false;
function flagLine(points) {
  if (points && points.length > 1) {
    portMarks.setSelected(points);
    lineFlagged = true;
  } else if (lineFlagged) {
    portMarks.setSelected(null);
    lineFlagged = false;
  }
}
// A new structure drops the light until the next report names a line again
app.structureListeners.push((result, phase) => {
  if (phase === 'start') flagLine(null);
});
const puzzle = setupPuzzle(app, {
  flagLine,
  builder,
  residents,
  moduleView: modules,
  showBuild,
  loader: (payload, onPart) => puzzleWorker.call(payload, onPart),
  spareLoader: (payload) => spareWorker.call(payload),
  onLoad: (phase, value) => {
    if (phase === 'open') {
      if (app.mode === 'puzzle') loadingCard.open(value);
    } else if (phase === 'tries') loadingCard.tries(value);
    else if (phase === 'arrived') loadingCard.arrived(value);
    else loadingCard.failed();
  },
  readSetting,
  writeSetting,
  storage: browserStore,
  onEmptySandbox: () => generateStructure(openingOptions(randomSeedText())),
  // A world with another plinth size refits the mesh and the camera
  plinthChanged: () => {
    if (view.fitPlinth()) rig.replinth();
  },
});
app.puzzleUi = puzzle;

// Screen point above a resident's home, for floating score changes
function screenOfResident(id) {
  const home = residents.homeOf(id);
  const box = home ? modules.boxOf(home.id) : null;
  if (!box) return null;
  const point = box.getCenter(box.min.clone());
  point.z = box.max.z;
  point.project(rig.camera);
  if (point.z > 1) return null;
  const rect = canvas.getBoundingClientRect();
  return [rect.left + ((point.x + 1) / 2) * rect.width, rect.top + ((1 - point.y) / 2) * rect.height];
}
const recordOf = (id) => residents.list().find((record) => record.id === id) || null;
setupScoreTab(app, residents, { recordOf, nameOf: residentPanel.nameOf, screenOf: screenOfResident });

// Results, streak, wins and the Infinite best stay in this browser
const puzzleStore = createPuzzleStore(browserStore);
puzzleStore.load();
// Signed in: the account's played, streak and wins from the server, never this device's count
let accountDailies = null;
// Today's Daily finished, on this device or on the account
const dailyDone = () => !!puzzleStore.daily(easternDate()) || (!!accountDailies && accountDailies.lastDaily === easternDate());
const accountListeners = [];
function puzzleStats(game) {
  if (game.kind === 'infinite') {
    const { played, best } = puzzleStore.infiniteStats();
    return [[COPY.resultsPlayed, played], [COPY.resultsBest, best ? `${best.percent}%` : '0%']];
  }
  if (api.user()) {
    if (!accountDailies) return [];
    const { played, streak, wins } = accountDailies.stats;
    const stored = accountDailies.recent.find((entry) => entry.puzzleId === game.puzzle.id);
    return [[COPY.resultsPlayed, played], [COPY.resultsStreak, streak], [COPY.resultsWins, wins], [COPY.resultsBest, stored ? `${stored.percent}%` : '0%']];
  }
  const { played, streak, wins } = puzzleStore.dailyStats(easternDate());
  const day = puzzleStore.daily(game.date);
  return [[COPY.resultsPlayed, played], [COPY.resultsStreak, streak], [COPY.resultsWins, wins], [COPY.resultsBest, day ? `${day.best.percent}%` : '0%']];
}

// Accounts: optional; the board needs one, nothing else does
const api = createApi(browserStore);
floorUser = api.user();
useOldFloorWords(floorRuleFor(null) !== FLOOR_RULES.covered);
api.onChange((user) => {
  floorUser = user;
  useOldFloorWords(floorRuleFor(null) !== FLOOR_RULES.covered);
});
const controlsSetting = createControlsSetting(api);
setupScreenControls(app, rig, controlsSetting);
// Animation replays: fake data only, so the reward and ownership endpoints are cut off here
const debugRoute = location.hash === DEBUG_HASH;
if (debugRoute) for (const name of DEBUG_OFFLINE) api[name] = async () => ({ ok: false, error: 'offline' });
if (moduleTestRoute) cutOffApi(api);
// Another player or signing out swaps the device lists; runs before sync
api.onChange((user) => {
  const scope = scopeOf(playerNumberOf(user));
  if (!browserStore.use(scope)) return;
  setSettingScope(scope);
  const claimed = claimHeld(deviceStore, scope, heldSettingKeys);
  refreshDrawers();
  tombstones.load();
  collection.load();
  residentStore.load();
  puzzleStore.load();
  puzzle.switchPlayer();
  collectionPanel.render();
  residentArchive.refresh();
  if (claimed) takeUnclaimed();
  if (user) offerGuestItems(user);
});

if (firstClaim) takeUnclaimed();

// Drawers show the stored state of the player now in scope
function refreshDrawers() {
  for (const drawer of document.querySelectorAll('details[data-drawer-key]')) {
    if (drawer.dataset.drawerSandbox === undefined || app.mode !== 'puzzle') setDrawer(drawer, storedOpen(drawer));
  }
}

// Items moved aside in Run F2R, owner unknown, join the account that took the held items
function takeUnclaimed() {
  const read = (key) => {
    try {
      return deviceStore.getItem(scopedKey(key, UNCLAIMED_SCOPE)) || '';
    } catch {
      return '';
    }
  };
  const designs = read(COLLECTION_KEY);
  const people = read(RESIDENTS_KEY) ? parseResidents(read(RESIDENTS_KEY)).records : [];
  if (designs) collection.merge(designs);
  const known = new Set(residentStore.list().map(residentSyncId));
  const room = Math.max(0, SYNC_CAPS.residents - residentStore.list().length);
  const fresh = people.filter((record) => !known.has(residentSyncId(record))).slice(0, room);
  if (fresh.length > 0) residentStore.replaceAll([...residentStore.list(), ...fresh]);
  try {
    if (designs) deviceStore.removeItem(scopedKey(COLLECTION_KEY, UNCLAIMED_SCOPE));
    if (fresh.length === people.length) deviceStore.removeItem(scopedKey(RESIDENTS_KEY, UNCLAIMED_SCOPE));
  } catch {
    // storage blocked: the unclaimed copies stay
  }
  collectionPanel.render();
  residentArchive.refresh();
  syncChanged();
}

// Guest store text, or empty when unreadable
function guestText(key) {
  try {
    return deviceStore.getItem(scopedKey(key, GUEST_SCOPE)) || '';
  } catch {
    return '';
  }
}

// Items saved while signed out are offered once, to the next account only
async function offerGuestItems(user) {
  const parsedModules = parseCollection(guestText(COLLECTION_KEY));
  const modules = parsedModules.ok ? parsedModules.entries : [];
  const people = guestText(RESIDENTS_KEY) ? parseResidents(guestText(RESIDENTS_KEY)).records : [];
  const offer = guestOffer(modules.map((entry) => entry.key), people.map(residentSyncId), offeredIds(deviceStore));
  const count = offer.collection.length + offer.residents.length;
  if (count === 0) return;
  markOffered(deviceStore, [...offer.collection, ...offer.residents]);
  const yes = await confirmAt(query('#profileButton'), COPY.guestMergeAsk(count), COPY.guestMergeOk);
  const now = api.user();
  if (!yes || !now || now.playerId !== user.playerId) return;
  const takenModules = new Set(offer.collection);
  const takenPeople = new Set(offer.residents);
  collection.merge(serializeCollection(modules.filter((entry) => takenModules.has(entry.key))));
  const known = new Set(residentStore.list().map(residentSyncId));
  const room = Math.max(0, SYNC_CAPS.residents - residentStore.list().length);
  const fresh = people.filter((record) => takenPeople.has(residentSyncId(record)) && !known.has(residentSyncId(record))).slice(0, room);
  if (fresh.length > 0) residentStore.replaceAll([...residentStore.list(), ...fresh]);
  try {
    deviceStore.setItem(scopedKey(COLLECTION_KEY, GUEST_SCOPE), serializeCollection(modules.filter((entry) => !takenModules.has(entry.key))));
    deviceStore.setItem(scopedKey(RESIDENTS_KEY, GUEST_SCOPE), serializeResidents(people.filter((record) => !takenPeople.has(residentSyncId(record)))));
  } catch {
    // storage blocked: guest copies stay, already marked offered
  }
  collectionPanel.render();
  residentArchive.refresh();
  syncChanged();
}
sendError = (entry) => api.sendFeedback(entry);
for (const entry of pendingErrors.splice(0)) sendError(entry).catch(() => {});
setupRecoveryCodes(api);
// Feedback names the part of the site the player was on
const feedbackTab = () => (titleScreen.isOpen() ? 'title' : app.mode);
const reportFeedback = () => openFeedback(api, { tab: feedbackTab() });
const account = setupAccount(api, { button: query('#profileButton'), panel: query('#accountPanel'), feedback: reportFeedback });
// First Daily result: a once-per-account note on signing residents
const firstDaily = createFirstDaily(api, deviceStore, () => (accountDailies ? accountDailies.stats.played : null));
const board = setupBoard(api, { section: query('#resultsBoard'), openProfile: (tab) => account.open(tab), onPosted: () => loadAccountDailies(), onReward: (reward, game) => {
  results.showReward(reward, game);
  firstDaily.maybeShow();
}, submission: (puzzle, layout) => scorer.call({ kind: 'submission', puzzle, layout }) });
ownedArchive = setupOwnedArchive(app, { api, archive, showroom, moduleView: modules, hooks: { leaveResident: () => residentArchive.leave(), changed: () => residentArchive.refresh(), openApplication: (reward) => openTenancy(reward), reducedMotion: () => reducedMotion, goArcology: () => setMode('arcology'), received: () => arcology.ownedChanged() } });
// Arcology tab: its own world in the puzzle machinery; the starter is laid out in the puzzle worker
arcology = setupArcology(app, {
  flagLine,
  designGone: (key) => !!tombstones.list('collection')[key],
  syncNow: () => (syncer ? syncer.run() : Promise.resolve()),
  api,
  puzzleUi: puzzle,
  builder,
  residents,
  collection,
  moduleView: modules,
  starter: (seed) => puzzleWorker.call({ kind: 'starter', seed }).catch(() => null),
  migrate: (plan, seed) => puzzleWorker.call({ kind: 'core', plan, seed }).catch(() => null),
  flows: () => (app.analysis ? app.analysis.flows : null),
  // The filed plans scored apart from the plan on show
  scoreLayout: (puzzle, layout) => scorer.call({ kind: 'puzzle', puzzle, layout }),
  // A name in the unfiled list or a perk line acts as a press on that resident's drawer card
  pressResident: (id) => {
    const record = residents.list().find((entry) => entry.id === id);
    if (record) residentPanel.reveal(record);
  },
  select: (id) => select(id, false),
  selected: selectedModule,
  goArcology: () => setMode('arcology'),
  // Housed and on notice update the inspector rows in place
  countsChanged(counts) {
    const list = query('.inspector-counts');
    if (list) showCounts(list, counts);
  },
  test: moduleTestRoute ? moduleTestOptions : null,
});
app.analysisListeners.push(() => arcology.refreshSupply());
// Plants on the plots, swaying with Effects on; the light preset draws simpler ones
const plants = createPlants(view, toggles.light);
// Props round the plot beds; the light preset draws fewer
const bedClutter = createBedClutter(view, toggles.light);
const hydroLights = createHydroLights(view);
const HYDRO_PLOTS = ['hydro', 'hydrofull']; // plots that show a light when powered (Run M8)
// Hydroponics with power, fitted as drawn; a light is visual only
function poweredHydros(modules) {
  const power = app.analysis && app.analysis.flows && app.analysis.flows.services ? app.analysis.flows.services.power : null;
  if (!power || !Array.isArray(power.powered)) return [];
  const on = new Set(power.powered);
  const beds = bridgeBeds(modules);
  return withLooks(modules).filter((instance) => HYDRO_PLOTS.includes((basicPlotOf(instance) || {}).plot) && on.has(instance.id)).map((instance) => withBridgeFields(instance, beds.get(instance.id)));
}
view.onFrame(() => plants.swaying());
// Farming corner: the notebook opens the Field Journal, the trowel Garden mode
const farmCorner = setupFarmCorner({ host: document.body });
const gardenButton = farmCorner.trowel;
garden = setupGarden(app, {
  canvas,
  rig,
  moduleView: modules,
  picker,
  plants,
  button: gardenButton,
  states: { normal: STATE_NORMAL, selected: STATE_SELECTED, focus: STATE_GARDEN_FOCUS, plot: STATE_GARDEN_PLOT, rest: STATE_GARDEN_REST },
  farm: () => arcology.farm,
  changed: () => arcology.gardenChanged(),
  claim: (instance, index) => arcology.claim && arcology.claim(instance, index),
  likedBy: (crop) => arcology.likedBy(crop),
  select: (id) => select(id, false),
  busy: () => builder.holding() || builder.carrying() || residentPanel.placing() !== null || lineTool.drawing(),
  // Normal drawers slide off while tending
  drawers: ['#leftColumn', '#rightColumn', '.legend', '#leftTab', '#rightTab'].map(query).filter(Boolean),
  reducedMotion: () => reducedMotion,
  // Spotlight on: fades in on the bed's box, its plinth pool to reach; off: fades out, then restore runs
  dim: (on, box, restore, reach = 0) => {
    residentMarks.setShown(!on && app.mode !== 'drawing' && pinsOn());
    lineTool.render();
    if (box) box.getCenter(sharedUniforms.uFocusAt.value);
    if (on) sharedUniforms.uFocusReach.value = reach;
    focusGoal = on ? 1 : 0;
    focusDone = on ? null : restore || null;
    view.requestRender();
  },
});
// Spotlight fade, in step with the camera glide
let focusGoal = 0;
let focusDone = null;
view.onFrame((delta) => {
  const now = sharedUniforms.uFocus.value;
  if (now === focusGoal) return false;
  const step = reducedMotion ? 1 : (delta * 1000) / GARDEN_FOCUS.fadeMs;
  sharedUniforms.uFocus.value = focusGoal > now ? Math.min(focusGoal, now + step) : Math.max(focusGoal, now - step);
  if (sharedUniforms.uFocus.value === 0 && focusDone) {
    focusDone();
    focusDone = null;
  }
  return true;
});
gardenButton.addEventListener('click', () => {
  if (garden.active()) garden.leave();
  else if (farmCorner.empty()) farmCorner.nudge();
  else garden.enter(app.selection.length === 1 ? app.selection[0] : null);
});
// Field Journal: a panel in the Arcology and a section in the Collection
setupJournal(app, {
  button: farmCorner.notebook,
  section: query('#fieldJournal'),
  crops: () => (api.user() && arcology.state() ? arcology.farm.crops() : null),
  load: () => (api.user() ? arcology.load({ show: false }) : Promise.resolve()),
  onChange: (listener) => arcology.farm.onChange(listener),
  likedBy: (crop) => arcology.likedBy(crop),
  reducedMotion: () => reducedMotion,
});
// Plants follow the garden store, the plan and the mode
function refreshPlants() {
  const here = app.mode === 'arcology' && arcology.here() && app.structure;
  plants.set(here ? arcology.farm.plantsOf(app.structure.modules) : []);
  plants.setShown(!!here && app.mode !== 'drawing');
  bedClutter.set(here ? app.structure.modules : []);
  bedClutter.setShown(!!here && app.mode !== 'drawing');
  hydroLights.set(here ? poweredHydros(app.structure.modules) : []);
  hydroLights.setShown(!!here && app.mode !== 'drawing');
  farmCorner.setEmpty(!here || !app.structure.modules.some(isPlot));
  garden.refresh();
  view.requestRender();
}
arcology.farm.onChange(() => {
  refreshPlants();
  if (!garden.active()) showInspector();
});
app.structureListeners.push(() => refreshPlants());
app.analysisListeners.push(() => refreshPlants());
// Growth moves the plants on between saves; a liked crop coming ripe scores residents again
let ripeLikes = '';
setInterval(() => {
  if (!(app.mode === 'arcology' && arcology.here() && app.structure && app.structure.modules.some(isPlot))) return;
  refreshPlants();
  const ripe = arcology.likesRipe(app.structure.modules);
  if (ripe !== ripeLikes) {
    ripeLikes = ripe;
    residents.setRecords(residents.list());
  }
}, GARDEN_TICK_MS);
app.modeListeners.push(() => {
  if (app.mode !== 'arcology') garden.leave();
  refreshPlants();
});
// The account's Daily stats; device days it never stored are dropped
async function loadAccountDailies() {
  const user = api.user();
  if (!user) {
    accountDailies = null;
    for (const listener of accountListeners) listener(null);
    return;
  }
  const result = await api.profile(user.playerId);
  const now = api.user();
  if (!result.ok || !now || now.playerId !== user.playerId) return;
  const { stats, recent } = result.data;
  accountDailies = { stats, recent, lastDaily: result.data.lastDaily };
  puzzleStore.dropUnstored(recent.map((entry) => entry.date), stats.played <= recent.length);
  results.refreshStats();
  for (const listener of accountListeners) listener(accountDailies);
}
api.onChange(() => loadAccountDailies());
api.onChange(() => residentArchive.render());
// Profile and boards pop-ups from the hash, over the app
const pages = setupPages({
  profile: setupProfilePage(api, { page: query('#profilePage'), close: () => pages.close() }),
  boards: setupBoardsPage(api, { page: query('#boardsPage'), close: () => pages.close(), openSignIn: () => account.open('signin') }),
  settings: setupSettingsPage(api, { page: query('#settingsPage'), close: () => pages.close(), openSignIn: () => account.open('signin'), controls: controlsSetting }),
  friends: setupFriendsPage(api, { page: query('#friendsPage'), close: () => pages.close(), openSignIn: () => account.open('signin') }),
  onOpen: () => account.close(),
});
pages.apply();
syncer = setupSync(api, {
  collection,
  residentStore,
  tombstones,
  onApplied() {
    collectionPanel.render();
    residentArchive.refresh();
  },
});

// Submit records the result and opens the results sheet for a valid layout
const results = setupResults(app, {
  recordOf,
  nameOf: residentPanel.nameOf,
  portrait: residentPanel.portrait,
  showPar: puzzle.showPar,
  // Par's own breakdown, scored by the same rules
  parReport: (shownPuzzle) => scorer.call({ kind: 'puzzle', puzzle: shownPuzzle, layout: shownPuzzle.par.layout, preview: null }),
  hidePar: puzzle.hidePar,
  stats: puzzleStats,
  // The Daily's application from the server, when signed in
  async loadReward(game) {
    if (!api.user() || !game.date) return null;
    const result = await api.reward(game.date);
    return result.ok && result.data.reward && result.data.reward.date === game.date ? result.data.reward : null;
  },
  openApplication: (reward, game, points, envelope) => openTenancy(reward, game, points, envelope),
  reducedMotion: () => reducedMotion,
});

// Move-in moment after an Accept: the player's avatar and the new resident dap up
function playMoveIn(row, record) {
  const user = api.user();
  const resident = record || { looks: row.looks, name: row.name, rarity: row.rarity };
  return playMoveInMoment({
    name: row.name,
    view: (canvas) => createMoveInView(canvas, { left: avatarFigure(user && user.avatar).figure, right: residents.figureOf({ ...resident, rarity: row.rarity }) }),
    duration: MOVE_IN_MS,
    burstAt: MOVE_IN_BUMP_MS,
    reducedMotion,
  });
}

// Tenancy Application pop-up from the results or the Collection
function openTenancy(reward, game = null, points = null, envelope = null) {
  const puzzleRecord = (id) => (game && game.puzzle ? game.puzzle.residents.find((resident) => resident.id === id) : null);
  let current = reward;
  openApplication(reward, {
    points,
    envelope,
    hooks: {
      player: () => {
        const user = api.user();
        return user ? { name: user.username, playerId: user.playerId, signature: user.signature || null } : null;
      },
      portrait: (row) => residentPanel.portrait(puzzleRecord(row.id) || { looks: row.looks, name: row.name, rarity: row.rarity }),
      async accept(id) {
        const result = await api.pickReward(current.date, id);
        if (result.ok) {
          current = { ...current, picked: id };
          results.rewardChanged(current);
          ownedArchive.load();
          arcology.ownedChanged();
        }
        return result;
      },
      moveIn: (row) => playMoveIn(row, puzzleRecord(row.id)).done,
      // Fades to black over the form, then opens the reveal
      openDelivery(id, closeForm) {
        darkenScreen();
        setTimeout(() => {
          if (closeForm) closeForm();
          results.close();
          setMode('collection');
          ownedArchive.openDelivery(id);
        }, reducedMotion ? 0 : REVEAL_DARK_MS);
      },
      reducedMotion: () => reducedMotion,
    },
  });
}
loadAccountDailies();
// Today's Daily done: the puzzle panel counts down to the next one
const completeLine = query('#puzzleComplete');
const completeClock = createDailyClock({
  onTick: (time) => { completeLine.textContent = COPY.puzzleComplete.replace('{time}', time); },
  onEnd: () => refreshComplete(),
});
function refreshComplete() {
  const show = app.mode === 'puzzle' && query('input[name="puzzleKind"][value="daily"]').checked && dailyDone();
  completeLine.hidden = !show;
  if (show) completeClock.start();
  else completeClock.stop();
}
app.modeListeners.push(refreshComplete);
accountListeners.push(refreshComplete);
for (const input of document.querySelectorAll('input[name="puzzleKind"]')) input.addEventListener('change', refreshComplete);
puzzle.submit.addEventListener('click', () => {
  const report = residents.report();
  // The tutorial's Check scores for its step and records nothing
  if (app.tutorial) {
    app.tutorial.check(report);
    return;
  }
  if (!app.game || !report || !report.valid || report.puzzle !== app.puzzle) return;
  residentPanel.cancel();
  const game = app.game;
  const saved = game.kind === 'daily' ? puzzleStore.recordDaily(game.date, report.score, game.ranked) : puzzleStore.recordInfinite(game.seed, report.score);
  // Signed in stats wait for the server's answer
  if (game.kind === 'daily' && api.user()) accountDailies = null;
  results.open(report, game, saved.stored ? '' : COPY.resultsSaveFailed);
  refreshComplete();
  // Only a Daily goes to the server; Infinite stays on this device
  if (game.kind === 'daily') board.post(game, report);
});
puzzle.onGame(() => {
  results.close();
  board.clear();
});
// Reset puzzle: the starting site, tray and residents, after a confirm
const resetButton = query('#puzzleReset');
resetButton.addEventListener('click', async () => {
  if (!app.game || !(await confirmAt(resetButton, COPY.confirmReset, COPY.resetPuzzle))) return;
  residentPanel.cancel();
  puzzle.restart();
});

const generatePanel = setupGenerate(query('#generateForm'), query('#skipAnimation'), generateStructure);
// Budget: Build's cap and the module count follow the control
const syncBudget = (budget) => {
  builder.setCap(placeCap(budget));
  generatePanel.showCount(app.structure ? app.structure.modules.length : 0);
};
generatePanel.onBudget(syncBudget);
syncBudget(generatePanel.readBudget());
app.structureListeners.push((result, phase) => {
  if (phase === 'ready') generatePanel.showCount(result.modules.length);
});

// Back to the tab of the last visit, unless a shared link names a structure
const lastMode = readSetting(MODE_SETTING, 'generate');
const lockedMode = ACCOUNT_MODES.includes(lastMode) && !api.user();
if (!location.search && lastMode !== 'generate' && MODES.includes(lastMode) && !lockedMode) setMode(lastMode);

// Collection locked while signed out; signing out there goes back to the sandbox
function lockCollection() {
  const locked = !api.user();
  for (const mode of ACCOUNT_MODES) {
    const tab = query(`.tabs button[data-mode="${mode}"]`);
    tab.classList.toggle('is-locked', locked);
    tab.querySelector('.tab-lock')?.remove();
    if (locked) tab.append(lockIcon('tab-lock'));
    tab.title = locked ? (mode === 'collection' ? COPY.collectionLocked : COPY.arcologyLocked) : '';
  }
  if (locked && ACCOUNT_MODES.includes(app.mode)) setMode('generate');
}
lockCollection();
api.onChange(lockCollection);

// Residents and Build share the left column's height; Build always shows a full row
for (const column of ['#leftColumn', '#rightColumn']) grabScrollbar(query(column));
setupDrawerFit(query('#leftColumn'), ['#residentsDrawer', '#buildDrawer'], { keepRow: ['#buildDrawer'], keepCard: ['#residentsDrawer'], squeeze: ['#arcologyPerks .perk-lines'], equal: ['#residentsDrawer', '#buildDrawer'] });

// Title screen on every fresh load, except profile and boards links
let afterSignIn = null;
const titleScreen = setupTitleScreen(api, {
  screen: query('#titleScreen'),
  reducedMotion: () => reducedMotion,
  hooks: {
    today: () => easternDate(),
    accountDailies: () => accountDailies,
    dailyDone: () => dailyDone(),
    daily: () => goTo('daily'),
    arcology: () => goTo('arcology'),
    howToPlay: () => goTo('howto'),
    collection: () => goTo('collection'),
    // Signed in, the player button opens the profile sheet over the title
    profile() {
      const user = api.user();
      if (user) location.hash = playerHash(user.playerId);
    },
    afterSignIn(then) {
      afterSignIn = then;
    },
  },
});
accountListeners.push(() => titleScreen.render());

// Phones get a paper card instead of the game
const coarsePointer = window.matchMedia('(pointer: coarse)');
const phoneCard = setupPhoneCard({
  host: query('#phoneCard'),
  hooks: {
    small: () => isSmallTouch({ coarse: coarsePointer.matches, width: window.innerWidth, height: window.innerHeight }),
    mode: () => app.mode,
    titleOpen: () => titleScreen.isOpen(),
    user: () => api.user(),
    boards: () => { location.hash = boardsHash(); },
    profile: () => { location.hash = playerHash(api.user().playerId); },
    signIn: () => account.open('signin'),
    feedback: reportFeedback,
  },
});
app.modeListeners.push(() => phoneCard.update());

// How to play: the lesson menu
const chapterIndex = (id) => BASICS_TUTORIAL.chapters.findIndex((chapter) => chapter.id === id);
const tutorial = setupTutorial({
  hooks: {
    lessons: {
      list: () => BASICS_LESSONS.map((lesson) => ({ ...lesson, topics: lesson.chapters.map((id) => BASICS_TUTORIAL.chapters[chapterIndex(id)].title) })),
      state: (index) => lessonState(readProgress(), BASICS_LESSONS[index]),
      start: (index, origin) => startLesson(index, origin),
    },
  },
});
const dailyChosen = () => query('input[name="puzzleKind"][value="daily"]').checked;
// Guided tutorial in the game, on its own puzzle world
const tutorialSession = createTutorialSession(app, {
  puzzleUi: puzzle,
  builder,
  residents,
  rig,
  modules,
  canvas,
  lines: lineTool,
  select: (id) => select(id, false),
  setMode,
  hideTitle: () => {
    if (titleScreen.isOpen()) titleScreen.hide();
  },
  idAt: (event) => picker.idAt(event),
  placing: () => residentPanel.placing(),
  checkLabel: { label: TUTOR_COPY.check, blocked: TUTOR_COPY.checkBlocked, ready: TUTOR_COPY.checkReady },
  copy: TUTOR_COPY,
  // Tutorial 3D focus: boxes kept in full colour, the rest faded by amount
  sceneFocus: (boxes, amount) => {
    sharedUniforms.uTutor.value = boxes.length > 0 ? amount : 0;
    sharedUniforms.uTutorMin.value.forEach((corner, index) => (boxes[index] ? corner.fromArray(boxes[index][0]).subScalar(TUTOR_FOCUS.padMm) : corner.set(1, 1, 1)));
    sharedUniforms.uTutorMax.value.forEach((corner, index) => (boxes[index] ? corner.fromArray(boxes[index][1]).addScalar(TUTOR_FOCUS.padMm) : corner.set(-1, -1, -1)));
    view.requestRender();
  },
});
app.tutorialSession = tutorialSession;
// Starts a lesson where it was left, on its own run; origin: where Exit returns
function startLesson(index, origin = 'menu') {
  const lesson = BASICS_LESSONS[index];
  const run = lessonTutorial(index);
  const at = chapterStarts(flattenChapters(run.chapters))[lessonResume(readProgress(), lesson)];
  markLessonStarted(lesson.id);
  tutorialSession.start(run, {
    at,
    onChapter: (chapter) => markChapter(chapter.id),
    onFinish: () => {
      markChapter(lesson.chapters[lesson.chapters.length - 1]);
      markLessonDone(lesson.id);
      if (index !== BASICS_LESSONS.length - 1) return;
      markFinished();
      // The account keeps it too, for every device
      if (api.user() && !api.user().tutorialSeen) api.markTutorial();
    },
    onExit: (reason) => leaveLesson(reason, origin, index),
  });
}
// After a lesson: the next one, the lesson menu, today's Daily, or back where it started
function leaveLesson(reason, origin, index) {
  // Restarted, or left for another screen that loads itself
  if (reason === 'restart' || reason === 'leave') return;
  if (reason === 'next' && index + 1 < BASICS_LESSONS.length) {
    startLesson(index + 1, origin);
    return;
  }
  if (reason === 'daily') {
    goTo('daily');
    return;
  }
  if (origin === 'menu') titleScreen.show();
  else setMode('puzzle');
  if (reason === 'lessons') tutorial.show({ origin });
}
// A Daily played on this device or the account; null while the account's list loads
function dailyPlayed() {
  if (puzzleStore.dailyStats(easternDate()).played > 0) return true;
  if (!api.user()) return false;
  return accountDailies ? accountDailies.stats.played > 0 : null;
}
// First Daily: the tutorial is offered once, before any Daily is played
const offerTutorial = () => {
  if (app.mode !== 'puzzle' || app.tutorial || titleScreen.isOpen() || phoneCard.isShown() || tutorial.isOpen() || !dailyChosen()) return;
  const played = dailyPlayed();
  const progress = readProgress();
  if (api.user() && api.user().tutorialSeen) progress.finished = true;
  if (played === null || !offerDue({ dailyPlayed: played, progress })) return;
  markBasicsOffered();
  showBasicsOffer({ copy: TUTOR_COPY.offer, onStart: () => startLesson(0, 'daily'), onSkip: () => {} });
};
app.modeListeners.push(offerTutorial);
for (const input of document.querySelectorAll('input[name="puzzleKind"]')) input.addEventListener('change', offerTutorial);
query('#puzzleHowTo').addEventListener('click', () => goTo('howto'));
api.onChange(() => phoneCard.update());
window.addEventListener('resize', () => phoneCard.update());
api.onChange((user) => {
  if (!user) afterSignIn = null;
  if (user && (afterSignIn === 'collection' || afterSignIn === 'arcology') && titleScreen.isOpen()) {
    const next = afterSignIn;
    afterSignIn = null;
    account.close();
    goTo(next);
  }
});
query('#wordmarkButton').addEventListener('click', () => goTo('title'));

// A player without a picked signature picks one: right after sign up, or at the next sign in
let signing = false;
api.onChange((user) => {
  if (!user || !user.signPrompt || signing) return;
  signing = true;
  openSignaturePicker({ username: user.username, save: (choice) => api.saveSignature(choice) }).finally(() => {
    signing = false;
  });
});

// One switch for every screen: the old one is unloaded first, then the target loads its own state
function goTo(screen) {
  const now = { lesson: !!app.tutorial, lessons: tutorial.isOpen(), signIn: !query('#accountPanel').hidden, title: titleScreen.isOpen() };
  for (const [step, value] of screenSteps(now, screen, { signedIn: !!api.user() })) {
    if (step === 'stopLesson') {
      tutorialSession.stop('leave');
      app.tutorial = null;
    } else if (step === 'closeLessons') tutorial.close();
    else if (step === 'closeSignIn') account.close();
    else if (step === 'showTitle') {
      titleScreen.show();
      phoneCard.update();
    } else if (step === 'hideTitle') {
      if (titleScreen.isOpen()) titleScreen.hide();
    } else if (step === 'openLessons') tutorial.show({ origin: value });
    else if (step === 'startLesson') startLesson(0, value);
    else if (step === 'openSignIn') account.open('signin');
    else if (step === 'kind') {
      const input = query(`input[name="puzzleKind"][value="${value}"]`);
      if (!input.checked) {
        input.checked = true;
        input.dispatchEvent(new Event('change'));
      }
    } else if (step === 'mode') setMode(value);
  }
}
if (debugRoute) import('./ui/debugpage.js').then(({ openDebugPage }) => openDebugPage({
  cardPortrait: (record) => cardPortraitOf(figureKey(record), residents.figureOf(record)),
  playMoveIn: (row) => playMoveIn(row, null),
  revealPiece(piece) {
    setMode('collection');
    ownedArchive.reveal(piece);
  },
  reducedMotion: () => reducedMotion,
}));
else if (moduleTestRoute) import('./ui/moduletest.js').then(({ openModuleTest }) => {
  // The last time the scene finished showing a structure, for timings
  app.structureListeners.push((result, phase) => { if (phase === 'ready') window.moduleTestReady = { at: performance.now(), modules: result.modules.length }; });
  openModuleTest({ options: moduleTestOptions, reset: (plan) => arcology.testReset(plan), changed: () => arcology.testChanged(), select: (id) => select(id, false), place: (instance) => builder.placeAt(instance), frame: (id) => { const box = modules.boxOf(id); if (box) rig.frame(box); return !!box; } });
  setMode('arcology');
});
else if (!parseRoute(location.hash)) titleScreen.show({ animate: true });
phoneCard.update();
// Start up done: the paper cover lifts
document.body.classList.remove('is-booting');
