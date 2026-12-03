import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, settle } from './fakedom.js';
import { COPY } from '../js/ui/copy.js';
import { dailyId, easternDate } from '../js/core/daily.js';

installFakeDom();
const { setupBoard, happinessOf } = await import('../js/ui/board.js');

const today = dailyId(easternDate());
const report = { layout: { pieces: [], residents: {} }, score: { points: 40, percent: 80 } };
function fakeApi() {
  let user = null;
  const listeners = [];
  const api = {
    sent: [],
    user: () => user,
    onChange: (listener) => listeners.push(listener),
    signIn(name) {
      user = { username: name, playerId: '#000-003' };
      for (const listener of listeners) listener(user);
    },
    submit: (entry) => {
      api.sent.push(entry);
      return Promise.resolve({ ok: true, data: {} });
    },
    leaderboard: () => Promise.resolve({ ok: true, data: { top: [], you: null } }),
  };
  return api;
}

test('a signed out Daily offers sign in or sign up, then posts that same layout once signed in', async () => {
  const api = fakeApi();
  const opened = [];
  const posted = [];
  const section = document.createElement('section');
  const board = setupBoard(api, { section, openProfile: (tab) => opened.push(tab), onPosted: (game) => posted.push(game.puzzle.id) });
  await board.post({ puzzle: { id: today } }, report);
  const buttons = section.querySelectorAll('.results-board-enter button');
  assert.deepEqual(buttons.map((button) => button.textContent), [COPY.boardSignInButton, COPY.boardSignUpButton]);
  buttons[1].click();
  assert.deepEqual(opened, ['signup']);
  assert.equal(api.sent.length, 0);
  api.signIn('Ken');
  await settle();
  await settle();
  assert.equal(api.sent.length, 1);
  // Run F1: the submit also carries each resident's meter, for the server's offer rolls
  assert.deepEqual(api.sent[0], { puzzleId: today, layout: report.layout, points: 40, percent: 80, happiness: happinessOf(report) });
  assert.deepEqual(posted, [today]);
});

test('a result from an older day waits for nobody: signing in later does not post it', async () => {
  const api = fakeApi();
  const section = document.createElement('section');
  const board = setupBoard(api, { section, openProfile: () => {} });
  await board.post({ puzzle: { id: 'arco-2026-11-01' } }, report);
  api.signIn('Ken');
  await settle();
  assert.equal(api.sent.length, 0);
});
