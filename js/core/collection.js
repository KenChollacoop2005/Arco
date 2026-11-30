import { FAMILIES, normalizeVariant } from './catalog.js';
import { variantKey } from './grid.js';
import { SYNC_CAPS } from '../config.js';

export const COLLECTION_KEY = 'arco.collection'; // storage key
const FILE_KIND = 'arco-collection'; // marks a collection file
const FILE_VERSION = 1; // file format version
const THUMB_PREFIX = 'data:image/png;base64,'; // only PNG data URLs are kept
const THUMB_MAX_CHARS = 60000; // longest thumbnail kept
export const RARITIES = ['common', 'uncommon', 'rare', 'legendary']; // card edge tiers, no logic yet
export const DEFAULT_RARITY = 'common'; // rarity of every saved module for now

// Checked variant record, or null
export function variantOf(record) {
  if (!record || typeof record !== 'object') return null;
  const family = FAMILIES[record.family];
  const docked = !!record.dock && !!family && family.dockFootprints.includes(record.fp);
  if (!family || !(family.footprints.includes(record.fp) || docked)) return null;
  if (!Number.isInteger(record.h) || record.h < family.minStories || record.h > family.maxStories) return null;
  if (!Number.isFinite(record.seed) || !Number.isFinite(record.mask === undefined ? 0 : record.mask)) return null;
  return normalizeVariant({ family: record.family, fp: record.fp, h: record.h, seed: record.seed, mask: record.mask || 0, roof: !!record.roof, prof: record.prof, dock: record.dock, jb: record.jb, ends: record.ends, bc: record.bc, xp: record.xp, pt: record.pt });
}

function cleanThumb(thumb) {
  return typeof thumb === 'string' && thumb.startsWith(THUMB_PREFIX) && thumb.length <= THUMB_MAX_CHARS ? thumb : '';
}

// Entry: variant, thumbnail, rarity, the time it was saved and last changed (ms, or 0 when unknown)
export function makeEntry(record, thumb, saved = record && record.saved) {
  const variant = variantOf(record);
  if (!variant) return null;
  const rarity = RARITIES.includes(record.rarity) ? record.rarity : DEFAULT_RARITY;
  const savedAt = Number.isFinite(saved) ? saved : 0;
  return { key: variantKey(variant), variant, thumb: cleanThumb(thumb), rarity, saved: savedAt, updated: Number.isInteger(record.updated) ? record.updated : savedAt };
}

export function serializeCollection(entries) {
  return JSON.stringify({
    kind: FILE_KIND,
    version: FILE_VERSION,
    modules: entries.map((entry) => ({ ...entry.variant, thumb: entry.thumb, rarity: entry.rarity, saved: entry.saved, updated: entry.updated })),
  });
}

// Bad records are skipped, a bad file is refused
export function parseCollection(text) {
  let file = null;
  try {
    file = JSON.parse(text);
  } catch {
    return { ok: false, entries: [] };
  }
  if (!file || file.kind !== FILE_KIND || !Array.isArray(file.modules)) return { ok: false, entries: [] };
  const entries = [];
  const seen = new Set();
  for (const record of file.modules) {
    const entry = makeEntry(record, record && record.thumb);
    if (!entry || seen.has(entry.key)) continue;
    seen.add(entry.key);
    entries.push(entry);
  }
  return { ok: entries.length > 0 || file.modules.length === 0, entries };
}

// storage needs getItem and setItem, both may throw; hooks.removed(key) hears deletions, hooks.changed() any change
export function createCollection(storage, hooks = {}, cap = SYNC_CAPS.collection) {
  let entries = [];
  const told = (name, ...values) => hooks[name] && hooks[name](...values);

  function persist() {
    try {
      storage.setItem(COLLECTION_KEY, serializeCollection(entries));
      return true;
    } catch {
      return false;
    }
  }

  // New entries up to the cap
  function addAll(incoming) {
    const known = new Set(entries.map((entry) => entry.key));
    const fresh = incoming.filter((entry) => !known.has(entry.key)).slice(0, Math.max(0, cap - entries.length));
    entries = [...entries, ...fresh];
    if (fresh.length > 0) told('changed');
    return fresh.length;
  }

  return {
    list: () => entries,
    load() {
      try {
        const parsed = parseCollection(storage.getItem(COLLECTION_KEY) || '');
        entries = parsed.ok ? parsed.entries : [];
      } catch {
        entries = [];
      }
      return entries;
    },
    add(record, thumb, saved = 0, now = Date.now()) {
      const entry = makeEntry({ ...record, rarity: DEFAULT_RARITY, updated: now }, thumb, saved);
      if (!entry) return { ok: false, added: false, stored: true };
      const known = entries.some((other) => other.key === entry.key);
      if (!known && entries.length >= cap) return { ok: true, added: false, full: true, stored: true, key: entry.key };
      const added = addAll([entry]) === 1;
      return { ok: true, added, stored: added ? persist() : true, key: entry.key };
    },
    remove(key) {
      const had = entries.some((entry) => entry.key === key);
      entries = entries.filter((entry) => entry.key !== key);
      if (had) {
        told('removed', key);
        told('changed');
      }
      return { stored: persist() };
    },
    // Whole list from a sync, without telling the hooks
    replaceAll(next) {
      entries = [...next];
      return { stored: persist() };
    },
    merge(text) {
      const parsed = parseCollection(text);
      if (!parsed.ok) return { ok: false, added: 0, stored: true };
      const added = addAll(parsed.entries);
      return { ok: true, added, stored: added > 0 ? persist() : true };
    },
    // Fills in a missing thumbnail
    setThumb(key, thumb) {
      const entry = entries.find((candidate) => candidate.key === key);
      if (!entry || !thumb || entry.thumb === thumb) return { stored: true };
      entries = entries.map((candidate) => (candidate === entry ? { ...candidate, thumb } : candidate));
      return { stored: persist() };
    },
    toJson: () => serializeCollection(entries),
  };
}
