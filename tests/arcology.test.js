import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ARCOLOGY_RENT, ARCOLOGY_BASE_BRICKS, ARCOLOGY_STARTER_LIMIT, ARCOLOGY_STARTER_SPARE, ARCOLOGY_BRICKS_PER_CELL, ARCOLOGY_UTILITY_FAMILIES, ARCOLOGY_UTILITY_PER_CELL,
  ARCOLOGY_OWNED_PRICE, ARCOLOGY_SHELTER_PER_SLOT, ARCOLOGY_RENT_PERK_LIMIT, PIECE_ID_BASE, ARCOLOGY_SOURCE_BRICKS, ARCOLOGY_CORE,
  ARCOLOGY_POWER_SUPPLY, ARCOLOGY_WATER_SUPPLY, ARCOLOGY_SLOT_DEMAND, ARCOLOGY_SCRAPPY_BRICKS, SCRAP_LAMP, ARCOLOGY_MID_BRICKS, ARCOLOGY_DECOR_BRICKS, PLOT_TYPES, ARCOLOGY_BASIC,
} from '../js/config.js';
import {
  basicPieces, basicById, brickCost, ownedBrickCost, cellsOf, rentOf, rentShift, filedScores, commonsNeed, capacityOf, bricksUsed, starterPlan, starterSeed, arcologyPuzzle, planLayout, planProblems, ownedGroups,
  cleanPlan, cleanFacts, residentFacts, staysOn, newNotices, skinVariant, residentKey, ownedIdOf, servedBy,
} from '../js/core/arcology.js';
import { scorePuzzleLayout, layoutModules } from '../js/core/puzzle.js';
import { residentCapacity, normalizeVariant, sideType } from '../js/core/catalog.js';
import { variantKey } from '../js/core/grid.js';
import { variantMounts } from '../js/core/mounts.js';
import { buildRecipe } from '../js/core/recipes.js';
import { powerRole } from '../js/core/power.js';
import { serviceOutput } from '../js/core/output.js';
import { pieceVariant, designOf } from '../js/core/owned.js';
import { rollResident } from '../js/core/residents.js';
import { residentRecord, happiness } from '../js/core/roster.js';

const STARTER_SEEDS = [starterSeed(1, '2026-12-03'), starterSeed(2, '2026-12-03'), starterSeed(1, '2026-12-04')]; // three players or days

test('capacity: the base allowance plus rent by rarity; pieces cost per cell of volume, utilities dearer', () => {
  assert.equal(ARCOLOGY_STARTER_LIMIT, ARCOLOGY_BASE_BRICKS - ARCOLOGY_STARTER_SPARE);
  assert.deepEqual(capacityOf([]), { base: ARCOLOGY_BASE_BRICKS, rent: 0, total: ARCOLOGY_BASE_BRICKS });
  const mixed = capacityOf(['common', 'rare', 'landmark', 'exotic']);
  assert.equal(mixed.rent, ARCOLOGY_RENT.common + ARCOLOGY_RENT.rare + ARCOLOGY_RENT.landmark + ARCOLOGY_RENT.exotic);
  assert.equal(mixed.total, ARCOLOGY_BASE_BRICKS + mixed.rent);
  // Run F4D: the basic tank and generator have a fixed price (Ken's brief); the rest stay per cell
  // Run F4M: the scrappy sources have their own fixed price (Ken's brief)
  // Run H1 (Ken): the mid tier solar array and rain cistern have their own price
  const fixed = { water: ARCOLOGY_SOURCE_BRICKS.water, power: ARCOLOGY_SOURCE_BRICKS.power, scrapsolar: ARCOLOGY_SCRAPPY_BRICKS, scrapwater: ARCOLOGY_SCRAPPY_BRICKS, solararray: ARCOLOGY_MID_BRICKS, cistern: ARCOLOGY_MID_BRICKS };
  // Run T6C: the Scrappy lamp has its own price (Ken's brief)
  fixed.scraplamp = SCRAP_LAMP.bricks;
  // Run G1: every Decor piece has one fixed price (Ken's brief)
  for (const entry of basicPieces()) if (entry.tab === 'decor') fixed[entry.id] = ARCOLOGY_DECOR_BRICKS;
  // Run G1: plots cost their plot type's price (Ken's brief)
  for (const entry of ARCOLOGY_BASIC.filter((item) => item.plot)) fixed[entry.id] = PLOT_TYPES[entry.plot].bricks;
  for (const entry of basicPieces()) {
    const perCell = ARCOLOGY_UTILITY_FAMILIES.includes(entry.variant.family) ? ARCOLOGY_UTILITY_PER_CELL : ARCOLOGY_BRICKS_PER_CELL;
    assert.equal(entry.bricks, fixed[entry.id] ?? cellsOf(entry.variant) * perCell + residentCapacity(entry.variant) * ARCOLOGY_SHELTER_PER_SLOT, entry.id);
  }
  // Shelter: 3 more per resident slot; the 2 room Home is 1 + 6, a Studio 1 + 3
  assert.equal(basicById('home').bricks, 1 + 2 * ARCOLOGY_SHELTER_PER_SLOT);
  assert.equal(basicById('studio').bricks, 1 + ARCOLOGY_SHELTER_PER_SLOT);
  assert.equal(brickCost({ family: 'core', fp: '1x1', h: 1 }), 1, 'no shelter without room');
  assert.equal(ownedBrickCost({ family: 'shacks', fp: '1x1', h: 1 }, 'common'), ARCOLOGY_OWNED_PRICE.common.perCell + 4 * ARCOLOGY_SHELTER_PER_SLOT, 'owned housing pays shelter too');
  // Volume, not footprint: a 2x2x2 piece is 8 cells; the two story stair is 2
  assert.equal(cellsOf({ fp: '2x2', h: 2 }), 8);
  assert.equal(brickCost({ family: 'core', fp: '2x2', h: 2 }), 8 * ARCOLOGY_BRICKS_PER_CELL);
  assert.equal(brickCost({ family: 'tank', fp: '1x1', h: 1 }), ARCOLOGY_SOURCE_BRICKS.water);
  assert.equal(brickCost({ family: 'smallpump', fp: '1x1', h: 1 }), ARCOLOGY_UTILITY_PER_CELL);
  // Run G1: the stair tower moved to Decor at its fixed price (Ken's brief)
  assert.equal(basicById('stair').bricks, ARCOLOGY_DECOR_BRICKS);
  for (const id of ['pump', 'relay', 'power', 'water']) assert.ok(ARCOLOGY_UTILITY_FAMILIES.includes(basicById(id).variant.family), `${id} is a utility`);
  // Owned pieces by rarity: per cell plus a base
  for (const [rarity, price] of Object.entries(ARCOLOGY_OWNED_PRICE)) assert.equal(ownedBrickCost({ fp: '2x2', h: 2 }, rarity), price.base + 8 * price.perCell, rarity);
  const [owned] = ownedGroups([{ id: 3, family: 'clinic', fp: '1x1', seed: 5, rarity: 'landmark' }]);
  assert.equal(owned.bricks, ownedBrickCost(owned.plain, 'landmark'));
  const pieces = [basicById('home'), basicById('power'), owned].map((entry) => ({ key: entry.key, cell: [0, 0, 0], rot: 0 }));
  assert.equal(bricksUsed(pieces, [owned]), basicById('home').bricks + basicById('power').bricks + owned.bricks, 'owned pieces count too');
  // The basic set holds a pump, a relay, a power source and a water source
  for (const id of ['pump', 'relay', 'power', 'water']) assert.ok(basicById(id), id);
});

test('capacity: a plan over its Bricks is refused, rent from deployed residents makes room, former residents give none', () => {
  const home = basicById('home');
  const block = basicById('block');
  const pieces = [{ key: home.key, cell: [0, 0, 0], rot: 0 }, ...Array.from({ length: ARCOLOGY_BASE_BRICKS }, (unused, index) => ({ key: block.key, cell: [index, 1, 0], rot: 0 }))];
  const used = bricksUsed(pieces);
  assert.ok(used > ARCOLOGY_BASE_BRICKS);
  const empty = planProblems({ pieces, residents: {} }, { groups: [], residents: {} });
  assert.deepEqual(empty.problems, ['over-bricks']);
  const housed = planProblems({ pieces, residents: { o1: PIECE_ID_BASE } }, { groups: [], residents: { o1: { rarity: 'common', status: 'collection' } } });
  assert.deepEqual(housed.problems, [], `${housed.used} of ${housed.capacity.total}`);
  const left = planProblems({ pieces, residents: { o1: PIECE_ID_BASE } }, { groups: [], residents: { o1: { rarity: 'common', status: 'former' } } });
  assert.deepEqual(left.problems.sort(), ['not-owned', 'over-bricks']);
});

// Ken, Dec 8: a housed resident pays rent only once their water and power are met; filing is not needed
test('rent: only residents with water and power met pay it; the filing fact says so and older filings leave it out', () => {
  const home = basicById('home');
  const block = basicById('block');
  const pieces = [{ key: home.key, cell: [0, 0, 0], rot: 0 }, ...Array.from({ length: ARCOLOGY_BASE_BRICKS }, (unused, index) => ({ key: block.key, cell: [index, 1, 0], rot: 0 }))];
  const ctx = { groups: [], residents: { o1: { rarity: 'common', status: 'collection' } } };
  const plan = { pieces, residents: { o1: PIECE_ID_BASE } };
  assert.deepEqual(planProblems(plan, { ...ctx, served: new Set(['o1']) }).problems, []);
  assert.deepEqual(planProblems(plan, { ...ctx, served: new Set() }).problems, ['over-bricks'], 'unserved, no rent');
  assert.equal(servedBy({ needs: [{ id: 'water', met: true }, { id: 'power', met: true }] }), true);
  assert.equal(servedBy({ needs: [{ id: 'water', met: true }, { id: 'power', met: false }] }), false);
  assert.equal(servedBy(null), false);
  const base = { asked: 2, met: 1, hates: 0, happy: false, segments: 2 };
  assert.equal(cleanFacts({ ...base, needs: false }).needs, false);
  assert.equal(cleanFacts(base).needs, undefined);
  assert.equal(cleanFacts({ ...base, needs: 'yes' }), null);
});

test('rent: graded by the last filing\'s score, full before any filing; a perk moves it within its limit', () => {
  // Restated for Ken's graded rule (Run M6): the old test pinned half rent
  for (const rarity of Object.keys(ARCOLOGY_RENT)) {
    assert.equal(rentOf(rarity), ARCOLOGY_RENT[rarity]);
    assert.equal(rentOf(rarity, { score: 5 }), ARCOLOGY_RENT[rarity]);
    assert.equal(rentOf(rarity, { score: 0 }), Math.round(ARCOLOGY_RENT[rarity] * 0.5), rarity);
  }
  assert.deepEqual(filedScores({ o1: { asked: 4, met: 3, hates: 0, happy: false, segments: 3 }, o2: { score: 6.5 }, o3: null }), { o1: 4, o2: 6.5 });
  assert.deepEqual(filedScores('nope'), {});
  const mixed = capacityOf([{ rarity: 'rare', score: 4 }, 'common']);
  assert.equal(mixed.rent, Math.round(ARCOLOGY_RENT.rare * 0.85) + ARCOLOGY_RENT.common);
  // The score counts in the filing check
  const block = basicById('block');
  const home = basicById('home');
  const fits = ARCOLOGY_BASE_BRICKS + ARCOLOGY_RENT.common - home.bricks;
  const pieces = [{ key: home.key, cell: [0, 0, 0], rot: 0 }, ...Array.from({ length: fits }, (unused, index) => ({ key: block.key, cell: [index, 1, 0], rot: 0 }))];
  const plan = { pieces, residents: { o1: PIECE_ID_BASE } };
  assert.deepEqual(planProblems(plan, { groups: [], residents: { o1: { rarity: 'common', status: 'collection' } } }).problems, []);
  assert.deepEqual(planProblems(plan, { groups: [], residents: { o1: { rarity: 'common', status: 'collection', score: 4 } } }).problems, ['over-bricks']);
  // The perk hook: no rent perk, no change; any shift held within the limit
  assert.equal(rentShift(null), 0);
  assert.equal(rentShift({ type: 'morale', size: 3 }), 0);
  assert.ok(Math.abs(rentShift({ type: 'rent', size: 99 })) <= ARCOLOGY_RENT_PERK_LIMIT);
});

test('balance: past the Core, housing a Common on Common special sources stays under its rent', () => {
  // Run F4D: sources are finite, so a resident pays for the slots of supply it uses (the F2R model shared one tank by 4 homes)
  // Per resident: a 2 room Home with structure under it and half a stair, a quarter of a pump and relay, and one slot each of water and power
  const homes = 4;
  const slots = residentCapacity(basicById('home').variant);
  const network = ['pump', 'relay'].reduce((sum, id) => sum + basicById(id).bricks, 0) / homes;
  const structure = basicById('block').bricks + basicById('stair').bricks / 2;
  const shelter = (basicById('home').bricks + structure) / slots + network / slots;
  // A Common rain catcher and wind turbine, per slot they supply
  const perSlot = (family, fp, h, units) => ownedBrickCost({ family, fp, h }, 'common') / units;
  const special = perSlot('raincatcher', '1x1', 1, ARCOLOGY_WATER_SUPPLY.rain) + perSlot('turbine', '1x1', 2, ARCOLOGY_POWER_SUPPLY.turbine);
  const perCommon = shelter + special * ARCOLOGY_SLOT_DEMAND.water;
  assert.ok(perCommon < ARCOLOGY_RENT.common, `every rent leaves a surplus: ${perCommon} Bricks`);
  // The basic tank and generator are a stopgap: dearer per slot than the special sources
  const basic = ARCOLOGY_SOURCE_BRICKS.water / ARCOLOGY_WATER_SUPPLY.tank + ARCOLOGY_SOURCE_BRICKS.power / ARCOLOGY_POWER_SUPPLY.generator;
  assert.ok(basic > special, `basic ${basic}, special ${special} per slot`);
});

test('owned pieces: copies are counted per piece, never more placed than owned; homes need room', () => {
  const owned = [{ id: 7, family: 'clinic', fp: '1x1', seed: 5, rarity: 'rare' }, { id: 8, family: 'clinic', fp: '1x1', seed: 5, rarity: 'rare' }];
  const [group] = ownedGroups(owned);
  assert.equal(group.copies, 2);
  const at = (index) => ({ key: group.key, cell: [index, 0, 0], rot: 0 });
  assert.deepEqual(planProblems({ pieces: [at(0), at(1)], residents: {} }, { groups: [group], residents: {} }).problems, []);
  assert.deepEqual(planProblems({ pieces: [at(0), at(1), at(2)], residents: {} }, { groups: [group], residents: {} }).problems, ['over-copies']);
  assert.deepEqual(planProblems({ pieces: [{ key: 'nope', cell: [0, 0, 0], rot: 0 }], residents: {} }, { groups: [group], residents: {} }).problems, ['unknown-piece']);
  const studio = basicById('studio');
  const two = { pieces: [{ key: studio.key, cell: [0, 0, 0], rot: 0 }], residents: { o1: PIECE_ID_BASE, o2: PIECE_ID_BASE } };
  const people = { o1: { rarity: 'common', status: 'collection' }, o2: { rarity: 'common', status: 'collection' } };
  assert.deepEqual(planProblems(two, { groups: [], residents: people }).problems, ['home-full']);
  assert.deepEqual(planProblems({ pieces: two.pieces, residents: { o1: PIECE_ID_BASE + 3 } }, { groups: [], residents: people }).problems, ['not-a-home']);
  assert.equal(ownedIdOf(residentKey(42)), 42);
  assert.equal(ownedIdOf('r1'), null);
});

test('plans: bad shapes are refused, unplaced residents dropped', () => {
  assert.equal(cleanPlan(null), null);
  assert.equal(cleanPlan({ pieces: [{ key: 'a', cell: [0, 0], rot: 0 }] }), null);
  assert.equal(cleanPlan({ pieces: [], residents: { r1: 1000 } }), null, 'only owned ids');
  const plan = cleanPlan({ pieces: [{ key: 'a', cell: [0, 0, 0], rot: 5 }], residents: { o1: 1000, o2: null } });
  assert.deepEqual(plan.residents, { o1: 1000 });
  assert.equal(plan.pieces[0].rot, 1);
  assert.equal(cleanFacts({ asked: 2, met: 3, hates: 0, happy: false, segments: 1 }), null, 'met over asked');
});

test('starter: the same seed gives the same starter; it fits its allowance, has room for exactly 2, and serves them', () => {
  const again = starterPlan(STARTER_SEEDS[0]);
  for (const seed of STARTER_SEEDS) {
    const plan = starterPlan(seed);
    assert.ok(plan, `starter for ${seed}`);
    const used = bricksUsed(plan.pieces);
    assert.ok(used <= ARCOLOGY_BASE_BRICKS - ARCOLOGY_STARTER_SPARE, `${used} Bricks leaves ${ARCOLOGY_BASE_BRICKS - used} spare`);
    const puzzle = arcologyPuzzle({ seed, groups: [], residents: [] });
    const modules = layoutModules(puzzle, planLayout(plan));
    assert.equal(modules.reduce((sum, instance) => sum + residentCapacity(instance), 0), 2);
    // Run F4D: the Core is the one source; the starter holds no tank or generator of its own
    const families = modules.map((instance) => instance.family);
    assert.equal(families.filter((entry) => entry === 'farm').length, 1, 'farm');
    for (const family of ['generator', 'tank']) assert.equal(families.filter((entry) => entry === family).length, 0, family);
    assert.deepEqual(plan.core, ARCOLOGY_CORE.cell);
    assert.equal(modules.filter((instance) => instance.hub).length, 1, 'one Core');
    // Two residents housed: both needs met on the drawn lines alone
    const residents = ['o1', 'o2'].map((id, index) => residentRecord(rollResident(seed + index, id, { amenities: [], others: [], names: [] }), null));
    const homes = modules.filter((instance) => residentCapacity(instance) > 0).flatMap((instance) => Array(residentCapacity(instance)).fill(instance.id));
    const scored = scorePuzzleLayout({ ...puzzle, residents }, planLayout({ ...plan, residents: { o1: homes[0], o2: homes[1] } }));
    assert.ok(scored.valid, String(scored.problems));
    for (const evaluation of scored.evaluations) assert.ok(evaluation.needs.every((need) => need.met), JSON.stringify(evaluation.needs));
  }
  assert.deepEqual(starterPlan(STARTER_SEEDS[0]), again);
  assert.notEqual(starterSeed(1, '2026-12-03'), starterSeed(1, '2026-12-04'));
});

test('departure: Commons need half their needs and wants, rounded down, at least 1; the others their temperament', () => {
  const facts = (met, asked, extra = {}) => ({ asked, met, hates: 0, happy: false, segments: 0, ...extra });
  assert.deepEqual([1, 2, 3, 4, 5].map(commonsNeed), [1, 1, 1, 2, 2]);
  assert.equal(staysOn('threshold', facts(2, 4)), true);
  assert.equal(staysOn('threshold', facts(1, 4)), false);
  assert.equal(staysOn('threshold', facts(1, 3)), true, 'half of 3 rounds down to 1');
  assert.equal(staysOn('threshold', facts(0, 3)), false);
  assert.equal(staysOn('threshold', facts(0, 1)), false, 'at least 1');
  assert.equal(staysOn('all-needs', facts(3, 3)), true);
  assert.equal(staysOn('all-needs', facts(2, 3)), false);
  assert.equal(staysOn('perfectly-happy', facts(3, 3)), false);
  assert.equal(staysOn('perfectly-happy', facts(3, 3, { happy: true })), true);
  assert.equal(staysOn('no-hates', facts(0, 3)), true);
  assert.equal(staysOn('no-hates', facts(3, 3, { hates: 1 })), false);
  assert.equal(staysOn('half-met', facts(1, 2)), true);
  assert.equal(staysOn('half-met', facts(1, 3)), false);
  const deployed = [{ key: 'o1', temperament: 'threshold', notice: false }, { key: 'o2', temperament: 'no-hates', notice: true }, { key: 'o3', temperament: 'all-needs', notice: false }];
  const byKey = { o1: facts(0, 4), o2: facts(4, 4), o3: facts(4, 4) };
  assert.deepEqual(newNotices(deployed, byKey), ['o1'], 'o2 already has one, o3 stays');
  assert.deepEqual(newNotices(deployed, byKey), newNotices(deployed, byKey), 'deterministic');
  // Facts count needs and wants; the meter comes from the same happiness as the Daily
  const evaluation = { needs: [{ met: true }, { met: false }], wants: [{ met: true }], hates: [{ triggered: true }], happy: false };
  assert.deepEqual(residentFacts(evaluation, 7), { asked: 3, met: 2, hates: 1, happy: false, segments: 5 });
  assert.equal(happiness(null).segments, 0);
});

test('skins: the same family and footprint only; ports and function stay, the look and accepting faces change', () => {
  const plain = pieceVariant({ family: 'housing', fp: '1x2', seed: 31 });
  const design = designOf(normalizeVariant({ family: 'housing', fp: '1x2', h: 1, seed: 77, mask: 0b0011, roof: false }));
  const worn = skinVariant(plain, design);
  assert.equal(worn.seed, plain.seed, 'the piece keeps its own seed');
  assert.equal(worn.sk, 77, 'the look comes from the design');
  assert.notEqual(variantKey(worn), variantKey(plain));
  assert.deepEqual(variantMounts(worn), variantMounts(plain), 'same ports');
  assert.deepEqual(powerRole(worn), powerRole(plain));
  assert.deepEqual(serviceOutput(worn), serviceOutput(plain));
  assert.equal(residentCapacity(worn), residentCapacity(plain));
  for (let side = 0; side < 4; side++) assert.equal(((design.faces >> side) & 1) === 1, sideType({ ...worn, rot: 0 }, side) === 'connector', `side ${side}`);
  assert.notDeepEqual(buildRecipe(worn).ops, buildRecipe(plain).ops, 'the body looks different');
  assert.equal(skinVariant(plain, { ...design, fp: '2x2' }), null);
  assert.equal(skinVariant(plain, { ...design, family: 'studio' }), null);
  // A group wears its skin on every copy; the tray offers the worn key
  const [group] = ownedGroups([{ id: 1, family: 'housing', fp: '1x2', seed: 31 }], { [variantKey(plain)]: 'd1' }, { d1: design });
  assert.equal(group.key, variantKey(worn));
  assert.equal(group.skin, 'd1');
});

test('verify tool: a stored filing re-scores to the claimed facts; an overstated claim is flagged', async () => {
  const { verifyFiling, updateSql } = await import('../tools/verify-arcology.js');
  const seed = STARTER_SEEDS[1];
  const plan = starterPlan(seed);
  const residents = [11, 12].map((id, index) => residentRecord(rollResident(seed + 9 + index, residentKey(id), { amenities: ['shop'], others: [], names: [] }), null));
  const rows = residents.map((record, index) => ({ id: 11 + index, data: JSON.stringify({ ...record, id: 'r1' }), rarity: 'common', temperament: 'threshold' }));
  const puzzle = arcologyPuzzle({ seed, groups: [], residents });
  const homes = layoutModules(puzzle, planLayout(plan)).filter((instance) => residentCapacity(instance) > 0).flatMap((instance) => Array(residentCapacity(instance)).fill(instance.id));
  const filed = { ...plan, residents: { o11: homes[0], o12: homes[1] } };
  const scored = scorePuzzleLayout(puzzle, planLayout(filed));
  const facts = Object.fromEntries(scored.evaluations.map((evaluation) => [evaluation.id, residentFacts(evaluation, happiness(evaluation).segments)]));
  const row = { user_id: 5, seed, filed: JSON.stringify(filed), facts: JSON.stringify(facts) };
  const good = verifyFiling(row, rows, []);
  assert.equal(good.verified, 1, JSON.stringify(good));
  const inflated = { ...facts, o11: { ...facts.o11, happy: !facts.o11.happy } };
  const bad = verifyFiling({ ...row, facts: JSON.stringify(inflated) }, rows, []);
  assert.equal(bad.verified, -1);
  assert.equal(bad.reason, 'facts-differ');
  assert.equal(verifyFiling({ ...row, facts: '{}' }, rows, []).verified, -1, 'missing claims');
  assert.equal(updateSql([{ userId: 5, verified: -1 }]), 'UPDATE arcologies SET verified = -1 WHERE user_id = 5;');
});

test('verify tool: a live filing with a piece past the Daily plinth scores on the Arcology plinth, and the plinth is put back', async () => {
  const { verifyFiling, designsFrom, planReport } = await import('../tools/verify-arcology.js');
  const { cellInPlinth } = await import('../js/core/grid.js');
  const live = JSON.parse(readFileSync(new URL('./fixtures/arcology-player2.json', import.meta.url), 'utf8'));
  const designs = designsFrom(live.designs);
  // Studio 1012 stands at [-2, 5], off the Daily plinth
  assert.equal(cellInPlinth(-2, 5), false);
  const verdict = verifyFiling(live.arcology, live.residents, live.pieces, designs);
  assert.equal(verdict.verified, 1, JSON.stringify(verdict.reason));
  assert.equal(cellInPlinth(-2, 5), false, 'the Daily plinth is back');
  const found = planReport({ seed: live.arcology.seed, planText: live.arcology.filed, factsText: live.arcology.facts, residentRows: live.residents, pieceRows: live.pieces, designs });
  assert.equal(found.valid, true);
  assert.equal(found.residents.length, 9);
  assert.equal(found.used, 86);
  assert.equal(found.capacity.services, 5);
});

test('starter fit: with shelter prices, ten players\' starters still leave at least 2 of the 20 Bricks spare', () => {
  for (let player = 1; player <= 10; player++) {
    const plan = starterPlan(starterSeed(player, '2026-12-03'));
    const used = bricksUsed(plan.pieces);
    assert.ok(ARCOLOGY_BASE_BRICKS - used >= ARCOLOGY_STARTER_SPARE, `player ${player}: ${used} Bricks`);
    assert.ok(used > 2 * ARCOLOGY_SHELTER_PER_SLOT, 'shelter is part of the starter price');
  }
});

// Ken, Run F4C: starters vary in housing family, layout, fillers and stair across players
test('starter variety: across 24 players both housing kinds show often, with and without a stair, in many mixes', async () => {
  const { basicByKey } = await import('../js/core/arcology.js');
  const mixes = [];
  for (let player = 1; player <= 24; player++) mixes.push(starterPlan(starterSeed(100000 + player * 7919, '2026-12-05')).pieces.map((piece) => basicByKey(piece.key).id));
  const studios = mixes.filter((ids) => ids.includes('studio')).length;
  assert.ok(studios >= 6 && mixes.length - studios >= 6, `${studios} of ${mixes.length} with two Studios`);
  const stairs = mixes.filter((ids) => ids.includes('stair')).length;
  assert.ok(stairs >= 4 && mixes.length - stairs >= 4, `${stairs} with a stair`);
  assert.ok(new Set(mixes.map((ids) => [...ids].sort().join())).size >= 10, 'many piece mixes');
});
