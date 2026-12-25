import test from 'node:test';
import assert from 'node:assert/strict';
import { basicById } from '../js/core/arcology.js';
import { buildRecipe } from '../js/core/recipes.js';
import { meshKey } from '../js/core/amenityfit.js';
import { variantMounts } from '../js/core/mounts.js';
import { RELAY_SKINS } from '../js/core/slabskins.js';
import { drawerOffer } from '../js/ui/skincards.js';
import { COPY } from '../js/ui/copy.js';

const DRAWN = { dress: true, forms: true }; // as the mesh worker draws a piece
const relay = (extra = {}) => ({ ...basicById('relay').variant, lk: 77, le: 4, ...extra });
const towerParts = (variant) => buildRecipe(variant, undefined, DRAWN).ops.filter((op) => op.group === 'steelStub').length;

test('the basic relay has two built-in skins: Relay and Relay with tower; no pick keeps its tower', () => {
  assert.deepEqual(RELAY_SKINS.map((name) => COPY.arcologyRelaySkins[name]), ['Relay', 'Relay with tower']);
  assert.ok(towerParts(relay()) > 0, 'a relay placed before keeps its tower');
  assert.equal(towerParts(relay({ lg: 1 })), 0, 'Relay: no tower frame');
  assert.equal(towerParts(relay({ lg: 2 })), towerParts(relay()), 'Relay with tower');
  assert.notEqual(meshKey(relay({ lg: 1 })), meshKey(relay({ lg: 2 })), 'each skin its own mesh');
  // Drawn only: prints and ports keep the plain body
  assert.deepEqual(buildRecipe(relay({ lg: 1 })).ops.length, buildRecipe(relay({ lg: 2 })).ops.length);
  assert.deepEqual(variantMounts(relay({ lg: 1 })), variantMounts(relay({ lg: 2 })));
  assert.equal(drawerOffer({ designsFit: false, slab: true }), 'slab', 'the drawer offers built-in skins');
});
