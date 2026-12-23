import test from 'node:test';
import assert from 'node:assert/strict';
import { MODULE_PLAIN_SHARE, MODULE_PREMIUM_BRICKS, SERVICE_CAPACITY, SERVICE_RANGE, SERVICE_FARM_BONUS, SERVICE_STAFF, PIECE_ID_BASE } from '../js/config.js';
import { rollModifier, rollExtraNeeds, serviceRange, serviceDemand, rollFunction, groupFunction, functionChoices, assignServices, serviceCapacity, workingReason, functionBricks } from '../js/core/modfunctions.js';
import { ownedGroups, basicById, planServiceRent, planProblems, planEffects, bricksBreakdown } from '../js/core/arcology.js';
import { normalizeVariant } from '../js/core/catalog.js';
import { computeEffects, mergeExtra } from '../js/core/perkeffects.js';
import { createBuild } from '../js/core/build.js';
import { instanceMounts } from '../js/core/mounts.js';
import { attachFx } from '../js/core/fx.js';
import { structureResults } from '../js/core/residents.js';
import { coreInstance, planEffects as effectsOfPlan } from '../js/core/arcology.js';

const IDS = Array.from({ length: 4000 }, (unused, index) => index + 1); // owned piece ids to roll
const TOLERANCE = 0.03; // share tolerance over 4000 rolls
const at = (id, family, x, y, z = 0, fp = '1x1', h = 1) => ({ ...normalizeVariant({ family, fp, h, seed: 3 }), id, x, y, z, rot: 0 });
const home = (key, id, x, y, z = 0) => ({ key, at: at(id, 'housing', x, y, z) });
const firstId = (family, rarity, fn) => IDS.find((id) => rollFunction({ family, rarity, id }) === fn);
// Run F4: an id whose rolled extra requirements all fall in a met list and that rolls no range modifier
const plainExtras = (family, rarity, met) => (id) => !rollModifier({ family, rarity, id }) && rollExtraNeeds({ family, rarity, id }).every((need) => met.includes(need));

test('roll: Commons without a signature trait are Plain about half the time, Rare and up never; the same id always rolls the same', () => {
  // Run M2: a signature roll comes first, so Plain is half of what is left
  const shared = IDS.filter((id) => rollFunction({ family: 'laundromat', rarity: 'common', id }) !== 'greywater');
  const plain = shared.filter((id) => rollFunction({ family: 'laundromat', rarity: 'common', id }) === null).length / shared.length;
  assert.ok(Math.abs(plain - MODULE_PLAIN_SHARE) < TOLERANCE, `plain share ${plain}`);
  for (const rarity of ['rare', 'landmark', 'exotic']) assert.ok(IDS.slice(0, 500).every((id) => rollFunction({ family: 'canteen', rarity, id }) !== null), rarity);
  for (const id of IDS.slice(0, 200)) assert.equal(rollFunction({ family: 'fins', rarity: 'common', id }), rollFunction({ family: 'fins', rarity: 'common', id }));
  // Utilities roll only their signature pool (Run M2), homes nothing; families only get their own functions
  assert.ok(['warmlight', 'searchlight', 'solarlamp'].includes(rollFunction({ family: 'floodlight', rarity: 'exotic', id: 7 })));
  assert.ok(IDS.slice(0, 500).every((id) => [null, 'warmlight', 'searchlight', 'solarlamp'].includes(rollFunction({ family: 'floodlight', rarity: 'common', id }))));
  assert.equal(rollFunction({ family: 'housing', rarity: 'rare', id: 7 }), null);
  assert.ok(functionChoices('library').includes('readingroom') && !functionChoices('laundromat').includes('readingroom'));
  assert.ok(functionChoices('canteen').includes('nightmarket') && !functionChoices('clinic').includes('nightmarket'));
  // A group rolls by its oldest copy; a special keeps its special
  const group = { plain: { family: 'canteen' }, rarity: 'rare', ids: [40, 12, 33], special: null };
  assert.equal(groupFunction(group), rollFunction({ family: 'canteen', rarity: 'rare', id: 12 }));
  assert.equal(groupFunction({ ...group, special: 'highlift' }), null);
});

test('costs: Free is 0 Bricks, Bargain half and Premium a few more, through the effects at filing', () => {
  assert.equal(functionBricks('community', 6), 0);
  assert.equal(functionBricks('flagship', 6), 6 + MODULE_PREMIUM_BRICKS);
  assert.equal(functionBricks('service', 6), 6);
  assert.equal(functionBricks('bargain', 3), 1);
  assert.equal(functionBricks('bargain', 1), 0);
  for (const [fn, expected] of [['community', 0], ['flagship', null], ['service', null], ['bargain', null]]) {
    const id = firstId('clinic', 'rare', fn);
    const groups = ownedGroups([{ id, family: 'clinic', fp: '1x1', seed: 5, rarity: 'rare' }]);
    const plan = { pieces: [{ key: groups[0].key, cell: [0, 0, 0], rot: 0 }], residents: {} };
    const bricks = bricksBreakdown(plan.pieces, groups, planEffects(plan, groups, {}));
    assert.equal(bricks.used, expected ?? functionBricks(fn, groups[0].bricks), fn);
  }
});

test('services: capacity by rarity and cells, one amenity per category per resident, oldest first, nearest first', () => {
  assert.equal(serviceCapacity({ rarity: 'rare', cells: 4 }), SERVICE_CAPACITY.rare + 3, 'a Rare 2x2 canteen holds 3 + 3');
  assert.equal(serviceCapacity({ rarity: 'common', cells: 1, fn: 'community' }), SERVICE_CAPACITY.common - 1);
  assert.equal(serviceCapacity({ rarity: 'common', cells: 1, fn: 'flagship' }), SERVICE_CAPACITY.common + 3);
  assert.equal(serviceCapacity({ rarity: 'common', category: 'food', farmNear: true }), SERVICE_CAPACITY.common + SERVICE_FARM_BONUS);
  const homes = [home('a', 1, 1, 0), home('b', 2, 2, 0), home('c', 3, 3, 0)];
  const older = at(10, 'canteen', 0, 0);
  const newer = at(11, 'canteen', 3, 1);
  const clinic = at(12, 'clinic', 0, -1);
  const modules = [older, newer, clinic, ...homes.map((item) => item.at)];
  const out = assignServices({ amenities: [{ instance: older, rarity: 'common' }, { instance: newer, rarity: 'common' }, { instance: clinic, rarity: 'common' }], homes, modules, supplied: () => true });
  assert.deepEqual(out.amenities[10].served, ['a', 'b'], 'the older canteen takes the nearest two');
  assert.deepEqual(out.amenities[11].served, ['c'], 'the newer one only picks up who is left');
  assert.equal(out.amenities[12].served.length, 2, 'a different category serves the same people');
  assert.equal(out.rent, 5);
  assert.deepEqual(out.residents.a, { food: 10, care: 12 });
  // The older one stops working: its residents move to the next
  const off = assignServices({ amenities: [{ instance: older, rarity: 'common' }, { instance: newer, rarity: 'common' }], homes, modules, supplied: (id) => id !== 10 });
  assert.equal(off.amenities[10].reason, 'water');
  assert.deepEqual(off.amenities[11].served, ['c', 'b'], 'nearest first, up to its capacity');
});

// Restated in Run F4: Ken moved range from rarity to category
test('services: range is set by category, Spirit 2 up to Leisure 5, the same at every rarity', () => {
  assert.deepEqual(SERVICE_RANGE, { spirit: 2, care: 3, services: 3, food: 4, learning: 4, leisure: 5 });
  const far = [home('near', 1, SERVICE_RANGE.spirit, 0), home('mid', 2, SERVICE_RANGE.spirit + 1, 0)];
  const shrine = at(10, 'shrine', 0, 0);
  const modules = [shrine, ...far.map((item) => item.at)];
  const run = (rarity) => assignServices({ amenities: [{ instance: shrine, rarity }], homes: far, modules }).amenities[10].served;
  assert.deepEqual(run('common'), ['near']);
  assert.deepEqual(run('rare'), ['near'], 'rarity no longer adds range');
  const arcade = at(10, 'arcade', 0, 0);
  const homes = [home('edge', 1, SERVICE_RANGE.leisure, 0), home('out', 2, SERVICE_RANGE.leisure + 1, 0)];
  const served = assignServices({ amenities: [{ instance: arcade, rarity: 'common' }], homes, modules: [arcade, ...homes.map((item) => item.at)], supplied: () => true }).amenities[10].served;
  assert.deepEqual(served, ['edge']);
  assert.equal(serviceRange('food'), 4);
  assert.equal(serviceRange('learning'), 4);
  assert.equal(serviceRange('care'), 3);
});

test('services: each family checks its own requirement', () => {
  const homes = [home('a', 1, 1, 0)];
  const ctx = (modules, supplied = () => false, list = homes) => ({ modules, homes: list, supplied });
  assert.equal(workingReason(at(10, 'clinic', 0, 0), 'common', ctx([])), 'water');
  assert.equal(workingReason(at(10, 'clinic', 0, 0), 'common', ctx([], (id, need) => need === 'water')), 'power');
  assert.equal(workingReason(at(10, 'arcade', 0, 0), 'common', ctx([], (id, need) => need === 'power')), null);
  assert.equal(workingReason(at(10, 'library', 0, 0, 0, '1x2'), 'common', ctx([], () => true)), 'staff', `fewer than ${SERVICE_STAFF} housed nearby`);
  const staff = [home('a', 1, 1, 0), home('b', 2, 2, 0), home('c', 3, 1, 1)];
  assert.equal(workingReason(at(10, 'library', 0, 0, 0, '1x2'), 'common', ctx([], () => true, staff)), null);
  const raised = at(10, 'playground', 0, 0, 2);
  assert.equal(workingReason(raised, 'common', ctx([raised])), 'ground');
  assert.equal(workingReason(raised, 'common', ctx([raised, at(11, 'terrace', 1, 0, 2)])), null, 'a touching terrace');
  const lookout = at(10, 'lookout', 0, 0);
  assert.equal(workingReason(lookout, 'common', ctx([lookout, at(11, 'deck', 0, 0, 3)])), 'open');
  assert.equal(workingReason(at(10, 'shrine', 0, 0), 'common', ctx([])), null);
});

test('services: the Worker filing check and the browser count the same service rent', () => {
  // Run F4: the canteen's id now also rolls one extra requirement; pick one this layout meets
  const canteenId = IDS.find((id) => rollFunction({ family: 'canteen', rarity: 'rare', id }) === 'service' && plainExtras('canteen', 'rare', ['quiet', 'open', 'water', 'power'])(id));
  const pieces = [{ id: canteenId, family: 'canteen', fp: '1x2', seed: 7, rarity: 'rare' }, { id: firstId('clinic', 'common', null), family: 'clinic', fp: '1x1', seed: 8, rarity: 'common' }];
  const groups = ownedGroups(pieces);
  const houses = basicById('home');
  const plan = { pieces: [{ key: groups[0].key, cell: [0, 0, 0], rot: 0 }, { key: groups[1].key, cell: [0, -1, 0], rot: 0 }, { key: houses.key, cell: [2, 0, 0], rot: 0 }, { key: houses.key, cell: [2, 1, 0], rot: 0 }], residents: { o1: PIECE_ID_BASE + 2, o2: PIECE_ID_BASE + 2, o3: PIECE_ID_BASE + 3 }, wires: { connections: [], cuts: [] }, skins: {} };
  const residents = { o1: { rarity: 'common', status: 'collection' }, o2: { rarity: 'common', status: 'collection' }, o3: { rarity: 'common', status: 'collection' } };
  const working = new Set([PIECE_ID_BASE]);
  const browser = planServiceRent(plan, groups, Object.keys(plan.residents), (id) => working.has(id)).rent;
  const server = planProblems(plan, { groups, residents, working });
  assert.equal(browser, 3, 'the canteen serves all three, the clinic has no water or power');
  assert.equal(server.capacity.services, browser);
  assert.equal(planProblems(plan, { groups, residents }).capacity.services, undefined, 'no supplied amenities, no service rent');
});

test('functions: Kitchen garden, Shrine of calm, Landmark view, Prefab and Billboard act on what is near', () => {
  const people = [{ key: 'a', home: 1, rarity: 'common', wants: [{ id: 'outward' }], hates: [] }, { key: 'b', home: 2, rarity: 'common', wants: [], hates: [] }];
  const homes = [at(1, 'housing', 1, 0), at(2, 'housing', 6, 0)];
  const run = (family, fn, extra = []) => computeEffects({ modules: [at(50, family, 0, 0), ...homes, ...extra], residents: people, info: (id) => (id === 50 ? { owned: true, rarity: 'rare', fn } : { owned: false }), arcology: true });
  assert.deepEqual(run('canteen', 'kitchengarden').residents.a.serves, ['food']);
  assert.deepEqual(run('canteen', 'kitchengarden').residents.b.serves, [], 'too far');
  assert.equal(run('shrine', 'shrineofcalm').residents.a.ignore, 1);
  assert.deepEqual(run('fins', 'landmarkview').residents.a.serves, ['lookout']);
  assert.equal(run('pilotis', 'prefab', [at(3, 'deck', 0, 1)]).bricks.cut[3], 1);
  const board = run('fins', 'billboard');
  assert.ok(board.moduleRent > 0);
  assert.ok(board.residents.a.hates.some((hate) => hate.perk === 'billboard' && hate.triggered), 'wants an outward wall');
  assert.equal(board.residents.b.hates.length, 0);
  assert.ok(run('foodstall', 'nightmarket').residents.a.hates.some((hate) => hate.perk === 'nightmarket'), 'right next door');
  assert.ok(run('pilotis', 'lamp').fx[50].lamp > 0);
  assert.ok(run('canteen', 'community').bricks.set[50] === 0);
});

test('ports: an owned amenity placed in the Arcology keeps its service ports, and a pipe from the Core makes it work (Run M1b)', () => {
  const groups = ownedGroups([{ id: 5, family: 'canteen', fp: '2x2', seed: 1624558882, rarity: 'rare' }]);
  const core = coreInstance();
  const build = createBuild([core]);
  assert.ok(build.place({ ...groups[0].variant, x: 2, y: -1, z: 0, rot: 2 }).ok);
  const canteen = build.modules.find((instance) => instance.family === 'canteen');
  const inlet = instanceMounts(canteen).find((port) => port.type === 'water-in');
  assert.ok(inlet, 'the placed copy has its water inlet');
  const plan = { pieces: [{ key: groups[0].key, cell: [2, -1, 0], rot: 2 }], residents: {}, core: [core.x, core.y] };
  const effects = effectsOfPlan(plan, groups, {});
  const modules = attachFx(build.modules.map((instance) => ({ ...instance, id: instance.hub ? instance.id : PIECE_ID_BASE })), effects);
  const out = instanceMounts(core).find((port) => port.type === 'water-out');
  const wires = { connections: [{ a: { module: core.id, index: out.index }, b: { module: PIECE_ID_BASE, index: inlet.index }, type: 'water', pivots: [] }], cuts: [] };
  const services = structureResults(modules, 'arcology:7', mergeExtra({ water: {}, power: {} }, effects), { wiring: wires, auto: false, decor: false }).services;
  assert.equal(services.water.consumers[PIECE_ID_BASE].status, 'full');
  const supplied = (id, need) => services[need].consumers[id] && services[need].consumers[id].status === 'full';
  // Run F4: Ken's canteen 5 also rolled an extra requirement; the pipe meets water, only the extra is left
  const entry = planServiceRent(plan, groups, [], supplied).amenities[PIECE_ID_BASE];
  assert.equal(entry.missing.includes('water'), false, 'water arrives');
  assert.deepEqual(entry.missing, groups[0].extra.filter((need) => need !== 'quiet' && need !== 'open'), 'working but for its rolled extra');
});

test('supply cost: 0.25 per footprint cell for each utility an amenity needs, a function may set its own (Run M1b)', () => {
  assert.equal(serviceDemand('laundromat', null, 'water', 1), 0.25);
  assert.equal(serviceDemand('laundromat', null, 'power', 1), 0, 'a laundromat needs no power');
  assert.equal(serviceDemand('canteen', 'service', 'water', 4), 1, 'a 2x2 canteen');
  assert.equal(serviceDemand('clinic', null, 'power', 2), 0.5);
  const effects = computeEffects({ modules: [at(50, 'canteen', 0, 0, 0, '2x2')], info: () => ({ owned: true, rarity: 'rare', fn: null }), arcology: true });
  assert.equal(effects.extra.water[50], 1);
  assert.equal(effects.extra.power[50], undefined);
});

test('amenity price: half its full-capacity rent, rounded down, at least 1; Flagship +2, Bargain half (Ken, Run F3)', async () => {
  const { amenityPrice, ownedBrickCost } = await import('../js/core/arcology.js');
  assert.equal(amenityPrice({ family: 'laundromat', fp: '1x1', h: 1 }, 'common'), 1, 'a Common laundromat serving 2 costs 1');
  assert.equal(amenityPrice({ family: 'canteen', fp: '2x2', h: 1 }, 'rare'), 3, 'a Rare 2x2 canteen serving 6 costs 3');
  assert.equal(ownedBrickCost({ family: 'canteen', fp: '2x2', h: 1 }, 'rare'), 3, 'owned amenities use it');
  assert.equal(MODULE_PREMIUM_BRICKS, 2);
  assert.equal(functionBricks('flagship', 3), 5);
  assert.equal(functionBricks('bargain', 3), 1);
});

test('Bargain rolls only on pieces from its first id, so older pieces keep their function (Ken\'s ids pinned)', () => {
  assert.ok(!functionChoices('canteen', 13).includes('bargain'));
  assert.ok(functionChoices('canteen', 14).includes('bargain'));
  // Run M2: Ken's laundromat 1 and clinic 12 now roll their signature trait; the rest keep their M1 roll
  assert.equal(rollFunction({ family: 'laundromat', rarity: 'common', id: 1 }), 'greywater');
  assert.equal(rollFunction({ family: 'canteen', rarity: 'rare', id: 5 }), 'community');
  assert.equal(rollFunction({ family: 'laundromat', rarity: 'common', id: 10 }), null);
  assert.equal(rollFunction({ family: 'clinic', rarity: 'common', id: 12 }), 'nightclinic');
  assert.ok(IDS.slice(13).some((id) => rollFunction({ family: 'canteen', rarity: 'rare', id }) === 'bargain'), 'new pieces can roll it');
});

test('requirements follow the categories, and an amenity names every need it misses (Ken\'s clinic, Run F3)', async () => {
  const { missingNeeds, supplyNeeds } = await import('../js/core/modfunctions.js');
  const { SERVICE_NEEDS } = await import('../js/config.js');
  const want = { clinic: ['water', 'power'], pharmacy: ['water', 'power'], bathhouse: ['water', 'power'], foodstall: ['water'], canteen: ['water'], teahouse: ['water'], school: ['power', 'staff'], library: ['power', 'staff'], arcade: ['power'], gym: ['power'], playground: ['ground'], lookout: ['open'], laundromat: ['water'], courier: ['power'], workshop: ['power'], barber: ['power'], shrine: [] };
  assert.deepEqual(SERVICE_NEEDS, want);
  const clinic = at(5, 'clinic', 0, 0);
  const ctx = { supplied: () => false, homes: [], modules: [clinic] };
  assert.deepEqual(missingNeeds(clinic, 'common', ctx), ['water', 'power']);
  assert.equal(workingReason(clinic, 'common', ctx), 'water');
  assert.deepEqual(missingNeeds(clinic, 'common', { ...ctx, supplied: (id, need) => need === 'water' }), ['power']);
  assert.deepEqual(supplyNeeds('clinic'), ['water', 'power']);
});
