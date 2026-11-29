import test from 'node:test';
import assert from 'node:assert/strict';
import { floorSupply, heightBonus, powerRole } from '../js/core/power.js';
import { portCard } from '../js/core/portcard.js';
import { TURBINE_FLOOR_SUPPLY, SOLAR_FLOOR_SUPPLY } from '../js/config.js';

const onFloor = (family, floor, extra = {}) => ({ family, fp: '1x1', h: 1, seed: 1, mask: 15, x: 0, y: 0, z: floor - 1, rot: 0, id: 5, ...extra });

test('turbine output by floor: 1, 1.5, 2, 2, 2.5, 2.5, then 3 from floor 7', () => {
  const expected = { 1: 1, 2: 1.5, 3: 2, 4: 2, 5: 2.5, 6: 2.5, 7: 3, 8: 3, 12: 3 };
  for (const [floor, units] of Object.entries(expected)) assert.equal(powerRole(onFloor('turbine', Number(floor))).supply, units, `floor ${floor}`);
});

test('solar output by floor: 0.5 on 1 and 2, 1 on 3 to 5, 1.5 from floor 6', () => {
  const expected = { 1: 0.5, 2: 0.5, 3: 1, 4: 1, 5: 1, 6: 1.5, 9: 1.5 };
  for (const [floor, units] of Object.entries(expected)) assert.equal(powerRole(onFloor('solar', Number(floor))).supply, units, `floor ${floor}`);
  // Size and height of the piece no longer matter, only its floor
  assert.equal(powerRole(onFloor('solar', 3, { fp: '2x3' })).supply, 1);
  assert.equal(powerRole(onFloor('turbine', 3, { h: 2 })).supply, 2);
});

test('floors between table rows interpolate and round down to a half unit', () => {
  assert.equal(floorSupply([[1, 0], [3, 1]], 2), 0.5);
  assert.equal(floorSupply([[1, 0], [4, 1]], 2), 0);
  assert.equal(floorSupply([[1, 0], [4, 1]], 3), 0.5);
  assert.equal(floorSupply(TURBINE_FLOOR_SUPPLY, 0), 1);
  assert.equal(floorSupply(SOLAR_FLOOR_SUPPLY, 5), 1);
});

test('generator rooms keep their supply; the bonus is only for turbines and solar', () => {
  assert.equal(heightBonus(onFloor('generator', 6)), null);
  assert.equal(powerRole(onFloor('generator', 1)).supply, powerRole(onFloor('generator', 6)).supply);
  assert.deepEqual(heightBonus(onFloor('turbine', 5)), { floor: 5, supply: 2.5, base: 1, bonus: 1.5 });
  assert.deepEqual(heightBonus(onFloor('solar', 1)), { floor: 1, supply: 0.5, base: 0.5, bonus: 0 });
});

test('the port card shows the output, the height bonus and the floor', () => {
  const turbine = onFloor('turbine', 3);
  const port = { module: 5, index: 0, type: 'power', capacity: 3, position: [0, 0, 0] };
  const services = { power: { nodes: [{ id: '5', module: 5, kind: 'source', supply: 2, reach: 6 }], consumers: {} } };
  const card = portCard(port, { modules: [turbine], services });
  const fact = (key) => card.facts.find((entry) => entry.key === key);
  assert.equal(fact('supply').value, 2);
  assert.equal(fact('heightBonus').value, '+1');
  assert.equal(fact('floor').value, 3);
});
