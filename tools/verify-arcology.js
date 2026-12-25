import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cleanPlan, arcologyPuzzle, planLayout, ownedGroups, residentKey, residentFacts, staysOn, effectsSpec, coreCellOf, servedBy, arcologyPlinth, planProblems, planServiceRent, workingAmenities, payerRent } from '../js/core/arcology.js';
import { setPlinth, plinthSpec } from '../js/core/grid.js';
import { livePlan, filingContext } from '../server/src/arcology.js';
import { perksOfRow } from '../js/core/perks.js';
import { scorePuzzleLayout } from '../js/core/puzzle.js';
import { happiness } from '../js/core/roster.js';
import { designOf } from '../js/core/owned.js';
import { variantOf } from '../js/core/collection.js';
import { puzzleHomeOf } from '../js/core/puzzlehome.js';
import { liveWants } from '../js/core/nextto.js';

// A resident's record as judged: a next-to want whose resident has left reads as the generic one
const judged = (row, rows) => {
  const record = parsed(row.data) || {};
  return { ...record, wants: liveWants(record.wants, new Set(rows.filter((entry) => entry.status !== 'former').map((entry) => residentKey(entry.id)))) };
};

const SERVER = fileURLToPath(new URL('../server/', import.meta.url)); // wrangler project
const DATABASE = 'arco'; // D1 database name
const SQL_DIR = fileURLToPath(new URL('../server/.wrangler/', import.meta.url)); // scratch SQL files, git ignored
const MATCH = 1; // verified: claimed happiness matches
const MISMATCH = -1; // verified: a claim is wrong
const FACT_FIELDS = ['asked', 'met', 'hates', 'happy', 'segments']; // compared per resident

const parsed = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

// Runs work on the Arcology plinth, then restores the old one
export function onArcologyPlinth(work) {
  const before = plinthSpec();
  setPlinth(arcologyPlinth());
  try {
    return work();
  } finally {
    setPlinth(before);
  }
}

// Saved designs by sync id, from collection rows
export function designsFrom(rows) {
  const designs = {};
  for (const row of rows) {
    const variant = variantOf(parsed(row.data));
    if (variant) designs[row.item_id] = designOf(variant);
  }
  return designs;
}

// Re-scores one stored filing: {userId, verified, reason, residents: [{key, claimed, scored, keep}]}
// residentRows: every owned resident of the player, former ones too; pieceRows: owned pieces
// Filings before puzzle homes were kept judged stay and move without them, so either rule may match
export function verifyFiling(row, residentRows, pieceRows, designs = {}) {
  const now = scoreFiling(row, residentRows, pieceRows, designs, true);
  if (now.verified === MATCH) return now;
  const before = scoreFiling(row, residentRows, pieceRows, designs, false);
  return before.verified === MATCH ? before : now;
}

// Re-scores a filing, with or without the residents' puzzle homes
function scoreFiling(row, residentRows, pieceRows, designs, homes) {
  const plan = cleanPlan(parsed(row.filed));
  const claims = parsed(row.facts) || {};
  if (!plan) return { userId: row.user_id, verified: MISMATCH, reason: 'bad-plan', residents: [] };
  const byKey = new Map(residentRows.map((entry) => [residentKey(entry.id), entry]));
  const keys = Object.keys(plan.residents).filter((key) => byKey.has(key));
  const residents = keys.map((key) => ({ ...judged(byKey.get(key), residentRows), id: key, ...(homes ? { homeFamily: puzzleHomeOf(byKey.get(key).home_family, byKey.get(key).seed) } : {}) }));
  const groups = ownedGroups(pieceRows, plan.skins, designs);
  // Perks as filed; the Landlord reads this filing's wants, since the one before is not kept
  const owned = Object.fromEntries(keys.map((key) => [key, { rarity: byKey.get(key).rarity, perks: perksOfRow(byKey.get(key)), notice: !!byKey.get(key).notice_at }]));
  const wantsMet = Object.entries(claims).filter(([, entry]) => entry && entry.wants === true).map(([key]) => key);
  const puzzle = arcologyPuzzle({ seed: row.seed, groups, residents, effects: effectsSpec(groups, owned, wantsMet), ...(coreCellOf(plan) ? { core: plan.core } : {}) });
  const scored = onArcologyPlinth(() => scorePuzzleLayout(puzzle, planLayout(plan), { par: 0 }));
  if (!scored.valid) return { userId: row.user_id, verified: MISMATCH, reason: scored.problems[0], residents: [] };
  const report = scored.evaluations.map((evaluation) => {
    const scoredFacts = { ...residentFacts(evaluation, happiness(evaluation).segments), needs: servedBy(evaluation) };
    const claimed = claims[evaluation.id] || null;
    const fields = [...FACT_FIELDS, ...(claimed && claimed.boost !== undefined ? ['boost'] : []), ...(claimed && claimed.needs !== undefined ? ['needs'] : []), ...(claimed && claimed.dream !== undefined ? ['dream'] : []), ...(claimed && claimed.score !== undefined ? ['score'] : [])];
    const same = !!claimed && fields.every((field) => claimed[field] === scoredFacts[field]);
    // Would the true facts have given a notice the claim avoided
    const owed = !staysOn(byKey.get(evaluation.id).temperament, scoredFacts) && !!claimed && staysOn(byKey.get(evaluation.id).temperament, claimed);
    return { key: evaluation.id, claimed, scored: scoredFacts, same, owed };
  });
  const wrong = report.find((entry) => !entry.same);
  return { userId: row.user_id, verified: wrong ? MISMATCH : MATCH, reason: wrong ? (wrong.owed ? 'notice-avoided' : 'facts-differ') : null, residents: report };
}

// One plan scored like the game, rent and capacity like the Worker
// planText: draft or filed; factsText: last filing; live residents only
export function planReport({ seed, planText, factsText = null, residentRows, pieceRows, designs = {} }) {
  const live = new Set(residentRows.map((entry) => residentKey(entry.id)));
  const plan = livePlan(planText, live);
  if (!plan) return null;
  const byKey = new Map(residentRows.map((entry) => [residentKey(entry.id), entry]));
  const keys = Object.keys(plan.residents);
  const residents = keys.map((key) => ({ ...judged(byKey.get(key), residentRows), id: key, homeFamily: puzzleHomeOf(byKey.get(key).home_family, byKey.get(key).seed) }));
  const context = filingContext(plan, pieceRows, residentRows, designs, factsText);
  const owned = Object.fromEntries(keys.map((key) => [key, { rarity: byKey.get(key).rarity, perks: perksOfRow(byKey.get(key)), notice: !!byKey.get(key).notice_at }]));
  const wantsMet = Object.entries(context.previous).filter(([, entry]) => entry && entry.wants === true).map(([key]) => key);
  const puzzle = arcologyPuzzle({ seed, groups: context.groups, residents, effects: effectsSpec(context.groups, owned, wantsMet), ...(coreCellOf(plan) ? { core: plan.core } : {}) });
  const cache = new Map();
  const scored = onArcologyPlinth(() => scorePuzzleLayout(puzzle, planLayout(plan), { par: 0, cache }));
  if (!scored.valid) return { valid: false, problems: scored.problems, residents: [] };
  // Supply from the scoring's own results, for working amenities
  const results = [...cache.values()].find((entry) => entry && entry.services && entry.analysis);
  const supplied = (id, need) => !!results && ((results.services[need] || {}).consumers || {})[id]?.status === 'full';
  const working = new Set(workingAmenities(planServiceRent(plan, context.groups, keys, supplied), supplied));
  const served = new Set(scored.evaluations.filter(servedBy).map((evaluation) => evaluation.id));
  const dreamed = new Set(scored.evaluations.filter((evaluation) => evaluation.dream && evaluation.dream.met).map((evaluation) => evaluation.id));
  const checked = planProblems(plan, { ...context, served, dreamed, working });
  const report = scored.evaluations.map((evaluation) => {
    const payer = { ...context.residents[evaluation.id], mods: (checked.effects.residents[evaluation.id] || {}).rent || null, dream: dreamed.has(evaluation.id) };
    return { key: evaluation.id, rarity: payer.rarity, home: evaluation.home, evaluation, meter: happiness(evaluation), payer, rent: served.has(evaluation.id) ? payerRent(payer) : 0 };
  });
  return { valid: true, problems: checked.problems, residents: report, capacity: checked.capacity, used: checked.used, working: [...working] };
}

// SQL that stores the verdicts
export const updateSql = (verdicts) => verdicts.map((verdict) => `UPDATE arcologies SET verified = ${verdict.verified} WHERE user_id = ${Number(verdict.userId)};`).join('\n');

// Runs SQL through wrangler, local or remote; reads go as one line of commands so their rows come back
function d1(name, sql, where, persistTo, read = false) {
  mkdirSync(SQL_DIR, { recursive: true });
  const file = SQL_DIR + name;
  writeFileSync(file, sql);
  const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const source = read ? ['--command', `"${sql.replace(/\s*\n\s*/g, ' ')}"`] : ['--file', file];
  const args = ['wrangler', 'd1', 'execute', DATABASE, where, '--json', ...source, ...(persistTo ? ['--persist-to', persistTo] : [])];
  const output = execFileSync(command, args, { cwd: SERVER, encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 64 * 1024 * 1024 });
  // A remote file run prints its upload steps before the JSON
  const start = output.search(/^\[/m);
  return JSON.parse(start < 0 ? output : output.slice(start));
}

// Read only: every player's draft and filed plan, scored, with rent and capacity
function report(where, persistTo) {
  const select = `SELECT user_id, seed, draft, filed, facts FROM arcologies ORDER BY user_id;
SELECT * FROM owned_residents WHERE status <> 'former';
SELECT id, user_id, family, fp, rarity, seed FROM owned_pieces;
SELECT user_id, item_id, data FROM sync_items WHERE kind = 'collection' AND deleted = 0;`;
  const [rows, residents, pieces, designs] = d1('verify-arcology-report.sql', select, where, persistTo, true).map((part) => part.results);
  const mine = (list, userId) => list.filter((entry) => entry.user_id === userId);
  for (const row of rows) {
    for (const which of ['filed', 'draft']) {
      const found = planReport({ seed: row.seed, planText: row[which], factsText: row.facts, residentRows: mine(residents, row.user_id), pieceRows: mine(pieces, row.user_id), designs: designsFrom(mine(designs, row.user_id)) });
      if (!found) continue;
      if (!found.valid) {
        console.log(`player ${row.user_id} ${which}: does not score (${found.problems.join(', ')})`);
        continue;
      }
      console.log(`player ${row.user_id} ${which}: capacity ${found.capacity.total}, used ${found.used}${found.problems.length > 0 ? ', ' + found.problems.join(', ') : ''}`);
      for (const entry of found.residents) console.log(`  ${entry.key} ${entry.rarity}: meter ${entry.meter.segments}, rent ${entry.rent}`);
    }
  }
}

function run() {
  const flags = new Set(process.argv.slice(2).filter((arg) => !arg.includes('=')));
  const where = flags.has('--local') ? '--local' : '--remote';
  if (flags.has('--report')) return report(where, process.argv.find((arg) => arg.startsWith('--persist-to='))?.slice(13));
  const filter = flags.has('--all') ? 'filed IS NOT NULL' : 'filed IS NOT NULL AND verified = 0';
  const persistTo = process.argv.find((arg) => arg.startsWith('--persist-to='))?.slice(13);
  const select = `SELECT user_id, seed, filed, facts FROM arcologies WHERE ${filter} ORDER BY user_id;
SELECT id, user_id, data, seed, rarity, status, temperament, perks, notice_at, home_family FROM owned_residents WHERE user_id IN (SELECT user_id FROM arcologies WHERE ${filter});
SELECT id, user_id, family, fp, rarity, seed FROM owned_pieces WHERE user_id IN (SELECT user_id FROM arcologies WHERE ${filter});
SELECT user_id, item_id, data FROM sync_items WHERE kind = 'collection' AND deleted = 0 AND user_id IN (SELECT user_id FROM arcologies WHERE ${filter});`;
  const [filings, residents, pieces, designs] = d1('verify-arcology-select.sql', select, where, persistTo, true).map((part) => part.results);
  const mine = (list, userId) => list.filter((entry) => entry.user_id === userId);
  const verdicts = filings.map((row) => verifyFiling(row, mine(residents, row.user_id), mine(pieces, row.user_id), designsFrom(mine(designs, row.user_id))));
  for (const verdict of verdicts) {
    console.log(`${verdict.verified === MATCH ? 'ok      ' : 'MISMATCH'} player ${verdict.userId}${verdict.reason ? ' ' + verdict.reason : ''}`);
    for (const entry of verdict.residents.filter((item) => !item.same)) console.log(`  ${entry.key}: claimed ${JSON.stringify(entry.claimed)}, scored ${JSON.stringify(entry.scored)}${entry.owed ? ', a notice was owed' : ''}`);
  }
  const bad = verdicts.filter((verdict) => verdict.verified === MISMATCH).length;
  console.log(`${verdicts.length} checked, ${verdicts.length - bad} match, ${bad} mismatch`);
  if (verdicts.length === 0 || flags.has('--dry')) return;
  d1('verify-arcology-update.sql', updateSql(verdicts), where, persistTo);
  console.log('Verified flags written.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
