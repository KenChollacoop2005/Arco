import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as A from '../js/core/arcology.js';
import { perksOfRow } from '../js/core/perks.js';
import { playScore } from '../js/core/puzzleplay.js';
import { layoutModules, layoutEffects } from '../js/core/puzzle.js';
import { designOf } from '../js/core/owned.js';
import { variantOf } from '../js/core/collection.js';
import { puzzleHomeOf } from '../js/core/puzzlehome.js';
import { setPlinth } from '../js/core/grid.js';
import { residentCapacity } from '../js/core/catalog.js';
import { residentExtras } from '../js/core/residents.js';
import { mergeExtra } from '../js/core/perkeffects.js';
import { attachFx } from '../js/core/fx.js';
import { serviceBase } from '../js/core/wiring.js';
import { planServices } from '../js/core/services.js';

const FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/arcology-blocked-pipe.json', import.meta.url), 'utf8')); // a live draft, Dec 17
const BLOCKED_PIPE = 14; // rain cistern pipe the port move blocked
const EPSILON = 1e-6; // float slack on received water and power

setPlinth(A.arcologyPlinth());
const designs = {};
for (const row of FIXTURE.designs) {
  const variant = variantOf(JSON.parse(row.data));
  if (variant) designs[row.item_id] = designOf(variant);
}
const byKey = new Map(FIXTURE.residents.map((row) => [A.residentKey(row.id), row]));
const keys = [...byKey.keys()];
const wantsOf = (key) => JSON.parse(byKey.get(key).data).wants || [];
const wantsMet = Object.entries(FIXTURE.facts).filter(([, entry]) => entry && entry.wants === true).map(([key]) => key);

// Scores a plan as the browser does, with rent per resident and the Bricks check
function scorePlan(plan) {
  const residents = keys.map((key) => ({ ...JSON.parse(byKey.get(key).data), rarity: byKey.get(key).rarity, id: key, homeFamily: puzzleHomeOf(byKey.get(key).home_family, byKey.get(key).seed) }));
  const groups = A.ownedGroups(FIXTURE.pieces, plan.skins || {}, designs);
  const owned = Object.fromEntries(keys.map((key) => [key, { rarity: byKey.get(key).rarity, perks: perksOfRow(byKey.get(key)), notice: !!byKey.get(key).notice_at, wants: wantsOf(key) }]));
  const puzzle = A.arcologyPuzzle({ seed: FIXTURE.seed, groups, residents, effects: A.effectsSpec(groups, owned, wantsMet), ...(A.coreCellOf(plan) ? { core: plan.core } : {}) });
  const layout = A.planLayout(plan);
  const report = playScore(puzzle, layout);
  const scores = A.filedScores(FIXTURE.facts);
  const served = new Set(report.evaluations.filter(A.servedBy).map((evaluation) => evaluation.id));
  const dreamed = new Set(report.evaluations.filter((evaluation) => evaluation.dream && evaluation.dream.met).map((evaluation) => evaluation.id));
  const people = Object.fromEntries(keys.map((key) => [key, { rarity: byKey.get(key).rarity, score: scores[key] ?? null, perk: null, perks: perksOfRow(byKey.get(key)), wants: wantsOf(key) }]));
  const checked = A.planProblems(plan, { groups, residents: people, previous: Object.fromEntries(wantsMet.map((key) => [key, { wants: true }])), served, dreamed });
  const rent = Object.fromEntries(report.evaluations.filter((evaluation) => evaluation.home !== null).map((evaluation) => {
    const payer = { ...people[evaluation.id], mods: (checked.effects.residents[evaluation.id] || {}).rent || null, dream: dreamed.has(evaluation.id) };
    return [evaluation.id, served.has(evaluation.id) ? A.payerRent(payer) : 0];
  }));
  return { puzzle, layout, report, checked, rent };
}

const plainDraft = () => A.cleanPlan(structuredClone(FIXTURE.draft));
const withoutPipe = () => {
  const plan = plainDraft();
  plan.wires.connections.splice(BLOCKED_PIPE, 1);
  return plan;
};

test('blocked pipe: Bricks and every rent match the plan without it', () => {
  const blocked = scorePlan(plainDraft());
  const clean = scorePlan(withoutPipe());
  assert.equal(blocked.report.valid, false);
  assert.deepEqual(blocked.report.problems, ['bad-wire']);
  assert.deepEqual(blocked.report.blocked.map((line) => [line.index, line.type]), [[BLOCKED_PIPE, 'water']]);
  assert.equal(clean.report.valid, true);
  assert.equal(blocked.checked.used, 84);
  // Ken, Run M6: o4 at score 3 pays 6 and o7 at score 4 pays 7; both paid 4 on half rent, so 89 became 94
  assert.equal(blocked.checked.capacity.total, 94);
  assert.equal(clean.checked.capacity.total, 94);
  assert.deepEqual(blocked.rent, clean.rent);
});

test('blocked pipe: every resident card reads 1 of 1', () => {
  const { report } = scorePlan(plainDraft());
  const housed = report.evaluations.filter((evaluation) => evaluation.home !== null);
  assert.equal(housed.length, 8);
  for (const evaluation of housed) for (const need of evaluation.needs) {
    assert.equal(need.met, true, `${evaluation.id} ${need.id}`);
    assert.equal(need.got, 1, `${evaluation.id} ${need.id} got`);
    assert.equal(need.need, 1, `${evaluation.id} ${need.id} need`);
  }
});

test('blocked pipe: the home panel flows agree with the cards', () => {
  const { puzzle, layout, report } = scorePlan(plainDraft());
  const modules = layoutModules(puzzle, layout);
  const effects = layoutEffects(puzzle, layout, modules);
  const base = serviceBase(modules);
  attachFx(modules, effects);
  attachFx(base.modules, effects);
  const want = residentExtras(puzzle.residents, Object.fromEntries(puzzle.residents.map((resident) => [resident.id, layout.residents[resident.id] ?? null])));
  const services = planServices(modules, puzzle.seed, { base, wiring: layout.wires, decor: false, extra: mergeExtra(want, effects) });
  for (const evaluation of report.evaluations.filter((entry) => entry.home !== null)) {
    const slots = residentCapacity(modules.find((instance) => instance.id === evaluation.home));
    for (const need of evaluation.needs) {
      const flow = services[need.id].consumers[evaluation.home];
      const wanted = ((want[need.id] || {})[evaluation.home]) || 0;
      const basic = flow.demand - wanted;
      assert.ok(Math.abs(basic / slots - need.need) < EPSILON, `${evaluation.id} ${need.id} need`);
      assert.equal(flow.received >= basic - EPSILON, need.met, `${evaluation.id} ${need.id} met`);
    }
  }
});

test('blocked pipe: a Daily report carries no blocked list', () => {
  const daily = JSON.parse(readFileSync(new URL('./fixtures/daily-2026-11-24.json', import.meta.url), 'utf8'));
  const report = playScore(daily, { pieces: [], residents: {}, wires: { connections: [{ a: { module: 1, index: 0 }, b: { module: 2, index: 0 }, type: 'water' }], cuts: [] } });
  assert.equal(report.blocked, undefined);
});
