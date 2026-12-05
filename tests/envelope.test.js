import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom } from './fakedom.js';

installFakeDom();
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { COPY } = await import('../js/ui/copy.js');
const { makeEnvelope, setWaiting } = await import('../js/ui/envelope.js');
const { playerSignature } = await import('../js/core/signature.js');

const css = readFileSync(new URL('../css/profile.css', import.meta.url), 'utf8');

// Ken, Run F4C: a sealed, stamped envelope labelled Puzzle rewards, with the waiting note
test('the rewards envelope is sealed, stamped and labelled, with the waiting note only when waiting', () => {
  const envelope = makeEnvelope({ waiting: true });
  assert.equal(envelope.querySelector('.env-title').textContent, COPY.rewardsEnvelope);
  assert.equal(envelope.querySelector('.env-note').textContent, COPY.applicationWaiting);
  assert.ok(envelope.querySelector('.env-seal'), 'wax seal');
  assert.ok(envelope.querySelector('.env-stamp'), 'postage stamp');
  setWaiting(envelope, false);
  assert.equal(envelope.querySelector('.env-note').textContent, '');
  assert.equal(envelope.getAttribute('aria-label'), COPY.rewardsEnvelope);
});

test('the player signature is one or two strokes, the same each time for one player', () => {
  const named = playerSignature('kenc', 'p-123');
  assert.deepEqual(playerSignature('kenc', 'p-123'), named);
  assert.equal(named.strokes.length, 2, 'a lead letter, then a scrawl');
  assert.notDeepEqual(playerSignature('kenc', 'p-456').strokes, named.strokes);
  const bare = playerSignature('', 'p-123');
  assert.equal(bare.strokes.length, 1, 'just a scrawl without a username');
});

test('while the form comes out of its envelope its rows have not started, so none shows early', () => {
  assert.match(css, /\.app-form\.is-waiting \*, \.app-form\.is-waiting \*::after \{ animation-name: none !important; \}/);
});

test('the dap-up sits above the blur: the move-in page is never blurred', () => {
  assert.match(css, /body\.has-movein > :not\(\.movein-page\):not\(\.toast\)[^{]* \{ filter: blur/);
  assert.match(css, /body\.has-pop > :not\(\.sheet-page\):not\(\.toast\):not\(\.movein-page\)/);
  assert.match(css, /body\.has-sheet > [^{]*:not\(\.movein-page\) \{ filter: blur/);
});

// Ken, Run F4G: one flap line, the top flap's outline; the pocket draws no second edge or band, closed or open
test('the envelope front has one V edge, the side flaps under the top flap; the pocket adds only the outer border', () => {
  const rule = (selector) => (css.match(new RegExp(`^${selector.replace(/[.:]/g, '\$&')} \{[^}]*\}`, 'm')) || [''])[0];
  assert.doesNotMatch(rule('.env-pocket'), /drop-shadow|clip-path/);
  assert.equal(rule('.env-pocket::before'), '', 'no pocket paper layer');
  assert.match(rule('.env-pocket::after'), /border-top: 0/);
  const flapTip = rule('.env-flap').match(/height: (\d+)%/)[1];
  assert.match(rule('.env-sides::before'), new RegExp(`50% ${flapTip}%`), 'the side flaps meet at the top flap\'s point');
  assert.match(rule('.reward-envelope.is-open .env-flap'), /rotateX\(180deg\)/, 'the whole flap swings up');
});
