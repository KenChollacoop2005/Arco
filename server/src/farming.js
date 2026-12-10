import { PIECE_ID_BASE, PLOT_TYPES, ARCOLOGY_BASIC } from '../../js/config.js';
import { basicByKey, cleanPlan, planModules } from '../../js/core/arcology.js';
import { basicPlotOf } from '../../js/core/plots.js';
import { cropById, knownCrops, isStarter, growthOf } from '../../js/core/crops.js';
import { gardenProblems } from '../../js/core/garden.js';
import { plotFacts, parentsOf, tryKey, trySucceeds, timingHolds } from '../../js/core/breeding.js';

// Crop discoveries on the server: one row per player per crop
export const DISCOVERIES_SQL = 'SELECT crop, found_at, tries, last_try FROM crop_discoveries WHERE user_id = ?1';

// Crops found, by id with the time, and failed tries still waiting
export function cropsView(rows) {
  const found = rows.filter((row) => row.found_at !== null && row.found_at !== undefined).map((row) => ({ crop: row.crop, at: row.found_at }));
  const tries = Object.fromEntries(rows.filter((row) => row.found_at === null || row.found_at === undefined).map((row) => [row.crop, { tries: row.tries, last: row.last_try }]));
  return { found, tries };
}

// Crop ids a player may plant: starters and discoveries
export const knownOf = (rows) => new Set(knownCrops(cropsView(rows).found.map((entry) => entry.crop)));

// Plot type of a plan piece: a basic plot's own; an owned piece may be a farm, never a tray; other basic pieces are none
function plotTypeOfPiece(piece) {
  const basic = basicByKey(piece.key);
  if (!basic) return 'owned';
  const plot = basicPlotOf(basic.variant);
  return plot ? plot.plot : null;
}

// Discoveries a piece waits for: its plot type's, or a Field Journal piece's own
function unlockOf(piece) {
  const basic = basicByKey(piece.key);
  const entry = basic ? ARCOLOGY_BASIC.find((item) => item.id === basic.id) : null;
  return (PLOT_TYPES[plotTypeOfPiece(piece)] || {}).unlock || (entry && entry.unlock) || 0;
}

// Garden problems of a plan against the player's discoveries; a locked plot type or piece is refused too
export function gardenCheck(plan, rows) {
  const problems = gardenProblems(plan, knownOf(rows), plotTypeOfPiece, (id) => !!(cropById(id) || {}).wet, (id) => !!cropById(id) && !isStarter(id));
  const found = cropsView(rows).found.length;
  if (plan.pieces.some((piece) => unlockOf(piece) > found)) problems.push('plot-locked');
  return problems;
}

// Claim SQL: a found crop keeps its first time; every claim counts a try and keeps its key
export const FOUND_SQL = 'INSERT INTO crop_discoveries (user_id, crop, found_at, tries, last_try) VALUES (?1, ?2, ?3, 1, ?4) ON CONFLICT(user_id, crop) DO UPDATE SET found_at = COALESCE(found_at, excluded.found_at), tries = tries + 1, last_try = excluded.last_try';
export const MISSED_SQL = 'INSERT INTO crop_discoveries (user_id, crop, found_at, tries, last_try) VALUES (?1, ?2, NULL, 1, ?3) ON CONFLICT(user_id, crop) DO UPDATE SET tries = tries + 1, last_try = excluded.last_try';

// Plan pieces as modules with their plot ids, for light, height and neighbours
export function gardenModules(plan, groups) {
  return planModules(plan, groups).map((instance) => {
    const piece = instance.id >= PIECE_ID_BASE ? plan.pieces[instance.id - PIECE_ID_BASE] : null;
    return piece && piece.pid !== undefined ? { ...instance, pid: piece.pid } : instance;
  });
}

// A "?" seedling's claim against the stored draft: the recipe, conditions, timing and the seeded chance
// Returns {refused} or {crop, found, already, key, plan}; plan has the slot rewritten
export function claimOutcome({ plan, groups, rows, pid, index, playerId, now }) {
  const pieces = new Map(plan.pieces.filter((piece) => piece.pid !== undefined).map((piece) => [piece.pid, piece]));
  const piece = pieces.get(pid);
  const sprout = piece && piece.plot ? piece.plot[index] : null;
  if (!sprout || sprout.q !== 1) return { refused: 'no-seedling' };
  const facts = plotFacts(gardenModules(plan, groups));
  const plot = facts.find((entry) => entry.pid === pid);
  if (!plot) return { refused: 'no-plot' };
  const slotAt = (otherPid, otherIndex) => ((pieces.get(otherPid) || {}).plot || [])[otherIndex] || null;
  const grownBy = (slot, otherPid) => growthOf(slot, now, (pieces.get(otherPid) || {}).pa ?? null) >= 1;
  const parents = parentsOf(facts, plot, index, slotAt, grownBy, sprout.c, sprout.p || null);
  if (!parents) return { refused: 'no-recipe' };
  const match = { crop: sprout.c, parents };
  if (growthOf(sprout, now, piece.pa ?? null) < 1 || !timingHolds(match.parents, sprout, now)) return { refused: 'not-grown' };
  const view = cropsView(rows);
  const already = view.found.some((entry) => entry.crop === sprout.c);
  const key = tryKey(pid, index, match.parents);
  const tried = view.tries[sprout.c] || { tries: 0, last: null };
  if (!already && tried.last === key) return { refused: 'tried' };
  const found = already || trySucceeds(playerId, sprout.c, key, tried.tries || 0);
  const kept = found ? { c: sprout.c, t: sprout.t, ...(sprout.d ? { d: sprout.d } : {}) } : null;
  const next = { ...plan, pieces: plan.pieces.map((entry) => (entry === piece ? { ...entry, plot: entry.plot.map((slot, at) => (at === index ? kept : slot)) } : entry)) };
  return { crop: sprout.c, found, already, key, slot: kept, plan: next };
}

export { plotTypeOfPiece };

// A stored plan text as a checked plan, or null
export function storedPlan(text) {
  try {
    return text ? cleanPlan(JSON.parse(text)) : null;
  } catch {
    return null;
  }
}
