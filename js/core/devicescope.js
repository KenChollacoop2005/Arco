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
export const HELD_SCOPE = 'held'; // device items from before Run M3, kept for the next account
export const HELD_MOVED_KEY = 'arco.scope.moved.held'; // set once those items are held
export const HELD_OWNER_KEY = 'arco.scope.held.owner'; // scope that took the held items
export const PLAYER_SETTING_PREFIX = 'arco.drawer.'; // every drawer of this kind is per player
export const PLAYER_SETTINGS = ['arco.advanced', 'arco.buildWith', 'arco.show', 'arco.puzzleAdvanced', 'arco.puzzle.kind', 'arco.puzzle.week', 'arco.demolish.skip', 'arco.perks.collapsed', 'arco.basics']; // play settings kept per player

// Scope name of a player id, or the guest scope
export const scopeOf = (playerId) => (Number.isInteger(playerId) && playerId > 0 ? `p${playerId}` : GUEST_SCOPE);
export const scopedKey = (key, scope) => `${key}@${scope}`;
export const isPlayerSetting = (key) => typeof key === 'string' && (key.startsWith(PLAYER_SETTING_PREFIX) || PLAYER_SETTINGS.includes(key));

// Player number of a user: the numeric id, else the #000-002 style id
export function playerNumberOf(user) {
  if (!user) return null;
  if (Number.isInteger(user.id) && user.id > 0) return user.id;
  const digits = String(user.playerId ?? '').replace(/[#-]/g, '');
  return /^\d{1,6}$/.test(digits) && Number(digits) > 0 ? Number(digits) : null;
}

// Player id of the stored session, or null
export function sessionPlayer(storage, now = Date.now()) {
  try {
    const stored = JSON.parse(storage.getItem(SESSION_STORE_KEY));
    const ok = stored && typeof stored.token === 'string' && stored.expires > now && stored.user;
    return ok ? playerNumberOf(stored.user) : null;
  } catch {
    return null;
  }
}

// Items the guest scope held before Run M3 belonged to whoever played; held once for the next account
export function holdGuestItems(storage, settingKeys = []) {
  try {
    if (storage.getItem(HELD_MOVED_KEY) === '1') return [];
    const moved = [];
    const hold = (from, key) => {
      const text = storage.getItem(from);
      if (text === null) return;
      if (storage.getItem(scopedKey(key, HELD_SCOPE)) === null) storage.setItem(scopedKey(key, HELD_SCOPE), text);
      storage.removeItem(from);
      moved.push(key);
    };
    for (const key of SCOPED_KEYS) hold(scopedKey(key, GUEST_SCOPE), key);
    for (const key of settingKeys.filter(isPlayerSetting)) hold(key, key);
    storage.setItem(HELD_MOVED_KEY, '1');
    return moved;
  } catch {
    return [];
  }
}

// The first account in scope after the update takes the held items (its own win); null when not this one
export function claimHeld(storage, scope, settingKeys = []) {
  try {
    if (scope === GUEST_SCOPE || storage.getItem(HELD_MOVED_KEY) !== '1' || storage.getItem(HELD_OWNER_KEY) !== null) return null;
    const moved = [];
    for (const key of [...SCOPED_KEYS, ...settingKeys.filter(isPlayerSetting)]) {
      const text = storage.getItem(scopedKey(key, HELD_SCOPE));
      if (text === null) continue;
      if (storage.getItem(scopedKey(key, scope)) === null) storage.setItem(scopedKey(key, scope), text);
      storage.removeItem(scopedKey(key, HELD_SCOPE));
      moved.push(key);
    }
    storage.setItem(HELD_OWNER_KEY, scope);
    return moved;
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
