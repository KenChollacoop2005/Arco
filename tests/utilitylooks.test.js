import test from 'node:test';
import assert from 'node:assert/strict';
import { CONNECTOR_CLEARANCE_MM } from '../js/config.js';
import { FAMILIES, normalizeVariant } from '../js/core/catalog.js';
import { GROUPS } from '../js/core/palette.js';
import { buildRecipe } from '../js/core/recipes.js';
import { variantMounts } from '../js/core/mounts.js';
import { utilityLookOf } from '../js/core/utilitylooks.js';
import { variantKey } from '../js/core/grid.js';

const SEEDS = Array.from({ length: 60 }, (unused, index) => index * 7 + 1); // look seeds to try
const variantOf = (family, extra = {}) => ({ ...normalizeVariant({ family, fp: FAMILIES[family].footprints[0], h: FAMILIES[family].minStories, seed: 3 }), ...extra });
const printed = (ops) => ops.filter((op) => GROUPS[op.group] && GROUPS[op.group][2]);
const drawn = (variant) => buildRecipe(variant, CONNECTOR_CLEARANCE_MM, { forms: true, dress: true, ports: variantMounts(variant) }).ops;
const plain = (variant) => buildRecipe(variant, CONNECTOR_CLEARANCE_MM, { forms: true, ports: variantMounts(variant) }).ops;

test('single-look utilities get 3 or 4 seeded looks, drawn only; ports, key and print stay', () => {
  for (const [family, count] of [['floodlight', 4], ['smallpump', 3], ['powerroom', 3], ['generator', 3], ['raincatcher', 3], ['well', 3]]) {
    const looks = new Set(SEEDS.map((seed) => utilityLookOf(variantOf(family, { seed }))));
    assert.equal(looks.size, count, `${family} looks`);
    for (const seed of SEEDS.slice(0, 12)) {
      const variant = variantOf(family, { seed });
      assert.deepEqual(printed(drawn(variant)), printed(plain(variant)), `${family} ${seed} print unchanged`);
      assert.ok(drawn(variant).every((op) => GROUPS[op.group]), `${family} known groups`);
    }
    // Two looks of one piece share the seed, so ports and key never move
    const shapes = new Set(SEEDS.map((seed) => drawn(variantOf(family, { seed })).length));
    assert.ok(shapes.size > 1, `${family} looks differ`);
  }
  assert.equal(utilityLookOf(variantOf('solar')), 0, 'families with their own looks are left alone');
});

test('visible traits: Self-cleaning tray, Solar lamp panel and Overflow spout, drawn only', () => {
  for (const [family, trait, group] of [['solar', 'selfcleaning', 'waterStub'], ['floodlight', 'solarlamp', 'solarStub'], ['raincatcher', 'overflow', 'waterStub']]) {
    const base = variantOf(family);
    const marked = variantOf(family, { tr: trait });
    assert.equal(marked.tr, trait);
    assert.equal(variantKey(marked), variantKey(base), 'not in the key');
    assert.deepEqual(variantMounts(marked).filter((port) => !port.relay), variantMounts(base).filter((port) => !port.relay), `${trait} ports unchanged`);
    const added = drawn(marked).length - drawn(base).length;
    assert.ok(added >= 2, `${trait} adds its mark`);
    assert.ok(drawn(marked).some((op) => op.group === group), `${trait} ${group}`);
    assert.deepEqual(printed(drawn(marked)), printed(drawn(base)), `${trait} never prints`);
  }
});
