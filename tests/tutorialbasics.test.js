import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { installFakeDom } from './fakedom.js';
import { scorePuzzleLayout } from '../js/core/puzzle.js';
import { BASICS_PUZZLE, BASICS_ANSWER, BASICS_LINES, BASICS_NAMES, BASICS_SPOTS } from '../js/tutorial/basicspuzzle.js';
import { BASICS_TUTORIAL } from '../js/tutorial/basics.js';
import { flattenChapters, chapterStarts } from '../js/tutorial/engine.js';
import { BASICS_PROGRESS_KEY, readProgress, markChapter, markFinished, markOffered, offerDue, resumeStep } from '../js/tutorial/progress.js';

installFakeDom();
const { showBasicsOffer } = await import('../js/tutorial/offer.js');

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
  assert.deepEqual(last.actions.map((entry) => entry.id), ['daily', 'menu']);
});

test('every box is short: two sentences at most, and each hands-on step names its exact action', () => {
  const MAX_TEXT = 90; // characters in one box
  const MAX_ACT = 50; // characters in the action line
  for (const chapter of BASICS_TUTORIAL.chapters) {
    for (const step of chapter.steps) {
      const texts = [step.bubble && step.bubble.text, step.doneBubble && step.doneBubble.text, step.hint].filter(Boolean);
      for (const text of texts) {
        assert.ok(text.length <= MAX_TEXT, `${chapter.id}: ${text}`);
        assert.ok(text.split(/[.?!](?:\s|$)/).filter((part) => part.trim()).length <= 2, `${chapter.id}: ${text}`);
        assert.ok(!/[\u2013\u2014{}]/.test(text), `${chapter.id}: ${text}`);
      }
      if (step.mode === 'do') {
        assert.ok(step.act && step.act.length <= MAX_ACT, `${chapter.id}: ${step.act}`);
        assert.ok(step.doneBubble && step.doneBubble.text, `${chapter.id} has a Nice box`);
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
  assert.deepEqual(readProgress(store), { done: [], finished: false, offered: false });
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
  assert.deepEqual(readProgress(store), { done: [], finished: false, offered: false });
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
