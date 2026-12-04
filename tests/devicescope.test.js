import test from 'node:test';
import assert from 'node:assert/strict';
import { scopeOf, scopedKey, sessionPlayer, moveSharedKeys, createScopedStorage, guestOffer, offeredIds, markOffered, GUEST_SCOPE, UNCLAIMED_SCOPE } from '../js/core/devicescope.js';
import { COLLECTION_KEY } from '../js/core/collection.js';
import { RESIDENTS_KEY } from '../js/core/roster.js';
import { SESSION_STORE_KEY } from '../js/config.js';
import { playerNumber, cleanSql, listSql } from '../tools/clean-copied-sync.js';

// Plain map storage like localStorage
function memory(start = {}) {
  const map = new Map(Object.entries(start));
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

const session = (playerId) => JSON.stringify({ token: 't', expires: Date.now() + 60000, user: { playerId } });

test('each player and the guest read only their own saved items', () => {
  const base = memory();
  const store = createScopedStorage(base, scopeOf(2));
  store.setItem(COLLECTION_KEY, 'ken designs');
  store.setItem(RESIDENTS_KEY, 'ken visitors');
  assert.equal(store.use(scopeOf(1)), true);
  assert.equal(store.getItem(COLLECTION_KEY), null);
  assert.equal(store.getItem(RESIDENTS_KEY), null);
  store.use(GUEST_SCOPE);
  assert.equal(store.getItem(COLLECTION_KEY), null);
  store.use(scopeOf(2));
  assert.equal(store.getItem(COLLECTION_KEY), 'ken designs');
  assert.equal(store.use(scopeOf(2)), false);
});

test('settings and the session are not scoped', () => {
  const base = memory();
  const store = createScopedStorage(base, scopeOf(5));
  store.setItem(SESSION_STORE_KEY, 'x');
  store.setItem('arco.legend', 'open');
  store.use(GUEST_SCOPE);
  assert.equal(store.getItem(SESSION_STORE_KEY), 'x');
  assert.equal(store.getItem('arco.legend'), 'open');
});

test('scope names and the stored session player', () => {
  assert.equal(scopeOf(1), 'p1');
  assert.equal(scopeOf(null), GUEST_SCOPE);
  assert.equal(scopeOf(0), GUEST_SCOPE);
  assert.equal(sessionPlayer(memory({ [SESSION_STORE_KEY]: session(7) })), 7);
  assert.equal(sessionPlayer(memory({ [SESSION_STORE_KEY]: 'broken' })), null);
  assert.equal(sessionPlayer(memory({ [SESSION_STORE_KEY]: JSON.stringify({ token: 't', expires: 1, user: { playerId: 7 } }) })), null);
});

test('old shared items go to the signed-in player once', () => {
  const base = memory({ [COLLECTION_KEY]: 'shared', [RESIDENTS_KEY]: 'people' });
  assert.deepEqual(moveSharedKeys(base, scopeOf(2)), [COLLECTION_KEY, RESIDENTS_KEY]);
  assert.equal(base.getItem(COLLECTION_KEY), null);
  assert.equal(base.getItem(scopedKey(COLLECTION_KEY, 'p2')), 'shared');
  base.setItem(COLLECTION_KEY, 'later');
  assert.deepEqual(moveSharedKeys(base, scopeOf(2)), []);
});

test('old shared items with nobody signed in are never offered to an account', () => {
  const base = memory({ [COLLECTION_KEY]: 'shared' });
  moveSharedKeys(base, GUEST_SCOPE);
  assert.equal(base.getItem(scopedKey(COLLECTION_KEY, UNCLAIMED_SCOPE)), 'shared');
  assert.equal(base.getItem(scopedKey(COLLECTION_KEY, GUEST_SCOPE)), null);
});

test('guest items are offered to the first account only', () => {
  const base = memory();
  const first = guestOffer(['a', 'b'], ['r1'], offeredIds(base));
  assert.deepEqual(first, { collection: ['a', 'b'], residents: ['r1'] });
  markOffered(base, [...first.collection, ...first.residents]);
  assert.deepEqual(guestOffer(['a', 'b', 'c'], ['r1'], offeredIds(base)), { collection: ['c'], residents: [] });
});

test('cleanup touches only the target account and keeps deletions', () => {
  assert.equal(playerNumber('#000-001'), 1);
  assert.equal(playerNumber('000-002'), 2);
  assert.equal(playerNumber('x'), null);
  const sql = cleanSql(2, 1, 99);
  assert.match(sql, /^UPDATE sync_items SET deleted = 1, data = NULL, updated = 99 WHERE user_id = 1 AND deleted = 0 AND EXISTS/);
  assert.doesNotMatch(sql, /DELETE/);
  assert.match(sql, /source\.user_id = 2/);
  assert.match(listSql(2, 1), /^SELECT .* WHERE user_id = 1 ORDER BY/);
});

// Ken's playtest (Run F4C): a Daily in progress belongs to the player who started it
test('layouts in progress are kept per player and guest, like saved designs', async () => {
  const { PROGRESS_KEY } = await import('../js/core/puzzlestore.js');
  const base = memory();
  const store = createScopedStorage(base, scopeOf(1));
  store.setItem(PROGRESS_KEY, 'one');
  store.use(scopeOf(2));
  assert.equal(store.getItem(PROGRESS_KEY), null, 'player 2 does not see player 1\'s layout');
  store.setItem(PROGRESS_KEY, 'two');
  store.use(GUEST_SCOPE);
  assert.equal(store.getItem(PROGRESS_KEY), null, 'the guest sees neither');
  store.use(scopeOf(1));
  assert.equal(store.getItem(PROGRESS_KEY), 'one');
  assert.equal(base.getItem(PROGRESS_KEY), null, 'nothing shared is written');
});

test('a device that moved its shared items before still moves its shared layout in progress once', async () => {
  const { PROGRESS_KEY } = await import('../js/core/puzzlestore.js');
  const base = memory({ 'arco.scope.moved': '1', [PROGRESS_KEY]: 'daily', [COLLECTION_KEY]: 'written by an old tab' });
  assert.deepEqual(moveSharedKeys(base, scopeOf(3)), [PROGRESS_KEY]);
  assert.equal(base.getItem(scopedKey(PROGRESS_KEY, 'p3')), 'daily');
  assert.equal(base.getItem(COLLECTION_KEY), 'written by an old tab', 'first-move keys are left as the first move left them');
  base.setItem(PROGRESS_KEY, 'later');
  assert.deepEqual(moveSharedKeys(base, scopeOf(3)), []);
});
