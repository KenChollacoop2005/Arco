import test from 'node:test';
import assert from 'node:assert/strict';
import { CONNECTOR_CLEARANCE_MM } from '../js/config.js';
import { FAMILIES, normalizeVariant } from '../js/core/catalog.js';
import { GROUPS } from '../js/core/palette.js';
import { AMENITY_KINDS } from '../js/core/amenities.js';
import { ENTRY_KINDS, entranceAmenity } from '../js/core/amenityentry.js';
import { buildRecipe } from '../js/core/recipes.js';
import { variantMounts } from '../js/core/mounts.js';

const variantOf = (family, extra = {}) => ({ ...normalizeVariant({ family, fp: FAMILIES[family].footprints[0], h: FAMILIES[family].minStories, seed: 3, mask: 15, roof: false }), ...extra });
const printed = (ops) => ops.filter((op) => GROUPS[op.group] && GROUPS[op.group][2]);
const groupOk = (op) => !!(GROUPS[op.group] || GROUPS[String(op.group).replace(/\d+$/, '')]);
const lowest = (op) => (op.shape.kind === 'box' ? op.shape.min[2] : op.shape.kind === 'cyl' ? op.shape.from : Infinity);

// Ken, Run F4: every family has an entrance, drawn only
test('every amenity family has an entrance layer, drawn only, and the print never changes', () => {
  assert.deepEqual([...ENTRY_KINDS].sort(), [...AMENITY_KINDS].sort());
  for (const kind of AMENITY_KINDS) {
    for (const seed of [3, 11, 27]) {
      const variant = variantOf(kind, { seed });
      const options = { forms: true, ports: variantMounts(variant) };
      const { kit } = buildRecipe(variant, CONNECTOR_CLEARANCE_MM, { ...options, dress: true });
      const before = kit.ops.length;
      entranceAmenity(kit);
      const added = kit.ops.slice(before);
      assert.ok(added.length > 0, `${kind} ${seed} entrance`);
      assert.ok(added.every(groupOk), `${kind} known groups`);
      assert.deepEqual(printed(added), [], `${kind} ${seed} entrance never prints`);
      assert.deepEqual(printed(buildRecipe(variant, CONNECTOR_CLEARANCE_MM, { ...options, dress: true }).ops), printed(buildRecipe(variant, CONNECTOR_CLEARANCE_MM, options).ops), `${kind} print unchanged`);
    }
  }
});

test('props on the floor in front stay only where there is ground', () => {
  for (const kind of ['canteen', 'clinic', 'laundromat', 'courier', 'workshop', 'library', 'bathhouse', 'teahouse']) {
    const variant = variantOf(kind);
    const grounded = buildRecipe(variant, CONNECTOR_CLEARANCE_MM, { forms: true, dress: true, ports: variantMounts(variant) }).ops;
    const { ops: floating, kit } = buildRecipe({ ...variant, fl: 15 }, CONNECTOR_CLEARANCE_MM, { forms: true, dress: true, ports: variantMounts(variant) });
    // Drawn props standing on the floor past a wall; wall glass is the body's own
    const outsideLow = (ops) => ops.filter((op) => op.group !== 'glass' && !op.cut && !GROUPS[op.group]?.[2] && lowest(op) < 1 && op.shape.kind === 'box' && (op.shape.max[0] < 0 || op.shape.max[1] < 0 || op.shape.min[0] > kit.W || op.shape.min[1] > kit.D));
    if (!['laundromat', 'teahouse'].includes(kind)) assert.ok(floating.length < grounded.length, `${kind} floating loses its floor props`);
    assert.equal(outsideLow(floating).length, 0, `${kind} nothing stands on air`);
  }
});

test('the entrance faces the stored entrance side when there is one', () => {
  const variant = variantOf('clinic', { ent: 1 });
  const { kit } = buildRecipe(variant, CONNECTOR_CLEARANCE_MM, { forms: true, dress: true });
  const before = kit.ops.length;
  entranceAmenity(kit);
  const glass = kit.ops.slice(before).filter((op) => op.group === 'glass' && op.shape.kind === 'box');
  assert.ok(glass.length > 0);
  // Side 1 is +y: the door sits at the far y face
  assert.ok(glass.every((op) => op.shape.min[1] > kit.D / 2), 'door on the +y face');
});

// Ken's clinic 12 rolled its entrance onto its port face; the full door has no room there
test('an entrance face full of ports still gets a single door', () => {
  const variant = { ...normalizeVariant({ family: 'clinic', fp: '1x1', h: 1, seed: 1461840610, mask: 15, roof: false, sv: 3 }), ent: 3 };
  const { kit } = buildRecipe(variant, CONNECTOR_CLEARANCE_MM, { forms: true, ports: variantMounts({ ...variant, mask: 0 }) });
  const before = kit.ops.length;
  entranceAmenity(kit);
  const added = kit.ops.slice(before).filter((op) => op.shape.kind === 'box');
  assert.ok(added.length > 0);
  assert.ok(added.every((op) => op.shape.max[1] < 1.5), 'all on side 3');
  assert.deepEqual(printed(added), []);
});
