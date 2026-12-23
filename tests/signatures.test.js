import test from 'node:test';
import assert from 'node:assert/strict';
import { SIGNATURE_CHANCE, SIGNATURE_POOLS, MODULE_FUNCTIONS, PIECE_ID_BASE, LIGHT_RADIUS_CELLS } from '../js/config.js';
import { rollFunction, signaturePool, isSignature, functionValue, assignServices, serviceRange, serviceCapacity, signatureCapacity } from '../js/core/modfunctions.js';
import { normalizeVariant } from '../js/core/catalog.js';
import { computeEffects } from '../js/core/perkeffects.js';
import { attachFx, arcologyHeightShare } from '../js/core/fx.js';
import { rolesOf } from '../js/core/water.js';
import { powerRole } from '../js/core/power.js';
import { lightDemand, lightRadius, lightPlan, glareRadius } from '../js/core/lights.js';
import { variantMounts, SV_SOURCE, SV_WATER } from '../js/core/mounts.js';
import { ownedGroups } from '../js/core/arcology.js';
import { plotFacts } from '../js/core/breeding.js';
import { structureResults, evaluateResidents } from '../js/core/residents.js';

const IDS = Array.from({ length: 4000 }, (unused, index) => index + 1); // owned piece ids to roll
const TOLERANCE = 0.03; // share tolerance over 4000 rolls
let nextId = PIECE_ID_BASE; // fresh module ids per test piece
const at = (family, x, y, z = 0, extra = {}) => ({ ...normalizeVariant({ family, fp: '1x1', h: 1, seed: 3 }), id: nextId++, x, y, z, rot: 0, ...extra });
const home = (key, x, y, z = 0) => ({ key, home: null, at: at('housing', x, y, z) });
// Effects with owned pieces: fns maps module id to [fn, rarity]
function effectsOf(modules, fns, residents = []) {
  const info = (id) => (fns[id] ? { owned: true, rarity: fns[id][1], fn: fns[id][0], extra: [], mod: null, special: null } : { owned: false });
  return computeEffects({ modules, residents: residents.map((resident) => ({ key: resident.key, home: resident.at.id, rarity: 'common', perks: null, wants: [], hates: [] })), info, arcology: true });
}
const hatesOf = (effects, key) => (effects.residents[key] || { hates: [] }).hates.map((hate) => hate.perk);

test('signature roll: by rarity chance, only from its own pool, the same id always the same', () => {
  for (const rarity of ['common', 'rare', 'landmark']) {
    const share = IDS.filter((id) => rollFunction({ family: 'arcade', rarity, id }) === 'neon').length / IDS.length;
    assert.ok(Math.abs(share - SIGNATURE_CHANCE[rarity]) < TOLERANCE, `${rarity} ${share}`);
  }
  assert.ok(IDS.slice(0, 300).every((id) => rollFunction({ family: 'arcade', rarity: 'exotic', id }) === 'neon'), 'Exotic always');
  for (const id of IDS.slice(0, 200)) assert.equal(rollFunction({ family: 'generator', rarity: 'rare', id }), rollFunction({ family: 'generator', rarity: 'rare', id }));
  // A trait never lands on another family, and skipped ones never roll
  for (const [family, pool] of Object.entries(SIGNATURE_POOLS).filter(([family]) => signaturePool(family).length > 0)) {
    const rolled = new Set(IDS.slice(0, 400).map((id) => rollFunction({ family, rarity: 'exotic', id })));
    for (const fn of rolled) assert.ok(pool.includes(fn) && !MODULE_FUNCTIONS[fn].skip, `${family} ${fn}`);
  }
  assert.deepEqual(signaturePool('teahouse'), []);
  assert.deepEqual(signaturePool('turbine'), ['tallmast']);
  assert.ok(isSignature('readingroom') && isSignature('overflow') && !isSignature('community'));
});

test('signature values scale with rarity: x1, x1.5, x2, x3 rounded to their step', () => {
  assert.deepEqual(['common', 'rare', 'landmark', 'exotic'].map((rarity) => functionValue('rooftopcourt', 'capacity', rarity)), [1, 2, 2, 3]);
  assert.deepEqual(['common', 'rare', 'landmark', 'exotic'].map((rarity) => functionValue('greywater', 'spring', rarity)), [0.25, 0.5, 0.5, 0.75]);
  assert.deepEqual(['common', 'rare', 'landmark', 'exotic'].map((rarity) => functionValue('tracker', 'boost', rarity)), [0.25, 0.4, 0.5, 0.75]);
  assert.deepEqual(['common', 'rare', 'landmark', 'exotic'].map((rarity) => functionValue('overdrive', 'power', rarity)), [1, 1.5, 2, 3]);
  assert.equal(functionValue('hotspring', 'water', 'exotic'), 1, 'a drawback never scales');
  assert.equal(functionValue('readingroom', 'boost', 'exotic'), 0.2, 'Reading room keeps its M1 values');
});

test('Soup kitchen: +1 capacity per farm or planter within 3, up to its limit', () => {
  const canteen = at('canteen', 0, 0);
  const farms = [at('farm', 1, 0), at('planter', 0, 2), at('farm', 3, 0), at('planter', 0, 3), at('farm', 4, 0)];
  assert.equal(signatureCapacity(canteen, 'soupkitchen', 'common', [canteen, ...farms.slice(0, 2)]), 2);
  assert.equal(signatureCapacity(canteen, 'soupkitchen', 'common', [canteen, ...farms]), 3, 'four in reach, limit 3; the one at 4 cells does not count');
  assert.equal(signatureCapacity(canteen, 'soupkitchen', 'rare', [canteen, ...farms]), 4, 'Rare limit 5, four in reach');
});

test('Rooftop court, Shaded and Dispensary: placed capacity; Dispensaries never stack', () => {
  const gym = at('gym', 0, 0);
  assert.equal(signatureCapacity(gym, 'rooftopcourt', 'common', [gym]), 1);
  assert.equal(signatureCapacity(gym, 'rooftopcourt', 'common', [gym, at('housing', 0, 0, 1)]), 0, 'something built above');
  const playground = at('playground', 0, 0);
  assert.equal(signatureCapacity(playground, 'shaded', 'common', [playground, at('planter', 2, 0)]), 1);
  assert.equal(signatureCapacity(playground, 'shaded', 'common', [playground, at('planter', 3, 0)]), 0, 'planter 3 cells away');
  const clinic = at('clinic', 0, 0);
  const pharmacies = [{ instance: at('pharmacy', 2, 0), rarity: 'common', fn: 'dispensary' }, { instance: at('pharmacy', 0, 2), rarity: 'common', fn: 'dispensary' }];
  const amenities = [{ instance: clinic, rarity: 'common', fn: null }, ...pharmacies];
  assert.equal(signatureCapacity(clinic, null, 'common', amenities.map((item) => item.instance), amenities), 1, 'two Dispensaries give +1 once');
  assert.equal(signatureCapacity(pharmacies[0].instance, 'dispensary', 'common', amenities.map((item) => item.instance), [amenities[0], pharmacies[0]]), 0, 'not to itself');
  const far = [{ instance: clinic, rarity: 'common', fn: null }, { instance: at('pharmacy', 4, 0), rarity: 'common', fn: 'dispensary' }];
  assert.equal(signatureCapacity(clinic, null, 'common', far.map((item) => item.instance), far), 0, 'out of its 3 cells');
  const school = [{ instance: at('school', 1, 0), rarity: 'common', fn: null }, pharmacies[0]];
  assert.equal(signatureCapacity(school[0].instance, null, 'common', school.map((item) => item.instance), school), 0, 'Care amenities only');
});

test('Night clinic and Hot spring add capacity everywhere; Express adds range', () => {
  assert.equal(serviceCapacity({ rarity: 'common', fn: 'nightclinic' }), 3);
  assert.equal(serviceCapacity({ rarity: 'rare', fn: 'hotspring' }), 6, 'Rare 3, +3');
  assert.equal(serviceRange('services', null, 'express', 'common'), 5);
  assert.equal(serviceRange('services', 'wide', 'express', 'exotic'), 10);
  const courier = at('courier', 0, 0);
  const homes = [{ key: 'r1', at: at('housing', 5, 0) }];
  const served = assignServices({ amenities: [{ instance: courier, rarity: 'common', fn: 'express' }], homes, modules: [courier, homes[0].at], supplied: () => true });
  assert.deepEqual(served.amenities[courier.id].served, ['r1']);
  const plain = assignServices({ amenities: [{ instance: courier, rarity: 'common', fn: null }], homes, modules: [courier, homes[0].at], supplied: () => true });
  assert.deepEqual(plain.amenities[courier.id].served, []);
});

test('lit traits: Late night, Night clinic and Neon light their range; the noisy ones annoy residents within 1', () => {
  const stall = at('foodstall', 0, 0);
  const next = home('r1', 1, 0);
  const away = home('r2', 3, 0);
  const effects = effectsOf([stall, next.at, away.at], { [stall.id]: ['latenight', 'common'] }, [next, away]);
  assert.equal(effects.fx[stall.id].lamp, 2);
  assert.deepEqual(hatesOf(effects, 'r1'), ['latenight']);
  assert.deepEqual(hatesOf(effects, 'r2'), []);
  const arcade = at('arcade', 0, 0);
  assert.equal(effectsOf([arcade], { [arcade.id]: ['neon', 'rare'] }).fx[arcade.id].lamp, 5);
  const clinic = at('clinic', 0, 0);
  const quiet = effectsOf([clinic, next.at], { [clinic.id]: ['nightclinic', 'common'] }, [next]);
  assert.equal(quiet.fx[clinic.id].lamp, 2);
  assert.deepEqual(hatesOf(quiet, 'r1'), [], 'the clinic is quiet');
  const modules = attachFx([stall, next.at, away.at].map((item) => ({ ...item })), effects);
  const lights = lightPlan(modules, null);
  assert.ok(lights.sources.some((source) => source.module === stall.id && source.radius === 2 && source.lit));
});

test('After school, Gossip and Panorama reach the right residents', () => {
  const school = at('school', 0, 0);
  const near = home('r1', 2, 0);
  const staff = [home('s1', 0, 1), home('s2', 0, 2)];
  const effects = effectsOf([school, near.at, ...staff.map((item) => item.at)], { [school.id]: ['afterschool', 'common'] }, [near, ...staff]);
  assert.equal(effects.residents.r1.shared, 0.05);
  const barber = at('barber', 0, 0);
  assert.equal(effectsOf([barber, near.at], { [barber.id]: ['gossip', 'landmark'] }, [near]).residents.r1.boost, 0.2);
  const lookout = at('lookout', 0, 0);
  const four = home('r2', 4, 0);
  const five = home('r3', 5, 0);
  const view = effectsOf([lookout, four.at, five.at], { [lookout.id]: ['panorama', 'common'] }, [four, five]);
  assert.deepEqual(view.residents.r2.serves, ['lookout']);
  assert.deepEqual(view.residents.r3.serves, []);
});

test('Repair shop: touching pieces cost 1 less', () => {
  const shop = at('workshop', 0, 0);
  const touching = at('housing', 1, 0);
  const apart = at('housing', 3, 0);
  const effects = effectsOf([shop, touching, apart], { [shop.id]: ['repairshop', 'common'] });
  assert.equal(effects.bricks.cut[touching.id], 1);
  assert.equal(effects.bricks.cut[apart.id], undefined);
});

test('source traits: Greywater, Condenser and Overflow get a water source port and give their water', () => {
  const rows = [{ id: 1, family: 'laundromat', fp: '1x1', h: 1, seed: 11, rarity: 'common' }];
  const [group] = ownedGroups(rows);
  assert.equal(group.fn, 'greywater', "Ken's laundromat 1");
  assert.equal(group.variant.tr, 'greywater');
  assert.ok(group.variant.sv & SV_SOURCE);
  const outs = variantMounts(group.variant).filter((port) => port.type === 'water-out');
  assert.equal(outs.length, 1, 'one source port');
  const laundromat = { ...group.variant, id: PIECE_ID_BASE, x: 0, y: 0, z: 0, rot: 0 };
  const [withFx] = attachFx([{ ...laundromat }], effectsOf([laundromat], { [laundromat.id]: ['greywater', 'common'] }));
  const roles = rolesOf(withFx, null, { [laundromat.id]: 0.25 });
  assert.deepEqual(roles.filter((role) => role.kind === 'source').map((role) => role.supply), [0.25]);
  assert.ok(roles.some((role) => role.kind === 'consumer'), 'still needs its own water');
  // Overflow adds to a rain catcher's own supply
  const catcher = at('raincatcher', 0, 0);
  const plainRoles = rolesOf(attachFx([{ ...catcher }], effectsOf([catcher], { [catcher.id]: [null, 'rare'] }))[0], null);
  const overflow = rolesOf(attachFx([{ ...catcher }], effectsOf([catcher], { [catcher.id]: ['overflow', 'rare'] }))[0], null);
  assert.equal(overflow[0].supply - plainRoles[0].supply, 0.5);
  const condenser = at('plant', 0, 0, 0, { seed: 5 });
  const condensed = rolesOf(attachFx([{ ...condenser }], effectsOf([condenser], { [condenser.id]: ['condenser', 'common'] }))[0], null);
  assert.ok(condensed.some((role) => (role.kind === 'source' || role.kind === 'pump') && role.supply >= 0.25));
});

test('Self-cleaning: a water inlet and 0.25 water; 1.5 times the power only when washed by gravity water', () => {
  const rows = IDS.map((id) => ({ id, family: 'solar', fp: '1x1', h: 1, seed: 11, rarity: 'exotic' }));
  const id = IDS.find((value) => rollFunction({ family: 'solar', rarity: 'exotic', id: value }) === 'selfcleaning');
  const [group] = ownedGroups([rows[id - 1]]);
  assert.ok(group.variant.sv & SV_WATER, 'water inlet');
  const solar = at('solar', 0, 0, 2);
  const effects = effectsOf([solar], { [solar.id]: ['selfcleaning', 'common'] });
  assert.equal(effects.extra.water[solar.id], 0.25);
  const [dry] = attachFx([{ ...solar }], effects);
  const washed = { ...dry, fx: { ...dry.fx, washed: true } };
  const [plain] = attachFx([{ ...solar }], effectsOf([solar], {}));
  assert.equal(powerRole(dry).supply, powerRole(plain).supply, 'no water, no boost');
  assert.ok(powerRole(washed).supply > powerRole(plain).supply);
  assert.equal(powerRole(washed).supply, Math.round((powerRole(plain).supply * 1.5) / 0.25) * 0.25);
});

test('Tracker: +25% only with nothing within 1 cell above or beside; Tall mast counts a floor higher', () => {
  const solar = at('solar', 0, 0, 1);
  const below = at('housing', 0, 0, 0);
  assert.equal(effectsOf([solar, below], { [solar.id]: ['tracker', 'common'] }).fx[solar.id].boost, 0.25, 'the piece it stands on does not count');
  assert.equal((effectsOf([solar, below, at('housing', 1, 0, 1)], { [solar.id]: ['tracker', 'common'] }).fx[solar.id] || { boost: 0 }).boost, 0, 'beside');
  assert.equal((effectsOf([solar, below, at('housing', 2, 0, 1)], { [solar.id]: ['tracker', 'common'] }).fx[solar.id] || { boost: 0 }).boost, 0.25, '2 cells away');
  const turbine = at('turbine', 0, 0, 2, { h: 2 });
  const [raised] = attachFx([{ ...turbine }], effectsOf([turbine], { [turbine.id]: ['tallmast', 'common'] }));
  assert.equal(arcologyHeightShare(raised), arcologyHeightShare(turbine) + 0.1);
});

test('floodlights: Warm light never glares, Searchlight +2 light and +1 glare, Solar lamp needs no power and is lit', () => {
  const light = at('floodlight', 0, 0);
  const fxWith = (fn) => attachFx([{ ...light }], effectsOf([light], { [light.id]: [fn, 'common'] }))[0];
  const search = fxWith('searchlight');
  assert.equal(lightRadius(search), LIGHT_RADIUS_CELLS.floodlight + 2);
  assert.equal(glareRadius(search), LIGHT_RADIUS_CELLS.floodlight + 1);
  const lamp = fxWith('solarlamp');
  assert.equal(lightDemand(lamp), 0);
  assert.ok(lightPlan([lamp], null).sources.every((source) => source.lit), 'lit with no power');
  assert.ok(lightPlan([fxWith('warmlight')], { power: { consumers: { [light.id]: { demand: 0.25, received: 0.25 } } } }).sources.every((source) => source.glare === 0 && source.lit));
});

test('Booster, Long line and Splitter; Overdrive +1 power and homes within 2 hate it', () => {
  const pump = at('pumproom', 0, 0);
  const boosted = effectsOf([pump], { [pump.id]: ['booster', 'common'] });
  assert.equal(boosted.fx[pump.id].head, 1);
  assert.equal(boosted.extra.power[pump.id], 0.25);
  const relay = at('powerroom', 0, 0);
  assert.equal(effectsOf([relay], { [relay.id]: ['longline', 'rare'] }).fx[relay.id].budget, 3);
  assert.equal(effectsOf([relay], { [relay.id]: ['splitter', 'common'] }).fx[relay.id].lines, 1);
  const generator = at('generator', 0, 0);
  const near = home('r1', 2, 0);
  const far = home('r2', 3, 0);
  const over = effectsOf([generator, near.at, far.at], { [generator.id]: ['overdrive', 'common'] }, [near, far]);
  assert.equal(over.fx[generator.id].power, 1);
  assert.deepEqual(hatesOf(over, 'r1'), ['overdrive']);
  assert.deepEqual(hatesOf(over, 'r2'), []);
});

test('Quiet pump room is never noise; Clean burn generator is never industry, for residents and amenities', () => {
  const pump = at('pumproom', 0, 0);
  const house = at('housing', 1, 0);
  const resident = { id: 'r1', needs: [], wants: [{ id: 'calm', cells: 2 }], hates: [{ id: 'noise' }], dream: null };
  const judge = (modules, fns) => {
    const effects = effectsOf(modules, fns, [{ key: 'r1', at: house }]);
    const scored = attachFx(modules.map((item) => ({ ...item })), effects);
    return evaluateResidents(scored, structureResults(scored, 'sig'), [resident], { r1: house.id }, effects)[0];
  };
  assert.equal(judge([pump, house], {}).hates[0].triggered, true, 'a pump room is noisy');
  assert.equal(judge([pump, house], { [pump.id]: ['quietpump', 'common'] }).hates[0].triggered, false);
  const generator = at('generator', 2, 0);
  assert.equal(judge([generator, house], {}).wants[0].met, false, 'a generator is industry');
  assert.equal(judge([generator, house], { [generator.id]: ['cleanburn', 'common'] }).wants[0].met, true);
  const clinic = at('clinic', 0, 0);
  const amenity = [{ instance: clinic, rarity: 'common', fn: null, extra: ['quiet'] }];
  const loud = assignServices({ amenities: amenity, homes: [], modules: [clinic, generator], supplied: () => true });
  const clean = assignServices({ amenities: amenity, homes: [], modules: [clinic, generator], supplied: () => true, calm: new Set([generator.id]) });
  assert.equal(loud.amenities[clinic.id].reason, 'quiet');
  assert.equal(clean.amenities[clinic.id].reason, null);
});

test('Grow lights: plots within 2 count as open light', () => {
  const plot = { ...at('farm', 0, 0), pid: 1 };
  const roof = at('housing', 0, 0, 1);
  const shaded = plotFacts([plot, roof])[0].light;
  assert.notEqual(shaded, 'open');
  assert.equal(plotFacts([plot, roof, at('plant', 2, 0, 0, { tr: 'growlights' })])[0].light, 'open');
  assert.equal(plotFacts([plot, roof, at('plant', 3, 0, 0, { tr: 'growlights' })])[0].light, shaded, 'out of reach');
});

test('a signature trait stays on the variant through placement, outside the key', () => {
  const kept = normalizeVariant({ family: 'floodlight', fp: '1x1', h: 1, seed: 3, tr: 'warmlight' });
  assert.equal(kept.tr, 'warmlight');
  assert.equal(normalizeVariant({ family: 'floodlight', fp: '1x1', h: 1, seed: 3, tr: 'neon' }).tr, undefined, 'only its own pool');
});
