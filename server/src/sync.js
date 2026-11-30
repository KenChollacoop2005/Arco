import { SYNC_KINDS, SYNC_ID_MAX, SERVER_RESIDENT_FIELDS, BROWSER_RESIDENT_SOURCES } from './config.js';

const plainObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

// Stored item data; residents lose any rarity, event, held item or granted source the browser sent
export function serverData(kind, data, now = Date.now()) {
  if (kind !== 'residents') return data;
  const out = { ...data, ...SERVER_RESIDENT_FIELDS };
  if (!BROWSER_RESIDENT_SOURCES.includes(out.source)) delete out.source;
  if (!Number.isInteger(out.collected) || out.collected <= 0) delete out.collected;
  else out.collected = Math.min(out.collected, now);
  return out;
}

// Checked incoming item {id, updated, deleted, text}, or a problem code
export function cleanItem(kind, item, now) {
  if (!plainObject(item) || typeof item.id !== 'string' || !item.id || item.id.length > SYNC_ID_MAX) return { problem: 'bad-item' };
  if (!Number.isInteger(item.updated) || item.updated < 0) return { problem: 'bad-item' };
  // A clock ahead of the server would win every later merge
  const updated = Math.min(item.updated, now);
  if (item.deleted === true) return { id: item.id, updated, deleted: 1, text: null };
  if (!plainObject(item.data)) return { problem: 'bad-item' };
  const text = JSON.stringify(serverData(kind, item.data, now));
  if (text.length > SYNC_KINDS[kind].itemBytes) return { problem: 'item-too-large' };
  return { id: item.id, updated, deleted: 0, text };
}

// Writes that win (newer than stored), or the problem; existing rows are {item_id, updated, deleted}
export function planSync(kind, existing, incoming, now) {
  if (!Array.isArray(incoming)) return { problem: 'bad-item' };
  const stored = new Map(existing.map((row) => [row.item_id, row]));
  const writes = new Map();
  for (const raw of incoming) {
    const item = cleanItem(kind, raw, now);
    if (item.problem) return { problem: item.problem };
    const current = writes.get(item.id) || stored.get(item.id);
    if (current && current.updated >= item.updated) continue;
    writes.set(item.id, item);
  }
  let live = 0;
  for (const [id, row] of stored) if (!writes.has(id) && !row.deleted) live++;
  for (const item of writes.values()) if (!item.deleted) live++;
  if (live > SYNC_KINDS[kind].cap) return { problem: 'over-cap' };
  return { writes: [...writes.values()], live };
}

// Account copy as sent to the browser
export const itemView = (row) => ({ id: row.item_id, updated: row.updated, ...(row.deleted ? { deleted: true } : { data: JSON.parse(row.data) }) });
