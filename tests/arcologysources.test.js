import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCOLOGY_SCRAPPY_SUPPLY, ARCOLOGY_SCRAPPY_BRICKS, ARCOLOGY_SOURCE_BRICKS, ARCOLOGY_WATER_SUPPLY, ARCOLOGY_POWER_SUPPLY, PIECE_ID_BASE } from '../js/config.js';
import { basicById, starterPlan, starterSeed } from '../js/core/arcology.js';
import { isScrappy, sourceUnits } from '../js/core/fx.js';
import { buildRecipe } from '../js/core/recipes.js';
import { variantMounts } from '../js/core/mounts.js';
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

test('scrappy sources: a makeshift look in the mesh only, ports from the plain piece', () => {
  for (const id of ['scrapsolar', 'scrapwater']) {
    const variant = basicById(id).variant;
    assert.ok(buildRecipe(variant, undefined, { dress: true }).ops.length > buildRecipe(variant, undefined, { dress: false }).ops.length, id);
    assert.ok(variantMounts(variant).length > 0, `${id} has a port`);
  }
  assert.ok(buildRecipe(basicById('water').variant, undefined, { dress: true }).ops.length > buildRecipe(basicById('water').variant, undefined, { dress: false }).ops.length, 'the water main looks different');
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
