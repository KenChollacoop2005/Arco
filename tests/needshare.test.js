import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateResidents, needSupply, unitsText } from '../js/core/residents.js';
import { analyze } from '../js/core/analysis.js';
import { EXTRA_SUPPLY } from '../js/config.js';

// One 2-slot home, two residents; Ana also wants extra water
const home = { id: 1, family: 'housing', fp: '2x2', h: 3, x: 0, y: 0, z: 0, rot: 0, seed: 1 };
const residents = [
  { id: 'ana', needs: ['water', 'power'], wants: [{ id: 'water' }], hates: [], dream: null },
  { id: 'ben', needs: ['water', 'power'], wants: [], hates: [], dream: null },
];
const assignments = { ana: 1, ben: 1 };
const effects = { sunlit: [], residents: {}, lit: [], rarities: {}, farms: null, extra: { water: {}, power: {} } };
// The scorer adds the want's extra to the home's demand, as the solver sees it
const resultsWith = (water, power) => ({
  services: { wires: [], water: { consumers: { 1: water } }, power: { consumers: { 1: power } } },
  analysis: analyze([home]),
  walking: null,
  lights: { cells: [], sources: [] },
});
const report = (received, demand) => ({ received, demand, status: received >= demand ? 'full' : received > 0 ? 'partial' : 'dry' });

test('need share: a home receiving its full basic water supplies every resident (Ken, Run T7)', () => {
  const results = resultsWith(report(2, 2 + EXTRA_SUPPLY), report(2, 2));
  const [ana, ben] = evaluateResidents([home], results, residents, assignments, effects);
  for (const resident of [ana, ben]) {
    const water = resident.needs.find((need) => need.id === 'water');
    assert.equal(water.met, true, `${resident.id}: water met`);
    assert.deepEqual([water.got, water.need], [1, 1]);
  }
  assert.equal(ana.wants[0].met, false, 'the extra water want is still short');
});

test('need share: the same check holds for power', () => {
  const extraPower = [{ ...residents[0], wants: [{ id: 'power' }] }, residents[1]];
  const results = resultsWith(report(2, 2), report(2, 2 + EXTRA_SUPPLY));
  for (const resident of evaluateResidents([home], results, extraPower, assignments, effects)) {
    assert.equal(resident.needs.find((need) => need.id === 'power').met, true, `${resident.id}: power met`);
  }
});

test('need share: a real shortfall shows its own figure and is never rounded to full', () => {
  const results = resultsWith(report(1.5, 2 + EXTRA_SUPPLY), report(2, 2));
  for (const resident of evaluateResidents([home], results, residents, assignments, effects)) {
    const water = resident.needs.find((need) => need.id === 'water');
    assert.equal(water.met, false);
    assert.equal(water.reason, 'partial');
    assert.deepEqual([unitsText(water.got, true), unitsText(water.need)], ['0.75', '1']);
  }
  assert.equal(unitsText(0.999, true), '0.99');
  assert.equal(unitsText(1.5), '1.5');
  assert.equal(unitsText(2), '2');
});

test('need share: the home figure and the resident figures come from one calculation', () => {
  const whole = needSupply(report(1.75, 2), 0, 1);
  const each = needSupply(report(1.75, 2), 0, 2);
  assert.deepEqual([whole.got, whole.need, whole.met], [1.75, 2, false]);
  assert.deepEqual([each.got * 2, each.need * 2, each.met], [whole.got, whole.need, whole.met]);
});

test('need share: the Daily (no effects) keeps its old rule', () => {
  const results = resultsWith(report(2, 2 + EXTRA_SUPPLY), report(2, 2));
  const [ana] = evaluateResidents([home], results, residents, assignments, null);
  assert.equal(ana.needs.find((need) => need.id === 'water').met, false);
});

test('need share: Dailies dated after the cutoff use the T7 rule (Run T6B)', async () => {
  const { sharesNeeds } = await import('../js/core/puzzle.js');
  const { DAILY_NEED_SHARE_AFTER } = await import('../js/config.js');
  assert.equal(DAILY_NEED_SHARE_AFTER, '2026-12-15');
  assert.equal(sharesNeeds({ date: '2026-12-16' }), true, 'tomorrow shares needs');
  assert.equal(sharesNeeds({ date: '2026-12-15' }), false, 'today keeps the old rule');
  assert.equal(sharesNeeds({ date: '2026-11-30' }), false, 'past days keep the old rule');
  assert.equal(sharesNeeds({}), false, 'a puzzle with no date keeps the old rule');
  assert.equal(sharesNeeds({ effects: {} }), true, 'the Arcology always shares needs');
  const results = resultsWith(report(2, 2 + EXTRA_SUPPLY), report(2, 2));
  const [ana] = evaluateResidents([home], results, residents, assignments, null, { needShare: true });
  assert.equal(ana.needs.find((need) => need.id === 'water').met, true, 'a later Daily meets basic water');
});
