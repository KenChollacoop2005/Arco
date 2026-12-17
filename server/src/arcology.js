import { cleanPlan, ownedGroups, residentKey, ownedIdOf, starterSeed, unhappyKeys, halfReason, planEffects, coreCellOf, planSkinIds } from '../../js/core/arcology.js';
import { perksOfRow } from '../../js/core/perks.js';
import { luckShares } from '../../js/core/rewards.js';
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
  const facts = parsed(row.facts) || {};
  const halfRent = [...unhappyKeys(facts)].filter((key) => live.has(key));
  // Why each is on half rent, read from the same facts
  const halfWhy = Object.fromEntries(halfRent.map((key) => [key, halfReason(facts[key])]));
  // Residents whose last filing met every want, for the Landlord's condition
  const wantsMet = Object.entries(facts).filter(([key, entry]) => live.has(key) && entry && entry.wants === true).map(([key]) => key);
  // Dreams the last filing counted, so the browser can mark a newer one pending
  const dreamsMet = Object.entries(facts).filter(([key, entry]) => live.has(key) && entry && entry.dream === true).map(([key]) => key);
  return { seed: row.seed, started: row.started, draft: livePlan(row.draft, live), filed: livePlan(row.filed, live), filedAt: row.filed_at ?? null, halfRent, halfWhy, wantsMet, dreamsMet, helpSeen: !!row.help_seen };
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
  const previous = parsed(factsText) || {};
  const unhappy = unhappyKeys(previous);
  const residents = Object.fromEntries(residentRows.map((row) => [residentKey(row.id), {
    rarity: row.rarity, status: row.status, temperament: row.temperament, notice: !!row.notice_at, half: unhappy.has(residentKey(row.id)), perk: parsed(row.perk),
    perks: perksOfRow(row), graceUsed: !!row.grace_used, warned: !!row.warned,
  }]));
  return { groups, residents, previous };
}

// Arcology luck for the Daily offers: deployed residents under the filed plans, not yet gone
export function arcologyLuck(row, residentRows, pieceRows, designs, now) {
  const plan = row ? livePlan(row.filed, new Set(residentRows.filter((entry) => entry.status === 'arcology' && (!entry.leaves_at || entry.leaves_at > now)).map((entry) => residentKey(entry.id)))) : null;
  if (!plan || Object.keys(plan.residents).length === 0) return null;
  const context = filingContext(plan, pieceRows, residentRows, designs, row.facts);
  const luck = planEffects(plan, context.groups, context.residents, context.previous).luck;
  return luck.offer + luck.school + luck.delivery + luck.odds > 0 ? luckShares(luck) : null;
}

// Ids of the residents in a key list, as whole numbers for SQL
export const idsOf = (keys) => keys.map(ownedIdOf).filter(Number.isInteger);

// The Core stays where it was first stored; only an Arcology from before the Core may gain one
export function coreKept(plan, row) {
  const stored = coreCellOf(cleanPlan(parsed(row && row.draft))) || coreCellOf(cleanPlan(parsed(row && row.filed)));
  return !stored || (Array.isArray(plan.core) && plan.core[0] === stored[0] && plan.core[1] === stored[1]);
}

// Saved design ids a stored plan's skins name
export function skinIdsOf(row) {
  const plan = row ? cleanPlan(parsed(row.filed)) : null;
  return plan ? planSkinIds(plan) : [];
}
