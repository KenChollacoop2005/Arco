import { SYNC_KINDS, SYNC_ID_MAX, SERVER_RESIDENT_FIELDS, VISITOR_SOURCES } from './config.js';

const plainObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

// Synced residents are visitors only; a Daily one (or one from before sources) is owned and never synced
export const isVisitorData = (data) => !!data && VISITOR_SOURCES.includes(data.source);

// SQL test for stored rows the sync still carries
export const SYNCED_ROW_SQL = `(kind <> 'residents' OR deleted = 1 OR COALESCE(json_extract(data, '$.source'), '') IN (${VISITOR_SOURCES.map((source) => `'${source}'`).join(', ')}))`;

// Stored item data, or null for a resident the sync does not carry; visitors lose any rarity, event, held item or Exotic name
export function serverData(kind, data, now = Date.now()) {
  if (kind !== 'residents') return data;
  if (!isVisitorData(data)) return null;
  const out = { ...data, ...SERVER_RESIDENT_FIELDS };
  delete out.exotic;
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
  const data = serverData(kind, item.data, now);
  if (!data) return { skip: true };
  const text = JSON.stringify(data);
  if (text.length > SYNC_KINDS[kind].itemBytes) return { problem: 'item-too-large' };
  return { id: item.id, updated, deleted: 0, text };
}

// Writes that win (newer than stored), or the problem; existing rows are {item_id, updated, deleted, owned}
// Owned rows (legacy Daily residents) are never written, deleted or counted
export function planSync(kind, existing, incoming, now) {
  if (!Array.isArray(incoming)) return { problem: 'bad-item' };
  const owned = new Set(existing.filter((row) => row.owned).map((row) => row.item_id));
  const stored = new Map(existing.filter((row) => !row.owned).map((row) => [row.item_id, row]));
  const writes = new Map();
  for (const raw of incoming) {
    const item = cleanItem(kind, raw, now);
    if (item.problem) return { problem: item.problem };
    if (item.skip || owned.has(item.id)) continue;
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
