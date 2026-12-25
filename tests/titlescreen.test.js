import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom } from './fakedom.js';
import { COPY } from '../js/ui/copy.js';
import { titleStrokes, titleCounter, TITLE_VIEW, TITLE_LETTERS, TITLE_SCRIBBLE_MARGIN } from '../js/core/titleart.js';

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
    assert.ok(stroke.at >= 0 && stroke.dur > 0 && stroke.at + stroke.dur <= first.total);
  }
});

// Ken, Run D1: A, then R, then C, then O, each with its own moment
// Ken, Run D2: letters overlap, about 2.5 seconds in all, no letter faster than in D1
test('the title builds letter by letter, overlapping, in about 2.5 seconds, each letter with its own motion', () => {
  const { strokes, total, starts, spans } = titleStrokes();
  assert.ok(total >= 2300 && total <= 2700, `total ${total} ms`);
  assert.deepEqual(spans, { A: 980, R: 1000, C: 920, O: 1220 }, 'each letter as long as in D1');
  TITLE_LETTERS.slice(1).forEach((key, index) => {
    const before = TITLE_LETTERS[index];
    assert.ok(starts[key] > starts[before] && starts[key] < starts[before] + spans[before], `${key} starts before ${before} finishes`);
  });
  const inks = strokes.filter((stroke) => stroke.kind === 'ink');
  const letterOf = (stroke) => stroke.letter;
  const motions = (key) => new Set(inks.filter((stroke) => letterOf(stroke) === key).map((stroke) => stroke.motion));
  assert.deepEqual([...motions('A')], ['pour'], 'A: outline then the fill pours in');
  assert.deepEqual([...motions('R')], ['pour', 'turn'], 'R: fill, then the leg folds out');
  assert.deepEqual([...motions('C')], ['pour', 'turn'], 'C: arms, then the curved side swings round');
  assert.deepEqual([...motions('O')], ['pour', 'lower'], 'O: cast, then the crane lowers the top');
  const leg = inks.find((stroke) => stroke.motion === 'turn' && letterOf(stroke) === 'R');
  assert.ok(inks.filter((stroke) => letterOf(stroke) === 'R').every((stroke) => stroke.at <= leg.at), 'the leg comes last');
  const swing = inks.find((stroke) => stroke.motion === 'turn' && letterOf(stroke) === 'C');
  assert.ok(strokes.some((stroke) => stroke.kind === 'pencil' && stroke.motion === 'turn' && stroke.at === swing.at && stroke.dur === swing.dur), 'the compass radius swings with it');
  const top = inks.find((stroke) => stroke.motion === 'lower');
  assert.ok(strokes.some((stroke) => stroke.motion === 'reel' && stroke.at === top.at && stroke.dur === top.dur), 'the crane cable pays out as the top lowers');
  assert.ok(strokes.some((stroke) => stroke.kind === 'wire' && stroke.fill && stroke.motion === 'drawfill'), 'the formwork corner stays');
  for (const key of ['A', 'R', 'C', 'O']) {
    assert.ok(strokes.some((stroke) => (stroke.kind === 'pencil' || stroke.kind === 'dim') && letterOf(stroke) === key), `${key}: construction lines alongside`);
  }
});

// Ken, Run D2: no grey arc left in the C; the R's scribble stays in its counter
test('the compass arc is rubbed out by the end and the scribble keeps off the R counter edges', () => {
  const { strokes } = titleStrokes();
  const erased = strokes.filter((stroke) => stroke.motion === 'erase');
  assert.equal(erased.length, 1);
  assert.equal(erased[0].letter, 'C');
  assert.equal(erased[0].kind, 'pencil');
  const css = readFileSync(new URL('../css/title.css', import.meta.url), 'utf8');
  assert.match(css, /\.title-art \[data-motion='erase'\] \{ opacity: 0; \}/, 'hidden when finished or skipped');
  assert.match(css, /@keyframes title-erase \{[^}]*\}[^}]*\}[^}]*\}\s*to \{[^}]*opacity: 0;/, 'animation ends rubbed out');
  const scribble = strokes.find((stroke) => stroke.scribble);
  const ring = titleCounter();
  const centre = ring.reduce((sum, [x, y]) => [sum[0] + x / ring.length, sum[1] + y / ring.length], [0, 0]);
  const numbers = scribble.d.match(/-?\d+(\.\d+)?/g).map(Number);
  const room = TITLE_SCRIBBLE_MARGIN - scribble.width / 2 - 0.1;
  for (let index = 0; index < numbers.length; index += 2) {
    const point = [numbers[index], numbers[index + 1]];
    ring.forEach((from, edge) => {
      const to = ring[(edge + 1) % ring.length];
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const side = (p) => ((to[0] - from[0]) * (p[1] - from[1]) - (to[1] - from[1]) * (p[0] - from[0])) / length;
      const inward = Math.sign(side(centre));
      assert.ok(side(point) * inward >= room, `point ${point} within ${room} of counter edge ${edge}`);
    });
  }
});

function fakeApi(user = null) {
  const listeners = [];
  return { user: () => user, onChange: (listener) => listeners.push(listener), signIn: async () => ({ ok: true }), signUp: async () => ({ ok: true }), set(next) {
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
      arcology: () => calls.push('arcology'),
      collection: () => calls.push('collection'),
      profile: () => calls.push('profile'),
      afterSignIn: (then) => calls.push(`after:${then || ''}`),
      ...overrides,
    },
  });
  return { screen, title, calls };
}

test('signed out: date on the Daily, Collection locked, sign in and sign up side by side', () => {
  const { screen, title, calls } = screenWith(fakeApi());
  title.show({ animate: true });
  assert.equal(screen.hidden, false);
  assert.ok(document.body.classList.contains('has-title'));
  assert.equal(screen.querySelector('.title-tagline').textContent, 'A daily puzzle in concrete.');
  assert.equal(screen.querySelector('.title-daily .title-button-note').textContent, 'NOV 30 2026');
  assert.equal(screen.querySelector('.title-daily .title-button-status').hidden, true);
  // Ken, Run H2 interface: Daily, Arcology, Collection, How to play; no Sandbox; Run M13 adds Help
  assert.deepEqual([...screen.querySelector('.title-menu').children].filter((element) => element.classList.contains('title-button')).map((element) => element.querySelector('.title-button-label').textContent), [COPY.titleDaily, COPY.tutorialOpen, COPY.titleHelp, COPY.titleCollection, COPY.titleArcology]);
  assert.equal(screen.querySelector('.title-sandbox'), null);
  assert.ok(screen.querySelector('.title-collection').classList.contains('is-locked'));
  assert.ok(screen.querySelector('.title-arcology').classList.contains('is-locked'));
  screen.querySelector('.title-daily').click();
  assert.deepEqual(calls, ['daily']);
  title.hide();
  assert.equal(screen.hidden, true);
  assert.ok(!document.body.classList.contains('has-title'));
});

// Ken, Run D1: the form opens inline under the pair, not in the top right panel
test('signed out: Sign in and Sign up open the form inline under their pair; the same button folds it away', () => {
  const { screen, title, calls } = screenWith(fakeApi());
  title.show();
  const account = screen.querySelector('.title-account');
  assert.equal(screen.querySelector('.title-signin-form'), null, 'closed at first');
  screen.querySelector('.title-signin').click();
  const form = account.querySelector('.title-signin-form');
  assert.ok(form, 'inline in the account pair');
  assert.equal(account.children.at(-1), form, 'below the two buttons');
  assert.equal(form.querySelector('.account-tabs'), null, 'the pair is the switch');
  assert.equal(form.querySelector('.account-form .primary').textContent, COPY.accountSignIn);
  assert.equal(screen.querySelector('.title-signin').getAttribute('aria-expanded'), 'true');
  assert.ok(document.activeElement && document.activeElement.tagName === 'INPUT', 'username focused');
  screen.querySelector('.title-signup').click();
  assert.equal(screen.querySelector('.title-signin-form .primary').textContent, COPY.accountSignUp);
  screen.querySelector('.title-signup').click();
  assert.equal(screen.querySelector('.title-signin-form'), null, 'the same button again folds it');
  screen.querySelector('.title-collection').click();
  assert.ok(screen.querySelector('.title-signin-form'), 'the locked Collection opens sign in here too');
  assert.deepEqual(calls, ['after:', 'after:', 'after:', 'after:collection']);
  title.hide();
  title.show();
  assert.equal(screen.querySelector('.title-signin-form'), null, 'closed on the next visit');
});

test('the build plays once per page load; a click or a key skips it; reduced motion shows the finished title', () => {
  let reduced = false;
  const screen = document.createElement('section');
  const title = setupTitleScreen(fakeApi(), { screen, reducedMotion: () => reduced, hooks: { today: () => '2026-12-01', accountDailies: () => null, afterSignIn: () => {} } });
  const artOf = (host) => host.children[0].children[0];
  const drawing = () => artOf(screen).classList.contains('is-drawing');
  title.show({ animate: true });
  assert.equal(drawing(), true);
  screen.dispatch('pointerdown');
  assert.equal(drawing(), false, 'a click skips to the end');
  title.hide();
  title.show({ animate: true });
  assert.equal(drawing(), false, 'once per load');
  const again = document.createElement('section');
  const second = setupTitleScreen(fakeApi(), { screen: again, reducedMotion: () => reduced, hooks: { today: () => '2026-12-01', accountDailies: () => null, afterSignIn: () => {} } });
  second.show({ animate: true });
  for (const handler of window.listeners.keydown) handler({ key: 'a', target: again, stopPropagation() {} });
  assert.equal(artOf(again).classList.contains('is-drawing'), false, 'a key skips');
  second.hide();
  reduced = true;
  const third = document.createElement('section');
  setupTitleScreen(fakeApi(), { screen: third, reducedMotion: () => reduced, hooks: { today: () => '2026-12-01', accountDailies: () => null, afterSignIn: () => {} } }).show({ animate: true });
  assert.equal(artOf(third).classList.contains('is-drawing'), false, 'reduced motion: finished title');
});

test('signed in: the streak, then a countdown once the Daily is done; the Collection and Arcology open', () => {
  const api = fakeApi();
  let dailies = { stats: { streak: 4 }, lastDaily: '2026-11-29' };
  const { screen, title, calls } = screenWith(api, { accountDailies: () => dailies, dailyDone: () => dailies.lastDaily === '2026-11-30' });
  title.show();
  api.set({ username: 'Ken', playerId: '#000-002', avatar: null });
  const status = screen.querySelector('.title-daily .title-button-status');
  assert.equal(status.textContent, 'Streak 4');
  dailies = { stats: { streak: 5 }, lastDaily: '2026-11-30' };
  title.render();
  assert.match(screen.querySelector('.title-daily .title-button-status').textContent, /^Done · next in \d+:\d\d:\d\d$/);
  assert.ok(!screen.querySelector('.title-collection').classList.contains('is-locked'));
  screen.querySelector('.title-collection').click();
  screen.querySelector('.title-arcology').click();
  assert.equal(screen.querySelector('.title-name').textContent, 'Ken');
  assert.equal(screen.querySelector('.title-id').textContent, '#000-002');
  assert.equal(screen.querySelector('.title-signin-form'), null);
  screen.querySelector('.title-me').click();
  assert.deepEqual(calls, ['collection', 'arcology', 'profile'], 'the player button opens the profile sheet');
  title.hide();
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

// Ken, Run E1: a BETA stamp near the title with the version from config
test('the title carries a beta stamp that reads the version from config', async () => {
  const { VERSION } = await import('../js/config.js');
  const { screen } = screenWith(fakeApi());
  const stamp = screen.querySelector('.beta-stamp');
  assert.ok(stamp, 'stamp drawn');
  assert.equal(stamp.getAttribute('aria-label'), COPY.titleBetaLabel.replace('{version}', VERSION));
  assert.ok(stamp.textContent.includes(COPY.titleBeta));
  assert.ok(stamp.textContent.includes(`v${VERSION}`));
});

test('locked top bar tabs use the title screen padlock, not a drawn box', async () => {
  const { lockIcon } = await import('../js/ui/titlescreen.js');
  const icon = lockIcon('tab-lock');
  assert.equal(icon.getAttribute('class'), 'tab-lock');
  assert.ok(icon.querySelector('path'));
  const css = readFileSync(new URL('../css/arco.css', import.meta.url), 'utf8');
  assert.ok(!/is-locked::after/.test(css), 'no drawn box after a locked tab');
  const app = readFileSync(new URL('../js/arco.js', import.meta.url), 'utf8');
  assert.match(app, /tab\.append\(lockIcon\('tab-lock'\)\)/);
});
