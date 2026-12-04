import test from 'node:test';
import assert from 'node:assert/strict';
import { AMENITY_NEAR_CELLS, FARM_WANT_FOOD, SPECIAL_MODULES, AMENITY_FUNCTIONS, PERKS } from '../js/config.js';
import { evaluateResidents, structureResults, rollResident, WANTS } from '../js/core/residents.js';
import { computeEffects } from '../js/core/perkeffects.js';
import { missingPieces } from '../js/core/puzzle.js';

// A module at a cell, one story, no turn
const at = (id, family, x, y, z = 0) => ({ id, family, fp: '1x1', h: 1, x, y, z, rot: 0, seed: id, mask: 15, roof: false });
const HOME = at(1, 'housing', 0, 0);
const wanter = { id: 'a', needs: ['water', 'power'], wants: [{ id: 'farm', cells: AMENITY_NEAR_CELLS }], hates: [], dream: null };
const perkPerson = (key, home, id) => ({ key, home, rarity: 'common', perks: id ? { v: 1, perks: [{ id, values: Object.fromEntries(Object.entries(PERKS[id].up).map(([stat, [low]]) => [stat, low])) }], prefers: null } : null, notice: false, wants: [] });
const metWith = (modules, effects = null) => evaluateResidents(modules, structureResults(modules, 'farm', {}, { decor: false }), [wanter], { a: 1 }, effects)[0].wants[0];
const rareOwned = (ids, extra = {}) => (id) => (ids.includes(id) ? { owned: true, rarity: 'rare', seed: id, ...extra } : { owned: false });

test('farm want: a farm within 4 straight-line cells meets it in the Daily, one further away does not', () => {
  assert.equal(metWith([HOME, at(2, 'farm', 4, 0)]).met, true);
  assert.equal(metWith([HOME, at(2, 'farm', 4, 0)]).reason, 'farm-close');
  assert.equal(metWith([HOME, at(2, 'farm', 4, 1)]).met, false, 'about 4.1 cells');
  assert.equal(metWith([HOME, at(2, 'canteen', 1, 0)]).met, false, 'a plain canteen without its function is no farm in the Daily');
  assert.equal(FARM_WANT_FOOD, 1);
});

test('farm want: a Canteen counts as a farm, a Planted support as half', () => {
  const canteen = [HOME, at(50, 'canteen', 3, 0)];
  const canteenFx = computeEffects({ modules: canteen, residents: [perkPerson('a', 1)], info: rareOwned([50]), arcology: true });
  assert.equal(canteenFx.farms[50], AMENITY_FUNCTIONS.canteen.farms);
  assert.equal(metWith(canteen, canteenFx).met, true);
  const planted = (id) => (id >= 60 ? { owned: true, rarity: 'rare', seed: id, special: 'plantedsupport' } : { owned: false });
  const one = [HOME, at(60, 'pilotis', 3, 0)];
  const oneFx = computeEffects({ modules: one, residents: [perkPerson('a', 1)], info: planted, arcology: true });
  assert.equal(oneFx.farms[60], SPECIAL_MODULES.plantedsupport.farms);
  assert.equal(metWith(one, oneFx).met, false, 'half a farm');
  const two = [HOME, at(60, 'pilotis', 3, 0), at(61, 'pilotis', 0, 3)];
  assert.equal(metWith(two, computeEffects({ modules: two, residents: [perkPerson('a', 1)], info: planted, arcology: true })).met, true, 'two halves');
});

test('farm want: Green Thumb, Siphon and the Alchemist make food in their range count double', () => {
  const planted = (id) => (id === 60 ? { owned: true, rarity: 'rare', seed: id, special: 'plantedsupport' } : { owned: false });
  for (const perk of ['greenthumb', 'siphon', 'alchemist']) {
    const modules = [HOME, at(60, 'pilotis', 2, 0), at(7, 'farm', 0, 2), at(8, 'farm', 9, 0)];
    const effects = computeEffects({ modules, residents: [perkPerson('a', 1, perk)], info: planted, arcology: true });
    assert.equal(effects.farms[60], SPECIAL_MODULES.plantedsupport.farms * 2, `${perk}: Planted support doubled`);
    assert.equal(effects.farms[7], 2, `${perk}: farm in range doubled`);
    assert.equal(effects.farms[8], 1, `${perk}: farm out of range counts once`);
    const lone = [HOME, at(60, 'pilotis', 2, 0)];
    assert.equal(metWith(lone, computeEffects({ modules: lone, residents: [perkPerson('a', 1, perk)], info: planted, arcology: true })).met, true, `${perk}: a doubled half is a whole farm`);
  }
});

test('farm want: a Patron reaches farms further away; a Canteen function nearby serves it too', () => {
  const modules = [HOME, at(2, 'farm', 6, 0)];
  assert.equal(metWith(modules).met, false);
  const effects = { sunlit: [], lit: [], farms: { 2: 1 }, residents: { a: { boost: 0, ignore: 0, wants: [], hates: [], reach: 2, serves: [] } } };
  assert.equal(metWith(modules, effects).met, true);
  const served = { ...effects, farms: {}, residents: { a: { ...effects.residents.a, reach: 0, serves: ['food'] } } };
  assert.equal(metWith([HOME], served).reason, 'canteen-served');
});

test('farm want rolls among the others and brings a farm into the puzzle tray', () => {
  assert.ok(WANTS.farm);
  let farms = 0;
  for (let seed = 1; seed <= 400; seed++) if (rollResident(seed, 'r1', { amenities: ['gym'], others: ['r2'] }).wants.some((trait) => trait.id === 'farm')) farms += 1;
  assert.ok(farms > 20 && farms < 140, `${farms} of 400 residents want a farm`);
  const resident = { wants: [{ id: 'farm', cells: AMENITY_NEAR_CELLS }], hates: [], dream: null };
  assert.deepEqual(missingPieces({ int: () => 7 }, [resident], []).map((variant) => variant.family), ['farm']);
  assert.deepEqual(missingPieces({ int: () => 7 }, [resident], [{ family: 'farm' }]), []);
});
