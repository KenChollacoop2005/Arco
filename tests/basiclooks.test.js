import test from 'node:test';
import assert from 'node:assert/strict';
import { basicPieces, bricksOfKey } from '../js/core/arcology.js';
import { withLooks } from '../js/core/basiclooks.js';
import { variantKey } from '../js/core/grid.js';
import { variantMounts } from '../js/core/mounts.js';
import { buildRecipe } from '../js/core/recipes.js';
import { meshKey } from '../js/core/amenityfit.js';

const CELLS = Array.from({ length: 24 }, (_, index) => [index % 6 - 3, Math.floor(index / 6) - 2, index % 3]);
const placed = (entry) => CELLS.map(([x, y, z], index) => ({ ...entry.variant, id: 1000 + index, x, y, z, rot: 0 }));

// Ken, Run F4C: basic pieces get seeded visuals, never any ports of their own, at the same price
test('basic pieces get a look seed where they stand; key, price and ports stay the plain piece\'s', () => {
  for (const entry of basicPieces()) {
    const looked = withLooks(placed(entry));
    const plainPorts = JSON.stringify(variantMounts(entry.variant));
    for (const instance of looked) {
      assert.ok(Number.isInteger(instance.lk), entry.id);
      assert.equal(variantKey(instance), entry.key, `${entry.id}: same plan key`);
      assert.equal(bricksOfKey(variantKey(instance), []), entry.bricks, `${entry.id}: same price`);
      assert.equal(JSON.stringify(variantMounts(instance)), plainPorts, `${entry.id}: same ports`);
      assert.ok(variantMounts(instance).every((port) => !port.extra), `${entry.id}: no extra ports`);
    }
    assert.ok(new Set(looked.map(meshKey)).size > 1, `${entry.id}: its own mesh per look`);
  }
});

test('the looks really vary: housing and studio bodies differ across cells', () => {
  for (const id of ['home', 'studio']) {
    const entry = basicPieces().find((item) => item.id === id);
    const bodies = new Set(withLooks(placed(entry)).map((instance) => JSON.stringify(buildRecipe(instance).ops)));
    assert.ok(bodies.size >= 3, `${id}: ${bodies.size} looks`);
  }
});

test('modules that are not basic Arcology pieces are left as they are', () => {
  const owned = { ...basicPieces()[0].variant, seed: 77, id: 5, x: 0, y: 0, z: 0, rot: 0 };
  const [kept] = withLooks([owned]);
  assert.equal(kept, owned);
});
