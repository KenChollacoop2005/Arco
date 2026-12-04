import { SESSION_STORE_KEY, SYNC_TOMBSTONE_KEY } from '../config.js';
import { COLLECTION_KEY } from './collection.js';
import { RESIDENTS_KEY } from './roster.js';
import { PUZZLE_STORE_KEY, PROGRESS_KEY } from './puzzlestore.js';

export const GUEST_SCOPE = 'guest'; // signed-out play on this device
export const UNCLAIMED_SCOPE = 'unclaimed'; // old shared items, owner unknown, never shown
export const GUEST_OFFERED_KEY = 'arco.guest.offered'; // guest item ids already offered to an account
const FIRST_SCOPED = [COLLECTION_KEY, RESIDENTS_KEY, SYNC_TOMBSTONE_KEY, PUZZLE_STORE_KEY]; // kept apart since Run F2R
const LATE_SCOPED = [PROGRESS_KEY]; // kept apart since Run F4C: layouts in progress
export const SCOPED_KEYS = [...FIRST_SCOPED, ...LATE_SCOPED]; // kept apart per player
export const SCOPE_MOVED_KEY = 'arco.scope.moved'; // set once the old shared keys are moved
export const LATE_MOVED_KEY = 'arco.scope.moved.progress'; // set once the later scoped keys are moved

// Scope name of a player id, or the guest scope
export const scopeOf = (playerId) => (Number.isInteger(playerId) && playerId > 0 ? `p${playerId}` : GUEST_SCOPE);
export const scopedKey = (key, scope) => `${key}@${scope}`;

// Player id of the stored session, or null
export function sessionPlayer(storage, now = Date.now()) {
  try {
    const stored = JSON.parse(storage.getItem(SESSION_STORE_KEY));
    const ok = stored && typeof stored.token === 'string' && stored.expires > now && stored.user && Number.isInteger(stored.user.playerId);
    return ok ? stored.user.playerId : null;
  } catch {
    return null;
  }
}

// Old shared keys go to the signed-in player, else to unclaimed
export function moveSharedKeys(storage, scope) {
  try {
    const firstDone = storage.getItem(SCOPE_MOVED_KEY) === '1';
    const lateDone = storage.getItem(LATE_MOVED_KEY) === '1';
    if (firstDone && lateDone) return [];
    const target = scope === GUEST_SCOPE ? UNCLAIMED_SCOPE : scope;
    const moved = [];
    for (const key of [...(firstDone ? [] : FIRST_SCOPED), ...(lateDone ? [] : LATE_SCOPED)]) {
      const text = storage.getItem(key);
      if (text === null) continue;
      if (storage.getItem(scopedKey(key, target)) === null) storage.setItem(scopedKey(key, target), text);
      storage.removeItem(key);
      moved.push(key);
    }
    storage.setItem(SCOPE_MOVED_KEY, '1');
    storage.setItem(LATE_MOVED_KEY, '1');
    return moved;
  } catch {
    return [];
  }
}

// Storage that keeps the scoped keys per player; others pass through
export function createScopedStorage(base, firstScope = GUEST_SCOPE) {
  let scope = firstScope;
  const mapped = (key) => (SCOPED_KEYS.includes(key) ? scopedKey(key, scope) : key);
  return {
    getItem: (key) => base.getItem(mapped(key)),
    setItem: (key, value) => base.setItem(mapped(key), value),
    removeItem: (key) => base.removeItem(mapped(key)),
    scope: () => scope,
    use(next) {
      const changed = next !== scope;
      scope = next;
      return changed;
    },
  };
}

// Ids already offered to an account, read safely
export function offeredIds(storage) {
  try {
    const list = JSON.parse(storage.getItem(GUEST_OFFERED_KEY));
    return new Set(Array.isArray(list) ? list.filter((id) => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

// Guest items not yet offered; each is offered to one account only
export function guestOffer(collectionIds, residentIds, offered) {
  return { collection: collectionIds.filter((id) => !offered.has(id)), residents: residentIds.filter((id) => !offered.has(id)) };
}

export function markOffered(storage, ids) {
  const all = offeredIds(storage);
  for (const id of ids) all.add(id);
  try {
    storage.setItem(GUEST_OFFERED_KEY, JSON.stringify([...all]));
  } catch {
    // storage blocked: offered again next page
  }
}
