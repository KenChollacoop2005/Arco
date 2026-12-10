import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCOLOGY_SCRAPPY_SUPPLY, ARCOLOGY_SCRAPPY_BRICKS, ARCOLOGY_SOURCE_BRICKS, ARCOLOGY_WATER_SUPPLY, ARCOLOGY_POWER_SUPPLY, PIECE_ID_BASE } from '../js/config.js';
import { basicById, starterPlan, starterSeed, coreInstance } from '../js/core/arcology.js';
import { isScrappy, sourceUnits } from '../js/core/fx.js';
import { buildRecipe } from '../js/core/recipes.js';
import { variantMounts, structureMounts } from '../js/core/mounts.js';
import { checkPlacement } from '../js/core/placement.js';
import { worldFromModules } from '../js/core/grid.js';
import { refundPlan } from '../tools/refund-sources.js';

const arc = { supply: { water: ARCOLOGY_WATER_SUPPLY, power: ARCOLOGY_POWER_SUPPLY }, slot: { water: 1, power: 1 } };
const withArc = (variant) => ({ ...variant, fx: { arc } });

test('scrappy sources: 1 unit each for 3 Bricks; the generator room and water main are 3 units for 14', () => {
  const solar = basicById('scrapsolar');
  const catcher = basicById('scrapwater');
  assert.deepEqual([solar.bricks, catcher.bricks], [ARCOLOGY_SCRAPPY_BRICKS, ARCOLOGY_SCRAPPY_BRICKS]);
  assert.equal(ARCOLOGY_SCRAPPY_BRICKS, 3);
  assert.ok(isScrappy(solar.variant) && isScrappy(catcher.variant));
  assert.equal(ARCOLOGY_SCRAPPY_SUPPLY, 1);
  assert.deepEqual([basicById('power').bricks, basicById('water').bricks], [14, 14]);
  assert.deepEqual([ARCOLOGY_SOURCE_BRICKS.power, ARCOLOGY_WATER_SUPPLY.tank, ARCOLOGY_POWER_SUPPLY.generator], [14, 3, 3]);
  assert.equal(isScrappy(basicById('power').variant), false);
});

test('Arcology sources: each has its own body, not the family look; the generator room and water main have 3 outlets, scrappy ones 1', () => {
  const counts = { power: ['power', 3], water: ['water-out', 3], scrapsolar: ['power', 1], scrapwater: ['water-out', 1] };
  for (const [id, [type, count]] of Object.entries(counts)) {
    const variant = basicById(id).variant;
    const ports = variantMounts(variant);
    assert.equal(ports.length, count, `${id} ports`);
    assert.ok(ports.every((port) => port.type === type), `${id} ports are ${type}`);
    assert.equal(new Set(ports.map((port) => port.side)).size, count, `${id} one outlet per side`);
    if (id === 'power') continue;
    const family = buildRecipe({ ...variant, seed: variant.seed + 1 }).ops;
    assert.notDeepEqual(buildRecipe(variant).ops.map((op) => op.group).sort(), family.map((op) => op.group).sort(), `${id} is a new module`);
  }
});

test('scrappy sources: the look changes with where the piece is placed, its ports never move', () => {
  for (const id of ['scrapsolar', 'scrapwater']) {
    const variant = basicById(id).variant;
    const looks = new Set();
    for (let lk = 1; lk <= 12; lk++) {
      looks.add(JSON.stringify(buildRecipe({ ...variant, lk }).ops));
      assert.deepEqual(variantMounts({ ...variant, lk }), variantMounts(variant), `${id} look ${lk} keeps its port`);
    }
    assert.ok(looks.size >= 10, `${id} has ${looks.size} looks in 12 placements`);
  }
});

test('the water main sits only on the plinth in the Arcology', () => {
  const variant = basicById('water').variant;
  const world = worldFromModules([{ ...variant, id: 2, x: 0, y: 0, z: 0, rot: 0, mask: 15 }]);
  assert.equal(checkPlacement(worldFromModules([]), { ...variant, id: 1, x: 0, y: 0, z: 0, rot: 0 }, { arcology: true }).ok, true);
  assert.equal(checkPlacement(world, { ...variant, id: 1, x: 0, y: 0, z: 1, rot: 0 }, { arcology: true }).reason, 'Plinth only');
});

test('refund tool: takes out the generator room and water main, drops their lines, keeps homes and ids in step', () => {
  const plan = starterPlan(starterSeed(2, '2026-12-07'));
  const generator = { key: basicById('power').key, cell: [4, 4, 0], rot: 0 };
  const pieces = [generator, ...plan.pieces];
  const homeId = PIECE_ID_BASE + 1;
  const wires = { connections: [{ a: { module: PIECE_ID_BASE, index: 0 }, b: { module: homeId, index: 0 }, type: 'power' }, { a: { module: 1, index: 1 }, b: { module: homeId, index: 1 }, type: 'power' }], cuts: [] };
  const raw = { ...plan, pieces, residents: { o5: homeId }, wires, core: [0, 0], ports: 3 };
  const result = refundPlan(raw);
  assert.equal(result.removed, 1);
  assert.equal(result.lines, 1);
  assert.equal(result.bricks, 14);
  assert.deepEqual(result.plan.pieces, plan.pieces);
  assert.equal(result.plan.residents.o5, homeId - 1);
  assert.deepEqual(result.plan.wires.connections.map((line) => [line.a.module, line.b.module]), [[1, homeId - 1]]);
});

// Ken: a scrappy solar on a roof kept losing its port to the roof under it
test('a scrappy solar keeps its port when it stands on a home, a studio or the plinth', () => {
  for (const under of ['home', 'studio', null]) {
    for (const rot of [0, 1, 2, 3]) {
      const below = under ? [{ ...basicById(under).variant, id: PIECE_ID_BASE, x: 3, y: 2, z: 0, rot: 0 }] : [];
      const solar = { ...basicById('scrapsolar').variant, id: PIECE_ID_BASE + 1, x: 3, y: 2, z: under ? 1 : 0, rot };
      const ports = structureMounts([coreInstance([0, 0]), ...below, solar]).filter((port) => port.module === solar.id);
      assert.ok(ports.length > 0 && ports.every((port) => port.active), `${under || 'plinth'} turn ${rot}`);
    }
  }
});
