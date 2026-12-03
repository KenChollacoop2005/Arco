import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './fakedom.js';
import { COPY } from '../js/ui/copy.js';
import { POINTS, WIRE_BUDGET_CELLS } from '../js/config.js';
import { TUTORIAL_CARDS, TUTORIAL_LOOP_RANGE, TUTORIAL_SEEN_KEY, tutorialNumbers, fillTutorial, loopTime, alongPath, pathUpTo, tutorialDue, stepFor } from '../js/core/tutorial.js';

installFakeDom();
globalThis.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = () => {};
const store = new Map();
globalThis.localStorage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)) };
const { setupTutorial, sampleResults } = await import('../js/ui/tutorial.js');

// Ken, Run E2: nine cards, Ports before Power, each looping every 3 to 5 seconds
test('nine cards in order, each loop 3 to 5 s, the still frame inside the loop', () => {
  assert.deepEqual(TUTORIAL_CARDS.map((card) => card.id), ['goal', 'place', 'move', 'residents', 'ports', 'power', 'water', 'scoring', 'arcology', 'daily']);
  for (const card of TUTORIAL_CARDS) {
    assert.ok(card.loopMs >= TUTORIAL_LOOP_RANGE[0] && card.loopMs <= TUTORIAL_LOOP_RANGE[1], card.id);
    assert.ok(card.stillMs > 0 && card.stillMs < card.loopMs, card.id);
    assert.ok(COPY.tutorialCards[card.id].title && COPY.tutorialCards[card.id].text, card.id);
  }
});

test('loops are deterministic, and reduced motion always shows the still frame', () => {
  const [card] = TUTORIAL_CARDS;
  assert.equal(loopTime(card, 1000, false), 1000);
  assert.equal(loopTime(card, card.loopMs + 1000, false), 1000);
  assert.equal(loopTime(card, 123456, true), card.stillMs);
});

// Ken, Run E1: numbers read from config and the scoring code, never typed into the copy
test('every number in the copy comes from config, and no card has a dash or a stray brace', () => {
  const numbers = tutorialNumbers();
  assert.equal(numbers.siteMove, `${Math.abs(POINTS.siteMove)} point${Math.abs(POINTS.siteMove) === 1 ? '' : 's'}`);
  assert.equal(numbers.demolition, `${Math.abs(POINTS.demolition)} points`);
  assert.equal(numbers.wireCells, String(WIRE_BUDGET_CELLS));
  const shifted = tutorialNumbers({ ...POINTS, happy: 99 });
  assert.ok(fillTutorial(COPY.tutorialCards.scoring.text, shifted).includes('99 points'));
  for (const card of TUTORIAL_CARDS) {
    const { title, text } = COPY.tutorialCards[card.id];
    const filled = fillTutorial(text);
    assert.ok(!/[{}]/.test(filled), card.id);
    assert.ok(!/[–—]/.test(title + filled), `${card.id} has a dash`);
    assert.ok(!/\d/.test(text), `${card.id}: numbers come from config`);
  }
  assert.throws(() => fillTutorial('{nothing}'));
  const { rows, total, par } = sampleResults();
  assert.equal(rows.find(([key]) => key === 'needs')[1] % POINTS.needMet, 0);
  assert.equal(total, rows.reduce((sum, [, value]) => sum + value, 0));
  assert.ok(total > par, 'the sample beats par');
});

test('paths: a point along and the drawn part of a polyline', () => {
  const path = [[0, 0, 0], [10, 0, 0], [10, 10, 0]];
  assert.deepEqual(alongPath(path, 0.5), [10, 0, 0]);
  assert.deepEqual(alongPath(path, 0.75), [10, 5, 0]);
  assert.deepEqual(pathUpTo(path, 0.25), [[0, 0, 0], [5, 0, 0]]);
  assert.deepEqual(pathUpTo(path, 1), path);
});

// Ken, Run E1: opens by itself the first Daily only; never again once finished or skipped
test('the first Daily opens it unless this device or the account has seen it; arrows step', () => {
  assert.equal(tutorialDue({ daily: true, deviceSeen: false, accountSeen: false }), true);
  assert.equal(tutorialDue({ daily: false, deviceSeen: false, accountSeen: false }), false);
  assert.equal(tutorialDue({ daily: true, deviceSeen: true, accountSeen: false }), false);
  assert.equal(tutorialDue({ daily: true, deviceSeen: false, accountSeen: true }), false);
  assert.equal(stepFor('ArrowRight', 0, 8), 1);
  assert.equal(stepFor('ArrowRight', 7, 8), 7);
  assert.equal(stepFor('ArrowLeft', 0, 8), 0);
  assert.equal(stepFor('x', 3, 8), null);
});

function fakeApi(user = null) {
  const listeners = [];
  const marks = [];
  return { user: () => user, onChange: (listener) => listeners.push(listener), markTutorial: async () => marks.push(1), marks };
}

const fakeView = () => {
  const shown = [];
  return { shown, show: (id) => { shown.push(id); return !['scoring', 'daily'].includes(id); }, frame: () => ({ cursor: null, tags: [] }), project: () => [0, 0], size: () => [600, 300], dispose() {} };
};

test('the pop-up walks the cards with Next, Back and the keys, and the last card starts the Daily', () => {
  store.clear();
  const view = fakeView();
  let started = 0;
  const api = fakeApi({ username: 'ken', tutorialSeen: false });
  const tutorial = setupTutorial(api, { createView: () => view, reducedMotion: () => true, hooks: { startDaily: () => started++ } });
  assert.equal(tutorial.maybeShow({ daily: true }), true);
  const sheet = document.body.querySelector('.tutorial-sheet');
  assert.equal(sheet.querySelector('.tutorial-title').textContent, COPY.tutorialCards.goal.title);
  assert.equal(sheet.querySelectorAll('.tutorial-dot').length, 10);
  assert.equal(sheet.querySelector('.tutorial-back').disabled, true);
  sheet.querySelector('.tutorial-next').click();
  assert.equal(sheet.querySelector('.tutorial-title').textContent, COPY.tutorialCards.place.title);
  for (const handler of window.listeners.keydown) handler({ key: 'End', stopPropagation() {}, preventDefault() {} });
  assert.equal(sheet.querySelector('.tutorial-title').textContent, COPY.tutorialCards.daily.title);
  assert.equal(sheet.querySelector('.tutorial-next').textContent, COPY.tutorialStartDaily);
  assert.ok(sheet.querySelector('.tutorial-calendar'), 'flat card drawn');
  sheet.querySelector('.tutorial-next').click();
  assert.equal(started, 1);
  assert.equal(document.body.querySelector('.tutorial-sheet'), null);
  assert.equal(store.get(TUTORIAL_SEEN_KEY), '1', 'remembered on the device');
  assert.equal(api.marks.length, 1, 'and on the account');
  assert.equal(tutorial.maybeShow({ daily: true }), false, 'never again by itself');
  assert.deepEqual(view.shown.slice(0, 2), ['goal', 'place']);
});

test('Skip closes and counts as seen; opened outside a Daily the last card reads Close', () => {
  store.clear();
  const tutorial = setupTutorial(fakeApi(), { createView: fakeView, reducedMotion: () => true });
  tutorial.show();
  const sheet = document.body.querySelector('.tutorial-sheet');
  for (const handler of window.listeners.keydown) handler({ key: 'End', stopPropagation() {}, preventDefault() {} });
  assert.equal(sheet.querySelector('.tutorial-next').textContent, COPY.tutorialClose);
  sheet.querySelector('.tutorial-skip').click();
  assert.equal(document.body.querySelector('.tutorial-sheet'), null);
  assert.equal(store.get(TUTORIAL_SEEN_KEY), '1');
  assert.equal(tutorial.maybeShow({ daily: true }), false);
});
