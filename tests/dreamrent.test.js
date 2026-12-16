import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCOLOGY_DREAM_RENT, ARCOLOGY_BASE_BRICKS } from '../js/config.js';
import { capacityOf, rentOf, dreamRentOf, cleanFacts, residentFacts, planProblems, basicById } from '../js/core/arcology.js';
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
  assert.equal(capacityOf([{ rarity: 'rare', half: true, dream: true }]).rent, rentOf('rare', { half: true }) + 3, 'the bonus is not halved');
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
