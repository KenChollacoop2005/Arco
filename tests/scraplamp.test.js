import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCOLOGY_TRAY_ORDER, SCRAP_LAMP } from '../js/config.js';
import { normalizeVariant } from '../js/core/catalog.js';
import { basicById, brickCost } from '../js/core/arcology.js';
import { variantMounts } from '../js/core/mounts.js';
import { powerRole } from '../js/core/power.js';
import { lightPlan } from '../js/core/lights.js';
import { buildRecipe } from '../js/core/recipes.js';
import { analyze } from '../js/core/analysis.js';
import { walkingNetwork } from '../js/core/walking.js';
import { evaluateResidents } from '../js/core/residents.js';

// Run T6C, step 0g3: a crude light for the Arcology's Basic tab
const lamp = (id, x, y, z = 0, lk = 3) => ({ ...basicById('scraplamp').variant, lk, id, x, y, z, rot: 0 });
const house = (id, x, y) => ({ ...normalizeVariant({ family: 'housing', fp: '1x1', h: 1, seed: 3, mask: 15, roof: false }), id, x, y, z: 0, rot: 0 });

test('the Scrappy lamp sits in the Basic tab after the supply pieces and costs 2 Bricks', () => {
  const order = ARCOLOGY_TRAY_ORDER;
  assert.equal(order.indexOf('scraplamp'), order.indexOf('water') + 1);
  assert.equal(basicById('scraplamp').tab, 'basic', 'Basic tab, not Decor');
  assert.equal(brickCost(basicById('scraplamp').variant), SCRAP_LAMP.bricks);
  assert.equal(SCRAP_LAMP.bricks, 2);
});

test('it needs 0.5 power through one power in, low on its generator box', () => {
  assert.deepEqual(powerRole(lamp(1, 0, 0)), { kind: 'consumer', demand: 0.5 });
  for (const lk of [1, 2, 3, 4, 5, 6]) {
    const ports = variantMounts(lamp(1, 0, 0, 0, lk));
    assert.equal(ports.length, 1);
    assert.equal(ports[0].type, 'power');
    assert.equal(ports[0].capacity, 1);
    assert.ok(ports[0].position[2] < 6, 'on the box, not up the pole');
    assert.equal(buildRecipe(lamp(1, 0, 0, 0, lk)).anchors.lamps.length, 1, 'one bulb');
  }
});

test('lit only with power, it reaches the four modules beside it and no diagonals', () => {
  const modules = [lamp(1, 0, 0)];
  const powered = { power: { consumers: { 1: { received: 0.5, demand: 0.5 } } } };
  const plan = lightPlan(modules, powered);
  assert.equal(plan.sources.length, 1);
  assert.equal(plan.sources[0].lit, true);
  const ground = plan.cells.filter((cell) => cell[2] === 0).map((cell) => cell.slice(0, 2).join(',')).sort();
  assert.deepEqual(ground, ['-1,0', '0,-1', '0,0', '0,1', '1,0']);
  const dark = lightPlan(modules, { power: { consumers: { 1: { received: 0, demand: 0.5 } } } });
  assert.equal(dark.sources[0].lit, false);
  assert.equal(dark.cells.length, 0);
});

test('a home beside it counts as lit, and anyone who hates noise hears its generator', () => {
  const modules = [house(1, 0, 0), lamp(2, 1, 0)];
  const lights = lightPlan(modules, { power: { consumers: { 2: { received: 0.5, demand: 0.5 } } } });
  const resident = { id: 'a', name: 'Test', looks: 1, needs: [], wants: [{ id: 'lit' }], hates: [{ id: 'noise' }], dream: null, start: null };
  const judged = evaluateResidents(modules, { services: {}, analysis: analyze(modules), walking: walkingNetwork(modules), lights }, [resident], { a: 1 })[0];
  assert.equal(judged.wants[0].met, true, 'lit by the lamp next door');
  assert.equal(judged.hates[0].triggered, true, 'the generator box is noisy');
  const far = [house(1, 0, 0), lamp(2, 2, 1)];
  const farLights = lightPlan(far, { power: { consumers: { 2: { received: 0.5, demand: 0.5 } } } });
  const away = evaluateResidents(far, { services: {}, analysis: analyze(far), walking: walkingNetwork(far), lights: farLights }, [resident], { a: 1 })[0];
  assert.equal(away.wants[0].met, false, 'two modules away is out of reach');
});
