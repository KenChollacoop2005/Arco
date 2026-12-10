import test from 'node:test';
import assert from 'node:assert/strict';
import { FAMILIES, FAMILY_IDS, normalizeVariant, rollExtraPorts, rollPassThrough } from '../js/core/catalog.js';
import { variantMounts } from '../js/core/mounts.js';
import { portSkin } from '../js/core/portview.js';
import { rolesOf } from '../js/core/water.js';
import { coreInstance } from '../js/core/arcology.js';
import { WATER_SOURCE_FAMILIES } from '../js/config.js';

const SEEDS = 4; // seeds tried per family, footprint and story count
const SOURCES = ['well', 'raincatcher']; // the only families that make water
const FULL_FACADE = 15; // every side a facade

// Every family, footprint and story count over a few seeds, with their rolled extras
function sampleVariants() {
  const variants = [];
  for (const family of FAMILY_IDS) {
    const entry = FAMILIES[family];
    for (const fp of entry.footprints) {
      for (let h = entry.minStories; h <= entry.maxStories; h++) {
        for (let index = 0; index < SEEDS; index++) {
          const seed = 7919 * (index + 1) + h;
          variants.push(normalizeVariant({ family, fp, h, seed, mask: FULL_FACADE, roof: index % 2 === 0, xp: rollExtraPorts(family, seed), pt: rollPassThrough(family, seed, FULL_FACADE) }));
        }
      }
    }
  }
  return variants;
}

test('only wells, rain catchers and the Arcology Core have water source ports or make water', () => {
  assert.deepEqual([...WATER_SOURCE_FAMILIES].sort(), [...SOURCES].sort());
  const seen = new Set();
  for (const variant of sampleVariants()) {
    const instance = { ...variant, id: 1, x: 0, y: 0, z: 0, rot: 0 };
    const skins = variantMounts(variant).map((port) => portSkin(port, instance));
    const makes = rolesOf(instance, null).some((role) => (role.kind === 'source' || role.kind === 'pump') && role.supply > 0);
    const source = SOURCES.includes(variant.family);
    if (skins.includes('water-source')) seen.add(variant.family);
    assert.equal(skins.includes('water-source') && !source, false, `${variant.family} ${variant.fp} h${variant.h} seed ${variant.seed} shows a water source port`);
    assert.equal(makes && !source, false, `${variant.family} ${variant.fp} h${variant.h} seed ${variant.seed} makes water`);
    assert.equal(variantMounts(variant).some((port) => port.roof && port.type === 'water-out'), false, `${variant.family} has no roof gutter`);
  }
  assert.deepEqual([...seen].sort(), [...SOURCES].sort(), 'wells and rain catchers show source ports');
  const core = coreInstance([0, 0]);
  assert.ok(variantMounts(core).some((port) => portSkin(port, core) === 'water-source'), 'the Arcology Core shows a water source port');
});

test('housing gutters are plain water inlets; tanks, pumps and springs show plain outlets', () => {
  for (const variant of sampleVariants()) {
    const instance = { ...variant, id: 1, x: 0, y: 0, z: 0, rot: 0 };
    const ports = variantMounts(variant);
    if (['housing', 'studio', 'penthouse', 'shacks', 'flared'].includes(variant.family)) assert.equal(ports.some((port) => port.type === 'water-out' && !port.pass), false, `${variant.family} has no water outlet of its own`);
    if (['tank', 'pumptank', 'pumproom', 'smallpump', 'plant', 'spring'].includes(variant.family)) {
      for (const port of ports.filter((entry) => entry.type === 'water-out')) assert.equal(portSkin(port, instance), 'water-out', `${variant.family} outlet looks plain`);
    }
  }
});

test('the Arcology basic tank is a paid source in the Arcology only; other tanks make none there', async () => {
  const { basicById, withArcologyRules } = await import('../js/core/arcology.js');
  const { ARCOLOGY_HIGH_SUPPLY } = await import('../js/config.js');
  const basic = { ...basicById('water').variant, id: 2, x: 2, y: 0, z: 0, rot: 0 };
  const owned = { ...normalizeVariant({ family: 'tank', fp: '1x1', h: 1, seed: 7919, mask: FULL_FACADE }), id: 3, x: -2, y: 0, z: 0, rot: 0 };
  const supplyOf = (instance) => rolesOf(instance, null).filter((role) => role.kind === 'source').reduce((sum, role) => sum + role.supply, 0);
  assert.equal(supplyOf(basic), 0, 'outside the Arcology it makes no water');
  const [ruledBasic, ruledOwned] = withArcologyRules([{ ...basic }, { ...owned }]);
  assert.equal(supplyOf(ruledBasic), ARCOLOGY_HIGH_SUPPLY, 'Run H1 (Ken): the water main is the high tier');
  assert.equal(supplyOf(ruledOwned), 0);
  assert.ok(variantMounts(basic).some((port) => portSkin(port, basic) === 'water-source'), 'the basic tank shows a source port');
  assert.equal(variantMounts(owned).some((port) => portSkin(port, owned) === 'water-source'), false);
});

test('Arcology lines from old gutter outlets are taken out, listed, and rejoined where the planner can', async () => {
  const { basicById, cleanPlan } = await import('../js/core/arcology.js');
  const { migrateGutters } = await import('../js/core/portmigrate.js');
  const { instanceMounts } = await import('../js/core/mounts.js');
  const { PIECE_ID_BASE, ARCOLOGY_PLAN_PORTS } = await import('../js/config.js');
  const home = basicById('home');
  const pieces = [{ key: home.key, cell: [1, 0, 0], rot: 0 }, { key: home.key, cell: [2, 0, 0], rot: 0 }];
  const first = instanceMounts({ ...home.variant, id: PIECE_ID_BASE, x: 1, y: 0, z: 0, rot: 0 });
  const second = instanceMounts({ ...home.variant, id: PIECE_ID_BASE + 1, x: 2, y: 0, z: 0, rot: 0 });
  const inlets = (ports) => ports.filter((port) => port.type === 'water-in').sort((one, two) => one.position[2] - two.position[2]);
  const gutter = inlets(first).at(-1);
  const inlet = inlets(second)[0];
  const line = { type: 'water', a: { module: gutter.module, index: gutter.index }, b: { module: inlet.module, index: inlet.index } };
  const plan = cleanPlan({ pieces, residents: {}, wires: { connections: [line], cuts: [] }, core: [0, 0], ports: ARCOLOGY_PLAN_PORTS });
  assert.ok(plan, 'plan reads');
  const result = migrateGutters(plan, 1);
  assert.deepEqual(result.removed, [{ a: PIECE_ID_BASE, b: PIECE_ID_BASE + 1, type: 'water' }]);
  assert.equal(result.plan.wires.connections.some((kept) => kept.a.module === line.a.module && kept.a.index === line.a.index), false, 'the gutter line is gone');
  assert.ok(result.dropped.length === 0 ? result.redrawn > 0 : result.dropped.length === 1, 'rejoined, or listed as dropped');
  const again = migrateGutters(result.plan, 1);
  assert.deepEqual(again.removed, [], 'a second run changes nothing');
});

test('puzzle answers planned under the water rule add only wells and rain catchers, and stand in physics when the static check passes', async () => {
  const { generate } = await import('../js/core/generator.js');
  const { runChecks } = await import('../js/core/checks.js');
  const { simulate } = await import('../js/core/physics.js');
  const { getRapier } = await import('./helpers.js');
  const { PUZZLE_ANSWER, PUZZLE_MAX_PIECES } = await import('../js/config.js');
  const RAPIER = await getRapier();
  const ADDED = ['pumproom', 'pumptank']; // pieces only the old planner adds
  const seeds = ['arco', 'habitat', 'nakagin', 'k7m2qp', 'barbican', 'trellick', 'x9', 'blacksburg'];
  let checked = 0;
  for (const seed of seeds) {
    const options = { seed, scale: 'block', ...PUZZLE_ANSWER, cap: PUZZLE_MAX_PIECES };
    const ruled = generate(options).modules;
    const old = generate({ ...options, waterRule: false }).modules;
    const count = (modules, family) => modules.filter((instance) => instance.family === family).length;
    for (const family of ADDED) assert.ok(count(ruled, family) <= count(old, family), `${seed} adds no ${family}`);
    if (runChecks(ruled).stability !== 'pass') continue;
    checked++;
    assert.deepEqual(simulate(RAPIER, ruled).fallen, [], `${seed} physics`);
  }
  assert.ok(checked > 0);
});
