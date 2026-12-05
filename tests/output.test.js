import test from 'node:test';
import assert from 'node:assert/strict';
import { serviceOutput } from '../js/core/output.js';
import { PT_POWER } from '../js/core/catalog.js';

const placed = (family, z, extra = {}) => ({ id: 7, family, fp: '1x1', h: 1, seed: 1, x: 0, y: 0, z, rot: 0, ...extra });

test('a turbine shows its floor supply and the height against the standard', () => {
  // Floor 5 makes 2.5 against the standard 2
  assert.deepEqual(serviceOutput(placed('turbine', 4)).power, { supply: 2.5, height: { floor: 5, delta: 0.5 } });
  // Floor 1 makes 1, one under the standard
  assert.deepEqual(serviceOutput(placed('turbine', 0)).power, { supply: 1, height: { floor: 1, delta: -1 } });
  assert.equal(serviceOutput(placed('generator', 3)).power.height, null);
});

test('water sources show output, pumps their head, relays reach and throughput', () => {
  assert.deepEqual(serviceOutput(placed('raincatcher', 0)).water, { supply: 1, head: null });
  // Water source rule: a spring makes none
  assert.equal(serviceOutput(placed('spring', 0)).water, null);
  assert.deepEqual(serviceOutput(placed('smallpump', 0)).water, { supply: 0, head: 9 });
  assert.deepEqual(serviceOutput(placed('powerroom', 0)).relay, { reach: 12, carries: 8 });
  assert.deepEqual(serviceOutput(placed('housing', 0, { jb: 1 })).relay, { reach: 6, carries: 3 });
  assert.deepEqual(serviceOutput(placed('housing', 0, { pt: PT_POWER })).relay, { reach: 6, carries: 3 });
  assert.deepEqual(serviceOutput(placed('housing', 0)), { power: null, water: null, relay: null });
});
