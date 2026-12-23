import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCOLOGY_DREAM_RENT, ARCOLOGY_BASE_BRICKS } from '../js/config.js';
import { capacityOf, rentOf, dreamRentOf, payerRent, cleanFacts, residentFacts, planProblems, basicById, arcologyPuzzle, arcologyPlinth, planLayout, effectsSpec } from '../js/core/arcology.js';
import { setPlinth } from '../js/core/grid.js';
import { scorePuzzleLayout } from '../js/core/puzzle.js';
import { happiness } from '../js/core/roster.js';
import { PIECE_ID_BASE } from '../js/config.js';

// Ken, Run T6B: a met dream adds rent in the Arcology, by rarity
test('dream rent: Common 2, Rare 3, Landmark 5, Exotic 7 on top of the rent', () => {
  assert.deepEqual(ARCOLOGY_DREAM_RENT, { common: 2, rare: 3, landmark: 5, exotic: 7 });
  for (const rarity of ['common', 'rare', 'landmark', 'exotic']) {
    assert.equal(dreamRentOf(rarity), ARCOLOGY_DREAM_RENT[rarity]);
    assert.equal(capacityOf([{ rarity, dream: true }]).rent, rentOf(rarity) + ARCOLOGY_DREAM_RENT[rarity]);
    assert.equal(capacityOf([{ rarity, dream: false }]).rent, rentOf(rarity));
    assert.equal(capacityOf([rarity]).rent, rentOf(rarity), 'the rent table per rarity has no dream in it');
  }
  // Ken, Run M6: the bonus goes on top of the graded rent and is never cut; an unmet dream takes nothing off
  assert.equal(capacityOf([{ rarity: 'rare', score: 4, dream: true }]).rent, Math.round(12 * 0.85 + 3), 'the bonus is not cut');
  assert.equal(capacityOf([{ rarity: 'rare', score: 5, dream: false }]).rent, 12, 'an unmet dream costs nothing');
});

test('dream rent: filing facts carry the dream, the server check counts it only when claimed met', () => {
  const evaluation = { needs: [{ met: true }, { met: true }], wants: [], hates: [], happy: true, dream: { met: true } };
  assert.equal(residentFacts(evaluation, 5).dream, true);
  assert.equal(residentFacts({ ...evaluation, dream: null }, 5).dream, undefined, 'no dream, no field');
  assert.equal(cleanFacts({ asked: 2, met: 2, hates: 0, happy: true, segments: 5, dream: true }).dream, true);
  assert.equal(cleanFacts({ asked: 2, met: 2, hates: 0, happy: true, segments: 5, dream: 'yes' }), null);
  assert.equal(cleanFacts({ asked: 2, met: 2, hates: 0, happy: true, segments: 5 }).dream, undefined);
  const home = { key: basicById('home').key, cell: [3, 0, 0], rot: 0 };
  const plan = { pieces: [home], residents: { o1: PIECE_ID_BASE }, wires: { connections: [], cuts: [] }, skins: {}, core: [0, 0] };
  const residents = { o1: { rarity: 'rare', status: 'arcology', perks: null } };
  const plain = planProblems(plan, { groups: [], residents, served: new Set(['o1']) });
  const dreaming = planProblems(plan, { groups: [], residents, served: new Set(['o1']), dreamed: new Set(['o1']) });
  assert.equal(plain.capacity.total, ARCOLOGY_BASE_BRICKS + rentOf('rare'));
  assert.equal(dreaming.capacity.total - plain.capacity.total, 3);
  const unserved = planProblems(plan, { groups: [], residents, served: new Set(), dreamed: new Set(['o1']) });
  assert.equal(unserved.capacity.total, ARCOLOGY_BASE_BRICKS, 'no water and power, no rent and no dream bonus');
});

// Ken, Run T6B2: Emily Harrison (Rare, dream: a bridge to another building) showed 12 Bricks with her dream met
test('dream rent: Emily Harrison\'s case, scored, filed and shown', () => {
  setPlinth(arcologyPlinth());
  try {
    const emily = { id: 'o11', name: 'Emily Harrison', rarity: 'rare', needs: ['water', 'power'], wants: [{ id: 'outward' }, { id: 'low', floor: 2 }], hates: [], dream: { id: 'bridge' } };
    const owned = { o11: { rarity: 'rare', status: 'arcology', perks: [{ id: 'engineer', values: { head: 0.5 } }], notice: false } };
    const piece = (id, cell, rot = 0) => ({ key: basicById(id).key, cell, rot });
    // Her home and the arch from her plan: a studio, a 2-cell arch, a panel on the far side
    const plan = (arch) => ({ pieces: [piece('panel', [-2, 2, 0]), piece('studio', [-2, 5, 0], 2), ...(arch ? [piece('arch2', [-2, 3, 0], 1)] : [])], residents: { o11: PIECE_ID_BASE + 1 }, wires: { connections: [], cuts: [] }, skins: {}, core: [0, 0] });
    const puzzle = arcologyPuzzle({ seed: 1, groups: [], residents: [emily], effects: effectsSpec([], owned, []) });
    for (const arch of [true, false]) {
      const scored = scorePuzzleLayout(puzzle, planLayout(plan(arch)), { par: 0 });
      assert.equal(scored.valid, true);
      const [evaluation] = scored.evaluations;
      assert.equal(evaluation.dream.met, arch, arch ? 'the arch bridges her building to another' : 'no bridge, no dream');
      // Filing: the browser's facts carry the dream, the server's check counts the bonus from them
      const facts = cleanFacts({ ...residentFacts(evaluation, happiness(evaluation).segments), needs: true });
      assert.equal(facts.dream, arch);
      const dreamed = new Set(facts.dream ? ['o11'] : []);
      const filed = planProblems(plan(arch), { groups: [], residents: owned, served: new Set(['o11']), dreamed });
      assert.equal(filed.capacity.total, ARCOLOGY_BASE_BRICKS + (arch ? 15 : 12), 'Rare 12, plus 3 while the dream is met');
      // The card's rent and the Bricks total both take the bonus
      const payer = { rarity: 'rare', dream: evaluation.dream.met };
      assert.equal(payerRent(payer), arch ? 15 : 12);
      assert.equal(capacityOf([payer]).total, filed.capacity.total);
    }
  } finally {
    setPlinth(null);
  }
});
