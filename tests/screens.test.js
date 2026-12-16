import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './fakedom.js';
import { SCREENS, ACCOUNT_SCREENS, screenSteps, screenTarget, runListeners, staleDaily } from '../js/core/screens.js';

// The game as goTo in js/arco.js drives it: each step's effect, and what the mode listeners load
function game(signedIn) {
  const state = { mode: 'generate', world: 'sandbox', kind: 'daily', title: true, lessons: false, lesson: false, signIn: false };
  // A mode or kind change loads that screen's own world, unless a lesson holds the tab
  const load = () => {
    if (state.lesson) return;
    if (state.mode === 'puzzle') state.world = state.kind;
    else if (state.mode === 'generate') state.world = 'sandbox';
    else if (state.mode === 'arcology') state.world = 'arcology';
  };
  const effects = {
    stopLesson: () => (state.lesson = false),
    closeLessons: () => (state.lessons = false),
    closeSignIn: () => (state.signIn = false),
    showTitle: () => (state.title = true),
    hideTitle: () => (state.title = false),
    openLessons: () => (state.lessons = true),
    startLesson: () => Object.assign(state, { lesson: true, title: false, mode: 'puzzle', world: 'tutorial' }),
    openSignIn: () => (state.signIn = true),
    kind: (value) => {
      state.kind = value;
      if (state.mode === 'puzzle') load();
    },
    mode: (value) => {
      state.mode = value;
      load();
    },
  };
  return {
    state,
    goTo(screen) {
      for (const [step, value] of screenSteps(state, screen, { signedIn })) effects[step](value);
    },
  };
}

const same = (state, target) => Object.keys(target).every((key) => target[key] === null || state[key] === target[key]);

test('screens (Ken, Run T6B): every pair of screens, both ways, signed in and out, lands on the target alone', () => {
  for (const signedIn of [true, false]) {
    for (const from of SCREENS) {
      for (const to of SCREENS) {
        if (from === to) continue;
        for (const [first, second] of [[from, to], [to, from]]) {
          const play = game(signedIn);
          // Reach the first screen from the Daily, so a signed out account screen sits over a game
          play.goTo('daily');
          play.goTo(first);
          const under = { ...play.state };
          play.goTo(second);
          const target = screenTarget(second, { signedIn, under });
          assert.ok(same(play.state, target), `${signedIn ? 'in' : 'out'}: ${first} to ${second} gave ${JSON.stringify(play.state)}, wanted ${JSON.stringify(target)}`);
          // Nothing of the old screen is left on show
          if (second !== 'tutorial') assert.equal(play.state.lesson, false, `${first} to ${second}: a lesson still runs`);
          if (second !== 'howto') assert.equal(play.state.lessons, false, `${first} to ${second}: the lesson menu is still open`);
          if (!(ACCOUNT_SCREENS.includes(second) && !signedIn)) assert.equal(play.state.signIn, false, `${first} to ${second}: sign in is still open`);
        }
      }
    }
  }
});

test('screens (Ken, Run T6B): Daily always loads the Daily, How to play always opens the lesson menu, the Arcology the Arcology', () => {
  for (const from of SCREENS) {
    const play = game(true);
    play.goTo(from);
    play.goTo('daily');
    assert.deepEqual([play.state.mode, play.state.world, play.state.kind, play.state.lesson], ['puzzle', 'daily', 'daily', false], `${from} to Daily`);
    play.goTo(from);
    play.goTo('howto');
    assert.equal(play.state.lessons, true, `${from} to How to play`);
    play.goTo(from);
    play.goTo('arcology');
    assert.deepEqual([play.state.mode, play.state.world, play.state.lesson, play.state.title], ['arcology', 'arcology', false, false], `${from} to the Arcology`);
  }
  // Signed out, the account screens ask to sign in and change nothing under it
  const play = game(false);
  play.goTo('daily');
  play.goTo('arcology');
  assert.deepEqual([play.state.mode, play.state.world, play.state.signIn], ['puzzle', 'daily', true]);
});

test('screens (Ken, Run T6B): one failing mode listener never stops the others', () => {
  const ran = [];
  const errors = runListeners([() => ran.push(1), () => { throw new Error('boom'); }, () => ran.push(3)], 'puzzle');
  assert.deepEqual(ran, [1, 3]);
  assert.equal(errors.length, 1);
});

test('screens (Ken, Run T6B): a Daily held from before midnight is not today\'s', () => {
  assert.equal(staleDaily({ date: '2026-12-14' }, '2026-12-15'), true);
  assert.equal(staleDaily({ date: '2026-12-15' }, '2026-12-15'), false);
  assert.equal(staleDaily(null, '2026-12-15'), false);
  assert.equal(staleDaily({ date: null }, '2026-12-15'), false);
});

test('screens (Ken, Run T6B): the score tab stays hidden for a world with no par, such as the Arcology under a lesson', async () => {
  const document = installFakeDom();
  globalThis.requestAnimationFrame = () => 0;
  globalThis.cancelAnimationFrame = () => {};
  for (const id of ['scoreTab', 'scoreFill', 'scoreCursor', 'scoreReadout', 'scoreFlag', 'scoreParLabel', 'scoreSparkles', 'scoreHelp', 'scoreRules', 'scoreRuleList']) {
    const element = document.createElement(id === 'scoreRuleList' ? 'ul' : 'div');
    element.id = id;
    document.body.append(element);
  }
  const { setupScoreTab } = await import('../js/ui/scoretab.js');
  const app = { mode: 'arcology', puzzle: { id: 'arcology:1', tray: [] }, modeListeners: [], showingPar: false };
  const residents = { report: () => null, onChange: () => {} };
  setupScoreTab(app, residents, { screenOf: () => null });
  app.mode = 'puzzle';
  assert.deepEqual(runListeners(app.modeListeners, 'puzzle'), [], 'no error on the switch');
  assert.equal(document.querySelector('#scoreTab').hidden, true);
});
