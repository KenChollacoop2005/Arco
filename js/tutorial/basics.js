import { POINTS, WIRE_BUDGET_CELLS } from '../config.js';
import { TUTOR_COPY } from '../ui/tutorialcopy.js';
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
const fill = (text) => text.replace(/\{(\w+)\}/g, (match, key) => (NUMBERS[key] !== undefined ? NUMBERS[key] : match));
const S = BASICS_SPOTS;
// The deck's mark sits mid piece, where the pointer holds it
const DECK_MIDDLE = [S.deck.cell[0] + 0.5, S.deck.cell[1], S.deck.cell[2]];

// Bubble from a chapter's copy key, anchored or centred
function say(chapter, key, at = null) {
  return { text: fill(TUTOR_COPY.chapters[chapter][key]), at };
}
const hint = (chapter, key) => fill(TUTOR_COPY.chapters[chapter][key]);

const watch = (chapter, key, at, extra = {}) => ({ mode: 'watch', bubble: say(chapter, key, at), ...extra });
const doStep = (chapter, key, at, action, extra = {}) => ({ mode: 'do', bubble: say(chapter, key, at), wait: { action }, ...extra });

// A line step: the player draws it; the outcome replays it on rewind
function lineStep(chapter, key, hintKey, name, type, ends, highlight, extra = {}) {
  return doStep(chapter, key, null, { kind: 'line', type, ends }, {
    highlight,
    accent: type === 'water' ? 'water' : 'power',
    allow: [{ kind: 'line-start', piece: ends[0] }, { kind: 'line-start', piece: ends[1] }, { kind: 'line', type, ends }, { kind: 'bend' }, { kind: 'unbend' }],
    hint: hint(chapter, hintKey),
    result: [{ op: 'line', name }],
    ...extra,
  });
}

const chapters = [
  {
    id: 'welcome',
    steps: [
      watch('welcome', 'daily', null, { scene: [{ op: 'site', add: ['home'] }, { op: 'residents', add: ['r1'] }, { op: 'camera', home: true }, { op: 'drawer', id: 'buildDrawer', open: false }], wait: { ms: 6000 } }),
      watch('welcome', 'teach', null, { wait: { ms: 5200 } }),
      doStep('welcome', 'identifyDo', { ui: '.tut-identify-btn' }, { kind: 'identify', on: true }, { highlight: [{ ui: '.tut-identify-btn' }], doneBubble: say('welcome', 'identifyDone', { piece: 'home' }) }),
    ],
  },
  {
    id: 'camera',
    steps: [
      watch('camera', 'orbit', { piece: 'home' }, { highlight: [{ piece: 'home' }], scene: [{ op: 'camera', pose: { azimuth: 70, elevation: 32, zoom: 1.15 } }], wait: { ms: 3800 } }),
      doStep('camera', 'orbitDo', null, { kind: 'camera', gesture: 'rotate' }),
      doStep('camera', 'panDo', null, { kind: 'camera', gesture: 'pan' }),
      doStep('camera', 'zoomDo', null, { kind: 'camera', gesture: 'zoom' }),
      doStep('camera', 'frameDo', { piece: 'home' }, { kind: 'frame', piece: 'home' }, { highlight: [{ piece: 'home' }], doneBubble: say('camera', 'frameDone'), result: [{ op: 'camera', home: true }] }),
    ],
  },
  {
    id: 'site',
    steps: [
      watch('site', 'plinth', { cell: [3, -3, 0] }, { scene: [{ op: 'camera', home: true }] }),
      watch('site', 'sitePieces', { piece: 'podium' }, { scene: [{ op: 'site', add: ['podium', 'relay'] }], highlight: [{ piece: 'home' }, { piece: 'podium' }], wait: { ms: 5200 } }),
      watch('site', 'moveCost', { piece: 'relay' }, { highlight: [{ piece: 'relay' }], wait: { ms: 5200 } }),
      doStep('site', 'trayDo', { ui: '#buildDrawer > summary' }, { kind: 'drawer', id: 'buildDrawer', open: true }, { scene: [{ op: 'tray', set: { topHome: 1, deck: 1 } }], highlight: [{ ui: '#buildDrawer > summary' }], result: [{ op: 'drawer', id: 'buildDrawer', open: true }] }),
      watch('site', 'tray', { ui: '#buildPalette' }, { highlight: [{ ui: '#buildPalette' }], wait: { ms: 5600 } }),
    ],
  },
  {
    id: 'residents',
    steps: [
      watch('residents', 'meet', { resident: 'r1' }, { scene: [{ op: 'drawer', id: 'residentsDrawer', open: true }], highlight: [{ resident: 'r1' }] }),
      doStep('residents', 'openDo', { resident: 'r1' }, { kind: 'card', resident: 'r1' }, { highlight: [{ resident: 'r1' }], allow: [{ kind: 'pick-resident', resident: 'r1' }], result: [{ op: 'card', resident: 'r1' }] }),
      watch('residents', 'needs', { resident: 'r1' }, { wait: { ms: 5200 } }),
      watch('residents', 'wants', { resident: 'r1' }),
      watch('residents', 'hates', { resident: 'r1' }),
      watch('residents', 'dream', { resident: 'r1' }),
    ],
  },
  {
    id: 'placing',
    steps: [
      watch('placing', 'how', { tray: 'deck' }, { highlight: [{ tray: 'deck' }], scene: [{ op: 'drawer', id: 'buildDrawer', open: true }] }),
      doStep('placing', 'placeDo', { tray: 'deck' }, { kind: 'place', piece: 'deck' }, { highlight: [{ tray: 'deck' }], allow: [{ kind: 'pick', piece: 'deck' }, { kind: 'turn', piece: 'deck' }], hint: hint('placing', 'placeHint'), result: [{ op: 'place', piece: 'deck', cell: [2, -2, 0], rot: 0 }] }),
      watch('placing', 'ghost', null, { wait: { ms: 5200 } }),
      doStep('placing', 'rotateDo', { piece: 'deck' }, { kind: 'rotate', piece: 'deck' }, { highlight: [{ piece: 'deck' }, { ui: '#buildRotate' }], allow: [{ kind: 'lift', piece: 'deck' }, { kind: 'move', piece: 'deck' }], hint: hint('placing', 'rotateHint'), result: [{ op: 'rotate', piece: 'deck', rot: 1 }] }),
      doStep('placing', 'returnDo', { piece: 'deck' }, { kind: 'return', piece: 'deck' }, { highlight: [{ piece: 'deck' }, { ui: '#buildReturn' }], hint: hint('placing', 'returnHint'), result: [{ op: 'return', piece: 'deck' }] }),
      watch('placing', 'leftOver', { tray: 'deck' }, { highlight: [{ tray: 'deck' }] }),
      doStep('placing', 'topDo', { piece: 'home' }, { kind: 'place', piece: 'topHome', cell: S.topHome.cell }, { scene: [{ op: 'camera', frame: 'home' }], highlight: [{ piece: 'home' }, { tray: 'topHome' }], allow: [{ kind: 'pick', piece: 'topHome' }, { kind: 'turn', piece: 'topHome' }], hint: hint('placing', 'topHint'), result: [{ op: 'place', piece: 'topHome', cell: S.topHome.cell, rot: 0 }] }),
    ],
  },
  {
    id: 'housing',
    steps: [
      watch('housing', 'how', { resident: 'r1' }, { highlight: [{ resident: 'r1' }], scene: [{ op: 'camera', home: true }] }),
      doStep('housing', 'houseDo', { piece: 'home' }, { kind: 'house', resident: 'r1', home: 'home' }, { highlight: [{ resident: 'r1' }, { piece: 'home' }], allow: [{ kind: 'pick-resident', resident: 'r1' }], hint: hint('housing', 'houseHint'), result: [{ op: 'house', resident: 'r1', home: 'home' }] }),
      watch('housing', 'notYet', { ui: '#inspectorBody' }, { highlight: [{ ui: '#inspectorBody' }], wait: { ms: 5200 } }),
    ],
  },
  {
    id: 'water',
    steps: [
      watch('water', 'source', { piece: 'catcher' }, { accent: 'water', scene: [{ op: 'site', add: ['catcher', 'pump'] }, { op: 'camera', pose: { azimuth: 240, elevation: 45, zoom: 1.25 } }], highlight: [{ piece: 'catcher' }] }),
      watch('water', 'ports', { port: { piece: 'catcher', type: 'water-out' } }, { accent: 'water', highlight: [{ port: { piece: 'catcher', type: 'water-out' } }, { port: { piece: 'home', type: 'water-in' } }], wait: { ms: 5600 } }),
      doStep('water', 'bendDo', { port: { piece: 'catcher', type: 'water-out' } }, { kind: 'bend' }, { accent: 'water', highlight: [{ port: { piece: 'catcher', type: 'water-out' } }], allow: [{ kind: 'line-start', piece: 'catcher' }, { kind: 'unbend' }], hint: hint('water', 'lineHint') }),
      doStep('water', 'unbendDo', null, { kind: 'unbend' }, { accent: 'water', allow: [{ kind: 'line-start', piece: 'catcher' }, { kind: 'bend' }], hint: hint('water', 'lineHint') }),
      lineStep('water', 'finishDo', 'lineHint', 'catcherHome', 'water', ['catcher', 'home'], [{ port: { piece: 'home', type: 'water-in' } }]),
      watch('water', 'head', { piece: 'topHome' }, { accent: 'water', highlight: [{ piece: 'topHome' }, { piece: 'catcher' }], wait: { ms: 6000 } }),
      watch('water', 'pump', { piece: 'pump' }, { accent: 'water', highlight: [{ piece: 'pump' }] }),
      lineStep('water', 'pumpDo', 'pumpHint', 'catcherPump', 'water', ['catcher', 'pump'], [{ port: { piece: 'catcher', type: 'water-out' } }, { piece: 'pump' }]),
    ],
  },
  {
    id: 'power',
    steps: [
      watch('power', 'source', { piece: 'turbine' }, { accent: 'power', scene: [{ op: 'site', add: ['tower', 'turbine'] }, { op: 'camera', pose: { azimuth: 90, elevation: 45, zoom: 1.25 } }], highlight: [{ piece: 'turbine' }] }),
      lineStep('power', 'homeDo', 'homeHint', 'turbineHome', 'power', ['turbine', 'home'], [{ piece: 'turbine' }, { piece: 'home' }]),
      watch('power', 'reach', { piece: 'relay' }, { accent: 'power', highlight: [{ piece: 'relay' }], wait: { ms: 6000 } }),
      lineStep('power', 'pumpDo', 'pumpHint', 'turbinePump', 'power', ['turbine', 'pump'], [{ piece: 'pump' }]),
      lineStep('power', 'liftDo', 'liftHint', 'pumpTop', 'water', ['pump', 'topHome'], [{ piece: 'pump' }, { piece: 'topHome' }]),
      lineStep('power', 'topDo', 'topHint', 'turbineTop', 'power', ['turbine', 'topHome'], [{ piece: 'topHome' }]),
    ],
  },
  {
    id: 'wants',
    steps: [
      watch('wants', 'arrive', { resident: 'r2' }, { scene: [{ op: 'residents', add: ['r2'] }, { op: 'camera', home: true }], highlight: [{ resident: 'r2' }], wait: { ms: 5600 } }),
      doStep('wants', 'houseDo', { piece: 'topHome' }, { kind: 'house', resident: 'r2', home: 'topHome' }, { highlight: [{ resident: 'r2' }, { piece: 'topHome' }], allow: [{ kind: 'pick-resident', resident: 'r2' }], hint: hint('wants', 'houseHint'), result: [{ op: 'house', resident: 'r2', home: 'topHome' }] }),
      watch('wants', 'noise', { piece: 'relay' }, { accent: 'fail', highlight: [{ piece: 'relay' }], wait: { ms: 5600 } }),
      doStep('wants', 'marketDo', { cell: S.market.cell }, { kind: 'place', piece: 'market', cell: S.market.cell }, { scene: [{ op: 'tray', set: { market: 1 } }, { op: 'camera', pose: { azimuth: 90, elevation: 65, zoom: 1.25 } }], highlight: [{ cell: S.market.cell }, { tray: 'market' }], allow: [{ kind: 'pick', piece: 'market' }, { kind: 'turn', piece: 'market' }], hint: hint('wants', 'marketHint'), result: [{ op: 'place', piece: 'market', cell: S.market.cell }] }),
      doStep('wants', 'moveDo', { piece: 'relay' }, { kind: 'move', piece: 'relay', cell: S.relayMove.cell }, { highlight: [{ piece: 'relay' }, { cell: S.relayMove.cell }], allow: [{ kind: 'lift', piece: 'relay' }, { kind: 'turn' }], hint: hint('wants', 'moveHint'), result: [{ op: 'move', piece: 'relay', cell: S.relayMove.cell }] }),
      watch('wants', 'worth', { piece: 'relay' }),
    ],
  },
  {
    id: 'standing',
    steps: [
      watch('standing', 'hanging', { piece: 'deck' }, { accent: 'fail', scene: [{ op: 'place', piece: 'deck', cell: S.deckHanging.cell, rot: S.deckHanging.rot }, { op: 'camera', frame: 'deck' }], highlight: [{ piece: 'deck' }] }),
      watch('standing', 'blocked', { ui: '#puzzleSubmit' }, { accent: 'fail', highlight: [{ ui: '#puzzleSubmit' }], wait: { ms: 5200 } }),
      doStep('standing', 'fixDo', { piece: 'deck' }, { kind: 'report', stable: true }, { scene: [{ op: 'camera', pose: { azimuth: 90, elevation: 65, zoom: 1.25 } }], highlight: [{ piece: 'deck' }, { cell: DECK_MIDDLE }], allow: [{ kind: 'lift', piece: 'deck' }, { kind: 'move', piece: 'deck', cell: S.deck.cell }, { kind: 'turn', piece: 'deck' }, { kind: 'rotate', piece: 'deck' }, { kind: 'return', piece: 'deck' }], hint: hint('standing', 'fixHint'), doneBubble: say('standing', 'fixed', { piece: 'home' }), result: [{ op: 'move', piece: 'deck', cell: S.deck.cell, rot: S.deck.rot }] }),
    ],
  },
  {
    id: 'score',
    steps: [
      watch('score', 'bar', { ui: '#scoreTab' }, { scene: [{ op: 'camera', home: true }], highlight: [{ ui: '#scoreTab' }], wait: { ms: 5200 } }),
      watch('score', 'earns', { ui: '#scoreTab' }, { wait: { ms: 5600 } }),
      watch('score', 'happy', { resident: 'r1' }, { highlight: [{ resident: 'r1' }] }),
      doStep('score', 'gardenDo', { cell: S.garden.cell }, { kind: 'place', piece: 'garden', cell: S.garden.cell }, { scene: [{ op: 'tray', set: { garden: 1 } }], highlight: [{ piece: 'topHome' }, { tray: 'garden' }], allow: [{ kind: 'pick', piece: 'garden' }, { kind: 'turn', piece: 'garden' }], hint: hint('score', 'gardenHint'), result: [{ op: 'place', piece: 'garden', cell: S.garden.cell }] }),
      doStep('score', 'checkDo', { ui: '#puzzleSubmit' }, { kind: 'check', beaten: true }, { accent: 'pass', highlight: [{ ui: '#puzzleSubmit' }], allow: [{ kind: 'check' }], hint: hint('score', 'checkHint'), doneBubble: say('score', 'beaten', { ui: '#scoreTab' }) }),
    ],
  },
  {
    id: 'ready',
    steps: [
      watch('ready', 'recap', null, { wait: { ms: 7000 } }),
      {
        mode: 'watch',
        final: true,
        bubble: say('ready', 'end'),
        wait: { ms: Infinity },
        actions: [{ id: 'daily', label: TUTOR_COPY.chapters.ready.daily, primary: true }, { id: 'menu', label: TUTOR_COPY.chapters.ready.menu }],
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
