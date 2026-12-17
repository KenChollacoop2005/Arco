import { POINTS, WIRE_BUDGET_CELLS } from '../config.js';
import { TUTOR_COPY } from '../ui/tutorialcopy.js';
import { COPY } from '../ui/copy.js';
import { BASICS_PUZZLE, BASICS_NAMES, BASICS_SPOTS, BASICS_LINES } from './basicspuzzle.js';

export const BASICS_ID = 'basics'; // saved progress key for this tutorial
const NUMBERS = {
  siteMove: Math.abs(POINTS.siteMove),
  demolition: `${Math.abs(POINTS.demolition)} points`,
  unused: POINTS.unusedPiece,
  unusedCap: POINTS.unusedCap,
  needMet: POINTS.needMet,
  needMissed: Math.abs(POINTS.needMissed),
  wantMet: POINTS.wantMet,
  hate: Math.abs(POINTS.hateTriggered),
  hateCost: `${Math.abs(POINTS.hateTriggered)} points`,
  dreamMet: POINTS.dreamMet,
  happy: POINTS.happy,
  wireCells: WIRE_BUDGET_CELLS,
}; // numbers the text quotes, read from the rules
const fill = (text, values = NUMBERS) => text.replace(/\{(\w+)\}/g, (match, key) => (values[key] !== undefined ? values[key] : match));
const S = BASICS_SPOTS;
const LINE_NAMES = { 1: 'home', 4: 'catcher', 5: 'pump', 7: 'turbine', 1000: 'topHome' }; // line end modules by name
const DECK_FIRST = { cell: [2, -2, 0], rot: 0 }; // where the deck goes the first time it is placed
const DECK_FIX = { cell: S.deck.cell, rot: S.deckHanging.rot }; // the fix keeps the deck's turn, as moving it does
const BEND_AT = { ground: ['catcher', 'home'] }; // the bend demo clicks the plinth halfway between catcher and home
const MARKET_AZIMUTH = 90; // heading that shows the market spot past the homes
const PORT_STEP_SHARE = 0.52; // a port step's two ends span this share of the scene's shorter side
const PUMP_TURN_DEG = 15; // the power pump step turns the view this far left
const PORT_CLOSE_MM = 14; // the port close-up reaches this far round the tip
const HOME_POWER_PORTS = [0, 1, 2, 3]; // the ground floor home's power ports, by index
const HOME_POWER = HOME_POWER_PORTS.map((index) => ({ port: { piece: 'home', index } })); // power ports card targets
const POWER_PORT_ORDER = ['power-source', 'power', 'power-relay']; // power port card rows, source first
const WATER_PORT_ORDER = ['water-source', 'water-in', 'water-out']; // water port card rows, source first
const portRows = (skins) => skins.map((skin) => ({ skins: [skin], ...COPY.tutorialPorts[skin] })); // a port types card

// Text box from a chapter's copy key; at points the leader somewhere other than the focus
function say(chapter, key, at = null) {
  return { text: fill(TUTOR_COPY.chapters[chapter][key]), at };
}
const hint = (chapter, key) => fill(TUTOR_COPY.chapters[chapter][key]);
// Focus targets
const piece = (name) => ({ piece: name });
const spot = (name, place) => ({ spot: { piece: name, cell: place.cell, rot: place.rot || 0 } });
const ui = (selector) => ({ ui: selector });
const card = (id) => ({ resident: id });
const tray = (name) => ({ tray: name });
const TURBINE_PORT = { port: { piece: 'turbine', index: 0 } }; // the turbine's boxes point at its power port, which holds still
const linePorts = (name) => [BASICS_LINES[name].a, BASICS_LINES[name].b].map((end) => ({ port: { piece: LINE_NAMES[end.module], index: end.index } }));

// Camera op framing pieces, ports and spots
const fit = (targets, extra = {}) => ({ op: 'camera', fit: targets, ...extra });
// Close view on a line's two ports, box on the right
const portView = (name, extra = {}) => fit(linePorts(name), { close: PORT_STEP_SHARE, ...extra });
const watch = (chapter, key, focus, extra = {}) => ({ mode: 'watch', focus, bubble: say(chapter, key), ...extra });
// Exact action line and its short confirmation from the chapter's copy
function doStep(chapter, key, focus, action, extra = {}) {
  const copy = TUTOR_COPY.chapters[chapter];
  const act = copy.acts && copy.acts[key] ? fill(copy.acts[key]) : '';
  const done = copy.nice && copy.nice[key] ? fill(copy.nice[key]) : TUTOR_COPY.niceDefault;
  const { also, ...rest } = extra;
  return { mode: 'do', focus, bubble: say(chapter, key), act, done, wait: also ? { action, also } : { action }, ...rest };
}

// Demo scripts: a drag with the piece carried, a line between ports, clicks
const carryTo = (from, to) => [{ drag: [from, to], carry: true }];
const clickTo = (from, to) => [{ click: from }, { click: to, dashed: true }];
const rightMove = (name, to) => [{ click: piece(name), button: 'right' }, { to, dashed: true }, { click: to }];

// A line step: the player draws it between two pulsing ports; the outcome replays it on rewind
function lineStep(chapter, key, hintKey, name, type, ends, extra = {}) {
  return doStep(chapter, key, linePorts(name), { kind: 'line', type, ends }, {
    demo: [{ line: linePorts(name) }],
    allow: [{ kind: 'line-start', piece: ends[0] }, { kind: 'line-start', piece: ends[1] }, { kind: 'line', type, ends }, { kind: 'bend' }, { kind: 'unbend' }],
    hint: hint(chapter, hintKey),
    result: [{ op: 'line', name }],
    scene: [portView(name)],
    boxSide: 'right',
    ...extra,
  });
}

const chapters = [
  {
    id: 'welcome',
    steps: [
      watch('welcome', 'hello', null, { scene: [{ op: 'site', add: ['home'] }, { op: 'residents', add: ['r1'] }, { op: 'camera', home: true }, { op: 'drawer', id: 'buildDrawer', open: false }] }),
      watch('welcome', 'teach', null),
      doStep('welcome', 'identifyDo', ui('.tut-identify-btn'), { kind: 'identify', on: true }, { demo: [{ click: ui('.tut-identify-btn') }] }),
      doStep('welcome', 'identHover', piece('home'), { kind: 'ident-hover', piece: 'home' }, { demo: [{ to: piece('home') }], also: { kind: 'identify', on: false } }),
      watch('welcome', 'identifyDone', null),
    ],
  },
  {
    id: 'camera',
    steps: [
      watch('camera', 'orbit', piece('home'), { scene: [{ op: 'camera', pose: { azimuth: 70, zoom: 1.15 } }] }),
      doStep('camera', 'orbitDo', null, { kind: 'camera', gesture: 'rotate' }, { demo: [{ mouse: 'rotate' }] }),
      doStep('camera', 'panDo', null, { kind: 'camera', gesture: 'pan' }, { demo: [{ mouse: 'pan' }] }),
      doStep('camera', 'zoomDo', null, { kind: 'camera', gesture: 'zoom' }, { demo: [{ mouse: 'zoom' }], note: { text: TUTOR_COPY.chapters.camera.zoomNote, icon: 'settings' } }),
      doStep('camera', 'frameDo', piece('home'), { kind: 'frame', piece: 'home' }, { demo: [{ click: piece('home'), double: true }], result: [{ op: 'camera', home: true }] }),
      watch('camera', 'frameDone', null),
    ],
  },
  {
    id: 'site',
    steps: [
      watch('site', 'plinth', { plinth: true }, { scene: [{ op: 'camera', home: true }] }),
      watch('site', 'grid', { plinth: true }),
      watch('site', 'sitePieces', [piece('podium'), piece('home')], { scene: [{ op: 'site', add: ['podium', 'relay'] }], chips: [{ label: COPY.siteChip, kind: 'site', line: TUTOR_COPY.chapters.site.chips.site }, { label: COPY.anchorChip, kind: 'anchor', line: TUTOR_COPY.chapters.site.chips.anchor }] }),
      watch('site', 'anchors', piece('podium')),
      watch('site', 'canMove', piece('relay')),
      watch('site', 'moveCost', piece('relay')),
      doStep('site', 'trayDo', ui('#buildDrawer > summary'), { kind: 'drawer', id: 'buildDrawer', open: true }, { demo: [{ click: ui('#buildDrawer > summary') }], scene: [{ op: 'tray', set: { topHome: 1, deck: 1 } }], result: [{ op: 'drawer', id: 'buildDrawer', open: true }] }),
      watch('site', 'tray', ui('#buildPalette')),
    ],
  },
  {
    id: 'residents',
    steps: [
      watch('residents', 'meet', card('r1'), { scene: [{ op: 'drawer', id: 'residentsDrawer', open: true }] }),
      doStep('residents', 'openDo', card('r1'), { kind: 'card', resident: 'r1' }, { demo: [{ click: card('r1') }], panels: ['card'], result: [{ op: 'card', resident: 'r1' }] }),
      watch('residents', 'needs', ui('#residentDetail .need-chips')),
      watch('residents', 'needPoints', ui('#residentDetail .need-chips')),
      watch('residents', 'wants', ui('#residentDetail [data-kind="want"]')),
      watch('residents', 'hates', ui('#residentDetail [data-kind="hate"]')),
      watch('residents', 'dream', ui('#residentDetail [data-kind="dream"]')),
      watch('residents', 'dreamPoints', ui('#residentDetail [data-kind="dream"]')),
    ],
  },
  {
    id: 'placing',
    steps: [
      watch('placing', 'how', tray('deck'), { scene: [{ op: 'drawer', id: 'buildDrawer', open: true }] }),
      doStep('placing', 'placeDo', spot('deck', DECK_FIRST), { kind: 'place', piece: 'deck', cell: DECK_FIRST.cell }, { demo: carryTo(tray('deck'), spot('deck', DECK_FIRST)), ghost: spot('deck', DECK_FIRST), allow: [{ kind: 'pick', piece: 'deck' }, { kind: 'turn', piece: 'deck' }], hint: hint('placing', 'placeHint'), result: [{ op: 'place', piece: 'deck', cell: DECK_FIRST.cell, rot: DECK_FIRST.rot }] }),
      watch('placing', 'ghost', piece('deck')),
      doStep('placing', 'rotateDo', piece('deck'), { kind: 'rotate', piece: 'deck' }, { demo: [{ click: piece('deck') }, { key: 'R' }], allow: [{ kind: 'lift', piece: 'deck' }, { kind: 'move', piece: 'deck' }], hint: hint('placing', 'rotateHint'), result: [{ op: 'rotate', piece: 'deck', rot: 1 }] }),
      doStep('placing', 'returnDo', piece('deck'), { kind: 'return', piece: 'deck' }, { demo: [{ click: piece('deck') }, { click: ui('#buildReturn'), dashed: true }], hint: hint('placing', 'returnHint'), result: [{ op: 'return', piece: 'deck' }] }),
      watch('placing', 'leftOver', tray('deck')),
      doStep('placing', 'topDo', spot('topHome', S.topHome), { kind: 'place', piece: 'topHome', cell: S.topHome.cell }, { demo: carryTo(tray('topHome'), spot('topHome', S.topHome)), ghost: spot('topHome', S.topHome), scene: [{ op: 'camera', frame: 'home' }], allow: [{ kind: 'pick', piece: 'topHome' }, { kind: 'turn', piece: 'topHome' }], hint: hint('placing', 'topHint'), result: [{ op: 'place', piece: 'topHome', cell: S.topHome.cell, rot: 0 }] }),
    ],
  },
  {
    id: 'housing',
    steps: [
      watch('housing', 'how', card('r1'), { scene: [{ op: 'camera', home: true }] }),
      doStep('housing', 'houseDo', piece('home'), { kind: 'house', resident: 'r1', home: 'home' }, { demo: clickTo(card('r1'), piece('home')), allow: [{ kind: 'pick-resident', resident: 'r1' }], hint: hint('housing', 'houseHint'), result: [{ op: 'house', resident: 'r1', home: 'home' }] }),
      watch('housing', 'notYet', ui('#inspectorBody'), { accent: 'warn' }),
    ],
  },
  {
    id: 'water',
    steps: [
      watch('water', 'portsPower', HOME_POWER, { scene: [fit(HOME_POWER, { pad: PORT_CLOSE_MM })], ports: portRows(POWER_PORT_ORDER) }),
      watch('water', 'source', piece('catcher'), { scene: [{ op: 'site', add: ['catcher'] }, fit([piece('catcher'), piece('home'), ...linePorts('catcherHome')])] }),
      watch('water', 'portsWater', linePorts('catcherHome')[0], { scene: [fit([linePorts('catcherHome')[0]], { pad: PORT_CLOSE_MM })], ports: portRows(WATER_PORT_ORDER) }),
      doStep('water', 'bendDo', linePorts('catcherHome')[0], { kind: 'bend' }, { demo: [{ click: linePorts('catcherHome')[0] }, { click: BEND_AT, dashed: true }], scene: [portView('catcherHome')], boxSide: 'right', allow: [{ kind: 'line-start', piece: 'catcher' }, { kind: 'unbend' }], hint: hint('water', 'lineHint') }),
      doStep('water', 'unbendDo', null, { kind: 'unbend' }, { joined: true, boxSide: 'right', demo: [{ from: BEND_AT }, { click: BEND_AT, button: 'right' }], allow: [{ kind: 'line-start', piece: 'catcher' }, { kind: 'bend' }], hint: hint('water', 'lineHint') }),
      lineStep('water', 'finishDo', 'lineHint', 'catcherHome', 'water', ['catcher', 'home'], { focus: linePorts('catcherHome')[1], demo: [{ from: linePorts('catcherHome')[0] }, { click: linePorts('catcherHome')[0] }, { click: linePorts('catcherHome')[1], dashed: true }] }),
      watch('water', 'head', [piece('catcher'), piece('topHome')]),
      watch('water', 'pump', piece('pump'), { note: { text: TUTOR_COPY.chapters.water.pumpNote }, scene: [{ op: 'site', add: ['pump'] }, fit([piece('catcher'), piece('pump')])] }),
      lineStep('water', 'pumpDo', 'pumpHint', 'catcherPump', 'water', ['catcher', 'pump']),
      lineStep('water', 'liftDo', 'liftHint', 'pumpTop', 'water', ['pump', 'topHome']),
      watch('water', 'noPower', [piece('pump'), piece('topHome')], { accent: 'warn' }),
    ],
  },
  {
    id: 'power',
    steps: [
      watch('power', 'source', piece('turbine'), { bubble: say('power', 'source', TURBINE_PORT), scene: [{ op: 'site', add: ['tower', 'turbine'] }, fit([piece('turbine'), piece('pump'), piece('topHome')])] }),
      lineStep('power', 'pumpDo', 'pumpHint', 'turbinePump', 'power', ['turbine', 'pump'], { scene: [portView('turbinePump', { turn: PUMP_TURN_DEG })] }),
      lineStep('power', 'topDo', 'topHint', 'turbineTop', 'power', ['turbine', 'topHome']),
      lineStep('power', 'homeDo', 'homeHint', 'turbineHome', 'power', ['turbine', 'home']),
      watch('power', 'reach', piece('turbine'), { bubble: say('power', 'reach', TURBINE_PORT) }),
      watch('power', 'relay', [piece('relay'), piece('podium')]),
    ],
  },
  {
    id: 'wants',
    steps: [
      watch('wants', 'arrive', card('r2'), { scene: [{ op: 'residents', add: ['r2'] }, { op: 'camera', home: true }] }),
      doStep('wants', 'houseDo', piece('topHome'), { kind: 'house', resident: 'r2', home: 'topHome' }, { demo: clickTo(card('r2'), piece('topHome')), scene: [fit([piece('home'), piece('topHome')])], allow: [{ kind: 'pick-resident', resident: 'r2' }], hint: hint('wants', 'houseHint'), result: [{ op: 'house', resident: 'r2', home: 'topHome' }] }),
      watch('wants', 'neighbour', piece('home')),
      watch('wants', 'noise', piece('relay'), { accent: 'warn' }),
      doStep('wants', 'moveDo', spot('relay', S.relayMove), { kind: 'move', piece: 'relay', cell: S.relayMove.cell }, { demo: rightMove('relay', spot('relay', S.relayMove)), ghost: spot('relay', S.relayMove), scene: [fit([piece('relay'), spot('relay', S.relayMove)])], allow: [{ kind: 'lift', piece: 'relay' }, { kind: 'turn' }], hint: hint('wants', 'moveHint'), result: [{ op: 'move', piece: 'relay', cell: S.relayMove.cell }] }),
      watch('wants', 'worth', piece('relay')),
      doStep('wants', 'marketDo', spot('market', S.market), { kind: 'place', piece: 'market', cell: S.market.cell }, { demo: carryTo(tray('market'), spot('market', S.market)), ghost: spot('market', S.market), scene: [{ op: 'tray', set: { market: 1 } }, fit([spot('market', S.market), piece('topHome')], { azimuth: MARKET_AZIMUTH })], allow: [{ kind: 'pick', piece: 'market' }, { kind: 'turn', piece: 'market' }], hint: hint('wants', 'marketHint'), result: [{ op: 'place', piece: 'market', cell: S.market.cell }] }),
    ],
  },
  {
    id: 'standing',
    steps: [
      watch('standing', 'hanging', piece('deck'), { accent: 'warn', scene: [{ op: 'place', piece: 'deck', cell: S.deckHanging.cell, rot: S.deckHanging.rot }, { op: 'camera', frame: 'deck' }] }),
      watch('standing', 'blocked', ui('#puzzleSubmit'), { accent: 'warn' }),
      doStep('standing', 'fixDo', spot('deck', DECK_FIX), { kind: 'report', stable: true }, { demo: rightMove('deck', spot('deck', DECK_FIX)), ghost: spot('deck', DECK_FIX), scene: [{ op: 'camera', pose: { azimuth: 90, zoom: 1.25 } }], allow: [{ kind: 'lift', piece: 'deck' }, { kind: 'move', piece: 'deck', cell: S.deck.cell }, { kind: 'turn', piece: 'deck' }, { kind: 'rotate', piece: 'deck' }, { kind: 'return', piece: 'deck' }], hint: hint('standing', 'fixHint'), result: [{ op: 'move', piece: 'deck', cell: S.deck.cell, rot: S.deck.rot }] }),
      watch('standing', 'fixed', piece('deck')),
    ],
  },
  {
    id: 'score',
    steps: [
      watch('score', 'bar', ui('#scoreTab'), { scene: [{ op: 'camera', home: true }] }),
      watch('score', 'earns', ui('#scoreTab')),
      watch('score', 'costs', ui('#scoreTab'), { accent: 'warn' }),
      watch('score', 'happy', card('r1')),
      watch('score', 'happyMeans', card('r1')),
      doStep('score', 'gardenDo', spot('garden', S.garden), { kind: 'place', piece: 'garden', cell: S.garden.cell }, { demo: carryTo(tray('garden'), spot('garden', S.garden)), ghost: spot('garden', S.garden), scene: [{ op: 'tray', set: { garden: 1 } }], allow: [{ kind: 'pick', piece: 'garden' }, { kind: 'turn', piece: 'garden' }], hint: hint('score', 'gardenHint'), result: [{ op: 'place', piece: 'garden', cell: S.garden.cell }] }),
      doStep('score', 'checkDo', ui('#puzzleSubmit'), { kind: 'check', beaten: true }, { demo: [{ click: ui('#puzzleSubmit') }], allow: [{ kind: 'check' }], hint: hint('score', 'checkHint') }),
      watch('score', 'beaten', ui('#scoreTab')),
    ],
  },
  {
    id: 'ready',
    steps: [
      watch('ready', 'recap', null),
      {
        mode: 'watch',
        final: true,
        focus: null,
        accent: 'nice',
        label: fill(TUTOR_COPY.lessonDone, { number: 4 }),
        bubble: say('ready', 'end'),
        wait: { ms: Infinity },
        actions: [{ id: 'daily', label: TUTOR_COPY.chapters.ready.daily, primary: true }, { id: 'lessons', label: TUTOR_COPY.backToLessons }],
      },
    ],
  },
].map((chapter) => ({ ...chapter, title: TUTOR_COPY.chapters[chapter.id].title }));

// The basics tutorial: its chapters and the puzzle it grows
export const BASICS_TUTORIAL = {
  id: BASICS_ID,
  chapters,
  data: { puzzle: BASICS_PUZZLE, names: BASICS_NAMES, lines: BASICS_LINES },
};

// Four lessons over the chapters, in order
export const BASICS_LESSONS = [
  { id: 'around', chapters: ['welcome', 'camera', 'site'] },
  { id: 'homes', chapters: ['residents', 'placing', 'housing'] },
  { id: 'services', chapters: ['water', 'power', 'wants'] },
  { id: 'finishing', chapters: ['standing', 'score', 'ready'] },
].map((lesson) => ({ ...lesson, title: TUTOR_COPY.lessons[lesson.id] }));

// A lesson's end box: next lesson or back to the lessons; the last lesson ends in its own chapter
function lessonEnd(index) {
  const next = BASICS_LESSONS[index + 1];
  return {
    mode: 'watch',
    final: true,
    focus: null,
    accent: 'nice',
    label: fill(TUTOR_COPY.lessonDone, { number: index + 1 }),
    bubble: { text: fill(TUTOR_COPY.lessonNext, { title: next.title }), at: null },
    wait: { ms: Infinity },
    actions: [{ id: 'next', label: TUTOR_COPY.nextLesson, primary: true }, { id: 'lessons', label: TUTOR_COPY.backToLessons }],
  };
}

// One lesson as its own run: its chapters, and every step before it as the prelude
export function lessonTutorial(index) {
  const lesson = BASICS_LESSONS[index];
  const own = chapters.filter((chapter) => lesson.chapters.includes(chapter.id));
  const before = chapters.slice(0, chapters.indexOf(own[0]));
  const last = own[own.length - 1];
  const ended = index + 1 < BASICS_LESSONS.length ? [...own.slice(0, -1), { ...last, steps: [...last.steps, lessonEnd(index)] }] : own;
  return {
    id: `${BASICS_ID}-${lesson.id}`,
    lesson: index,
    title: fill(TUTOR_COPY.lessonTitle, { number: index + 1, title: lesson.title }),
    chapters: ended,
    prelude: before.flatMap((chapter) => chapter.steps),
    data: BASICS_TUTORIAL.data,
  };
}
