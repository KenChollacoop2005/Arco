import { SYNC_CAPS, SYNC_TOMBSTONE_KEY, SYNC_TOMBSTONE_DAYS } from '../config.js';
import { makeEntry } from './collection.js';
import { parseResident } from './roster.js';

const DAY_MS = 86400000; // one day in milliseconds
export const SYNC_KINDS = Object.keys(SYNC_CAPS); // collection, residents

// Synced id of a saved resident: one person is kept once by looks and name
export const residentSyncId = (record) => `${record.looks}:${record.name}`;

// Device lists as sync items {id, updated, data} or {id, updated, deleted}
export function collectionItems(entries, deleted = {}) {
  const live = entries.map((entry) => ({ id: entry.key, updated: entry.updated || 0, data: { ...entry.variant, rarity: entry.rarity, saved: entry.saved } }));
  return [...live, ...tombstoneItems(deleted, new Set(live.map((item) => item.id)))];
}

export function residentItems(records, deleted = {}) {
  const live = records.map((record) => ({ id: residentSyncId(record), updated: record.updated || 0, data: { ...record, home: null, start: null } }));
  return [...live, ...tombstoneItems(deleted, new Set(live.map((item) => item.id)))];
}

// Deletions as items, unless the item lives again on this device
function tombstoneItems(deleted, live) {
  return Object.entries(deleted).filter(([id]) => !live.has(id)).map(([id, updated]) => ({ id, updated, deleted: true }));
}

// Newest wins per item, the account copy on a tie; push holds what the account lacks, at most cap live items
export function mergeItems(device, account, cap) {
  const merged = new Map(account.map((item) => [item.id, item]));
  for (const item of device) {
    const other = merged.get(item.id);
    if (!other || item.updated > other.updated) merged.set(item.id, item);
  }
  const all = [...merged.values()];
  const kept = new Set(all.filter((item) => !item.deleted).sort((first, second) => second.updated - first.updated).slice(0, cap).map((item) => item.id));
  const accountById = new Map(account.map((item) => [item.id, item]));
  const push = all.filter((item) => {
    const other = accountById.get(item.id);
    return (!other || other.updated < item.updated) && (item.deleted || kept.has(item.id));
  });
  return { merged: all, push };
}

// Merged items back as collection entries (thumbnails kept) and deletions
export function collectionFrom(merged, thumbs = new Map()) {
  const entries = [];
  const deleted = {};
  for (const item of merged) {
    if (item.deleted) {
      deleted[item.id] = item.updated;
      continue;
    }
    const entry = makeEntry({ ...item.data, updated: item.updated }, thumbs.get(item.id) || '', item.data.saved);
    if (entry && entry.key === item.id) entries.push(entry);
  }
  return { entries, deleted };
}

export function residentsFrom(merged) {
  const records = [];
  const deleted = {};
  for (const item of merged) {
    if (item.deleted) {
      deleted[item.id] = item.updated;
      continue;
    }
    const record = parseResident({ ...item.data, home: null, start: null, updated: item.updated });
    if (record && residentSyncId(record) === item.id) records.push(record);
  }
  return { records, deleted };
}

// Deletions on this device per kind, kept so they reach the account at the next sign in
export function createTombstones(storage, now = () => Date.now()) {
  let data = Object.fromEntries(SYNC_KINDS.map((kind) => [kind, {}]));
  try {
    const stored = JSON.parse(storage.getItem(SYNC_TOMBSTONE_KEY));
    for (const kind of SYNC_KINDS) if (stored && stored[kind] && typeof stored[kind] === 'object') data[kind] = Object.fromEntries(Object.entries(stored[kind]).filter(([, time]) => Number.isInteger(time)));
  } catch {
    // unreadable: start empty
  }
  const write = () => {
    const oldest = now() - SYNC_TOMBSTONE_DAYS * DAY_MS;
    for (const kind of SYNC_KINDS) data[kind] = Object.fromEntries(Object.entries(data[kind]).filter(([, time]) => time >= oldest));
    try {
      storage.setItem(SYNC_TOMBSTONE_KEY, JSON.stringify(data));
    } catch {
      // storage blocked: deletions last this page only
    }
  };
  return {
    list: (kind) => data[kind],
    add(kind, id, time = now()) {
      data[kind] = { ...data[kind], [id]: time };
      write();
    },
    replace(kind, deleted) {
      data[kind] = { ...deleted };
      write();
    },
  };
}
