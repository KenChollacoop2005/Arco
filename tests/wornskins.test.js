import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECE_ID_BASE } from '../js/config.js';
import { buildRecipe } from '../js/core/recipes.js';
import { withLooks } from '../js/core/basiclooks.js';
import { basicById } from '../js/core/arcology.js';
import { wornShape, skinProblem } from '../js/core/skinfit.js';
import { normalizeVariant } from '../js/core/catalog.js';
import { variantKey } from '../js/core/grid.js';
import { variantMounts } from '../js/core/mounts.js';
import { meshKey } from '../js/core/amenityfit.js';
import { createBuild } from '../js/core/build.js';
import { skinFaces, skinBlockedFace, frontageReason, SKIN_FACE_REASON, withFilledRoofs } from '../js/core/frontage.js';

// Ken's two saved Home designs, as stored in his Collection (live data, read Dec 23, 2026)
const BALCONY = normalizeVariant({ family: 'housing', fp: '1x1', h: 1, seed: 1021749643, mask: 12, roof: true, prof: 384, jb: 1, xp: 1 });
const INSETS = normalizeVariant({ family: 'housing', fp: '1x1', h: 1, seed: 615855454, mask: 13, roof: false, prof: 2306, jb: 1 });
const HOME = basicById('home').variant;
const placed = (x, y, z = 0, extra = {}) => ({ ...HOME, id: PIECE_ID_BASE + 1, x, y, z, rot: 0, look: 2718600441, ...extra });
const wearing = (design, extra = {}) => placed(0, 0, 0, { skin: variantKey(design), ws: design.seed >>> 0, wd: wornShape(HOME, design), ...extra });
const opsOf = (variant) => JSON.stringify(buildRecipe(variant, 0.1, {}).ops);

// Ken, Run M5: a saved skin applies exactly as saved, shape included
test('both of Ken\'s saved Home designs draw exactly as saved on a placed Home', () => {
  for (const design of [BALCONY, INSETS]) {
    const [shown] = withLooks([wearing(design)]);
    assert.equal(opsOf(shown), opsOf(design), `${variantKey(design)} as saved`);
    const [seedOnly] = withLooks([{ ...wearing(design), wd: undefined }]);
    assert.notEqual(opsOf(seedOnly), opsOf(design), 'the seed alone was the old, wrong look');
  }
});

test('a worn design never changes the Home\'s key, ports or price', () => {
  const plain = withLooks([placed(0, 0)])[0];
  for (const design of [BALCONY, INSETS]) {
    const [shown] = withLooks([wearing(design)]);
    assert.equal(variantKey(shown), variantKey(HOME));
    assert.deepEqual(variantMounts(shown), variantMounts(plain));
    assert.notEqual(meshKey(shown), meshKey(plain), 'its own mesh');
  }
  assert.equal(skinProblem(HOME, BALCONY), '');
  assert.equal(skinProblem(HOME, { ...INSETS, h: 2 }), 'no-fit', 'another height is another size');
});

test('a worn balcony or inset keeps its face clear; a design is refused while something stands there', () => {
  assert.deepEqual(skinFaces(wearing(BALCONY)), [2, 3], 'the wrap on side 2 turns onto side 3; a roof is never kept (Run M13)');
  assert.deepEqual(skinFaces(wearing(INSETS)), [0, 2, 3]);
  assert.deepEqual(skinFaces({ ...wearing(INSETS), rot: 1 }), [0, 1, 3], 'faces turn with the piece');
  const neighbour = { ...HOME, id: PIECE_ID_BASE + 2, x: -1, y: 0, z: 0, rot: 0 };
  assert.equal(skinBlockedFace([neighbour], wearing(BALCONY)), 2, 'west face blocked');
  assert.equal(skinBlockedFace([{ ...neighbour, x: 1 }], wearing(BALCONY)), null, 'the flush east face is free');
  assert.equal(skinBlockedFace([{ ...neighbour, x: 0, z: 1 }], wearing(BALCONY)), null, 'a piece on its roof is fine (Run M13)');
  assert.equal(skinBlockedFace([{ ...neighbour, x: 0, z: 1 }], wearing(INSETS)), null, 'no roof on this one');
});

test('placing against a worn face is refused in the Arcology; an old layout that blocks it still loads', () => {
  const worn = wearing(INSETS, { x: 0, y: 0 });
  const build = createBuild([], { cap: Infinity });
  build.setRules({ arcology: true, keepMasks: true, idBase: PIECE_ID_BASE });
  build.replace([worn]);
  const refused = build.place({ ...HOME, x: 1, y: 0, z: 0, rot: 0 });
  assert.deepEqual([refused.ok, refused.reason], [false, SKIN_FACE_REASON]);
  assert.equal(build.place({ ...HOME, x: 0, y: 1, z: 0, rot: 0 }).ok, true, 'side 1 is flush');
  const old = createBuild([], { cap: Infinity });
  old.setRules({ arcology: true, keepMasks: true, idBase: PIECE_ID_BASE });
  old.replace([worn, { ...HOME, id: PIECE_ID_BASE + 2, x: 1, y: 0, z: 0, rot: 0 }]);
  assert.equal(old.modules.length, 2);
  assert.equal(frontageReason([worn], { ...HOME, id: 0, x: 0, y: -1, z: 0, rot: 0 }), SKIN_FACE_REASON);
});

test('a recessed roof fills flat while something stands on it and opens when it goes (Run M13)', () => {
  const worn = wearing(BALCONY, { x: 0, y: 0 });
  assert.equal(worn.wd[1], 1, 'the design has a recessed roof');
  const above = { ...HOME, id: PIECE_ID_BASE + 2, x: 0, y: 0, z: 1, rot: 0 };
  const [filled] = withFilledRoofs([worn, above]);
  assert.equal(filled.wd[1], 0, 'filled flat under a piece');
  assert.deepEqual(filled.wd.filter((value, index) => index !== 1), worn.wd.filter((value, index) => index !== 1), 'faces and profiles unchanged');
  assert.notEqual(meshKey(filled), meshKey(worn), 'drawn as its own mesh');
  assert.equal(withFilledRoofs([worn])[0].wd[1], 1, 'open again with nothing on top');
  assert.equal(withFilledRoofs([worn, { ...above, x: 1 }])[0].wd[1], 1, 'a neighbour beside it does not fill it');
  const build = createBuild([], { cap: Infinity });
  build.setRules({ arcology: true, keepMasks: true, idBase: PIECE_ID_BASE });
  build.replace([worn]);
  assert.equal(build.place({ ...HOME, x: 0, y: 0, z: 1, rot: 0 }).ok, true, 'a piece may stand on its roof');
});
