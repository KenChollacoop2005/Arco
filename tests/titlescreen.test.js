import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom } from './fakedom.js';
import { COPY } from '../js/ui/copy.js';
import { titleStrokes, TITLE_VIEW } from '../js/core/titleart.js';

installFakeDom();
const { setupTitleScreen } = await import('../js/ui/titlescreen.js');

test('the drawn title is seeded: the same strokes every load, inside its view box', () => {
  const first = titleStrokes();
  assert.deepEqual(titleStrokes(), first);
  assert.notDeepEqual(titleStrokes('other').strokes.map((stroke) => stroke.d), first.strokes.map((stroke) => stroke.d));
  const kinds = new Set(first.strokes.map((stroke) => stroke.kind));
  for (const kind of ['ink', 'echo', 'pencil', 'wire', 'scaffold', 'dim']) assert.ok(kinds.has(kind), kind);
  for (const stroke of first.strokes) {
    const numbers = stroke.d.match(/-?\d+(\.\d+)?/g).map(Number);
    for (let index = 0; index < numbers.length; index += 2) {
      assert.ok(numbers[index] >= 0 && numbers[index] <= TITLE_VIEW[0], `x ${numbers[index]}`);
      assert.ok(numbers[index + 1] >= 0 && numbers[index + 1] <= TITLE_VIEW[1], `y ${numbers[index + 1]}`);
    }
    assert.ok(stroke.order >= 0 && stroke.order <= first.steps);
  }
});

function fakeApi(user = null) {
  const listeners = [];
  return { user: () => user, onChange: (listener) => listeners.push(listener), set(next) {
    user = next;
    for (const listener of listeners) listener(user);
  } };
}

function screenWith(api, overrides = {}) {
  const calls = [];
  const screen = document.createElement('section');
  const title = setupTitleScreen(api, {
    screen,
    reducedMotion: () => true,
    hooks: {
      today: () => '2026-11-30',
      accountDailies: () => null,
      daily: () => calls.push('daily'),
      sandbox: () => calls.push('sandbox'),
      collection: () => calls.push('collection'),
      openAccount: (tab, then) => calls.push(`account:${tab}:${then || ''}`),
      ...overrides,
    },
  });
  return { screen, title, calls };
}

test('signed out: date on the Daily, Collection locked and opening sign in, sign in and sign up side by side', () => {
  const { screen, title, calls } = screenWith(fakeApi());
  title.show({ animate: true });
  assert.equal(screen.hidden, false);
  assert.ok(document.body.classList.contains('has-title'));
  assert.equal(screen.querySelector('.title-tagline').textContent, 'A daily puzzle in concrete.');
  assert.equal(screen.querySelector('.title-daily .title-button-note').textContent, 'NOV 30 2026');
  assert.equal(screen.querySelector('.title-daily .title-button-status').hidden, true);
  assert.deepEqual(['.title-daily', '.title-sandbox', '.title-collection'].map((name) => screen.querySelector(name).querySelector('.title-button-label').textContent), [COPY.titleDaily, COPY.titleSandbox, COPY.titleCollection]);
  const collection = screen.querySelector('.title-collection');
  assert.ok(collection.classList.contains('is-locked'));
  collection.click();
  screen.querySelector('.title-signup').click();
  screen.querySelector('.title-daily').click();
  screen.querySelector('.title-sandbox').click();
  assert.deepEqual(calls, ['account:signin:collection', 'account:signup:', 'daily', 'sandbox']);
  title.hide();
  assert.equal(screen.hidden, true);
  assert.ok(!document.body.classList.contains('has-title'));
});

test('signed in: Played or the streak from the account, the Collection opens', () => {
  const api = fakeApi();
  let dailies = { stats: { streak: 4 }, lastDaily: '2026-11-29' };
  const { screen, title, calls } = screenWith(api, { accountDailies: () => dailies });
  title.show();
  api.set({ username: 'Ken', playerId: '#000-002', avatar: null });
  const status = screen.querySelector('.title-daily .title-button-status');
  assert.equal(status.textContent, 'Streak 4');
  dailies = { stats: { streak: 5 }, lastDaily: '2026-11-30' };
  title.render();
  assert.equal(screen.querySelector('.title-daily .title-button-status').textContent, COPY.titlePlayed);
  assert.ok(!screen.querySelector('.title-collection').classList.contains('is-locked'));
  screen.querySelector('.title-collection').click();
  assert.equal(screen.querySelector('.title-name').textContent, 'Ken');
  assert.equal(screen.querySelector('.title-id').textContent, '#000-002');
  screen.querySelector('.title-me').click();
  assert.deepEqual(calls, ['collection', 'account:null:']);
});

test('the page: title section, wordmark button, Sandbox tab, no placeholder x, styles linked', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="titleScreen"/);
  assert.match(html, /id="wordmarkButton"/);
  assert.match(html, /css\/title\.css/);
  assert.doesNotMatch(html, /logoSlot/);
  assert.equal(COPY.tabGenerate, 'Sandbox');
  const css = readFileSync(new URL('../css/title.css', import.meta.url), 'utf8');
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test('start up shows only the grid paper: the body starts covered and the cover lifts at the end of boot', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<body[^>]*class="is-booting"/);
  const css = readFileSync(new URL('../css/title.css', import.meta.url), 'utf8');
  assert.match(css, /body\.is-booting::before[^{]*\{[^}]*position: fixed; inset: 0; z-index: 100;/);
  const entry = readFileSync(new URL('../js/arco.js', import.meta.url), 'utf8').trimEnd();
  assert.ok(entry.endsWith("document.body.classList.remove('is-booting');"), 'lifted as the last step');
});
