import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCOLOGY_CORE, ARCOLOGY_CORE_SUPPLY, ARCOLOGY_WATER_SUPPLY, ARCOLOGY_POWER_SUPPLY, ARCOLOGY_HIGH_SUPPLY, ARCOLOGY_SLOT_DEMAND, POWER_SUPPLY, POWER_DEMAND, WATER_SOURCES,
  DEMAND_PER_MODULE, PIECE_ID_BASE, HOME_DEMAND_FLOOR, SPECIAL_MODULES,
} from '../js/config.js';
import {
  coreInstance, basicById, arcologyPuzzle, starterPlan, knownPart, planLayout, cleanPlan, migratePlan, withArcologyRules, effectsSpec, planModules, coreCellOf, isCore,
} from '../js/core/arcology.js';
import { scorePuzzleLayout, layoutModules, validateLayout } from '../js/core/puzzle.js';
import { computeEffects } from '../js/core/perkeffects.js';
import { attachFx } from '../js/core/fx.js';
import { powerRole } from '../js/core/power.js';
import { serviceBase } from '../js/core/wiring.js';
import { structureResults } from '../js/core/residents.js';
import { prewire, keepPassing } from '../js/core/prewire.js';
import { createBuild } from '../js/core/build.js';
import { residentCapacity, normalizeVariant } from '../js/core/catalog.js';
import { variantMounts } from '../js/core/mounts.js';
import { supplyTotals } from '../js/core/services.js';
import { coreRows, coreSql, jsonOf } from '../tools/add-core.js';
import { upgradePlan } from '../js/core/portmigrate.js';
import { variantKey } from '../js/core/grid.js';

const SEED = 'arcology:7'; // seed text for planner rolls
const place = (id, moduleId, cellX, cellY, level = 0) => ({ ...basicById(id).variant, id: moduleId, x: cellX, y: cellY, z: level, rot: 0 });
const resident = (id) => ({ id, name: id, needs: ['water', 'power'], wants: [], hates: [], dream: null, rarity: 'common' });
const variantOnly = ({ id, x, y, z, rot, ...variant }) => variant;

// Drawn lines the planner offers on a structure, under the Arcology's rules
function drawnLines(modules) {
  const ruled = withArcologyRules(modules.map((instance) => ({ ...instance })));
  const base = serviceBase(ruled);
  withArcologyRules(base.modules);
  return { ruled, base, wires: keepPassing(base, prewire(base, structureResults(ruled, SEED, {}, { base }).services, SEED)) };
}
const servicesOf = (modules, wires) => {
  const ruled = withArcologyRules(modules.map((instance) => ({ ...instance })));
  return structureResults(ruled, SEED, {}, { wiring: wires, auto: false, decor: false }).services;
};

// Three 2 room Homes round the Core, clear of its port side: 6 slots asked of a Core that supplies 4
const THREE_HOMES = [coreInstance(), place('home', 1000, 0, -1), place('home', 1001, 0, 1), place('home', 1002, -1, 0)];

test('core: a fixed one story hub with one water out and one power port on its port side; it supplies 4 of each, never more', () => {
  const core = coreInstance();
  assert.equal(core.id, ARCOLOGY_CORE.id);
  assert.ok(isCore(core));
  assert.equal(normalizeVariant(variantOnly(core)).hub, 1, 'the marker survives normalising');
  assert.equal(normalizeVariant({ family: 'housing', fp: '1x1', h: 1, seed: 1, hub: 1 }).hub, undefined, 'only a core may be the Core');
  const ports = variantMounts(variantOnly(core));
  assert.equal(core.h, 1);
  assert.deepEqual(ports.map((port) => port.type), ['water-out', 'power']);
  assert.ok(ports.every((port) => port.side === 0), 'both ports face the starting scene');
  assert.deepEqual(powerRole(core), { kind: 'source', supply: ARCOLOGY_CORE_SUPPLY.power, reach: POWER_SUPPLY.generator[1] });
  const { wires } = drawnLines(THREE_HOMES);
  const services = servicesOf(THREE_HOMES, wires);
  for (const need of ['water', 'power']) {
    const source = services[need].sources[core.id];
    assert.equal(source.supply, ARCOLOGY_CORE_SUPPLY[need], need);
    assert.ok(source.sent <= source.supply, `${need} sent ${source.sent}`);
    const reports = Object.values(services[need].consumers);
    assert.ok(reports.reduce((sum, report) => sum + report.received, 0) <= ARCOLOGY_CORE_SUPPLY[need], `${need} handed out`);
    assert.ok(reports.some((report) => report.status !== 'full'), `${need}: some home goes short`);
    const totals = supplyTotals(services)[need];
    assert.equal(totals.needed, 3 * 2 * ARCOLOGY_SLOT_DEMAND[need]);
    assert.equal(totals.supply, ARCOLOGY_CORE_SUPPLY[need]);
  }
});

test('supply: a home short of water or power has that need unmet; the Arcology scores it on the shared puzzle rules', () => {
  const pieces = THREE_HOMES.slice(1).map((instance) => ({ key: basicById('home').key, cell: [instance.x, instance.y, 0], rot: 0 }));
  const { wires } = drawnLines(THREE_HOMES);
  const residents = ['o1', 'o2', 'o3'].map(resident);
  const owned = Object.fromEntries(residents.map((entry) => [entry.id, { rarity: 'common', perks: null }]));
  const puzzle = arcologyPuzzle({ seed: 7, groups: [], residents, effects: effectsSpec([], owned) });
  const layout = planLayout({ pieces, residents: { o1: PIECE_ID_BASE, o2: PIECE_ID_BASE + 1, o3: PIECE_ID_BASE + 2 }, wires });
  const scored = scorePuzzleLayout(puzzle, layout);
  assert.ok(scored.valid, String(scored.problems));
  const met = (need) => scored.evaluations.filter((evaluation) => evaluation.needs.find((entry) => entry.id === need).met).length;
  // 4 units feed at most two 2 room Homes in full
  for (const need of ['water', 'power']) assert.ok(met(need) <= 2, `${need} met for ${met(need)}`);
  // Two residents sharing one Home, its water drawn to it alone: both fully served
  const toShared = { ...wires, connections: wires.connections.filter((line) => line.type !== 'water' || line.b.module === PIECE_ID_BASE + 1) };
  const shared = scorePuzzleLayout(puzzle, planLayout({ pieces, residents: { o1: PIECE_ID_BASE + 1, o2: PIECE_ID_BASE + 1 }, wires: toShared }));
  const housed = shared.evaluations.filter((evaluation) => evaluation.home !== null);
  assert.ok(housed.every((evaluation) => evaluation.needs.every((need) => need.met)), JSON.stringify(housed.map((evaluation) => evaluation.needs)));
});

test('arcology rules: fixed units per source and per resident slot; the Daily, Infinite and Sandbox keep their own', () => {
  const modules = [place('home', 1000, 0, 0), place('power', 1001, 1, 0), { ...normalizeVariant({ family: 'turbine', fp: '1x1', h: 2, seed: 3 }), id: 1002, x: 2, y: 0, z: 0, rot: 0 }];
  // Daily and Sandbox: no effects at all
  assert.equal(powerRole(modules[0]).demand, POWER_DEMAND.housing);
  assert.equal(powerRole(modules[1]).supply, POWER_SUPPLY.generator[0]);
  // Infinite: effects without the Arcology's rules
  const infinite = attachFx(modules.map((instance) => ({ ...instance })), computeEffects({ modules, arcology: false }));
  assert.equal(infinite[0].fx.arc, null);
  assert.equal(powerRole(infinite[0]).demand, POWER_DEMAND.housing);
  assert.equal(powerRole(infinite[1]).supply, POWER_SUPPLY.generator[0]);
  // Arcology: a 2 room Home needs 2 of each, a generator gives 2, a turbine 3 on any floor
  const arcology = withArcologyRules(modules.map((instance) => ({ ...instance })));
  assert.equal(powerRole(arcology[0]).demand, residentCapacity(arcology[0]) * ARCOLOGY_SLOT_DEMAND.power);
  assert.equal(powerRole(arcology[1]).supply, ARCOLOGY_HIGH_SUPPLY, 'Run H1 (Ken): the generator room is the high tier');
  assert.equal(powerRole(arcology[2]).supply, ARCOLOGY_POWER_SUPPLY.turbine);
  // Ken, Run T6B: height adds 10% of the piece's own output per floor above the plinth (floor 4: +30%, 3.9 rounded down to a quarter)
  assert.equal(powerRole({ ...arcology[2], z: 3 }).supply, 3.75, 'height adds a share of its own output in the Arcology');
  // Water: a tank gives 2, a Home asks 1 per slot, an open roof sheds nothing
  const water = [place('water', 1000, 0, 0), place('home', 1001, 1, 0)];
  const daily = structureResults(water.map((instance) => ({ ...instance })), SEED, {}, { decor: false }).services.water;
  assert.equal(daily.nodes.find((node) => node.module === 1000).supply, WATER_SOURCES.tank[0]);
  assert.equal(daily.consumers[1001].demand, DEMAND_PER_MODULE.housing);
  const ruled = structureResults(withArcologyRules(water.map((instance) => ({ ...instance }))), SEED, {}, { decor: false }).services.water;
  assert.equal(ruled.nodes.find((node) => node.module === 1000).supply, ARCOLOGY_HIGH_SUPPLY, 'Run H1 (Ken): the water main is the high tier');
  assert.equal(ruled.consumers[1001].demand, 2 * ARCOLOGY_SLOT_DEMAND.water);
  assert.ok(!ruled.nodes.some((node) => node.module === 1001 && node.kind === 'source'), 'no roof gutter supply');
});

test('perks on supply: Frugal and Water Saver cut a home\'s need, never under the floor; the Alchemist adds to the Core; a Guardian needs more', () => {
  const home = place('home', 1000, 1, 0);
  const modules = [coreInstance(), home];
  const effectsWith = (id, values) => computeEffects({ modules, arcology: true, residents: [{ key: 'o1', home: home.id, rarity: 'common', perks: { perks: [{ id, values }] }, wants: [] }] });
  const demandOf = (effects, need) => {
    const ruled = attachFx(modules.map((instance) => ({ ...instance })), effects);
    return structureResults(ruled, SEED, effects.extra, { decor: false }).services[need].consumers[home.id].demand;
  };
  const plain = computeEffects({ modules, arcology: true });
  assert.equal(demandOf(plain, 'power'), 2);
  assert.equal(demandOf(effectsWith('frugal', { power: 0.5 }), 'power'), 1.5);
  assert.equal(demandOf(effectsWith('watersaver', { water: 0.75 }), 'water'), 1.25);
  assert.equal(demandOf(effectsWith('frugal', { power: 5 }), 'power'), HOME_DEMAND_FLOOR, 'a home never needs less than the floor');
  assert.equal(demandOf(effectsWith('guardian', { wards: 1 }), 'power'), 3);
  // The Alchemist beside the Core: its water supply rises
  const alchemist = effectsWith('alchemist', { supply: 1, farms: 2 });
  const ruled = attachFx(modules.map((instance) => ({ ...instance })), alchemist);
  const core = structureResults(ruled, SEED, alchemist.extra, { decor: false }).services.water.sources[ARCOLOGY_CORE.id];
  assert.equal(core.supply, ARCOLOGY_CORE_SUPPLY.water + 1);
});

test('the Core cannot be moved, removed or cleared, and a plan cannot move it', () => {
  const core = coreInstance();
  const build = createBuild([core, place('home', 1000, 1, 0)], { cap: Infinity });
  build.setRules({ locked: new Set([core.id]), keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true });
  assert.equal(build.lift(core.id).ok, false);
  assert.equal(build.remove([core.id]).ok, false);
  build.clear();
  assert.deepEqual(build.modules.map((instance) => instance.id), [core.id]);
  // The scorer refuses a layout that moves or takes out the Core
  const puzzle = arcologyPuzzle({ seed: 7, groups: [], residents: [] });
  assert.deepEqual(puzzle.site.map((instance) => instance.id), [ARCOLOGY_CORE.id]);
  assert.ok(validateLayout(puzzle, { pieces: [], residents: {}, site: { [core.id]: { cell: [2, 2, 0], rot: 0 } } }).problems.includes('anchor-moved'));
  assert.ok(validateLayout(puzzle, { pieces: [], residents: {}, site: { [core.id]: null } }).problems.includes('anchor-moved'));
  // A piece on the Core's cell is refused
  const onCore = validateLayout(puzzle, { pieces: [{ key: basicById('block').key, cell: [0, 0, 0], rot: 0 }], residents: {} });
  assert.equal(onCore.ok, false);
  assert.ok(onCore.problems.includes('site-broken'), String(onCore.problems));
  // A plan keeps a Core cell on the plinth only
  assert.deepEqual(cleanPlan({ pieces: [], core: [1, -2] }).core, [1, -2]);
  assert.equal(cleanPlan({ pieces: [], core: [40, 0] }), null);
  assert.equal(cleanPlan({ pieces: [], core: [0.5, 0] }), null);
  assert.equal(coreCellOf(cleanPlan({ pieces: [] })), null, 'a plan from before the Core has none');
  assert.equal(planModules({ pieces: [], core: [2, 1] }).filter(isCore).length, 1);
});

test('loading a plan keeps its lines to the Core; a piece the tray no longer knows takes only its own lines', () => {
  const plan = starterPlan(3457895504);
  const touchesCore = (wires) => wires.connections.filter((line) => line.a.module === ARCOLOGY_CORE.id || line.b.module === ARCOLOGY_CORE.id);
  assert.ok(touchesCore(plan.wires).length > 0, 'the starter draws from the Core');
  const all = knownPart(plan, new Set(plan.pieces.map((piece) => piece.key)));
  assert.deepEqual(all.wires, plan.wires);
  const dropped = plan.pieces.length - 1;
  const known = new Set(plan.pieces.filter((piece, index) => index !== dropped).map((piece) => piece.key));
  const part = knownPart({ ...plan, pieces: plan.pieces.map((piece, index) => (index === dropped ? { ...piece, key: 'gone:1x1:1:1:15:0' } : piece)) }, known);
  assert.equal(part.pieces.length, dropped);
  const lost = PIECE_ID_BASE + dropped;
  assert.deepEqual(touchesCore(part.wires), touchesCore(plan.wires).filter((line) => line.a.module !== lost && line.b.module !== lost));
});

// A basic piece as it was before Run F4E: the Home took ports on all four facades
const oldBasic = (id) => {
  const { ps, ...variant } = basicById(id).variant;
  return { variant, key: variantKey(variant) };
};

// An Arcology from before the Core: the old starter (filler, tank on it, Home, farm, generator) with its drawn lines, then a tank the player added
function olderPlan() {
  const build = createBuild([], { cap: Infinity });
  build.setRules({ keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true });
  for (const [id, cellX, cellY] of [['block', 0, 0], ['water', 0, 0], ['home', 0, 1], ['farm', -1, 0], ['power', 1, 0], ['water', 3, 3]]) {
    const ghost = build.ghostCell(oldBasic(id).variant, cellX, cellY, 0);
    assert.ok(ghost.ok && build.place(ghost.instance).ok, id);
  }
  const modules = build.modules.slice(0, 5);
  const base = serviceBase(modules);
  const wires = keepPassing(base, prewire(base, structureResults(modules, SEED, {}, { base }).services, SEED));
  const pieces = build.modules.slice().sort((first, second) => first.id - second.id).map((instance) => ({ key: oldBasic(['block', 'water', 'home', 'farm', 'power', 'water'][instance.id - PIECE_ID_BASE]).key, cell: [instance.x, instance.y, instance.z], rot: 0 }));
  return { pieces, residents: { o1: PIECE_ID_BASE + 2, o2: PIECE_ID_BASE + 2 }, wires, skins: {} };
}

test('migration: the Core joins an older Arcology, the starter\'s tank and generator go, their lines come from the Core, the rest stays', () => {
  const before = olderPlan();
  assert.ok(before.wires.connections.length > 0, 'the old starter had drawn lines');
  const result = upgradePlan(before, 7);
  assert.ok(result, 'migrated');
  assert.deepEqual(result.removed, [1, 4], 'the first tank and the generator');
  assert.deepEqual(result.missed, []);
  const plan = result.plan;
  assert.equal(plan.pieces.length, before.pieces.length - 2);
  assert.ok(plan.pieces.some((piece) => piece.key === basicById('water').key && piece.cell.join() === '3,3,0'), 'the player\'s own tank stays');
  assert.deepEqual(plan.residents, { o1: PIECE_ID_BASE + 1, o2: PIECE_ID_BASE + 1 }, 'residents follow their Home');
  assert.ok(plan.wires.connections.some((line) => line.a.module === ARCOLOGY_CORE.id || line.b.module === ARCOLOGY_CORE.id));
  assert.ok(plan.wires.connections.every((line) => [line.a.module, line.b.module].every((id) => id === ARCOLOGY_CORE.id || (id >= PIECE_ID_BASE && id < PIECE_ID_BASE + plan.pieces.length))), 'no line to a removed piece');
  // The Core stands on a free cell and the plan still scores; the Home is fully served
  const residents = ['o1', 'o2'].map(resident);
  const puzzle = arcologyPuzzle({ seed: 7, groups: [], residents, effects: effectsSpec([], { o1: { rarity: 'common' }, o2: { rarity: 'common' } }), core: plan.core });
  const scored = scorePuzzleLayout(puzzle, planLayout(plan));
  assert.ok(scored.valid, String(scored.problems));
  for (const evaluation of scored.evaluations) assert.ok(evaluation.needs.every((need) => need.met), JSON.stringify(evaluation.needs));
  assert.equal(layoutModules(puzzle, planLayout(plan)).filter(isCore).length, 1);
  // Running it again changes nothing
  assert.deepEqual(migratePlan(plan, 7).plan, plan);
});

test('add-core tool: one guarded UPDATE per plan without the Core; wrangler output read past its upload steps', () => {
  const plan = olderPlan();
  const rows = coreRows([{ user_id: 4, seed: 7, draft: JSON.stringify(plan), filed: null }]);
  assert.equal(Object.keys(rows[0].plans).length, 1);
  const sql = coreSql(rows);
  assert.equal(sql.split('\n').length, 1);
  assert.match(sql, /^UPDATE arcologies SET draft = '.*' WHERE user_id = 4 AND json_extract\(draft, '\$\.core'\) IS NULL;$/);
  assert.equal(coreSql(coreRows([{ user_id: 5, seed: 7, draft: JSON.stringify({ ...plan, core: [0, 0] }), filed: null }])), '');
  assert.deepEqual(jsonOf('Checking if file needs uploading\n[{"results":[]}]'), [{ results: [] }]);
});

test('sources: a rain catcher capping a Home and a wind turbine each serve it with one drawn line; a twin turbine gives more', () => {
  const variant = (family, h) => normalizeVariant({ family, fp: '1x1', h, seed: 11 });
  const modules = [
    place('home', 1000, 3, 0),
    { ...variant('turbine', 2), id: 1001, x: 5, y: 0, z: 0, rot: 0 },
    { ...variant('raincatcher', 1), id: 1002, x: 3, y: 0, z: 1, rot: 0 },
  ];
  const { wires } = drawnLines(modules);
  for (const type of ['water', 'power']) assert.ok(wires.connections.some((line) => line.type === type), `${type} line drawn`);
  const services = servicesOf(modules, wires);
  for (const need of ['water', 'power']) assert.equal(services[need].consumers[1000].status, 'full', need);
  assert.equal(services.water.sources[1002].supply, ARCOLOGY_WATER_SUPPLY.rain);
  assert.equal(services.power.sources[1001].supply, ARCOLOGY_POWER_SUPPLY.turbine);
  // An owned Rare turbine that rolled the twin special adds its own units on top
  const info = (id) => (id === 1001 ? { owned: true, rarity: 'rare', seed: 11, special: 'twinturbine' } : { owned: false });
  const twin = attachFx(modules.map((instance) => ({ ...instance })), computeEffects({ modules, info, arcology: true }));
  assert.equal(powerRole(twin[1]).supply, ARCOLOGY_POWER_SUPPLY.turbine + SPECIAL_MODULES.twinturbine.supply.rare);
});
