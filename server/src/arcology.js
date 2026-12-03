import { cleanPlan, ownedGroups, residentKey, ownedIdOf, starterSeed, unhappyKeys } from '../../js/core/arcology.js';
import { designOf } from '../../js/core/owned.js';
import { variantOf } from '../../js/core/collection.js';

export const ARCOLOGY_SQL = 'SELECT * FROM arcologies WHERE user_id = ?1';
export const NEW_ARCOLOGY_SQL = 'INSERT OR IGNORE INTO arcologies (user_id, seed, started, created) VALUES (?1, ?2, ?3, ?4)';
// Residents whose notice ran out leave at that midnight; run before any read, so status is never stale
export const LEAVING_SQL = "UPDATE owned_residents SET status = 'former', left_at = leaves_at WHERE user_id = ?1 AND leaves_at IS NOT NULL AND leaves_at <= ?2 AND status <> 'former'";
export const LIVE_RESIDENTS_SQL = "SELECT * FROM owned_residents WHERE user_id = ?1 AND status <> 'former' ORDER BY acquired, id";
export const DESIGNS_SQL = "SELECT item_id, data FROM sync_items WHERE user_id = ?1 AND kind = 'collection' AND deleted = 0 AND item_id IN (SELECT value FROM json_each(?2))";

// New row values: seed from the player id and today's Eastern date
export const newArcology = (userId, date, now) => [userId, starterSeed(userId, date), date, now];

const parsed = (text) => {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
};

// A stored plan without residents who have since left
export function livePlan(text, liveKeys) {
  const plan = cleanPlan(parsed(text));
  if (!plan) return null;
  plan.residents = Object.fromEntries(Object.entries(plan.residents).filter(([key]) => liveKeys.has(key)));
  return plan;
}

// The Arcology as the browser sees it; facts and verification stay on the server
export function arcologyView(row, residentRows) {
  const live = new Set(residentRows.map((entry) => residentKey(entry.id)));
  const halfRent = [...unhappyKeys(parsed(row.facts))].filter((key) => live.has(key));
  return { seed: row.seed, started: row.started, draft: livePlan(row.draft, live), filed: livePlan(row.filed, live), filedAt: row.filed_at ?? null, halfRent, helpSeen: !!row.help_seen };
}

// Saved designs a plan's skins name, as {id: design}
export function designsOf(rows) {
  const designs = {};
  for (const row of rows) {
    const variant = variantOf(parsed(row.data));
    if (variant) designs[row.item_id] = designOf(variant);
  }
  return designs;
}

// Owned groups with the plan's skins, and residents by plan key; half rent from the last filing's facts
export function filingContext(plan, pieceRows, residentRows, designs, factsText = null) {
  const groups = ownedGroups(pieceRows, plan.skins, designs);
  const unhappy = unhappyKeys(parsed(factsText));
  const residents = Object.fromEntries(residentRows.map((row) => [residentKey(row.id), { rarity: row.rarity, status: row.status, temperament: row.temperament, notice: !!row.notice_at, half: unhappy.has(residentKey(row.id)), perk: parsed(row.perk) }]));
  return { groups, residents };
}

// Ids of the residents in a key list, as whole numbers for SQL
export const idsOf = (keys) => keys.map(ownedIdOf).filter(Number.isInteger);
