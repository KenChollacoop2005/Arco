import test from 'node:test';
import assert from 'node:assert/strict';
import { scopeOf, scopedKey, sessionPlayer, playerNumberOf, holdGuestItems, claimHeld, createScopedStorage, GUEST_SCOPE, HELD_SCOPE, HELD_OWNER_KEY, UNCLAIMED_SCOPE } from '../js/core/devicescope.js';
import { COLLECTION_KEY } from '../js/core/collection.js';
import { RESIDENTS_KEY } from '../js/core/roster.js';
import { PUZZLE_STORE_KEY, PROGRESS_KEY, parseProgress, progressFor, progressRecord } from '../js/core/puzzlestore.js';
import { SESSION_STORE_KEY, SYNC_TOMBSTONE_KEY } from '../js/config.js';
import { readSetting, writeSetting, setSettingScope } from '../js/ui/legend.js';
import { readProgress as readBasics, markChapter } from '../js/tutorial/progress.js';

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

// Users as the Worker's userView sends them
const KEN = { id: 2, playerId: '#000-002', username: 'Ken' };
const BROTHER = { id: 9, playerId: '#000-009', username: 'Brother' };
const session = (user) => JSON.stringify({ token: 't', expires: Date.now() + 60000, user });
const scopeOfUser = (user) => scopeOf(playerNumberOf(user));

// A finished Daily layout in progress
const TODAY = '2026-12-23';
const PUZZLE = { id: 'daily-2026-12-23', site: [], tray: [], residents: [{ id: 'r1' }], par: { points: 10 } };
const finished = () => JSON.stringify({ daily: progressRecord({ kind: 'daily', puzzle: PUZZLE, ranked: true, date: TODAY }, { pieces: [{ id: 1000, key: 'tower' }], residents: { r1: 1000 } }) });

test('the server user shape gives each account its own scope', () => {
  assert.equal(playerNumberOf(KEN), 2);
  assert.equal(playerNumberOf({ playerId: '#000-009' }), 9);
  assert.equal(playerNumberOf(null), null);
  assert.notEqual(scopeOfUser(KEN), scopeOfUser(BROTHER));
  assert.notEqual(scopeOfUser(KEN), GUEST_SCOPE);
  assert.equal(sessionPlayer(memory({ [SESSION_STORE_KEY]: session(KEN) })), 2);
});

test('the Daily solution stays with the account that built it', () => {
  const store = createScopedStorage(memory(), scopeOfUser(KEN));
  store.setItem(PROGRESS_KEY, finished());
  assert.ok(progressFor(parseProgress(store.getItem(PROGRESS_KEY)), 'daily', TODAY));
  assert.equal(store.use(scopeOfUser(BROTHER)), true, 'switching accounts swaps the stores');
  assert.equal(progressFor(parseProgress(store.getItem(PROGRESS_KEY)), 'daily', TODAY), null);
  store.use(GUEST_SCOPE);
  assert.equal(progressFor(parseProgress(store.getItem(PROGRESS_KEY)), 'daily', TODAY), null, 'signed out shows a fresh Daily');
  store.use(scopeOfUser(KEN));
  assert.ok(progressFor(parseProgress(store.getItem(PROGRESS_KEY)), 'daily', TODAY), 'Ken gets his layout back');
});

test('results, saved designs, visitors and deletions stay with their account', () => {
  const store = createScopedStorage(memory(), scopeOfUser(KEN));
  for (const key of [PUZZLE_STORE_KEY, COLLECTION_KEY, RESIDENTS_KEY, SYNC_TOMBSTONE_KEY]) store.setItem(key, `ken ${key}`);
  store.use(scopeOfUser(BROTHER));
  for (const key of [PUZZLE_STORE_KEY, COLLECTION_KEY, RESIDENTS_KEY, SYNC_TOMBSTONE_KEY]) assert.equal(store.getItem(key), null, key);
  store.setItem(COLLECTION_KEY, 'brother designs');
  store.use(scopeOfUser(KEN));
  assert.equal(store.getItem(COLLECTION_KEY), `ken ${COLLECTION_KEY}`);
});

test('drawers, play settings and tutorial progress stay with their account', () => {
  const base = memory({ 'arco.legend': 'open' });
  globalThis.localStorage = base;
  try {
    setSettingScope(scopeOfUser(KEN));
    writeSetting('arco.drawer.skinclosed', 'open');
    writeSetting('arco.puzzle.kind', 'infinite');
    writeSetting('arco.demolish.skip', '{"x":1}');
    markChapter('c1');
    setSettingScope(scopeOfUser(BROTHER));
    assert.equal(readSetting('arco.drawer.skinclosed', 'closed'), 'closed');
    assert.equal(readSetting('arco.puzzle.kind', 'daily'), 'daily');
    assert.equal(readSetting('arco.demolish.skip', null), null);
    assert.deepEqual(readBasics().done, []);
    assert.equal(readSetting('arco.legend', 'closed'), 'open', 'device settings are shared');
    setSettingScope(scopeOfUser(KEN));
    assert.equal(readSetting('arco.puzzle.kind', 'daily'), 'infinite');
    assert.deepEqual(readBasics().done, ['c1']);
  } finally {
    setSettingScope(GUEST_SCOPE);
    delete globalThis.localStorage;
  }
});

test('items on the device from before the fix go to the first account that signs in', () => {
  const base = memory({
    [scopedKey(PROGRESS_KEY, GUEST_SCOPE)]: finished(),
    [scopedKey(COLLECTION_KEY, GUEST_SCOPE)]: 'shared designs',
    [scopedKey(RESIDENTS_KEY, GUEST_SCOPE)]: 'shared visitors',
    'arco.puzzle.kind': 'infinite',
    'arco.drawer.build': 'open',
    'arco.legend': 'open',
  });
  const keys = ['arco.puzzle.kind', 'arco.drawer.build', 'arco.legend'];
  holdGuestItems(base, keys);
  assert.equal(base.getItem(scopedKey(COLLECTION_KEY, GUEST_SCOPE)), null, 'a guest sees none of it');
  assert.equal(base.getItem('arco.puzzle.kind'), null);
  assert.equal(base.getItem('arco.legend'), 'open', 'device settings stay');
  assert.equal(claimHeld(base, GUEST_SCOPE, keys), null, 'a guest never claims');
  assert.deepEqual(holdGuestItems(base, keys), [], 'held once only');
  const claimed = claimHeld(base, scopeOfUser(KEN), keys);
  assert.ok(claimed.includes(COLLECTION_KEY) && claimed.includes(PROGRESS_KEY) && claimed.includes('arco.puzzle.kind'));
  assert.equal(base.getItem(scopedKey(COLLECTION_KEY, 'p2')), 'shared designs');
  assert.equal(base.getItem(scopedKey('arco.drawer.build', 'p2')), 'open');
  assert.equal(base.getItem(HELD_OWNER_KEY), 'p2');
  assert.equal(claimHeld(base, scopeOfUser(BROTHER), keys), null, 'the second account starts fresh');
  assert.equal(base.getItem(scopedKey(COLLECTION_KEY, 'p9')), null);
  assert.equal([...base.map.keys()].some((key) => key.endsWith(`@${HELD_SCOPE}`)), false);
});

test('a device with nothing held still marks its first account, and keeps the Run F2R items', () => {
  const base = memory({ [scopedKey(COLLECTION_KEY, UNCLAIMED_SCOPE)]: 'old designs' });
  holdGuestItems(base);
  assert.deepEqual(claimHeld(base, scopeOfUser(BROTHER)), [], 'the first account is the claimer even with nothing held');
  assert.equal(base.getItem(scopedKey(COLLECTION_KEY, UNCLAIMED_SCOPE)), 'old designs', 'unclaimed items are never dropped here');
});

test('signed in at load: the scope comes from the stored session, held items claimed at once', () => {
  const base = memory({ [SESSION_STORE_KEY]: session(KEN), [scopedKey(COLLECTION_KEY, GUEST_SCOPE)]: 'designs' });
  const first = scopeOf(sessionPlayer(base));
  holdGuestItems(base);
  assert.ok(claimHeld(base, first).includes(COLLECTION_KEY));
  const store = createScopedStorage(base, first);
  assert.equal(store.getItem(COLLECTION_KEY), 'designs');
});
