import { PIECE_ID_BASE, PUZZLE_WEEK } from '../config.js';
import { COPY } from './copy.js';
import { introLines } from './puzzleintro.js';
import { makeThumb } from './collection.js';
import { confirmAt } from './confirm.js';
import { puzzleStart, trayLeft, submitStatus, layoutOf } from '../core/puzzleplay.js';
import { PROGRESS_KEY, progressRecord, parseProgress, progressFor, restoreProgress } from '../core/puzzlestore.js';
import { assignmentsOf } from '../core/roster.js';
import { easternDate } from '../core/daily.js';
import { staleDaily } from '../core/screens.js';
import { layoutModules, anchorIds } from '../core/puzzle.js';
import { setPlinth } from '../core/grid.js';
import { FAMILIES } from '../core/catalog.js';
import { emptyWiring, parseWiring } from '../core/wiring.js';

// The site's own lines, as the puzzle arrives
const siteWiring = (puzzle) => parseWiring(puzzle.wires) || emptyWiring();
import { streamFrom } from '../core/stream.js';
import { randomSeedText } from '../core/rng.js';
import { variantKey } from '../core/grid.js';

const KINDS = ['daily', 'infinite']; // puzzle worlds beside the sandbox
const KIND_SETTING = 'arco.puzzle.kind'; // remembered puzzle type
const SPARE_DELAY_MS = 4000; // wait after boot before making spare puzzles
const SANDBOX = 'sandbox'; // the Generate world
const TIP_TAP_MS = 2400; // a tap shows Submit's tooltip this long
const WEEK_SETTING = 'arco.puzzle.week'; // remembered Infinite weekday, or any
const ANY_WEEK = 'any'; // Infinite picks a weekday from its seed

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// Fresh build state for a puzzle: anchors locked, masks kept, pieces from 1000, wiring as stored
const startBuild = (puzzle, modules, wiring = emptyWiring()) => ({
  modules,
  wiring,
  undoStack: [],
  redoStack: [],
  cap: Infinity,
  stream: streamFrom(puzzle.stream),
  rules: { locked: new Set(anchorIds(puzzle.site)), keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true },
});
const EMPTY_BUILD = { modules: [], undoStack: [], redoStack: [], cap: Infinity, stream: null, rules: { locked: new Set(), keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true } };

// Puzzle tab: Daily and Infinite worlds parked beside the sandbox
// hooks: builder, residents, moduleView, showBuild(list), loader({kind, seed}, onPart), readSetting, writeSetting, storage, onEmptySandbox(),
// onLoad(phase, value): open with the kind, tries while generating, arrived with the game, failed
// A blocked check in words: the rule and the line or module it fails on
export function problemText(state) {
  if (!state || !state.problem) return '';
  const plain = COPY.puzzleProblems[state.problem] || state.problem;
  const template = COPY.puzzleProblemDetails[state.problem];
  const detail = state.detail;
  if (!template || !detail) return plain;
  const name = detail.family && FAMILIES[detail.family] ? FAMILIES[detail.family].label.toLowerCase() : '';
  const rule = (COPY.wireReasons[detail.reason] || detail.reason || '').toLowerCase();
  return template.replace(/\{(\w+)\}/g, (match, key) => String({ type: COPY.wireTypes[detail.type] || COPY.wireTypes.line, number: (detail.index || 0) + 1, rule, name, reason: (detail.reason || '').toLowerCase() }[key] ?? match));
}

// Submit's label: plain, or why it is locked, naming the failing check
export function submitLabel(report, showingPar = false) {
  const problem = report && !report.valid && !showingPar ? submitStatus(report).problem : null;
  const reason = problem ? COPY.puzzleProblems[problem] || problem : '';
  return reason ? { text: COPY.puzzleSubmitBlocked.replace('{reason}', reason.charAt(0).toLowerCase() + reason.slice(1)), blocked: true } : { text: COPY.puzzleSubmit, blocked: false };
}

export function setupPuzzle(app, hooks) {
  const query = (selector) => document.querySelector(selector);
  const intro = query('#puzzleIntro');
  const newButton = query('#puzzleNew');
  const submit = query('#puzzleSubmit');
  const check = query('#puzzleCheck');
  // Touch has no hover: a tap on Submit shows its tooltip for a moment
  const submitWrap = query('#puzzleSubmitWrap');
  let tipTimer = 0;
  submitWrap.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch') return;
    submitWrap.classList.add('tip-shown');
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => submitWrap.classList.remove('tip-shown'), TIP_TAP_MS);
  });
  const parked = new Map();
  const games = new Map();
  const thumbs = new Map();
  const loading = new Map();
  const gameListeners = [];
  app.world = SANDBOX;
  app.puzzle = null;
  app.game = null;
  app.showingPar = false;

  const kindNow = () => query('input[name="puzzleKind"]:checked').value;
  // Infinite weekday picker: any, or one weekday's difficulty
  const weekPick = query('#puzzleWeek');
  const weekWrap = query('#puzzleWeekWrap');
  weekPick.replaceChildren(new Option(COPY.puzzleWeekAny, ANY_WEEK), ...COPY.puzzleWeekdays.map((day, index) => new Option(day, String(index))));
  const storedWeek = hooks.readSetting(WEEK_SETTING, ANY_WEEK);
  weekPick.value = storedWeek === ANY_WEEK || PUZZLE_WEEK[Number(storedWeek)] ? storedWeek : ANY_WEEK;
  const weekNow = () => (weekPick.value === ANY_WEEK ? null : Number(weekPick.value));
  const missing = new Set();
  // Layouts in progress, one per kind, kept across reloads
  const readProgress = () => {
    try {
      return parseProgress(hooks.storage.getItem(PROGRESS_KEY));
    } catch {
      return { daily: null, infinite: null };
    }
  };
  let progress = readProgress();
  function saveProgress() {
    const game = app.game;
    if (!game || app.showingPar || app.world !== game.kind) return;
    const build = hooks.builder.snapshot();
    const { layout } = layoutOf(build.modules, assignmentsOf(hooks.residents.list()), game.puzzle.site, build.wiring);
    progress = { ...progress, [game.kind]: progressRecord(game, layout) };
    try {
      hooks.storage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    } catch {
      // Storage full or blocked: the layout lasts until the page closes
    }
  }
  const saved = hooks.readSetting(KIND_SETTING, 'daily');
  if (KINDS.includes(saved)) query(`input[name="puzzleKind"][value="${saved}"]`).checked = true;

  // Worlds other screens keep here, like the Arcology: {puzzle, tray(modules)}
  const externals = new Map();

  // Tray cards with counts left and thumbnails once built
  function refreshTray(modules) {
    const external = externals.get(app.world);
    if (external && !app.showingPar) {
      hooks.builder.setTray(external.tray(modules));
      return;
    }
    if (!app.puzzle || app.showingPar) {
      hooks.builder.setTray(app.world === SANDBOX ? null : []);
      return;
    }
    hooks.builder.setTray(trayLeft(app.puzzle, modules).map((entry) => ({ ...entry, thumb: thumbOf(entry.variant) })));
  }

  // Thumbnail by the variant's own key; a missing part is built, then the tray redraws
  const asked = new Set();
  function thumbOf(variant) {
    const key = variantKey(variant);
    if (thumbs.has(key)) return thumbs.get(key);
    const part = hooks.moduleView.partOf(key);
    if (part) {
      thumbs.set(key, makeThumb(part, variant));
      return thumbs.get(key);
    }
    if (!asked.has(key)) {
      asked.add(key);
      hooks.moduleView.prepare([variant]).then(() => {
        if (app.puzzle && app.structure && hooks.moduleView.partOf(key)) refreshTray(app.structure.modules);
      }, () => {});
    }
    return '';
  }

  // Info card: date or Infinite, seed, weekday line, description
  function renderIntro() {
    const kind = kindNow();
    const game = games.get(kind);
    intro.replaceChildren();
    newButton.hidden = kind !== 'infinite' || loading.has(kind);
    weekWrap.hidden = kind !== 'infinite';
    if (loading.has(kind)) {
      intro.append(node('p', 'puzzle-intro-note', kind === 'daily' ? COPY.puzzleLoadingDaily : COPY.puzzleLoadingInfinite));
      return;
    }
    // No file for today: say so and offer Infinite
    if (kind === 'daily' && missing.has(kind) && !game) {
      const play = node('button', 'plain', COPY.puzzlePlayInfinite);
      play.type = 'button';
      play.addEventListener('click', () => {
        const other = query('input[name="puzzleKind"][value="infinite"]');
        other.checked = true;
        other.dispatchEvent(new Event('change'));
      });
      intro.append(node('p', 'puzzle-intro-note', COPY.puzzleMissing), play);
      return;
    }
    if (!game) return;
    const lines = introLines(game);
    intro.append(node('strong', 'puzzle-intro-title', lines.title), node('span', 'puzzle-intro-line', lines.seed), node('span', 'puzzle-intro-line', lines.line));
    if (lines.description) {
      const text = node('span', 'puzzle-intro-description', lines.description);
      text.title = lines.description;
      intro.append(text);
    }
  }

  // Submit and its tooltip: ready, or why not
  function renderSubmit() {
    const report = hooks.residents.report();
    const current = !!app.puzzle && !!report && report.puzzle === app.puzzle;
    // A world may name the button its own way, such as Check
    const own = externals.has(app.world) ? externals.get(app.world).check : null;
    submit.disabled = !current || !report.valid || app.showingPar;
    if (!app.puzzle || app.showingPar) check.textContent = '';
    else if (!current) check.textContent = loading.has(app.world) ? '' : COPY.puzzleScoring;
    else {
      const state = submitStatus(report);
      check.textContent = state.ready ? (own && own.ready ? own.ready : COPY.puzzleReady) : problemText(state);
      // The line a blocked Submit names is lit in the scene
      if (hooks.flagLine) hooks.flagLine(!state.ready && state.problem === 'bad-wire' && state.detail ? state.detail.points : null);
    }
    const label = submitLabel(current ? report : null, app.showingPar);
    submit.textContent = own ? (label.blocked ? own.blocked.replace('{reason}', label.text.slice(label.text.indexOf(':') + 1).trim()) : own.label) : label.text;
    submit.classList.toggle('is-blocked', label.blocked);
  }

  function park() {
    parked.set(app.world, { build: hooks.builder.snapshot(), records: hooks.residents.list(), stream: app.stream || null });
  }

  // Shows one world: its build, history, residents and tray; only: ids that build in
  function apply(world, only = null) {
    const state = parked.get(world) || { build: EMPTY_BUILD, records: [], stream: null };
    app.world = world;
    const external = externals.get(world);
    app.game = external ? null : games.get(world) || null;
    app.puzzle = external ? external.puzzle : app.game ? app.game.puzzle : null;
    // Each world has its own plinth; the Arcology's is wider
    setPlinth(external ? external.plinth || null : null);
    if (hooks.plinthChanged) hooks.plinthChanged();
    hooks.builder.restore(state.build);
    app.stream = state.stream;
    refreshTray(state.build.modules);
    hooks.residents.setRecords(state.records, state.build.modules);
    hooks.showBuild(state.build.modules, only ? { only } : {});
    renderIntro();
    renderSubmit();
    for (const listener of gameListeners) listener(app.game);
    // A sandbox emptied by a reload straight into Puzzle gets a fresh opening
    if (world === SANDBOX && state.build.modules.length === 0 && hooks.onEmptySandbox) hooks.onEmptySandbox();
  }

  // A par on show is dropped, never parked; the player's build is already parked
  function show(world, only = null) {
    if (app.showingPar) app.showingPar = false;
    else if (world === app.world) return;
    else park();
    apply(world, only);
  }

  // Par layout builds in on top of the site, every piece locked
  function showPar() {
    const game = app.game;
    if (!game || app.showingPar) return;
    park();
    app.showingPar = true;
    const puzzle = game.puzzle;
    const modules = layoutModules(puzzle, puzzle.par.layout);
    const records = puzzleStart(puzzle).records.map((record) => ({ ...record, home: puzzle.par.layout.residents[record.id] === undefined ? null : puzzle.par.layout.residents[record.id] }));
    hooks.builder.restore({ ...startBuild(puzzle, modules, parseWiring(puzzle.par.layout.wires) || emptyWiring()), rules: { locked: new Set(modules.map((instance) => instance.id)), keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true } });
    app.stream = puzzle.stream;
    refreshTray(modules);
    hooks.residents.setRecords(records, modules);
    hooks.showBuild(modules, { only: new Set(modules.filter((instance) => instance.id >= PIECE_ID_BASE).map((instance) => instance.id)) });
    renderSubmit();
  }

  // Tray thumbnails come from the built parts
  function prepareThumbs(puzzle) {
    hooks.moduleView.prepare(puzzle.tray.map((entry) => entry.variant)).then(() => {
      if (app.puzzle === puzzle && app.structure) refreshTray(app.structure.modules);
    }, () => {});
  }

  // A stored game and its layout, back as that world's build
  function install(record) {
    const { game, modules, homes } = restoreProgress(record, layoutModules);
    if (game.kind === 'infinite' && !game.puzzle.effects) game.puzzle = { ...game.puzzle, effects: { arcology: false } };
    games.set(game.kind, game);
    const records = puzzleStart(game.puzzle).records.map((entry) => ({ ...entry, home: homes[entry.id] === undefined ? null : homes[entry.id] }));
    parked.set(game.kind, { build: startBuild(game.puzzle, modules, parseWiring(record.layout.wires) || emptyWiring()), records, stream: game.puzzle.stream });
    if (app.world === game.kind) apply(game.kind);
    prepareThumbs(game.puzzle);
  }

  // Loads a puzzle in the worker; the start replaces that world's build
  // A spare puzzle made in the background, so the next one is ready at once
  const spares = new Map();
  const randomKind = (kind) => kind === 'infinite';
  function makeSpare(kind) {
    if (!randomKind(kind) || spares.has(kind)) return;
    const week = weekNow();
    spares.set(kind, { week, made: (hooks.spareLoader || hooks.loader)({ kind, seed: randomSeedText(), week }).catch(() => null) });
  }
  // A spare made for another weekday choice is dropped
  async function takeSpare(kind, seed) {
    const spare = spares.get(kind);
    spares.delete(kind);
    const week = weekNow();
    const result = spare && spare.week === week ? await spare.made : null;
    return result || hooks.loader({ kind, seed, week });
  }

  async function load(kind, seed = null) {
    const token = (loading.get(kind) || 0) + 1;
    loading.set(kind, token);
    renderIntro();
    renderSubmit();
    const told = (phase, value) => hooks.onLoad && loading.get(kind) === token && hooks.onLoad(phase, value);
    told('open', kind);
    try {
      const result = randomKind(kind) ? await takeSpare(kind, seed) : await hooks.loader({ kind, seed }, (part) => part.tries && told('tries', part.tries));
      if (loading.get(kind) !== token) return;
      if (result.missing) {
        missing.add(kind);
        games.delete(kind);
        loading.delete(kind);
        told('failed');
        return;
      }
      missing.delete(kind);
      // Infinite amenities work (library, clinic, shrine and so on); the Daily never has effects
      const puzzle = kind === 'infinite' ? { ...result.puzzle, effects: { arcology: false } } : result.puzzle;
      games.set(kind, { kind, puzzle, ranked: result.ranked, date: result.date || null, seed: result.seed || null });
      told('arrived', games.get(kind));
      const start = puzzleStart(puzzle);
      parked.set(kind, { build: startBuild(puzzle, start.modules, siteWiring(puzzle)), records: start.records, stream: puzzle.stream });
      loading.delete(kind);
      if (app.world === kind) {
        apply(kind);
        saveProgress();
      }
      prepareThumbs(puzzle);
      makeSpare(kind);
    } catch {
      if (loading.get(kind) !== token) return;
      told('failed');
      loading.delete(kind);
      if (kindNow() === kind) intro.replaceChildren(node('p', 'puzzle-intro-note', COPY.puzzleLoadFailed));
    } finally {
      renderIntro();
      renderSubmit();
    }
  }

  // Puzzle tab: the chosen kind, loaded on first visit
  let entered = false;
  function enter() {
    // A guided run holds the tab with its own world
    if (app.tutorial) return;
    // The tray is the main tool here, so Build opens on the first visit
    if (!entered) query('#buildDrawer').open = true;
    entered = true;
    const kind = kindNow();
    // A Daily loaded before midnight gives way to today's
    if (kind === 'daily' && staleDaily(games.get(kind), easternDate())) {
      games.delete(kind);
      parked.delete(kind);
      if (app.world === kind) apply(kind);
    }
    show(kind);
    const stored = !games.has(kind) && !loading.has(kind) ? progressFor(progress, kind, easternDate()) : null;
    if (stored) {
      install(stored);
      makeSpare(kind);
    }
    else if (!games.has(kind) && !loading.has(kind)) load(kind, kind === 'infinite' ? randomSeedText() : null);
  }

  app.modeListeners.push((mode) => {
    if (mode === 'puzzle') enter();
    else if (mode === 'generate' && app.world !== SANDBOX) show(SANDBOX);
  });
  for (const input of document.querySelectorAll('input[name="puzzleKind"]')) {
    input.addEventListener('change', () => {
      hooks.writeSetting(KIND_SETTING, input.value);
      if (app.mode === 'puzzle') enter();
      else renderIntro();
    });
  }
  // A started puzzle asks before it is replaced
  async function freshPuzzle(anchor) {
    const kind = kindNow();
    const game = games.get(kind);
    const started = game && app.world === kind && app.structure && app.structure.modules.length > game.puzzle.site.length;
    if (started && !(await confirmAt(anchor, COPY.puzzleConfirmNew, COPY.puzzleNew))) return false;
    load(kind, randomSeedText());
    return true;
  }
  newButton.addEventListener('click', () => freshPuzzle(newButton));
  // A new weekday choice starts a new Infinite puzzle
  let shownWeek = weekPick.value;
  weekPick.addEventListener('change', async () => {
    if (kindNow() !== 'infinite' || !(await freshPuzzle(weekPick))) {
      weekPick.value = shownWeek;
      return;
    }
    shownWeek = weekPick.value;
    hooks.writeSetting(WEEK_SETTING, weekPick.value);
  });
  app.structureListeners.push((result, phase) => {
    if (phase === 'start') refreshTray(result.modules);
    if (phase === 'start') saveProgress();
  });
  hooks.residents.onChange(renderSubmit);
  hooks.residents.onChange(saveProgress);
  // Spares start once the opening structure has had the machine to itself
  setTimeout(() => {
    makeSpare('infinite');
    makeSpare('daily');
  }, SPARE_DELAY_MS);
  renderIntro();

  return {
    submit,
    renderSubmit,
    showPar,
    thumbOf,
    // Shows another screen's world: its stand-in puzzle, tray, build and residents
    // check: {label, blocked} names Submit for this world; only: ids that build in
    openWorld(world, { puzzle, tray, build, records, plinth = null, stream = null, check = null, only = null }) {
      externals.set(world, { puzzle, tray, plinth, check });
      parked.set(world, { build, records, stream });
      if (app.world === world) app.world = null;
      show(world, only);
    },
    // A world still loading: its own empty plinth, no puzzle and no tray
    holdWorld(world, plinth = null) {
      externals.set(world, { puzzle: null, tray: () => [], plinth, check: null });
      parked.set(world, { build: EMPTY_BUILD, records: [], stream: null });
      if (app.world === world) app.world = null;
      show(world);
    },
    // Shows a world opened before, as it was parked; false when there is none
    showWorld(world) {
      if (!externals.has(world)) return false;
      show(world);
      return true;
    },
    // A new stand-in puzzle for a world on show, for a skin or resident change
    setWorldPuzzle(world, puzzle) {
      const external = externals.get(world);
      if (!external) return;
      external.puzzle = puzzle;
      if (app.world === world) app.puzzle = puzzle;
    },
    refreshTray: () => refreshTray(app.structure ? app.structure.modules : []),
    // Another player signed in or out: their own layouts in progress replace the last player's
    switchPlayer() {
      progress = readProgress();
      const onShow = KINDS.includes(app.world);
      for (const kind of KINDS) {
        games.delete(kind);
        parked.delete(kind);
      }
      if (onShow) {
        app.showingPar = false;
        app.world = null;
      }
      if (app.mode === 'puzzle') enter();
      parked.delete(null);
      renderIntro();
    },
    // Back to the player's own layout
    hidePar() {
      if (app.showingPar) show(app.world);
    },
    // Listener gets the game on show, or null in the sandbox
    onGame(listener) {
      gameListeners.push(listener);
    },
    // Puts the start of the game on show back in place
    restart() {
      const game = app.game;
      if (!game) return;
      const start = puzzleStart(game.puzzle);
      parked.set(game.kind, { build: startBuild(game.puzzle, start.modules, siteWiring(game.puzzle)), records: start.records, stream: game.puzzle.stream });
      apply(game.kind);
      saveProgress();
    },
  };
}
