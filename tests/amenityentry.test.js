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
// Ken, Run M4: its ports leave no door-wide gap on side 3's flat wall (a round corner), so the single door goes to the next open face, on flat wall
test('an entrance face full of ports still gets a single door', async () => {
  const { flatSpan } = await import('../js/core/facefit.js');
  const variant = { ...normalizeVariant({ family: 'clinic', fp: '1x1', h: 1, seed: 1461840610, mask: 15, roof: false, sv: 3 }), ent: 3 };
  const { kit } = buildRecipe(variant, CONNECTOR_CLEARANCE_MM, { forms: true, ports: variantMounts({ ...variant, mask: 0 }) });
  const before = kit.ops.length;
  entranceAmenity(kit);
  const added = kit.ops.slice(before).filter((op) => op.shape.kind === 'box');
  assert.ok(added.length > 0);
  assert.notEqual(kit.entrance.side, 3, 'side 3 has no room on its flat wall');
  const run = kit.walls.find((each) => each.side === kit.entrance.side);
  const [from, to] = flatSpan(kit, run);
  const along = (point) => (point[0] - run.origin[0]) * run.tangent[0] + (point[1] - run.origin[1]) * run.tangent[1];
  for (const op of added) {
    const ends = [along(op.shape.min), along(op.shape.max)];
    assert.ok(Math.min(...ends) >= from - 0.05 && Math.max(...ends) <= to + 0.05, `${op.group} on the flat wall`);
  }
  assert.deepEqual(printed(added), []);
});

// Ken, Run M2: the entrance never overlaps the face's older details (the laundromat door over its portholes)
test('every family: no older detail on the entrance face overlaps the entrance; other faces keep theirs; prints unchanged', async () => {
  const { shapeBounds, onEntranceFace, boundsOverlap, entryRun } = await import('../js/core/amenityentry.js');

  for (const kind of AMENITY_KINDS) {
    for (const seed of [3, 11, 27, 41]) {
      for (const display of [true, false]) {
        const variant = display ? variantOf(kind, { seed, mask: 15, ent: seed % 4 }) : variantOf(kind, { seed });
        const ports = variantMounts(variant);
        const { kit } = buildRecipe(variant, CONNECTOR_CLEARANCE_MM, { forms: true, dress: true, ports, display });
        if (!kit.entrance) continue;
        const run = entryRun(kit);
        const entrance = kit.ops.slice(kit.entrance.from).filter((op) => !op.cut).map((op) => shapeBounds(op.shape));
        for (const op of kit.ops.slice(0, kit.entrance.from)) {
          if (!display && GROUPS[op.group][2]) continue;
          const bounds = shapeBounds(op.shape);
          assert.ok(!(onEntranceFace(run, bounds) && entrance.some((part) => boundsOverlap(part, bounds, 0.3))), `${kind} ${seed} ${display ? 'display' : 'print'}: ${op.group} under the entrance`);
        }
        if (!display) assert.deepEqual(printed(kit.ops), printed(buildRecipe(variant, CONNECTOR_CLEARANCE_MM, { forms: true, ports }).ops), `${kind} ${seed} print unchanged`);
      }
    }
  }
  // Ken's laundromat 1 (entrance on side 2): its older face details make way
  const { ownedGroups } = await import('../js/core/arcology.js');
  const [laundromat] = ownedGroups([{ id: 1, family: 'laundromat', fp: '1x1', rarity: 'common', seed: 1102446681 }]);
  const { kit } = buildRecipe({ ...laundromat.variant, mask: 15 }, CONNECTOR_CLEARANCE_MM, { forms: true, dress: true, ports: variantMounts(laundromat.variant), display: true });
  assert.equal(kit.entrance.side, 2);
  assert.ok(kit.entrance.dropped > 0, 'details under the door were dropped');
  const others = (built) => built.ops.filter((op) => !onEntranceFace(entryRun(built), shapeBounds(op.shape))).length;
  const { kit: before } = buildRecipe({ ...laundromat.variant, mask: 15 }, CONNECTOR_CLEARANCE_MM, { forms: true, ports: variantMounts(laundromat.variant), display: true });
  assert.ok(others(kit) >= others(before), 'the other faces keep theirs');
});

// Ken, Run M3: an entrance over a sign moves the sign to another face; prints never change
test('a sign under an entrance moves to another face instead of going', async () => {
  const { buildRecipe: build } = await import('../js/core/recipes.js');
  const { FAMILIES: families, normalizeVariant: normal } = await import('../js/core/catalog.js');
  const { AMENITY_KINDS } = await import('../js/core/amenities.js');
  const { GROUPS: groups } = await import('../js/core/palette.js');
  const { onEntranceFace, entryRun, shapeBounds } = await import('../js/core/amenityentry.js');
  const isSign = (group) => /^signSocial\d*$/.test(group);
  let moved = 0;
  let checked = 0;
  for (const kind of AMENITY_KINDS) {
    const family = families[kind];
    for (const fp of family.footprints) {
      for (const mask of [15, 1, 8, 0]) {
        for (const seed of [5, 11, 23]) {
          const variant = normal({ family: kind, fp, h: family.maxStories, seed, mask, roof: false });
          const dressed = build(variant, undefined, { dress: true });
          const prints = (ops) => ops.filter((op) => groups[op.group] && groups[op.group][2] !== false);
          assert.deepEqual(prints(dressed.ops), prints(build(variant).ops), `${kind} prints unchanged`);
          const entrance = dressed.kit.entrance;
          if (!entrance || !entrance.signs) continue;
          checked++;
          const run = entryRun(dressed.kit);
          const signs = dressed.ops.filter((op) => isSign(op.group));
          const elsewhere = signs.filter((op) => !onEntranceFace(run, shapeBounds(op.shape)));
          if (elsewhere.length > 0) moved++;
          else assert.ok(dressed.kit.facades.filter((each) => each.side !== run.side).length === 0, `${kind} ${fp} mask ${mask} seed ${seed}: a sign was dropped with other faces free`);
        }
      }
    }
  }
  assert.ok(checked > 0 && moved > 0, `signs moved: ${moved} of ${checked}`);
});
