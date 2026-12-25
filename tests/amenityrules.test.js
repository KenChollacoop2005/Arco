import test from 'node:test';
import assert from 'node:assert/strict';
import { EXTRA_NEED_TIERS, RANGE_MODIFIERS, SERVICE_NEEDS, SERVICE_RANGE, PIECE_ID_BASE } from '../js/config.js';
import { rollEntrance, rollModifier, rollExtraNeeds, serviceRange, serviceCapacity, workingReason, assignServices, amenityNeeds, supplyNeeds } from '../js/core/modfunctions.js';
import { normalizeVariant } from '../js/core/catalog.js';
import { createBuild } from '../js/core/build.js';
import { frontageBlocked, frontCells, entranceSide, FRONTAGE_REASON } from '../js/core/frontage.js';
import { ownedGroups } from '../js/core/arcology.js';
import { INDUSTRY_FAMILIES } from '../js/core/residents.js';

const INDUSTRY = INDUSTRY_FAMILIES[0]; // any industrial family

const IDS = Array.from({ length: 2000 }, (unused, index) => index + 1); // owned piece ids to roll
const at = (id, family, x, y, z = 0, extra = {}) => ({ ...normalizeVariant({ family, fp: '1x1', h: 1, seed: 3 }), id, x, y, z, rot: 0, ...extra });
const home = (key, id, x, y, z = 0) => ({ key, at: at(id, 'housing', x, y, z) });
const ctx = (modules, supplied = () => true, working = null) => ({ modules, homes: [], supplied, working });
const ALL = Object.values(EXTRA_NEED_TIERS).flat();

test('entrance: one face per id, always the same, a port side a little more often but never always', () => {
  assert.equal(rollEntrance(41), rollEntrance(41));
  const plain = IDS.map((id) => rollEntrance(id));
  const port = IDS.map((id) => rollEntrance(id, [1]));
  for (const side of [0, 1, 2, 3]) assert.ok(plain.filter((value) => value === side).length > IDS.length * 0.2);
  const share = port.filter((value) => value === 1).length / IDS.length;
  assert.ok(share > 0.28 && share < 0.4, `port side share ${share}`);
  assert.equal(rollEntrance(undefined), null);
});

test('frontage: placing against an entrance face is refused in the Arcology, beside it is fine', () => {
  const clinic = at(PIECE_ID_BASE + 1, 'clinic', 2, 2, 0, { ent: 0 });
  assert.equal(entranceSide(clinic), 0);
  assert.deepEqual(frontCells(clinic), [[3, 2]]);
  assert.deepEqual(frontCells({ ...clinic, rot: 1 }), [[2, 3]], 'the face turns with the piece');
  assert.equal(frontageBlocked([clinic], at(PIECE_ID_BASE + 2, 'housing', 3, 2)), true, 'a module in front');
  assert.equal(frontageBlocked([clinic], at(PIECE_ID_BASE + 2, 'housing', 1, 2)), false, 'a module behind');
  assert.equal(frontageBlocked([clinic], at(PIECE_ID_BASE + 2, 'housing', 3, 2, 1)), false, 'a module one story up');
  assert.equal(frontageBlocked([at(PIECE_ID_BASE + 2, 'housing', 3, 2)], clinic), true, 'an amenity facing into a module');
  const build = createBuild([], { cap: Infinity });
  build.setRules({ arcology: true, keepMasks: true, idBase: PIECE_ID_BASE });
  const placed = build.place(clinic);
  assert.equal(placed.ok, true);
  const refused = build.place(at(PIECE_ID_BASE + 2, 'housing', 3, 2));
  assert.equal(refused.ok, false);
  assert.equal(refused.reason, FRONTAGE_REASON);
  assert.equal(build.place(at(PIECE_ID_BASE + 3, 'housing', 2, 3)).ok, true);
  assert.equal(build.place(at(PIECE_ID_BASE + 4, 'housing', 2, 1)).ok, true);
  assert.equal(build.rotate(placed.id).ok, false, 'turning the entrance into a neighbour is refused');
  const sandbox = createBuild([], { cap: Infinity });
  sandbox.place(clinic);
  assert.equal(sandbox.place(at(PIECE_ID_BASE + 2, 'housing', 3, 2)).ok, true, 'outside the Arcology nothing changes');
});

test('frontage: owned amenity groups carry their entrance in the variant, never in the key', () => {
  const pieces = [{ id: 7, family: 'clinic', fp: '1x1', h: 1, seed: 5, mask: 0, rarity: 'common' }];
  const [group] = ownedGroups(pieces, {}, {});
  assert.ok(Number.isInteger(group.ent));
  assert.equal(group.variant.ent, group.ent);
  assert.equal(group.key.includes('ent'), false);
  assert.equal(normalizeVariant({ family: 'housing', fp: '1x1', h: 1, seed: 1, ent: 2 }).ent, undefined, 'only amenities keep it');
});

test('extras: Common usually none and rarely one easy, Rare one, Landmark one or two, Exotic two or three with a hard one', () => {
  const counts = (rarity) => IDS.map((id) => rollExtraNeeds({ family: 'shrine', rarity, id }));
  const common = counts('common');
  const commonOne = common.filter((list) => list.length === 1).length / IDS.length;
  assert.ok(commonOne > 0.08 && commonOne < 0.22, `common share with one ${commonOne}`);
  assert.ok(common.every((list) => list.length <= 1 && list.every((need) => EXTRA_NEED_TIERS.easy.includes(need))));
  const rare = counts('rare');
  assert.ok(rare.every((list) => list.length === 1 && !EXTRA_NEED_TIERS.hard.includes(list[0].split(':')[0])));
  const landmark = counts('landmark');
  assert.ok(landmark.every((list) => list.length >= 1 && list.length <= 2));
  assert.ok(landmark.some((list) => list.length === 2) && landmark.some((list) => list.length === 1));
  const exotic = counts('exotic');
  assert.ok(exotic.every((list) => list.length >= 2 && list.length <= 3 && list.some((need) => EXTRA_NEED_TIERS.hard.includes(need))));
  for (const list of [...common, ...rare, ...landmark, ...exotic]) {
    assert.ok(list.every((need) => ALL.includes(need.split(':')[0])));
    assert.equal(new Set(list).size, list.length, 'no repeats');
  }
  assert.deepEqual(rollExtraNeeds({ family: 'shrine', rarity: 'exotic', id: 9 }), rollExtraNeeds({ family: 'shrine', rarity: 'exotic', id: 9 }));
  assert.deepEqual(rollExtraNeeds({ family: 'housing', rarity: 'exotic', id: 9 }), [], 'only amenities');
});

test('extras: the base requirement is kept and never rolled again', () => {
  for (const id of IDS.slice(0, 400)) {
    const extra = rollExtraNeeds({ family: 'clinic', rarity: 'exotic', id });
    assert.ok(!extra.includes('water') && !extra.includes('power'));
    assert.deepEqual(amenityNeeds('clinic', extra).slice(0, SERVICE_NEEDS.clinic.length), SERVICE_NEEDS.clinic);
  }
});

test('extras: each requirement is checked where it stands', () => {
  const shrine = at(10, 'shrine', 0, 0);
  assert.equal(workingReason(shrine, 'common', ctx([shrine, at(11, INDUSTRY, 2, 0)]), ['quiet']), 'quiet');
  assert.equal(workingReason(shrine, 'common', ctx([shrine, at(11, INDUSTRY, 3, 0)]), ['quiet']), null);
  assert.equal(workingReason(shrine, 'common', ctx([shrine]), ['farm']), 'farm');
  assert.equal(workingReason(shrine, 'common', ctx([shrine, at(11, 'planter', 3, 0)]), ['farm']), null);
  assert.equal(workingReason(shrine, 'common', ctx([shrine]), ['lit']), 'lit');
  assert.equal(workingReason(shrine, 'common', ctx([shrine, at(11, 'lamppost', 2, 0)]), ['lit']), null);
  assert.equal(workingReason(shrine, 'common', ctx([shrine]), ['high']), 'high');
  assert.equal(workingReason(at(10, 'shrine', 0, 0, 2), 'common', ctx([]), ['high']), null, 'floor 3 is level 2');
  const raised = at(10, 'shrine', 0, 0, 2);
  assert.equal(workingReason(raised, 'common', ctx([raised]), ['walk']), 'walk');
  assert.equal(workingReason(raised, 'common', ctx([raised, at(11, 'walkway', 1, 0, 2)]), ['walk']), null);
  assert.equal(workingReason(shrine, 'common', ctx([shrine]), ['walk']), null, 'the plinth is walkable');
  assert.equal(workingReason(shrine, 'common', ctx([shrine, at(11, 'deck', 0, 0, 1)]), ['open']), 'open');
  assert.equal(workingReason(shrine, 'common', ctx([shrine, at(11, 'canteen', 2, 0)], () => true, new Set()), ['nextto:food']), 'nextto:food', 'not working');
  assert.equal(workingReason(shrine, 'common', ctx([shrine, at(11, 'canteen', 2, 0)], () => true, new Set([11])), ['nextto:food']), null);
  assert.equal(workingReason(shrine, 'common', ctx([shrine], (id, need) => need !== 'power'), ['power']), 'power');
});

test('extras: a nextto amenity counts only when it works, and missing extras show as reasons', () => {
  const shrine = at(10, 'shrine', 0, 0);
  const canteen = at(11, 'canteen', 2, 0);
  const homes = [home('a', 1, 0, 1)];
  const amenities = [{ instance: shrine, rarity: 'rare', extra: ['nextto:food'] }, { instance: canteen, rarity: 'common' }];
  const modules = [shrine, canteen, ...homes.map((item) => item.at)];
  const on = assignServices({ amenities, homes, modules, supplied: () => true });
  assert.equal(on.amenities[10].reason, null);
  const off = assignServices({ amenities, homes, modules, supplied: (id) => id !== 11 });
  assert.equal(off.amenities[10].reason, 'nextto:food');
  assert.deepEqual(off.amenities[10].missing, ['nextto:food']);
  assert.deepEqual(supplyNeeds('shrine', ['power', 'quiet']), ['power']);
});

test('modifiers: chance by rarity, Wide +1, Long +2 with power, Close-knit -1 and +1 capacity', () => {
  const share = (rarity) => IDS.filter((id) => rollModifier({ family: 'shrine', rarity, id })).length / IDS.length;
  assert.ok(Math.abs(share('common') - 0.2) < 0.04);
  assert.ok(Math.abs(share('rare') - 0.35) < 0.04);
  assert.ok(Math.abs(share('landmark') - 0.5) < 0.04);
  assert.equal(share('exotic'), 1);
  assert.deepEqual(new Set(IDS.map((id) => rollModifier({ family: 'shrine', rarity: 'exotic', id }))), new Set(Object.keys(RANGE_MODIFIERS)));
  assert.equal(serviceRange('food', 'wide'), SERVICE_RANGE.food + 1);
  assert.equal(serviceRange('food', 'long'), SERVICE_RANGE.food + 2);
  assert.equal(serviceRange('food', 'close'), SERVICE_RANGE.food - 1);
  assert.equal(serviceCapacity({ rarity: 'rare', mod: 'close' }), serviceCapacity({ rarity: 'rare' }) + 1);
  assert.ok(rollExtraNeeds({ family: 'shrine', rarity: 'common', id: 3, mod: 'long' }).includes('power'), 'Long reach needs power');
  assert.equal(rollExtraNeeds({ family: 'clinic', rarity: 'common', id: 3, mod: 'long' }).filter((need) => need === 'power').length, 0, 'already powered');
});

test('modifiers: an amenity with Long reach serves two cells further', () => {
  const shrine = at(10, 'shrine', 0, 0);
  const homes = [home('far', 1, SERVICE_RANGE.spirit + 2, 0)];
  const modules = [shrine, ...homes.map((item) => item.at)];
  const run = (mod) => assignServices({ amenities: [{ instance: shrine, rarity: 'common', mod }], homes, modules, supplied: () => true }).amenities[10].served;
  assert.deepEqual(run(null), []);
  assert.deepEqual(run('long'), ['far']);
});

test('stand-in: in the Arcology a working amenity of the same category within its range meets a named amenity want', async () => {
  const { evaluateResidents, structureResults } = await import('../js/core/residents.js');
  const { computeEffects } = await import('../js/core/perkeffects.js');
  const place = (id, family, x, y) => ({ id, family, fp: '1x1', h: 1, x, y, z: 0, rot: 0, seed: id, mask: 15, roof: false });
  const person = { id: 'a', needs: [], wants: [{ id: 'amenity', type: 'gym', cells: 1 }], hates: [{ id: 'amenity', type: 'arcade', cells: 1 }], dream: null };
  const owner = { key: 'a', home: 1, rarity: 'common', perks: null, notice: false, wants: [] };
  const owned = (id) => (id === 50 ? { owned: true, rarity: 'rare', seed: id, fn: null } : { owned: false });
  const judge = (modules, arcology) => {
    const effects = computeEffects({ modules, residents: [owner], info: owned, arcology });
    return evaluateResidents(modules, structureResults(modules, 'standin', {}, { decor: false }), [person], { a: 1 }, effects)[0];
  };
  const arcade = [place(1, 'housing', 0, 0), place(50, 'arcade', SERVICE_RANGE.leisure, 0)];
  assert.equal(judge(arcade, true).wants[0].met, false, 'an arcade needs power to work');
  const playground = [place(1, 'housing', 0, 0), place(50, 'playground', SERVICE_RANGE.leisure, 0)];
  assert.equal(judge(playground, true).wants[0].met, true, 'a working playground stands in for the gym');
  assert.equal(judge(playground, true).wants[0].reason, 'category-near');
  assert.equal(judge(playground, false).wants[0].met, false, 'not outside the Arcology');
  const far = [place(1, 'housing', 0, 0), place(50, 'playground', SERVICE_RANGE.leisure + 1, 0)];
  assert.equal(judge(far, true).wants[0].met, false, 'out of its range');
  assert.equal(judge(playground, true).hates[0].met, true, 'a working playground counts for a hated arcade');
  const daily = evaluateResidents(playground, structureResults(playground, 'standin', {}, { decor: false }), [person], { a: 1 }, null)[0];
  assert.equal(daily.wants[0].met, false, 'puzzles unchanged');
});

test('stand-in: Arcology trait text names the whole category', async () => {
  const { traitText, setCategoryStandIn } = await import('../js/ui/residentview.js');
  const want = { id: 'amenity', type: 'gym', cells: 3 };
  setCategoryStandIn(true);
  assert.equal(traitText('want', want), 'A gym within 3 cells (any leisure amenity counts)');
  setCategoryStandIn(false);
  assert.equal(traitText('want', want).includes('counts'), false);
});

test('favourite: the named amenity itself adds its boost in the Arcology only, a stand-in does not', async () => {
  const { evaluateResidents, structureResults, FAVOURITE_SOURCE } = await import('../js/core/residents.js');
  const { computeEffects } = await import('../js/core/perkeffects.js');
  const { FAVOURITE_AMENITY_BOOST } = await import('../js/config.js');
  const { happyLines } = await import('../js/ui/happylines.js');
  const { happinessScore } = await import('../js/core/happyscore.js');
  const place = (id, family, x, y) => ({ id, family, fp: '1x1', h: 1, x, y, z: 0, rot: 0, seed: id, mask: 15, roof: false });
  const person = { id: 'a', needs: [], wants: [{ id: 'amenity', type: 'playground', cells: 1 }], hates: [], dream: null };
  const owner = { key: 'a', home: 1, rarity: 'common', perks: null, notice: false, wants: [] };
  const owned = (id) => (id === 50 ? { owned: true, rarity: 'rare', seed: id, fn: null } : { owned: false });
  const judge = (modules, arcology) => {
    const effects = computeEffects({ modules, residents: [owner], info: owned, arcology });
    return evaluateResidents(modules, structureResults(modules, 'favourite', {}, { decor: false }), [person], { a: 1 }, effects)[0];
  };
  const named = judge([place(1, 'housing', 0, 0), place(50, 'playground', 1, 0)], true);
  assert.equal(named.wants[0].met, true);
  assert.deepEqual(named.boosts.filter((boost) => boost.source === FAVOURITE_SOURCE), [{ source: FAVOURITE_SOURCE, value: FAVOURITE_AMENITY_BOOST }]);
  assert.equal(named.boost, FAVOURITE_AMENITY_BOOST);
  assert.ok(happyLines(happinessScore(named), 0).includes('Their favourite: +0.5'));
  const elsewhere = judge([place(1, 'housing', 0, 0), place(50, 'playground', 1, 0)], false);
  assert.equal(elsewhere.boosts.some((boost) => boost.source === FAVOURITE_SOURCE), false, 'not outside the Arcology');
  const standIn = { ...person, wants: [{ id: 'amenity', type: 'gym', cells: 1 }] };
  const effects = computeEffects({ modules: [place(1, 'housing', 0, 0), place(50, 'playground', 1, 0)], residents: [owner], info: owned, arcology: true });
  const modules = [place(1, 'housing', 0, 0), place(50, 'playground', 1, 0)];
  const stood = evaluateResidents(modules, structureResults(modules, 'favourite', {}, { decor: false }), [standIn], { a: 1 }, effects)[0];
  assert.equal(stood.wants[0].reason, 'category-near');
  assert.equal(stood.boosts.some((boost) => boost.source === FAVOURITE_SOURCE), false, 'a stand-in is not the favourite');
});

test('articles: filled-in lines pick a or an by the next word', async () => {
  const { withArticles } = await import('../js/ui/plural.js');
  const { traitText } = await import('../js/ui/residentview.js');
  assert.equal(withArticles('A arcade within 4 cells'), 'An arcade within 4 cells');
  assert.equal(withArticles('Wants a elder. An gym, an hour, a unit.'), 'Wants an elder. A gym, an hour, a unit.');
  assert.equal(withArticles('Plot A or B'), 'Plot A or B');
  assert.equal(traitText('want', { id: 'amenity', type: 'arcade', cells: 4 }), 'An arcade within 4 cells');
  assert.equal(traitText('hate', { id: 'amenity', type: 'gym', cells: 2 }), 'A gym within 2 cells');
});
