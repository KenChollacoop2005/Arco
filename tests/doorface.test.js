import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECE_ID_BASE } from '../js/config.js';
import { normalizeVariant, FAMILIES } from '../js/core/catalog.js';
import { AMENITY_KINDS, CAP_KINDS } from '../js/core/amenities.js';
import { createBuild } from '../js/core/build.js';
import { doorFace, entranceSide, frontCells, frontageBlocked, FRONTAGE_REASON } from '../js/core/frontage.js';

const at = (id, family, x, y, z = 0, extra = {}) => ({ ...normalizeVariant({ family, fp: '1x1', h: 1, seed: 3 }), id, x, y, z, rot: 0, ...extra });
// Ken's clinic 12: stored entrance on side 3, its ports leave no door-wide room there (Run M4)
const CLINIC_12 = { ...normalizeVariant({ family: 'clinic', fp: '1x1', h: 1, seed: 1461840610, mask: 0, roof: false, sv: 3 }), ent: 3, id: PIECE_ID_BASE + 1, x: 2, y: 2, z: 0, rot: 0 };

// Ken, Run M5: the kept-clear face is the face the door is drawn on
test('a moved door: the protected face follows the drawn door, not the stored face', () => {
  const face = doorFace(CLINIC_12);
  assert.notEqual(face, 3, 'the door left side 3');
  assert.equal(face, 0, 'Run M4 drew it on side 0');
  assert.equal(entranceSide(CLINIC_12), 0);
  assert.deepEqual(frontCells(CLINIC_12), [[3, 2]]);
  assert.equal(entranceSide({ ...CLINIC_12, rot: 1 }), 1, 'the face turns with the piece');
  assert.equal(frontageBlocked([CLINIC_12], at(PIECE_ID_BASE + 2, 'housing', 3, 2)), true, 'against the drawn door: refused');
  assert.equal(frontageBlocked([CLINIC_12], at(PIECE_ID_BASE + 2, 'housing', 2, 1)), false, 'against the stored side 3: allowed');
  const build = createBuild([], { cap: Infinity });
  build.setRules({ arcology: true, keepMasks: true, idBase: PIECE_ID_BASE });
  assert.equal(build.place(CLINIC_12).ok, true);
  assert.equal(build.place(at(PIECE_ID_BASE + 3, 'housing', 2, 1)).ok, true, 'building against side 3');
  const refused = build.place(at(PIECE_ID_BASE + 4, 'housing', 3, 2));
  assert.deepEqual([refused.ok, refused.reason], [false, FRONTAGE_REASON]);
});

test('an old layout that blocks the drawn door still loads; only new placing is refused', () => {
  const blocker = at(PIECE_ID_BASE + 2, 'housing', 3, 2);
  const build = createBuild([], { cap: Infinity });
  build.setRules({ arcology: true, keepMasks: true, idBase: PIECE_ID_BASE });
  build.replace([CLINIC_12, blocker]);
  assert.equal(build.modules.length, 2);
  assert.equal(build.place(at(PIECE_ID_BASE + 5, 'housing', 0, 2)).ok, true, 'other pieces place as usual');
});

test('every building amenity family: the protected face is the drawn door face, for every stored face', () => {
  for (const kind of AMENITY_KINDS.filter((each) => !CAP_KINDS.includes(each))) {
    for (const ent of [0, 1, 2, 3]) {
      const piece = { ...normalizeVariant({ family: kind, fp: FAMILIES[kind].footprints[0], h: FAMILIES[kind].minStories, seed: 11, mask: 0, roof: false }), ent, id: 1, x: 0, y: 0, z: 0, rot: 2 };
      const face = doorFace(piece);
      assert.ok([0, 1, 2, 3].includes(face), `${kind} ${ent}`);
      assert.equal(entranceSide(piece), (face + 2) & 3);
    }
  }
  assert.equal(doorFace(at(1, 'housing', 0, 0)), null, 'no entrance, nothing kept clear');
});
