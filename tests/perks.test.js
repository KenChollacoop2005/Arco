import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ARCOLOGY_SOURCE_LINES,
  PERKS, PERK_DRAW, PERK_SCALE, PERK_LUCK_REPEAT, MENTOR_LIMIT, ARCOLOGY_WIRE_BUDGET, ARCOLOGY_PUMP_HEAD, WIRE_BUDGET_CELLS, WIRE_BENDS, PIPE_BENDS,
  ARCOLOGY_RENT, AMENITY_FUNCTIONS, AMENITY_STRENGTH, AMENITY_FUNCTION_CHANCE, SPECIAL_MODULES, SPECIAL_CHANCE, PREFERENCE_HAPPY,
  PREFERENCE_BOOST, HOME_DEMAND_FLOOR, WATER_SOURCES, GRAVITY_HEAD, PIECE_ID_BASE, OFFER_BASE, DELIVERY_CHANCE, DELIVERY_RARITY_ODDS,
} from '../js/config.js';
import { rollPerks, cleanPerks, perkRange, perkPosition, boostedValues, luckTotal, UNIQUE_PERKS, PERK_IDS, perksOfRow, stepValues, rollValue } from '../js/core/perks.js';
import { makeRng, mixSeed, freshRng } from '../js/core/rng.js';
import { rerollRows, rerollSql } from '../tools/reroll-perks.js';
import { computeEffects, homeFits, mergeExtra } from '../js/core/perkeffects.js';
import { specialOf, specialValue, amenityFunction } from '../js/core/specials.js';
import { pumpHead, wireBudget, demandWith, attachFx } from '../js/core/fx.js';
import { lineTotals, headAt } from '../js/core/drawn.js';
import { rentOf, bricksBreakdown, filingOutcome, staysOn, cleanFacts, basicById, planProblems, ownedGroups, residentKey, planEffects, planModules } from '../js/core/arcology.js';
import { offerChance, rollRewards, luckShares, betterOdds, deliveryChance } from '../js/core/rewards.js';
import { happiness } from '../js/core/roster.js';
import { evaluateResidents, structureResults } from '../js/core/residents.js';
import { scorePuzzleLayout } from '../js/core/puzzle.js';
import { parsePuzzle } from '../js/core/daily.js';
import { powerRole } from '../js/core/power.js';
import { perkRows, fillSql } from '../tools/roll-perks.js';

const SEEDS = Array.from({ length: 600 }, (unused, index) => (index * 2654435761) >>> 0); // spread seeds for draw shares
const TOLERANCE = 0.08; // share of draws allowed off the configured odds

// A module at a cell, one story, no turn
const at = (id, family, x, y, z = 0, extra = {}) => ({ id, family, fp: '1x1', h: 1, x, y, z, rot: 0, seed: id, mask: 15, roof: false, ...extra });
// One resident with a single perk at given values
const resident = (key, home, id = null, values = null, extra = {}) => ({ key, home, rarity: 'common', perks: id ? { v: 1, perks: [{ id, values: values || baseValues(id) }], prefers: null } : null, notice: false, wants: [], ...extra });
const baseValues = (id) => Object.fromEntries(Object.entries(PERKS[id].up).map(([stat, [low]]) => [stat, low]));
const tierOf = (id) => PERKS[id].tier;

// Homes A (with the perk), B next door, C far; a pump, relay and tank touching A; a farm and a basic block near
const HOME_A = at(1, 'housing', 0, 0);
const HOME_B = at(2, 'housing', 1, 0);
const HOME_C = at(3, 'housing', 8, 0);
const PUMP = at(4, 'smallpump', 0, 1);
const RELAY = at(5, 'powerroom', -1, 0);
const TANK = at(6, 'tank', 0, -1, 0, { seed: 4110 }); // the Arcology's basic tank, a paid water source
const FARM = at(7, 'farm', 2, 1);
const BLOCK = at(8, 'core', 1, 1);
const FAR_PUMP = at(9, 'smallpump', 8, 5);
const LAYOUT = [HOME_A, HOME_B, HOME_C, PUMP, RELAY, TANK, FARM, BLOCK, FAR_PUMP];
const effectsOf = (id, values = null, others = [], options = {}) => computeEffects({ modules: options.modules || LAYOUT, residents: [resident('a', 1, id, values), ...others], info: options.info || (() => ({ owned: false })), previous: options.previous || {}, arcology: true });
const perkOf = (effects, key, id) => effects.perks.find((entry) => entry.key === key && entry.id === id);

test('rolling: the same seed rolls the same perks; values sit in their range, general perks scale by rarity', () => {
  for (const rarity of ['common', 'rare', 'landmark', 'exotic']) {
    for (const seed of SEEDS.slice(0, 60)) {
      const rolled = rollPerks(seed, rarity);
      assert.deepEqual(rollPerks(seed, rarity), rolled);
      assert.deepEqual(cleanPerks(JSON.parse(JSON.stringify(rolled))), rolled, 'stored perks read back the same');
      for (const perk of rolled.perks) {
        for (const [stat, value] of Object.entries(perk.values)) {
          const [low, high, step] = perkRange(perk.id, stat, rarity);
          assert.ok(value >= Math.round(low / step) * step - 1e-9 && value <= Math.round(high / step) * step + 1e-9, `${perk.id} ${stat} ${value} in ${low} to ${high}`);
          const position = perkPosition(perk.id, stat, rarity, value);
          assert.ok(position >= 0 && position <= 1);
        }
      }
    }
  }
  const [low, high] = PERKS.steady.up.rent;
  for (const rarity of ['common', 'rare', 'landmark', 'exotic']) assert.deepEqual(perkRange('steady', 'rent', rarity).slice(0, 2), [low * PERK_SCALE[rarity], high * PERK_SCALE[rarity]]);
  assert.deepEqual(perkRange('engineer', 'head', 'exotic'), PERKS.engineer.up.head, 'rare tier perks keep their own range');
  assert.equal(cleanPerks({ perks: [{ id: 'nope', values: {} }] }), null);
  assert.equal(perksOfRow({ perks: null, seed: 1, rarity: 'common' }), null, 'unrolled rows wait for the roll tool');
});

test('rarity draw (every resident drawing, as before the perk chance): Commons general only; Rare, Landmark and Exotic by their odds; an Exotic always has one unique perk', () => {
  for (const rarity of ['common', 'rare', 'landmark', 'exotic']) {
    const counts = {};
    for (const seed of SEEDS) {
      const { perks } = rollPerks(seed, rarity, null, { chance: false });
      const drawn = rarity === 'exotic' ? perks.slice(1) : perks;
      if (rarity === 'exotic') {
        assert.equal(perks.length, 2);
        assert.ok(UNIQUE_PERKS.includes(perks[0].id));
        assert.ok(!UNIQUE_PERKS.includes(perks[1].id), 'the second comes from the tiers below');
      } else assert.equal(perks.length, 1);
      for (const perk of drawn) counts[tierOf(perk.id)] = (counts[tierOf(perk.id)] || 0) + 1;
    }
    for (const [tier, odds] of PERK_DRAW[rarity]) assert.ok(Math.abs((counts[tier] || 0) / SEEDS.length - odds) < TOLERANCE, `${rarity} ${tier}: ${(counts[tier] || 0) / SEEDS.length} vs ${odds}`);
    if (rarity === 'common') assert.deepEqual(Object.keys(counts), ['general']);
  }
});

test('stacking: no caps, but repeat luck perks count half each; Mentor and Library boost upsides within their limit', () => {
  assert.equal(luckTotal([{ id: 'lucky', value: 1 }, { id: 'lucky', value: 1 }, { id: 'lucky', value: 1 }]), 1 + 2 * PERK_LUCK_REPEAT);
  assert.equal(luckTotal([{ id: 'lucky', value: 1 }, { id: 'celebrity', value: 3 }]), 4, 'different luck perks count in full');
  const twoLucky = computeEffects({ modules: LAYOUT, residents: [resident('a', 1, 'lucky'), resident('b', 2, 'lucky')], arcology: true });
  assert.equal(twoLucky.luck.offer, baseValues('lucky').offer * (1 + PERK_LUCK_REPEAT));
  const twoSteady = computeEffects({ modules: LAYOUT, residents: [resident('a', 1, 'benefactor'), resident('b', 2, 'benefactor')], arcology: true });
  assert.equal(twoSteady.residents.a.rent.flat, 2, 'non-luck perks stack in full (Benefactor gives Bricks since Run M5)');
  assert.deepEqual(boostedValues({ id: 'steady', values: { rent: 4 } }, { shared: 0.25 }), { rent: 5 });
  assert.deepEqual(boostedValues({ id: 'steady', values: { rent: 4 } }, { shared: 0.6 }), { rent: Math.round(4 * (1 + MENTOR_LIMIT) * 10) / 10 }, 'held within the limit');
  assert.deepEqual(boostedValues({ id: 'lucky', values: { offer: 1 } }, { shared: 0.25 }), { offer: 1 }, 'luck is never boosted');
  assert.deepEqual(boostedValues({ id: 'mentor', values: { boost: 25 } }, { shared: 0.25 }), { boost: 25 }, 'the Mentor is never boosted');
  assert.deepEqual(boostedValues({ id: 'plumber', values: { head: 0.5 } }, { shared: 0.25 }), { head: 0.6 }, 'rounded to one decimal');
});

test('utility perks: head, wire reach, bends, demand and relay lines on the right modules', () => {
  const head = baseValues('plumber').head;
  let fx = effectsOf('plumber').fx;
  assert.equal(fx[PUMP.id].head, head);
  assert.equal(fx[FAR_PUMP.id], undefined, 'a pump past 3 cells is untouched');
  assert.equal(effectsOf('electrician').fx[RELAY.id].budget, 1);
  assert.equal(effectsOf('pipefitter').fx[HOME_A.id].bends.water, 1);
  assert.equal(effectsOf('lineworker').fx[HOME_A.id].bends.power, 1);
  assert.equal(effectsOf('frugal').extra.power[HOME_A.id], -baseValues('frugal').power);
  assert.equal(effectsOf('watersaver').extra.water[HOME_A.id], -baseValues('watersaver').water);
  assert.equal(effectsOf('tinkerer').fx[RELAY.id].lines, 1);
  fx = effectsOf('engineer').fx;
  assert.equal(fx[PUMP.id].head, baseValues('engineer').head);
  assert.equal(fx[FAR_PUMP.id].head, baseValues('engineer').head, 'every pump');
  const over = effectsOf('overclocker');
  assert.equal(over.fx[PUMP.id].head, baseValues('overclocker').head);
  assert.equal(over.extra.power[PUMP.id], PERKS.overclocker.down.power);
  assert.equal(over.fx[FAR_PUMP.id], undefined);
  assert.equal(effectsOf('hydrologist').fx[TANK.id].lift, true);
  assert.equal(effectsOf('retired').fx[HOME_A.id].nolimit, true);
  assert.equal(effectsOf('chiefengineer').fx[RELAY.id].budget, baseValues('chiefengineer').reach);
  const guard = effectsOf('guardian');
  assert.equal(guard.homes[HOME_A.id].wards, 1);
  assert.equal(guard.extra.power[HOME_A.id], 1);
  assert.equal(guard.extra.water[HOME_A.id], 1);
  assert.equal(effectsOf('elder').homes[HOME_A.id].wards, 2);
  // Wards are Commons only
  assert.equal(homeFits(HOME_A, ['common', 'common', 'common'], guard.homes), true);
  assert.equal(homeFits(HOME_A, ['common', 'common', 'rare'], guard.homes), true, 'a Common may be the ward');
  assert.equal(homeFits(HOME_A, ['rare', 'rare', 'common'], guard.homes), true);
  assert.equal(homeFits(HOME_A, ['rare', 'rare', 'rare'], guard.homes), false, 'never a third Rare');
  assert.equal(homeFits(HOME_A, ['common', 'common', 'common'], {}), false, 'no ward without the perk');
});

test('economy perks: rent shares, flat rent, Brick discounts and the Foreman', () => {
  for (const id of ['steady', 'nightshift', 'recluse', 'earlyriser', 'hermit']) assert.equal(effectsOf(id).residents.a.rent.pct, baseValues(id).rent, id);
  // Steady adds at least 1 Brick at Common strength (Ken, Run M5)
  const mods = effectsOf('steady').residents.a.rent;
  const steadyRent = Math.max(Math.round(ARCOLOGY_RENT.common * (1 + baseValues('steady').rent / 100)), ARCOLOGY_RENT.common + 1);
  assert.equal(rentOf('common', { mods }), steadyRent);
  // At score 4 the base pays 85% and Steady's least Brick comes on top, rounded once (Ken, Run M6)
  assert.equal(rentOf('common', { mods, score: 4 }), Math.round(ARCOLOGY_RENT.common * 0.85 + Math.max(ARCOLOGY_RENT.common * baseValues('steady').rent / 100, 1)));
  // Benefactor: at least 1 Brick per tenant, at most 2 in all at Common strength (Ken, Run M5)
  const benefactor = effectsOf('benefactor', null, [resident('b', 2), resident('c', 3)]);
  assert.deepEqual(['a', 'b', 'c'].map((key) => benefactor.residents[key].rent.flat), [1, 1, 0]);
  // Landlord needs every want met at the last filing
  assert.equal(perkOf(effectsOf('landlord', null, [resident('b', 2)]), 'a', 'landlord').reason, 'wants-unmet');
  const landlord = effectsOf('landlord', null, [resident('b', 2), resident('c', 3)], { previous: { a: { wants: true } } });
  assert.equal(landlord.residents.a.rent.flat, baseValues('landlord').perResident, 'one resident within 2 cells');
  assert.equal(rentOf('common', { mods: landlord.residents.a.rent }), ARCOLOGY_RENT.common + baseValues('landlord').perResident);
  const collector = effectsOf('collector');
  assert.equal(rentOf('exotic', { mods: collector.residents.a.rent }), Math.floor(ARCOLOGY_RENT.exotic * PERKS.collector.down.rentShare));
  const rat = effectsOf('ratking', null, [resident('b', 2)]);
  assert.equal(rentOf('exotic', { mods: rat.residents.a.rent }), 0, 'the Rat King pays no rent');
  assert.equal(rat.residents.b.boost, PERKS.ratking.down.happy);
  assert.equal(rat.bricks.cut[BLOCK.id], 1, 'every basic piece');
  // Gardener: farms within 3; Scavenger: owned Commons
  const owned = (id) => (id === BLOCK.id ? { owned: true, rarity: 'common', seed: 1 } : { owned: false });
  // Mason gives capacity, no cut (Ken, Run M5); one structural piece near is under a step
  assert.equal(effectsOf('mason').bricks.cut[BLOCK.id], undefined);
  assert.equal(effectsOf('mason').capacity, 0);
  assert.equal(effectsOf('gardener').bricks.cut[FARM.id], 1);
  assert.equal(effectsOf('scavenger', null, [], { info: owned }).bricks.cut[BLOCK.id], 1);
  assert.equal(effectsOf('scavenger', null, [], { info: (id) => (id === BLOCK.id ? { owned: true, rarity: 'rare', seed: 1 } : { owned: false }) }).bricks.cut[BLOCK.id], undefined, 'Commons only');
  assert.equal(effectsOf('foreman').bricks.share, baseValues('foreman').share);
  const siphon = effectsOf('siphon', null, [], { modules: [...LAYOUT, at(20, 'smokestack', 2, 0)] });
  assert.equal(siphon.bricks.add[20], PERKS.siphon.down.bricks);
});

test('Brick discounts: per piece at least 1, then the Foreman takes his share off the basic total, rounded down', () => {
  const block = basicById('block');
  const pieces = Array.from({ length: 7 }, (unused, index) => ({ key: block.key, cell: [index, 0, 0], rot: 0 }));
  const none = bricksBreakdown(pieces, []);
  assert.equal(none.used, 7 * block.bricks);
  const cut = { bricks: { cut: { [PIECE_ID_BASE]: 5 }, add: { [PIECE_ID_BASE + 1]: 1 }, share: 0 } };
  const cheaper = bricksBreakdown(pieces, [], cut);
  assert.equal(cheaper.used, 7 * block.bricks - (block.bricks - 1) + 1, 'a cut never takes a piece below 1');
  const foreman = bricksBreakdown(pieces, [], { bricks: { cut: {}, add: {}, share: 20 } });
  assert.equal(foreman.used, Math.floor(7 * block.bricks * 0.8));
  assert.equal(foreman.foreman, 7 * block.bricks - Math.floor(7 * block.bricks * 0.8));
});

test('social perks: boosts by distance, served amenities, ignored hates, added wants and hates', () => {
  const others = [resident('b', 2), resident('c', 3)];
  const good = effectsOf('neighbour', null, others);
  assert.equal(good.residents.b.boost, baseValues('neighbour').happy);
  assert.equal(good.residents.c.boost, 0, 'too far');
  assert.equal(good.residents.a.boost, 0, 'never themselves');
  const story = effectsOf('storyteller', null, [resident('b', 2, null, null, { rarity: 'rare' })]);
  assert.equal(story.residents.b.boost, 0, 'Commons only');
  assert.deepEqual(effectsOf('host', null, others).residents.b.serves, ['social']);
  const dog = effectsOf('dogowner', null, others);
  assert.deepEqual(dog.residents.b.serves, ['park']);
  const raised = [at(1, 'housing', 0, 0, 1), at(30, 'core', 0, 0, 0), ...LAYOUT.slice(1)];
  assert.equal(perkOf(effectsOf('dogowner', null, [], { modules: raised }), 'a', 'dogowner').reason, 'no-ground-or-terrace');
  assert.equal(perkOf(effectsOf('dogowner', null, [], { modules: [...raised, at(31, 'terrace', 2, 0)] }), 'a', 'dogowner').active, true);
  assert.equal(effectsOf('mediator', null, others).residents.a.ignore, 1, 'themselves included');
  assert.equal(effectsOf('mediator', null, others).residents.b.ignore, 1);
  assert.equal(effectsOf('patron', null, others).residents.b.reach, baseValues('patron').amenity);
  assert.equal(effectsOf('nightshift', null, others).residents.b.boost, PERKS.nightshift.down.happy);
  // Run M12: the hate names the residents who trigger it
  assert.deepEqual(effectsOf('recluse', null, others).residents.a.hates, [{ id: 'perk', perk: 'recluse', triggered: true, residents: ['b'] }]);
  assert.deepEqual(effectsOf('recluse').residents.a.hates, [{ id: 'perk', perk: 'recluse', triggered: false, residents: [] }]);
  assert.deepEqual(effectsOf('earlyriser').residents.a.wants, [{ id: 'outward', perk: 'earlyriser', judge: true }]);
  assert.equal(effectsOf('chatterbox', null, others).residents.a.wants[0].met, false, 'only one resident within 2 cells');
  const crowd = [resident('b', 2), resident('d', 1)];
  assert.equal(effectsOf('chatterbox', null, crowd).residents.a.wants[0].met, true);
  const quiet = effectsOf('musician', null, [resident('b', 2, null, null, { wants: [{ id: 'calm', cells: 2 }] })]);
  assert.deepEqual(quiet.residents.b.serves, ['leisure']);
  assert.equal(quiet.residents.b.hates[0].perk, 'musician');
  const mayor = effectsOf('nightmayor', null, others);
  assert.deepEqual(mayor.lit, [{ key: 'b', amount: baseValues('nightmayor').happy, by: 'a' }]);
  assert.equal(mayor.extra.power[HOME_A.id], 1);
});

test('conditions: Night Owl, Headliner, Hermit Saint and Celebrity are off with a reason when unmet', () => {
  const covered = [...LAYOUT, at(40, 'core', 0, 0, 1)];
  assert.equal(perkOf(effectsOf('nightowl', null, [], { modules: covered }), 'a', 'nightowl').reason, 'something-above');
  assert.equal(effectsOf('nightowl', null, [], { modules: covered }).residents.a.rent.pct, 0, 'an off perk does nothing');
  assert.equal(perkOf(effectsOf('nightowl'), 'a', 'nightowl').active, true);
  assert.equal(perkOf(effectsOf('headliner'), 'a', 'headliner').reason, 'not-penthouse', 'on the plinth is not a penthouse');
  const stacked = [at(1, 'housing', 0, 0, 1), at(41, 'core', 0, 0, 0), ...LAYOUT.slice(1)];
  assert.equal(perkOf(effectsOf('headliner', null, [], { modules: stacked }), 'a', 'headliner').active, true);
  assert.equal(effectsOf('headliner', null, [], { modules: stacked }).luck.offer, baseValues('headliner').offerAll);
  assert.equal(perkOf(effectsOf('hermit', null, [resident('c', 3)]), 'a', 'hermit').reason, 'floor-shared');
  assert.equal(perkOf(effectsOf('hermit', null, [resident('c', 3)], { modules: stacked }), 'a', 'hermit').active, true);
  // Run M9: a 2-story home on the plinth keeps Floor 2 to itself unless the other home covers it too
  const tall = [at(1, 'housing', 0, 0, 0, { h: 2 }), ...LAYOUT.slice(1)];
  assert.equal(perkOf(effectsOf('hermit', null, [resident('c', 3)], { modules: tall }), 'a', 'hermit').active, true);
  const both = [at(1, 'housing', 0, 0, 0, { h: 2 }), ...LAYOUT.slice(1).filter((item) => item.id !== HOME_C.id), at(3, 'housing', 8, 0, 0, { h: 2 })];
  assert.equal(perkOf(effectsOf('hermit', null, [resident('c', 3)], { modules: both }), 'a', 'hermit').reason, 'floor-shared');
  assert.equal(perkOf(effectsOf('celebrity'), 'a', 'celebrity').reason, 'no-leisure');
  const lively = [...LAYOUT, at(42, 'arcade', -1, 1)];
  const busy = [1, 1, 2, 2, 2].map((home, index) => resident(`n${index}`, home));
  const celeb = effectsOf('celebrity', null, busy, { modules: [...lively.filter((item) => item.id !== RELAY.id), at(43, 'arcade', -1, 0)] });
  assert.equal(perkOf(celeb, 'a', 'celebrity').active, true);
  assert.equal(celeb.residents.a.hates[0].triggered, true, 'more than 4 residents within 2 cells');
});

test('luck perks: offers, Deliveries and rarity odds; each perk is its own line (Run M9B)', () => {
  assert.equal(effectsOf('lucky').luck.offer, baseValues('lucky').offer);
  assert.equal(effectsOf('courier').luck.delivery, baseValues('courier').delivery);
  assert.equal(effectsOf('appraiser').luck.odds, baseValues('appraiser').odds);
  const shares = luckShares({ offer: 2, school: 1, delivery: 1, odds: 10 });
  assert.deepEqual(shares, { offer: 0.03, delivery: 0.01, odds: 0.1 });
  const plain = offerChance('common', 0, 100);
  const lucky = offerChance('common', 0, 100, 0.03);
  assert.equal(plain.luck, undefined);
  assert.ok(Math.abs(lucky.chance - (OFFER_BASE.common + 0.03)) < 1e-9);
  assert.equal(deliveryChance(100, 0.01).base, DELIVERY_CHANCE);
  assert.ok(Math.abs(deliveryChance(100, 0.01).chance - (DELIVERY_CHANCE + 0.01)) < 1e-9);
  assert.deepEqual(effectsOf('courier').luck.parts.delivery, [{ id: 'courier', value: baseValues('courier').delivery }]);
  assert.deepEqual(effectsOf('lucky').luck.parts.offer, [{ id: 'lucky', value: baseValues('lucky').offer }]);
  assert.deepEqual(effectsOf('appraiser').luck.parts, { offer: [], delivery: [] }, 'rarity odds are not a chance line');
  assert.ok(Math.abs(betterOdds(0.1).rare - DELIVERY_RARITY_ODDS.rare * 1.1) < 1e-9);
  // Without luck the rolls replay exactly as before; luck only moves chances
  const residents = [{ id: 'r1', name: 'A', looks: 1 }, { id: 'r2', name: 'B', looks: 2 }];
  const before = rollRewards({ residents, happiness: { r1: 5, r2: 0 }, percent: 100, seed: 77 });
  assert.equal(before.luck, undefined);
  const after = rollRewards({ residents, happiness: { r1: 5, r2: 0 }, percent: 100, seed: 77, luck: shares });
  assert.deepEqual(after.residents.map((row) => row.roll), before.residents.map((row) => row.roll), 'the same rolls');
  assert.ok(after.residents.every((row, index) => row.chance > before.residents[index].chance));
  assert.deepEqual(after.luck, shares);
});

test('Exotic perks: the Mentor, the Collector, the Alchemist and the Cartographer', () => {
  const mentored = computeEffects({ modules: LAYOUT, residents: [resident('a', 1, 'mentor'), resident('b', 2, 'steady', { rent: 4 }), resident('c', 2, 'lucky', { offer: 1 })], arcology: true });
  assert.equal(perkOf(mentored, 'b', 'steady').values.rent, 5, '+25% on an upside');
  assert.equal(perkOf(mentored, 'c', 'lucky').values.offer, 1, 'never luck');
  assert.equal(perkOf(mentored, 'a', 'mentor').values.boost, baseValues('mentor').boost, 'never itself');
  const collector = effectsOf('collector');
  assert.equal(collector.luck.odds, baseValues('collector').odds);
  const alchemist = effectsOf('alchemist', null, [], { modules: [...LAYOUT.filter((item) => item.id !== FARM.id), at(7, 'farm', 1, -1)] });
  assert.equal(alchemist.fx[TANK.id].supply, baseValues('alchemist').supply);
  assert.equal(alchemist.extra.power[7], PERKS.alchemist.down.power);
  assert.equal(alchemist.farms[7], 2);
  const cartographer = effectsOf('cartographer');
  assert.deepEqual(cartographer.fx, {});
  assert.equal(perkOf(cartographer, 'a', 'cartographer').active, true);
});

test('housing preference: housed in the preferred type adds happiness and +10% to perk upsides', () => {
  const studio = at(1, 'studio', 0, 0);
  const prefers = (type) => ({ ...resident('a', 1, 'steady', { rent: 10 }), perks: { v: 1, perks: [{ id: 'steady', values: { rent: 10 } }], prefers: type } });
  const housed = computeEffects({ modules: [studio], residents: [prefers('studios')], arcology: true });
  assert.equal(housed.residents.a.boost, PREFERENCE_HAPPY);
  assert.equal(perkOf(housed, 'a', 'steady').values.rent, 10 * (1 + PREFERENCE_BOOST));
  const elsewhere = computeEffects({ modules: [studio], residents: [prefers('shacks')], arcology: true });
  assert.equal(elsewhere.residents.a.boost, 0);
});

// Ken, round 3: a housing preference only comes with a perk; stored ones without a perk are dropped on read
test('a resident without a perk has no housing preference, rolled, stored or housed', () => {
  assert.deepEqual(cleanPerks({ v: 1, perks: [], prefers: 'studios' }), { v: 1, perks: [], prefers: null });
  assert.equal(perksOfRow({ perks: JSON.stringify({ v: 1, perks: [], prefers: 'studios' }) }).prefers, null);
  assert.equal(rollPerks(3905610652, 'rare').prefers, null, 'Abigail Ward: no perk, so no preference');
  const studio = at(1, 'studio', 0, 0);
  const bare = { ...resident('a', 1), perks: { v: 1, perks: [], prefers: 'studios' } };
  assert.equal(computeEffects({ modules: [studio], residents: [bare], arcology: true }).residents.a.boost, 0);
});

test('amenity functions: Commons by a seeded chance, rarer ones stronger; library, clinic, school, shrine and bathhouse', () => {
  let weak = 0;
  for (const seed of SEEDS) if (amenityFunction({ family: 'library', rarity: 'common', seed })) weak += 1;
  assert.ok(Math.abs(weak / SEEDS.length - AMENITY_FUNCTION_CHANCE) < TOLERANCE);
  assert.deepEqual(amenityFunction({ family: 'library', rarity: 'landmark', seed: 1 }), { kind: 'library', strength: AMENITY_STRENGTH.landmark, rarity: 'landmark' });
  assert.equal(amenityFunction({ family: 'gym', rarity: 'exotic', seed: 1 }), null, 'only the listed amenities work');
  const rare = (id) => (id >= 50 ? { owned: true, rarity: 'rare', seed: id } : { owned: false });
  const homes = [HOME_A, HOME_B, HOME_C, at(10, 'housing', 0, 2), at(11, 'housing', 0, 3)];
  const people = [resident('a', 1, 'steady', { rent: 10 }), resident('b', 2), resident('c', 3), resident('d', 10), resident('e', 11)];
  const run = (family) => computeEffects({ modules: [...homes, at(50, family, 1, 1)], residents: people, info: rare, arcology: true });
  assert.equal(perkOf(run('library'), 'a', 'steady').values.rent, 10 * (1 + AMENITY_FUNCTIONS.library.boost));
  assert.equal(run('clinic').clinic.length, AMENITY_FUNCTIONS.clinic.covers, 'the nearest two only');
  assert.ok(!run('clinic').clinic.includes('c'), 'too far');
  assert.equal(run('school').luck.school, AMENITY_FUNCTIONS.school.offer * 4, 'four Commons within 3 cells');
  assert.equal(run('shrine').residents.a.ignore, 1);
  const bath = run('bathhouse');
  assert.equal(bath.residents.b.boost, AMENITY_FUNCTIONS.bathhouse.happy);
  assert.equal(bath.extra.water[50], AMENITY_FUNCTIONS.bathhouse.water);
  assert.deepEqual(run('canteen').residents.a.serves, ['food']);
  // Two clinics never cover one resident twice
  const twin = computeEffects({ modules: [...homes, at(50, 'clinic', 1, 1), at(51, 'clinic', 1, -1)], residents: people, info: rare, arcology: true });
  assert.equal(new Set(twin.clinic).size, twin.clinic.length);
});

test('special modules: rolled from rarity and seed, never for Commons; each changes its own number', () => {
  for (const seed of SEEDS.slice(0, 100)) assert.equal(specialOf({ family: 'smallpump', rarity: 'common', seed }), null);
  let lifted = 0;
  for (const seed of SEEDS) if (specialOf({ family: 'smallpump', rarity: 'rare', seed }) === 'highlift') lifted += 1;
  assert.ok(Math.abs(lifted / SEEDS.length - SPECIAL_CHANCE.rare) < TOLERANCE);
  assert.equal(specialOf({ family: 'turbine', rarity: 'exotic', seed: 3 }), 'twinturbine');
  const special = (name) => (id) => (id === 60 ? { owned: true, rarity: 'landmark', seed: 1, special: name } : { owned: false });
  const one = (family, name) => computeEffects({ modules: [HOME_A, at(60, family, 3, 3)], residents: [resident('a', 1)], info: special(name), arcology: true });
  assert.equal(one('smallpump', 'highlift').fx[60].head, specialValue('highlift', 'head', 'landmark'));
  assert.equal(one('turbine', 'twinturbine').fx[60].power, specialValue('twinturbine', 'supply', 'landmark'));
  assert.equal(one('powerroom', 'copperrelay').fx[60].budget, SPECIAL_MODULES.copperrelay.reach.landmark);
  assert.equal(one('skylight', 'rainroof').fx[60].rain, specialValue('rainroof', 'supply', 'landmark'));
  assert.deepEqual(one('terrace', 'sunterrace').sunlit, [60]);
  assert.equal(one('shacks', 'packedshacks').homes[60].rooms, 1);
  assert.equal(one('shacks', 'leanshacks').extra.water[60], -SPECIAL_MODULES.leanshacks.cut);
  assert.equal(one('pilotis', 'plantedsupport').farms[60], SPECIAL_MODULES.plantedsupport.farms);
});

test('fx: Arcology base stats, perk head and reach reach the solvers and the drawn line rules', () => {
  const effects = effectsOf('plumber');
  const [pump, relay, tank] = attachFx([{ ...PUMP }, { ...RELAY }, { ...TANK }], effects);
  assert.equal(pumpHead(pump, 'smallpump'), ARCOLOGY_PUMP_HEAD.smallpump + baseValues('plumber').head);
  assert.equal(pumpHead({ ...PUMP }, 'smallpump'), WATER_SOURCES.smallpump[1], 'the Daily keeps its own');
  assert.equal(wireBudget(relay), ARCOLOGY_WIRE_BUDGET);
  assert.equal(wireBudget({ ...RELAY }), WIRE_BUDGET_CELLS);
  assert.equal(headAt([pump], [], { module: PUMP.id }).head, ARCOLOGY_PUMP_HEAD.smallpump + baseValues('plumber').head);
  assert.equal(headAt([tank], [], { module: TANK.id }).gravity, true);
  const [lifted] = attachFx([{ ...TANK }], effectsOf('hydrologist'));
  assert.deepEqual(headAt([lifted], [], { module: TANK.id }), { head: ARCOLOGY_SOURCE_LINES.high.head, gravity: false }, 'a lifted source may climb, at its tier head (Run T6A)');
  // Bends and budgets from the start
  const zigzag = [[0, 0, 0], [25, 0, 0], [25, 25, 0], [50, 25, 0], [50, 50, 0], [75, 50, 0], [75, 75, 0]];
  assert.equal(lineTotals('power', zigzag, { used: 0 }).reason, 'too-many-bends');
  assert.equal(lineTotals('power', zigzag, { used: 0, bends: zigzag.length - 2 - WIRE_BENDS }).ok, true);
  assert.equal(lineTotals('power', zigzag, { used: 0, nolimit: true }).ok, true);
  assert.equal(lineTotals('power', [[0, 0, 0], [25 * 6, 0, 0]], { used: 0, budget: ARCOLOGY_WIRE_BUDGET }).reason, 'over-budget');
  assert.equal(lineTotals('water', zigzag, { head: 99 }).ok, zigzag.length - 2 <= PIPE_BENDS);
  // Demand cuts never take a home below the floor; additions are plain sums
  assert.equal(demandWith(0.5, -0.5), HOME_DEMAND_FLOOR);
  assert.equal(demandWith(0.5, 1), 1.5);
  assert.equal(demandWith(0.1, 0), 0.1, 'unchanged without a cut');
  const [turbine] = attachFx([at(70, 'generator', 0, 0)], { rules: { budget: null, heads: {} }, fx: { 70: { power: 2, budget: 1 } }, extra: { water: {}, power: {} } });
  assert.equal(powerRole(turbine).supply, powerRole(at(70, 'generator', 0, 0)).supply + 2);
  assert.deepEqual(mergeExtra({ water: { 1: 0.5 } }, { extra: { water: { 1: 1 }, power: { 2: -0.5 } } }), { water: { 1: 1.5 }, power: { 2: -0.5 } });
});

test('evaluation: ignored hates, served wants and boosts feed happiness and the departure rules', () => {
  const home = at(1, 'housing', 0, 0);
  const modules = [home, at(2, 'generator', 3, 3)];
  const results = structureResults(modules, 'perks', {}, { decor: false });
  const record = { id: 'a', needs: ['water', 'power'], wants: [{ id: 'amenity', type: 'teahouse', cells: 4 }, { id: 'high', floor: 4 }], hates: [{ id: 'ground' }], dream: null };
  const plain = evaluateResidents(modules, results, [record], { a: 1 })[0];
  assert.equal(plain.boost, undefined, 'no effects: nothing added');
  assert.equal(plain.hates[0].triggered, true);
  const effects = { sunlit: [], lit: [], residents: { a: { boost: 1, ignore: 1, wants: [], hates: [], reach: 0, serves: ['social'] } } };
  const helped = evaluateResidents(modules, results, [record], { a: 1 }, effects)[0];
  assert.equal(helped.hates[0].triggered, false);
  assert.equal(helped.hates[0].ignored, true);
  assert.equal(helped.wants[0].met, true, 'a Host stands in for a social amenity');
  assert.equal(helped.boost, 1);
  assert.ok(happiness(helped).segments > happiness(plain).segments);
  // Boosts count as wants met for the share rules, never past what was asked
  const facts = { asked: 4, met: 1, hates: 0, happy: false, segments: 2 };
  assert.equal(staysOn('threshold', facts), false);
  assert.equal(staysOn('threshold', { ...facts, boost: 1 }), true);
  assert.equal(staysOn('half-met', { ...facts, boost: 1 }), true);
  assert.equal(staysOn('all-needs', { ...facts, boost: 3 }), false, 'boosts never count for every need');
  assert.deepEqual(cleanFacts(facts), facts, 'old facts keep their shape');
  assert.equal(cleanFacts({ ...facts, boost: 99 }), null);
  assert.deepEqual(cleanFacts({ ...facts, boost: 0.5, wants: false }), { ...facts, boost: 0.5, wants: false });
});

test('filing outcome: a clinic grants one grace until a happy filing; a Superintendent turns one notice a filing into a warning', () => {
  const sad = { asked: 2, met: 0, hates: 0, happy: false, segments: 0 };
  const glad = { asked: 2, met: 2, hates: 0, happy: true, segments: 5 };
  const entry = (key, extra = {}) => ({ key, rarity: 'common', temperament: 'threshold', notice: false, graceUsed: false, warned: false, ...extra });
  const clinic = { clinic: ['a'], saves: 0 };
  assert.deepEqual(filingOutcome([entry('a')], { a: sad }, clinic).graced, ['a']);
  assert.deepEqual(filingOutcome([entry('a', { graceUsed: true })], { a: sad }, clinic).notices, ['a'], 'the grace is spent');
  assert.deepEqual(filingOutcome([entry('a', { graceUsed: true })], { a: glad }, clinic).recovered, ['a'], 'a happy filing gives it back');
  const boss = { clinic: [], saves: 1 };
  const two = filingOutcome([entry('a'), entry('b')], { a: sad, b: sad }, boss);
  assert.deepEqual([two.warned, two.notices], [['a'], ['b']], 'one save per filing');
  assert.deepEqual(filingOutcome([entry('a', { warned: true })], { a: sad }, boss).notices, ['a'], 'never twice in a row');
  assert.deepEqual(filingOutcome([entry('a', { rarity: 'landmark', temperament: 'no-hates' })], { a: { ...sad, hates: 1 } }, boss).notices, ['a'], 'Commons and Rares only');
  assert.deepEqual(filingOutcome([entry('a'), entry('b')], { a: glad, b: sad }, null).revealed, ['a', 'b'], 'a happy filing or a notice reveals the rule');
});

test('plan checks on the server: wards make room, perk rent raises capacity, discounts lower Bricks', () => {
  const home = basicById('home');
  const plan = { pieces: [{ key: home.key, cell: [0, 0, 0], rot: 0 }], residents: { o1: PIECE_ID_BASE, o2: PIECE_ID_BASE, o3: PIECE_ID_BASE }, wires: { connections: [], cuts: [] }, skins: {} };
  const perks = (id) => ({ v: 1, perks: [{ id, values: baseValues(id) }], prefers: null });
  const people = (first) => ({ o1: { rarity: 'common', status: 'collection', perks: perks(first) }, o2: { rarity: 'common', status: 'collection' }, o3: { rarity: 'common', status: 'collection' } });
  assert.ok(planProblems(plan, { groups: [], residents: people('lucky') }).problems.includes('home-full'));
  const guarded = planProblems(plan, { groups: [], residents: people('guardian') });
  assert.ok(!guarded.problems.includes('home-full'), 'the ward fits');
  const steady = planProblems({ ...plan, residents: { o1: PIECE_ID_BASE } }, { groups: [], residents: people('steady') });
  assert.equal(steady.capacity.rent, Math.max(Math.round(ARCOLOGY_RENT.common * (1 + baseValues('steady').rent / 100)), ARCOLOGY_RENT.common + 1), 'Steady adds at least 1 (Run M5)');
  assert.equal(ownedGroups([], {}, {}).length, 0);
  assert.equal(residentKey(1), 'o1');
});

test('the Daily is unchanged: no effects, the stored par scores the same', () => {
  // The first Daily under the floor rule (Run M9); earlier pars are exempt (Runs F4L and M9)
  const puzzle = parsePuzzle(readFileSync(new URL('../puzzles/2026-12-25.json', import.meta.url), 'utf8'));
  assert.equal(puzzle.effects, undefined);
  const scored = scorePuzzleLayout(puzzle, puzzle.par.layout);
  assert.equal(scored.effects, undefined);
  assert.equal(scored.score.points, puzzle.par.points);
  assert.ok(scored.evaluations.every((evaluation) => evaluation.boost === undefined));
});

test('roll tool: legacy rows get perks by the rules before the perk chance, written only where empty', () => {
  const rows = [{ id: 1, seed: 3075005721, rarity: 'common', name: 'Jonas Hall' }, { id: 2, seed: 4236104020, rarity: 'common', name: 'Kate Harris' }];
  const rolled = perkRows(rows);
  assert.deepEqual(rolled.map((row) => row.perks), rows.map((row) => rollPerks(row.seed, row.rarity, null, { chance: false })));
  const sql = fillSql(rolled);
  assert.equal(sql.split('\n').length, 2);
  assert.ok(sql.split('\n').every((line) => line.endsWith('AND perks IS NULL;')));
  assert.ok(PERK_IDS.includes(rolled[0].perks.perks[0].id));
});

// Ken, Run F4C: a new Common gets a perk 40% of the time, a Rare 80%, Landmarks and Exotics always
test('perk chance by rarity for newly acquired residents; the drawn perk itself does not move', async () => {
  const { PERK_CHANCE } = await import('../js/config.js');
  assert.deepEqual(PERK_CHANCE, { common: 0.4, rare: 0.8, landmark: 1, exotic: 1 });
  for (const rarity of ['common', 'rare', 'landmark', 'exotic']) {
    let got = 0;
    for (const seed of SEEDS) {
      const chanced = rollPerks(seed, rarity);
      const always = rollPerks(seed, rarity, null, { chance: false });
      const drawn = rarity === 'exotic' ? chanced.perks.slice(1) : chanced.perks;
      if (drawn.length > 0) {
        got += 1;
        assert.deepEqual(chanced, always, 'a resident who gets one gets the same perk as before');
      } else assert.deepEqual(chanced.perks, always.perks.slice(0, rarity === 'exotic' ? 1 : 0));
      // Ken, round 3: no perk, no preference (was: the preference stayed without a perk)
      if (drawn.length > 0 || rarity === 'exotic') assert.equal(chanced.prefers, always.prefers, 'the housing preference is not moved');
      else assert.equal(chanced.prefers, null, 'no perk, no preference');
      if (rarity === 'exotic') assert.ok(UNIQUE_PERKS.includes(chanced.perks[0].id), 'an Exotic always keeps its unique perk');
    }
    assert.ok(Math.abs(got / SEEDS.length - PERK_CHANCE[rarity]) < TOLERANCE, `${rarity}: ${got / SEEDS.length}`);
  }
});

test('clear-legacy-perks tool: legacy residents lose their perks and their preference, and are never set back to unrolled', async () => {
  const { clearedRows, clearSql, SELECT_SQL } = await import('../tools/clear-legacy-perks.js');
  const rows = [
    { id: 1, name: 'Jonas Hall', rarity: 'common', perks: JSON.stringify({ v: 1, perks: [{ id: 'musician', values: { serves: 1 } }], prefers: null }) },
    { id: 2, name: 'Kate Harris', rarity: 'common', perks: JSON.stringify({ v: 1, perks: [{ id: 'pipefitter', values: { bends: 1 } }], prefers: 'studios' }) },
  ];
  const cleared = clearedRows(rows);
  assert.deepEqual(cleared.map((row) => row.removed), [['musician'], ['pipefitter']]);
  // Ken, round 3: a preference only comes with a perk (was: kept)
  assert.deepEqual(cleared[1].perks, { v: 1, perks: [], prefers: null });
  const sql = clearSql(cleared).split('\n');
  assert.equal(sql.length, 2);
  assert.ok(sql.every((line) => line.includes('legacy = 1') && !line.includes('NULL')));
  assert.ok(SELECT_SQL.includes('legacy = 1'), 'only legacy rows');
});

const SPREAD_DRAWS = 3000; // value draws per perk stat and rarity
const SPREAD_SLACK = 0.25; // each step value's share may be this far off an even share, as a fraction of it

test('rolling: many rolls spread over every step value of the range, ends included (Run T6B)', () => {
  for (const rarity of ['common', 'rare', 'landmark', 'exotic']) {
    for (const id of PERK_IDS) {
      for (const stat of Object.keys(PERKS[id].up)) {
        const choices = stepValues(id, stat, rarity);
        const [low, high, step] = perkRange(id, stat, rarity);
        assert.equal(choices[0], Math.round(low / step) * step, `${id} ${stat} starts at the range bottom`);
        assert.ok(Math.abs(choices[choices.length - 1] - Math.round(high / step) * step) < 1e-9, `${id} ${stat} reaches the range top`);
        const counts = new Map(choices.map((value) => [value, 0]));
        for (let draw = 0; draw < SPREAD_DRAWS; draw++) {
          const value = rollValue(makeRng(mixSeed(draw, 0x51)), id, stat, rarity);
          assert.ok(counts.has(value), `${id} ${stat} ${value} is a step value`);
          counts.set(value, counts.get(value) + 1);
        }
        const even = SPREAD_DRAWS / choices.length;
        for (const [value, count] of counts) assert.ok(Math.abs(count - even) <= even * SPREAD_SLACK, `${rarity} ${id} ${stat} ${value}: ${count} of ${SPREAD_DRAWS}, even ${even}`);
      }
    }
  }
  // Through the whole roll too: a two-value range lands on both ends about as often
  const heads = { 0.5: 0, 1: 0 };
  for (let seed = 1; heads[0.5] + heads[1] < 2000; seed++) {
    const engineer = rollPerks(seed * 2654435761 >>> 0, 'rare', null, { chance: false }).perks.find((perk) => perk.id === 'engineer');
    if (engineer) heads[engineer.values.head] += 1;
  }
  assert.ok(Math.abs(heads[0.5] - heads[1]) < 200, `engineer head 0.5 and 1: ${heads[0.5]} and ${heads[1]}`);
  // Ken, Run F3: every roll lands inside its own range, the range snapped inward to the step
  assert.deepEqual(stepValues('electrician', 'reach', 'common'), [1], 'a Common 1 to 1.5 never rolls 2');
  assert.deepEqual(perkRange('electrician', 'reach', 'rare'), [2, 2, 1], 'a Rare 1.5 to 2.25 reads and rolls 2');
  assert.deepEqual(stepValues('mason', 'bricks', 'rare'), [2], 'no step inside 1.5 to 1.5: the rounded value');
  for (const id of Object.keys(PERKS)) for (const stat of Object.keys(PERKS[id].up)) for (const rarity of ['common', 'rare', 'landmark', 'exotic']) {
    const [low, high] = perkRange(id, stat, rarity);
    for (const value of stepValues(id, stat, rarity)) assert.ok(value >= low && value <= high, `${rarity} ${id} ${stat} ${value} inside ${low} to ${high}`);
  }
});

test('re-roll: only stats with more than one value change, the perk stays, the update waits for the stored text', () => {
  const rows = [
    { id: 4, seed: 777, rarity: 'common', username: 'Ken', name: 'Petra Berg', perks: JSON.stringify({ v: 1, perks: [{ id: 'recluse', values: { rent: 10 } }], prefers: null }) },
    { id: 3, seed: 778, rarity: 'common', username: 'Ken', name: 'Finn Brown', perks: JSON.stringify({ v: 1, perks: [{ id: 'siphon', values: { farms: 2 } }], prefers: null }) },
  ];
  const out = rerollRows(rows);
  assert.equal(out.length, 1, 'a fixed range is not re-rolled');
  assert.equal(out[0].perks.perks[0].id, 'recluse');
  assert.ok([10, 11, 12].includes(out[0].perks.perks[0].values.rent));
  assert.deepEqual(rerollRows(rows, { rng: makeRng(9) }), rerollRows(rows, { rng: makeRng(9) }), 'a given source rolls the same');
  assert.equal(rerollRows(rows, { ids: new Set([3]) }).length, 0, '--ids limits the residents');
  assert.match(rerollSql(out), /^UPDATE owned_residents SET perks = '.*' WHERE id = 4 AND perks = '.*recluse.*';$/);
});

// Ken, Run T6B2: the seeded re-roll gave all four residents their minimum again, every run
const FRESH_DRAWS = 1000; // fresh rolls per range
const FRESH_SLACK = 0.25; // share of an even count a value may miss by
test('fresh rolls: 1,000 draws cover every value of a range about equally', () => {
  for (const [id, stat, rarity] of [['recluse', 'rent', 'common'], ['engineer', 'head', 'rare']]) {
    const choices = stepValues(id, stat, rarity);
    const counts = new Map(choices.map((value) => [value, 0]));
    const rng = freshRng();
    for (let draw = 0; draw < FRESH_DRAWS; draw++) {
      const value = rollValue(rng, id, stat, rarity);
      counts.set(value, counts.get(value) + 1);
    }
    assert.equal(counts.size, choices.length, `${id} ${stat}: only step values`);
    const even = FRESH_DRAWS / choices.length;
    for (const [value, count] of counts) assert.ok(Math.abs(count - even) <= even * FRESH_SLACK, `${id} ${stat} ${value}: ${count} of ${FRESH_DRAWS}, even ${even}`);
  }
});

test('fresh rolls: a re-roll can change the value, and new residents roll values fresh', () => {
  const petra = { id: 4, seed: 777, rarity: 'common', username: 'Ken', name: 'Petra Berg', perks: JSON.stringify({ v: 1, perks: [{ id: 'recluse', values: { rent: 10 } }], prefers: null }) };
  const seen = new Set();
  for (let run = 0; run < 60; run++) seen.add(rerollRows([petra])[0].perks.perks[0].values.rent);
  assert.deepEqual([...seen].sort((a, b) => a - b), [10, 11, 12], 'each run is a fresh draw over every value');
  // Acquisition: the perk drawn still follows the seed; its value comes from the fresh source
  let seed = 1;
  while (!rollPerks(seed, 'rare', null, { chance: false }).perks.some((perk) => perk.id === 'engineer')) seed += 1;
  const seeded = rollPerks(seed, 'rare', null, { chance: false });
  const heads = new Set();
  for (let run = 0; run < 60; run++) {
    const fresh = rollPerks(seed, 'rare', null, { chance: false, values: freshRng() });
    assert.deepEqual(fresh.perks.map((perk) => perk.id), seeded.perks.map((perk) => perk.id), 'same perks as the seed gives');
    heads.add(fresh.perks.find((perk) => perk.id === 'engineer').values.head);
  }
  assert.deepEqual([...heads].sort(), [0.5, 1]);
});

// Ken, Run T6B2: Emily Harrison's card said "Engineer: not active" while she was housed
test('engineer: housed in the Arcology, active, and every pump gets the head', () => {
  const plan = { pieces: [{ key: basicById('studio').key, cell: [3, 3, 0], rot: 0 }, { key: basicById('pump').key, cell: [-3, -3, 0], rot: 0 }], residents: { o11: 1000 }, wires: { connections: [], cuts: [] }, skins: {}, core: [0, 0] };
  const residents = { o11: { rarity: 'rare', perks: { v: 1, perks: [{ id: 'engineer', values: { head: 0.5 } }], prefers: null }, notice: false, status: 'arcology', wants: [] } };
  const effects = planEffects(plan, [], residents, {});
  const engineer = effects.perks.find((perk) => perk.key === 'o11' && perk.id === 'engineer');
  assert.deepEqual([engineer.active, engineer.reason], [true, null]);
  const pump = planModules(plan, []).find((instance) => instance.id === 1001);
  const plain = { ...pump };
  attachFx([pump], effects);
  attachFx([plain], { ...effects, fx: {} });
  assert.equal(pumpHead(pump, 'smallpump') - pumpHead(plain, 'smallpump'), 0.5, 'the pump lifts half a floor more');
});
