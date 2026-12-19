import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { installFakeDom } from './fakedom.js';
import { scorePuzzleLayout } from '../js/core/puzzle.js';
import { BASICS_PUZZLE, BASICS_ANSWER, BASICS_LINES, BASICS_NAMES, BASICS_SPOTS } from '../js/tutorial/basicspuzzle.js';
import { BASICS_TUTORIAL, BASICS_LESSONS, lessonTutorial } from '../js/tutorial/basics.js';
import { flattenChapters, chapterStarts, createTutorialRun, stepTime, stepText, waitsForClick } from '../js/tutorial/engine.js';
import { READ_BASE_MS, READ_MS_PER_CHAR, READ_MIN_MS, READ_MAX_MS, COMFY_FACTOR, DONE_PAUSE_MS, READ_CLICK_CHARS } from '../js/tutorial/pace.js';
import { BASICS_PROGRESS_KEY, readProgress, markChapter, markFinished, markOffered, offerDue, resumeStep, markLessonStarted, markLessonDone, lessonState, lessonResume } from '../js/tutorial/progress.js';

installFakeDom();
const { showBasicsOffer } = await import('../js/tutorial/offer.js');
const { setupTutorial } = await import('../js/ui/tutorial.js');

const OPS = ['site', 'tray', 'residents', 'place', 'move', 'rotate', 'return', 'house', 'line', 'unline', 'camera', 'ghost', 'select', 'card', 'drawer']; // scene ops the game adapter knows
const fakeStore = () => {
  const map = new Map();
  return { map, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)) };
};
const withoutGarden = { ...BASICS_ANSWER, pieces: BASICS_ANSWER.pieces.filter((piece) => piece.key !== BASICS_NAMES.tray.garden) };

test('the tutorial puzzle is sound and the walked answer beats par only once the garden is in', () => {
  const answer = scorePuzzleLayout(BASICS_PUZZLE, BASICS_ANSWER);
  assert.equal(answer.valid, true, answer.problems.join());
  assert.ok(answer.score.points > BASICS_PUZZLE.par.points, `${answer.score.points} over par ${BASICS_PUZZLE.par.points}`);
  const before = scorePuzzleLayout(BASICS_PUZZLE, withoutGarden);
  assert.equal(before.valid, true);
  assert.ok(before.score.points < BASICS_PUZZLE.par.points, 'the garden step is what beats par');
  const par = scorePuzzleLayout(BASICS_PUZZLE, BASICS_PUZZLE.par.layout);
  assert.equal(par.valid, true);
});

test('every tutorial line joins its ports with no bend', () => {
  assert.equal(Object.keys(BASICS_LINES).length, 6);
  for (const [name, line] of Object.entries(BASICS_LINES)) assert.equal(line.pivots.length, 0, name);
});

test('the hanging deck fails the stability check and nothing else', () => {
  const pieces = [...withoutGarden.pieces.filter((piece) => piece.key !== BASICS_NAMES.tray.deck), { key: BASICS_NAMES.tray.deck, cell: BASICS_SPOTS.deckHanging.cell, rot: BASICS_SPOTS.deckHanging.rot }];
  const hanging = scorePuzzleLayout(BASICS_PUZZLE, { ...withoutGarden, pieces });
  assert.equal(hanging.valid, false);
  assert.deepEqual(hanging.problems, ['unstable']);
});

test('twelve chapters: each opens by watching, every hands-on step waits on an action, the last holds two buttons', () => {
  const { chapters } = BASICS_TUTORIAL;
  assert.equal(chapters.length, 12);
  const names = new Set([...Object.keys(BASICS_NAMES.site), ...Object.keys(BASICS_NAMES.tray)]);
  chapters.forEach((chapter, index) => {
    assert.ok(chapter.title, chapter.id);
    assert.equal(chapter.steps[0].mode, 'watch', `${chapter.id} opens by watching`);
    if (index < chapters.length - 1) assert.ok(chapter.steps.some((step) => step.mode === 'do'), `${chapter.id} has a hands-on step`);
    for (const step of chapter.steps) {
      if (step.mode === 'do') assert.ok(step.wait && step.wait.action && step.wait.action.kind, `${chapter.id} waits on an action`);
      for (const op of [...(step.scene || []), ...(step.result || [])]) {
        assert.ok(OPS.includes(op.op), `${chapter.id}: ${op.op}`);
        if (op.piece) assert.ok(names.has(op.piece), `${chapter.id}: ${op.piece}`);
        if (op.name) assert.ok(BASICS_LINES[op.name], `${chapter.id}: ${op.name}`);
      }
      const text = step.bubble ? step.bubble.text : '';
      assert.ok(!/[{}]/.test(text), `${chapter.id}: unfilled ${text}`);
      assert.ok(!/[\u2013\u2014]/.test(text), `${chapter.id} has a dash`);
    }
  });
  const last = chapters[chapters.length - 1].steps.at(-1);
  assert.equal(last.final, true);
  assert.deepEqual(last.actions.map((entry) => entry.id), ['daily', 'lessons']);
});

test('every box is short: two sentences at most, and each hands-on step names its exact action', () => {
  const MAX_TEXT = 90; // characters in one box
  const MAX_ACT = 50; // characters in the action line
  const MAX_DONE = 24; // characters in the confirmation that replaces it
  for (const chapter of BASICS_TUTORIAL.chapters) {
    for (const step of chapter.steps) {
      const texts = [step.bubble && step.bubble.text, step.hint].filter(Boolean);
      for (const text of texts) {
        assert.ok(text.length <= MAX_TEXT, `${chapter.id}: ${text}`);
        assert.ok(text.split(/[.?!](?:\s|$)/).filter((part) => part.trim()).length <= 2, `${chapter.id}: ${text}`);
        assert.ok(!/[\u2013\u2014{}]/.test(text), `${chapter.id}: ${text}`);
      }
      if (step.mode === 'do') {
        assert.ok(step.act && step.act.length <= MAX_ACT, `${chapter.id}: ${step.act}`);
        assert.ok(step.done && step.done.length <= MAX_DONE, `${chapter.id} has a short confirmation`);
        assert.equal(step.doneBubble, undefined, `${chapter.id} has no separate Nice box`);
      }
    }
  }
});

test('the tutorial never reaches stats, the Daily, the board or the server', () => {
  const folder = new URL('../js/tutorial/', import.meta.url);
  for (const file of readdirSync(folder)) {
    const source = readFileSync(new URL(file, folder), 'utf8');
    const imports = [...source.matchAll(/from '([^']+)'/g)].map((match) => match[1]);
    for (const path of imports) assert.ok(!/puzzlestore|results|board|accounts|api|badge|deliver|daily|offers|streak/i.test(path), `${file} imports ${path}`);
  }
  // Check in the tutorial world returns before anything is recorded
  const hub = readFileSync(new URL('../js/arco.js', import.meta.url), 'utf8');
  const handler = hub.slice(hub.indexOf("puzzle.submit.addEventListener('click'"));
  assert.ok(handler.indexOf('if (app.tutorial)') < handler.indexOf('recordDaily'), 'Check returns first');
  assert.ok(handler.indexOf('app.tutorial.check(report)') < handler.indexOf('board.post'));
  // Daily entry stays shut while a tutorial runs
  const puzzleUi = readFileSync(new URL('../js/ui/puzzle.js', import.meta.url), 'utf8');
  const enter = puzzleUi.slice(puzzleUi.indexOf('function enter()'));
  assert.ok(enter.indexOf('if (app.tutorial) return;') < enter.indexOf('load(kind'), 'no Daily loads under the tutorial');
});

test('progress lives under one key; Continue opens the first chapter not finished', () => {
  const store = fakeStore();
  assert.deepEqual(readProgress(store), { done: [], lessons: [], started: [], finished: false, offered: false });
  markChapter('welcome', store);
  markChapter('welcome', store);
  markChapter('camera', store);
  assert.deepEqual([...store.map.keys()], [BASICS_PROGRESS_KEY]);
  assert.deepEqual(readProgress(store).done, ['welcome', 'camera']);
  const starts = chapterStarts(flattenChapters(BASICS_TUTORIAL.chapters));
  assert.equal(resumeStep(readProgress(store), BASICS_TUTORIAL.chapters, (index) => starts[index]), starts[2]);
  markFinished(store);
  assert.equal(resumeStep(readProgress(store), BASICS_TUTORIAL.chapters, (index) => starts[index]), 0);
  store.setItem(BASICS_PROGRESS_KEY, '{not json');
  assert.deepEqual(readProgress(store), { done: [], lessons: [], started: [], finished: false, offered: false });
});

test('the first Daily offer is due once: never after it shows, the tutorial is finished or a Daily is played', () => {
  const store = fakeStore();
  assert.equal(offerDue({ dailyPlayed: false, progress: readProgress(store) }), true);
  assert.equal(offerDue({ dailyPlayed: true, progress: readProgress(store) }), false);
  markOffered(store);
  assert.equal(offerDue({ dailyPlayed: false, progress: readProgress(store) }), false);
  const finished = fakeStore();
  markFinished(finished);
  assert.equal(offerDue({ dailyPlayed: false, progress: readProgress(finished) }), false);
});

test('the offer: Start starts, Skip or closing skips, each once', () => {
  const copy = { kicker: 'Welcome', title: 'New here?', line: 'Learn the basics.', start: 'Start', skip: 'Skip' };
  const counts = { start: 0, skip: 0 };
  const hooks = { copy, onStart: () => counts.start++, onSkip: () => counts.skip++ };
  showBasicsOffer(hooks);
  document.body.querySelector('.basics-offer-skip').click();
  assert.deepEqual(counts, { start: 0, skip: 1 });
  assert.equal(document.body.querySelector('.basics-offer'), null);
  showBasicsOffer(hooks);
  document.body.querySelector('.basics-offer-start').click();
  assert.deepEqual(counts, { start: 1, skip: 1 });
  showBasicsOffer(hooks);
  document.body.querySelector('.sheet-close').click();
  assert.deepEqual(counts, { start: 1, skip: 2 });
  assert.equal(document.body.querySelector('.basics-offer'), null);
});

test('four lessons cover the twelve chapters in order, three each', () => {
  assert.deepEqual(BASICS_LESSONS.map((lesson) => lesson.title), ['Getting around', 'Residents and homes', 'Water and power', 'Finishing a puzzle']);
  assert.deepEqual(BASICS_LESSONS.flatMap((lesson) => lesson.chapters), BASICS_TUTORIAL.chapters.map((chapter) => chapter.id));
  assert.ok(BASICS_LESSONS.every((lesson) => lesson.chapters.length === 3));
});

test('lesson progress: new, started, done; Continue opens the first chapter not finished; none is locked', () => {
  const store = fakeStore();
  const [first, second] = BASICS_LESSONS;
  assert.deepEqual(BASICS_LESSONS.map((lesson) => lessonState(readProgress(store), lesson)), ['new', 'new', 'new', 'new']);
  markLessonStarted(second.id, store);
  assert.equal(lessonState(readProgress(store), second), 'started');
  assert.equal(lessonResume(readProgress(store), second), 0);
  markChapter('welcome', store);
  assert.equal(lessonState(readProgress(store), first), 'started');
  assert.equal(lessonResume(readProgress(store), first), 1);
  markLessonDone(first.id, store);
  assert.equal(lessonState(readProgress(store), first), 'done');
  assert.equal(lessonResume(readProgress(store), first), 0, 'a done lesson replays from its start');
});

test('How to play is the lesson menu: four cards with their state and nothing else to press', () => {
  const started = [];
  const states = ['done', 'started', 'new', 'new'];
  const menu = setupTutorial({ hooks: { lessons: { list: () => BASICS_LESSONS.map((lesson) => ({ ...lesson, topics: lesson.chapters })), state: (index) => states[index], start: (index, origin) => started.push([index, origin]) } } });
  menu.show({ origin: 'puzzle' });
  const sheet = document.querySelector('.lesson-sheet');
  const cards = [...sheet.querySelectorAll('.lesson-card')];
  assert.equal(cards.length, 4);
  assert.ok(cards[0].querySelector('.lesson-tick'), 'a done lesson shows a tick');
  assert.deepEqual(cards.map((card) => card.querySelector('.lesson-state').textContent), ['Replay', 'Continue', 'Start', 'Start']);
  assert.deepEqual([...sheet.querySelectorAll('button')].filter((button) => !button.classList.contains('lesson-card')).map((button) => button.className), ['plain sheet-close'], 'Close is the only other button');
  assert.equal(sheet.querySelector('.tutorial-stage, .tutorial-dots'), null, 'no quick reference');
  cards[2].click();
  assert.deepEqual(started, [[2, 'puzzle']]);
  assert.equal(menu.isOpen(), false);
});

test('the quick reference is gone from the live code', () => {
  const live = ['../js/arco.js', '../js/ui/tutorial.js', '../js/ui/copy.js', '../index.html'].map((file) => readFileSync(new URL(file, import.meta.url), 'utf8')).join('\n');
  for (const word of ['tutorview', 'core/tutorial.js', 'tutorialCards', 'TUTORIAL_CARDS', 'quick-reference']) assert.ok(!live.includes(word), word);
});

// A scene that only records the ops it is given, as its whole state
function opScene() {
  let ops = [];
  return {
    ops: () => ops.slice(),
    snapshot: () => ({ ops: ops.slice() }),
    restore: (snap) => {
      ops = snap.ops.slice();
    },
    apply: (op) => ops.push(JSON.stringify(op)),
  };
}
const quietClock = { now: () => 0, setTimeout: () => 0, clearTimeout: () => {} };

test('each lesson is its own run and starts from the exact scene of its first step in the whole tutorial', () => {
  const all = flattenChapters(BASICS_TUTORIAL.chapters);
  BASICS_LESSONS.forEach((lesson, index) => {
    const run = lessonTutorial(index);
    assert.deepEqual(run.chapters.map((chapter) => chapter.id), lesson.chapters, 'the timeline holds only this lesson');
    const whole = opScene();
    createTutorialRun({ chapters: BASICS_TUTORIAL.chapters, scene: whole, clock: quietClock }).start(all.findIndex((step) => step.chapterId === lesson.chapters[0]));
    const alone = opScene();
    createTutorialRun({ chapters: run.chapters, scene: alone, clock: quietClock, prelude: run.prelude }).start(0);
    assert.deepEqual(alone.ops(), whole.ops(), lesson.id);
  });
});

test('a lesson ends in a Lesson done box: Next lesson and Back to lessons, the last one offers the Daily', () => {
  BASICS_LESSONS.forEach((lesson, index) => {
    const end = lessonTutorial(index).chapters.at(-1).steps.at(-1);
    assert.equal(end.final, true);
    assert.equal(end.label, `Lesson ${index + 1} done`);
    assert.deepEqual(end.actions.map((entry) => entry.id), index < 3 ? ['next', 'lessons'] : ['daily', 'lessons']);
  });
  assert.equal(lessonTutorial(0).prelude.length, 0);
  assert.equal(lessonTutorial(3).title, 'Lesson 4: Finishing a puzzle');
});

test('the first resident click only opens her card: no pick-up there, and the card panel comes in', () => {
  const steps = flattenChapters(BASICS_TUTORIAL.chapters);
  const open = steps.find((step) => step.wait && step.wait.action && step.wait.action.kind === 'card');
  assert.ok(open, 'a step waits for the card');
  assert.ok(!(open.allow || []).some((action) => action.kind === 'pick-resident'), 'no pick-up in the card step');
  assert.ok((open.panels || []).includes('card'));
  const run = createTutorialRun({ chapters: BASICS_TUTORIAL.chapters, scene: { snapshot: () => ({}), restore: () => {}, apply: () => {} }, clock: quietClock });
  run.start(open.index);
  assert.equal(run.allow({ kind: 'pick-resident', resident: 'r1' }), false);
  const first = steps.findIndex((step) => (step.allow || []).some((action) => action.kind === 'pick-resident'));
  assert.ok(first > open.index, 'pick-up opens only in a later move-in step');
  const panel = readFileSync(new URL('../js/ui/residentpanel.js', import.meta.url), 'utf8');
  assert.match(panel, /kind: 'pick-resident', resident: record\.id, quiet: true/);
});

// Ken, Run F1: read-only text over READ_CLICK_CHARS waits for a click or Next; shorter text keeps its reading time
test('every read-only lesson step times by its own text, never a fixed length', () => {
  for (const chapter of BASICS_TUTORIAL.chapters) {
    for (const step of chapter.steps) {
      if (step.mode === 'do') {
        assert.ok(!step.wait || !('ms' in step.wait), `${chapter.id}: a hands-on step has no timer`);
        continue;
      }
      if (step.final) continue;
      assert.ok(!step.wait || step.wait.ms === undefined, `${chapter.id}: ${step.bubble.text} has a fixed time`);
      if (stepText(step).length > READ_CLICK_CHARS) {
        assert.equal(stepTime(step, false), Infinity, `${chapter.id}: long text waits for a click`);
        assert.equal(stepTime(step, true), Infinity);
        continue;
      }
      const time = stepTime(step, false);
      assert.equal(time, Math.min(READ_MAX_MS, Math.max(READ_MIN_MS, READ_BASE_MS + stepText(step).length * READ_MS_PER_CHAR)));
      assert.equal(stepTime(step, true), Math.round(time * COMFY_FACTOR));
    }
  }
  assert.deepEqual([READ_BASE_MS, READ_MS_PER_CHAR, READ_MIN_MS, READ_MAX_MS, COMFY_FACTOR, DONE_PAUSE_MS], [1000, 55, 1500, 6500, 1.5, 1200], 'Ken, Run T8: 1.0 s plus 55 ms a character, 1.5 to 6.5 s');
});

test('Lesson 1: two short welcome boxes, an Identify hover step that waits, and the site tags in the site box', () => {
  const welcome = BASICS_TUTORIAL.chapters.find((chapter) => chapter.id === 'welcome').steps;
  const opening = welcome.filter((step) => step.mode === 'watch').slice(0, 2);
  assert.equal(welcome.indexOf(opening[1]), 1, 'two welcome boxes come first');
  for (const step of opening) assert.ok(step.bubble.text.length < 70, step.bubble.text);
  const hover = welcome.find((step) => step.wait && step.wait.action && step.wait.action.kind === 'ident-hover');
  assert.equal(hover.bubble.text, 'Hover anything to learn what it is.');
  assert.equal(hover.act, "Press Q when you're done");
  assert.deepEqual(hover.wait.also, { kind: 'identify', on: false }, 'Q also finishes it');
  assert.equal(hover.wait.ms, undefined, 'it waits for its trigger');
  const site = BASICS_TUTORIAL.chapters.find((chapter) => chapter.id === 'site').steps;
  const tagged = site.filter((step) => step.chips);
  assert.equal(tagged.length, 1, 'the tags sit in one existing box');
  assert.deepEqual(tagged[0].chips.map((chip) => chip.kind), ['site', 'anchor']);
});

test('Lesson 2: building upward in general, and residents move in the main way the game uses: click, then click', () => {
  const placing = BASICS_TUTORIAL.chapters.find((chapter) => chapter.id === 'placing').steps;
  assert.ok(placing.some((step) => step.bubble.text === 'You can build upward: most pieces sit on top of others.'));
  assert.ok(!placing.some((step) => /stack on homes/.test(step.bubble.text)));
  for (const id of ['housing', 'wants']) {
    const house = BASICS_TUTORIAL.chapters.find((chapter) => chapter.id === id).steps.find((step) => step.wait && step.wait.action && step.wait.action.kind === 'house');
    assert.match(house.act, /^Click \w+, then the /);
    assert.deepEqual(house.demo.map((move) => Object.keys(move).filter((key) => key !== 'dashed')), [['click'], ['click']], 'the demo shows the same clicks');
  }
});

// Ken, Run T9: power ports at the house first, then the catcher and its water ports, then the lesson as before
test('Lesson 3: ports cards first, the catcher home pipe before the pump, then turbine to pump and top home, each hands-on step framed', async () => {
  const { BASICS_PUZZLE } = await import('../js/tutorial/basicspuzzle.js');
  const { variantMounts } = await import('../js/core/mounts.js');
  const water = BASICS_TUTORIAL.chapters.find((chapter) => chapter.id === 'water').steps;
  const power = BASICS_TUTORIAL.chapters.find((chapter) => chapter.id === 'power').steps;
  const opsOf = (step) => step.scene || [];
  const [homePower, source, homeWater] = water;
  assert.deepEqual(homePower.ports.map((row) => row.skins[0]), ['power-source', 'power', 'power-relay'], 'power ports first');
  assert.deepEqual(homePower.ports.map((row) => row.name), ['Power source', 'Power in', 'Power relay']);
  const home = BASICS_PUZZLE.site.find((piece) => piece.id === 1);
  const powerIndexes = variantMounts(home).filter((port) => port.type === 'power').map((port) => port.index);
  assert.ok(homePower.focus.length > 0 && homePower.focus.every((target) => target.port.piece === 'home' && powerIndexes.includes(target.port.index)), 'the highlight is on the house\'s power ports');
  assert.ok(opsOf(homePower).some((op) => op.op === 'camera' && op.fit && op.fit.every((target) => target.port && target.port.piece === 'home')), 'the camera frames the house\'s power ports');
  assert.equal(opsOf(homePower).some((op) => op.op === 'site'), false, 'no catcher on show yet');
  assert.deepEqual(opsOf(source).find((op) => op.op === 'site').add, ['catcher'], 'then the catcher, no pump on show yet');
  assert.deepEqual(homeWater.ports.map((row) => row.skins[0]), ['water-source', 'water-in', 'water-out'], 'then water ports');
  assert.deepEqual(homeWater.ports.map((row) => row.name), ['Water source', 'Water in', 'Water out']);
  for (const step of [homePower, homeWater]) assert.ok(step.ports.every((row) => row.name && row.line));
  assert.ok(opsOf(homeWater).some((op) => op.op === 'camera' && op.fit && op.fit.length === 1 && op.fit[0].port && op.fit[0].port.piece === 'catcher'), 'the water card frames the catcher\'s port close');
  assert.equal(homeWater.mode, 'watch');
  const lineOrder = [...water, ...power].filter((step) => step.wait && step.wait.action && step.wait.action.kind === 'line').map((step) => step.wait.action.ends.join('>'));
  assert.deepEqual(lineOrder, ['catcher>home', 'catcher>pump', 'pump>topHome', 'turbine>pump', 'turbine>topHome', 'turbine>home']);
  const pumpShown = water.findIndex((step) => opsOf(step).some((op) => op.op === 'site' && op.add.includes('pump')));
  const higher = water.findIndex((step) => /can't reach it/.test(step.bubble.text));
  assert.ok(higher > 0 && higher < pumpShown, 'the top home out of reach comes before the pump');
  assert.match(water.find((step) => step.accent === 'warn').bubble.text, /no power/);
  assert.match(water.find((step) => /more than one line/.test(step.bubble.text)).act, /catcher's source/);
  for (const chapter of ['water', 'power', 'wants']) {
    for (const step of BASICS_TUTORIAL.chapters.find((entry) => entry.id === chapter).steps) {
      if (step.mode !== 'do' || step.joined) continue; // a joined step carries on the line, camera held
      assert.ok(opsOf(step).some((op) => op.op === 'camera'), `${chapter}: ${step.bubble.text} sets its own framing`);
    }
  }
});

test('Lesson 4 ends on the second You are ready box with Play today\'s puzzle as a button; done stays done after leaving and starting again', () => {
  const run = lessonTutorial(3);
  const steps = flattenChapters(run.chapters);
  const ready = run.chapters.at(-1);
  assert.equal(ready.id, 'ready');
  assert.equal(ready.steps.length, 2);
  assert.deepEqual([steps.at(-1).chapterId, steps.at(-1).inChapter], ['ready', 1], 'the timeline ends at that box');
  assert.equal(ready.steps[1].final, true);
  assert.equal(steps.filter((step) => step.final).length, 1);
  const daily = ready.steps[1].actions.find((entry) => entry.id === 'daily');
  assert.equal(daily.label, "Play today's puzzle");
  assert.ok(!steps.some((step) => step.wait && step.wait.action && step.wait.action.kind === 'daily'), 'not a step of its own');
  const store = fakeStore();
  const lesson = BASICS_LESSONS[3];
  markLessonStarted(lesson.id, store);
  markLessonDone(lesson.id, store);
  markFinished(store);
  markLessonStarted(lesson.id, store);
  assert.equal(lessonState(readProgress(store), lesson), 'done');
  assert.equal(lessonResume(readProgress(store), lesson), 0);
  assert.equal(readProgress(store).finished, true);
});

// Ken, Run F1: long read-only boxes never move on by timer; a click or Next does
test('a long read-only step waits for the player, a short one keeps its timer', () => {
  assert.equal(READ_CLICK_CHARS, 110);
  const long = { mode: 'watch', bubble: { text: 'x'.repeat(READ_CLICK_CHARS + 1), at: null } };
  const short = { mode: 'watch', bubble: { text: 'x'.repeat(READ_CLICK_CHARS), at: null } };
  const chapters = [{ id: 'one', steps: [long, short, { mode: 'watch', final: true, bubble: { text: 'end', at: null }, wait: { ms: Infinity } }] }];
  let now = 0;
  const pending = [];
  const clock = { now: () => now, setTimeout: (callback, ms) => (pending.push({ at: now + ms, callback }), pending.length), clearTimeout: (handle) => { if (pending[handle - 1]) pending[handle - 1].callback = null; } };
  const tick = (ms) => {
    now += ms;
    for (const entry of pending) if (entry.callback && entry.at <= now) {
      const callback = entry.callback;
      entry.callback = null;
      callback();
    }
  };
  const run = createTutorialRun({ chapters, scene: { snapshot: () => ({}), restore: () => {}, apply: () => {} }, clock });
  run.start(0);
  assert.equal(run.state().clickToGo, true);
  tick(60000);
  assert.equal(run.state().index, 0, 'no timer on the long step');
  assert.equal(run.next(), true);
  assert.equal(run.state().index, 1);
  assert.equal(run.state().clickToGo, false);
  tick(READ_MAX_MS);
  assert.equal(run.state().index, 2, 'the short step still moves on by its timer');
  assert.equal(run.state().clickToGo, false, 'a final box is never click to continue');
  const waiting = flattenChapters(BASICS_TUTORIAL.chapters).filter(waitsForClick).map((step) => `${step.chapterId} ${step.inChapter + 1}`);
  assert.deepEqual(waiting, ['site 3', 'water 1', 'water 3', 'water 8']);
});
