import test from 'node:test';
import assert from 'node:assert/strict';
import { basicPieces } from '../js/core/arcology.js';
import { withLooks } from '../js/core/basiclooks.js';
import { variantMounts, seated, stemClear } from '../js/core/mounts.js';
import { groupAt } from '../js/core/kit.js';
import { buildRecipe } from '../js/core/recipes.js';
import { faceClashes } from '../js/core/facefit.js';
import { viewBasis } from '../js/core/thumb.js';
import { meshKey } from '../js/core/amenityfit.js';
import { MAKEOVER_ERA, LEGACY_STYLES, HOME_HOOKS, STUDIO_HOOKS, DOOR_SIDE, legacyStyleOf, legacyIndexOf, naturalStyle, trayLook, doorView } from '../js/core/homelooks.js';
import { LOOK_ERA, LOOK_SPAN } from '../js/config.js';

const HOME = basicPieces().find((entry) => entry.id === 'home');
const STUDIO = basicPieces().find((entry) => entry.id === 'studio');
const SEEDS = Array.from({ length: 30 }, (_, index) => (index + 1) * 104729);
const newLook = (entry, seed, extra = {}) => ({ ...entry.variant, id: 1001, x: 0, y: 0, z: 0, rot: 0, lk: seed, le: MAKEOVER_ERA, ...extra });
const opsOf = (worn) => buildRecipe(worn, 0.1).ops;
const NOTCH_POINT = [21, 22, 6]; // inside the Home's corner entrance
const glassWidest = (ops) => Math.max(...ops.filter((op) => op.group === 'glass' && op.shape.kind === 'box').map((op) => Math.max(op.shape.max[0] - op.shape.min[0], op.shape.max[1] - op.shape.min[1])));

// Ken, Run M7: Studio and Home differ by shape, each look keeps its ports clear and nothing floats or clips
test('made-over Home and Studio looks never overlap, stand off their walls or cover a port', () => {
  for (const entry of [HOME, STUDIO]) {
    const ports = variantMounts(entry.variant);
    for (const seed of SEEDS) {
      for (const crown of [1, 0]) {
        const { ops, kit } = buildRecipe(newLook(entry, seed, { crown }), 0.1);
        assert.deepEqual(faceClashes(kit), [], `${entry.id} ${seed}: no face clashes`);
        for (const port of ports.filter((each) => each.type !== 'line')) {
          assert.ok(seated(ops, port.position, port.normal), `${entry.id} ${seed}: ${port.type} seated`);
          assert.notEqual(stemClear(ops, port.position, port.normal), null, `${entry.id} ${seed}: ${port.type} stem clear`);
        }
      }
    }
  }
});

test('the line hook niches sit where the plain pieces put their line hooks', () => {
  for (const [entry, hooks] of [[HOME, HOME_HOOKS], [STUDIO, STUDIO_HOOKS]]) {
    const lines = variantMounts(entry.variant).filter((port) => port.type === 'line');
    assert.equal(lines.length, hooks.length);
    for (const [side, along, height, depth] of hooks) {
      const port = lines.find((each) => each.side === side);
      const axis = side % 2 === 0 ? 1 : 0;
      assert.ok(Math.abs(port.position[axis] - along) < 0.02, `${entry.id} hook ${side} along`);
      assert.ok(Math.abs(port.position[2] - height) < 0.02, `${entry.id} hook ${side} height`);
      assert.ok(Math.abs(24.9 - port.position[1 - axis] - depth) < 0.02, `${entry.id} hook ${side} depth`);
      // The hook's spot stays open on every look
      const front = port.position.map((value, index) => value + port.normal[index] * 0.1);
      for (const seed of SEEDS.slice(0, 5)) assert.equal(groupAt(opsOf(newLook(entry, seed)), front), null, `${entry.id} ${seed}: hook open`);
    }
  }
});

// Ken, Run M8: the corner recess is one entrance among several (rule in tests/homevariety.test.js); the Studio corner stays solid
test('every look is told apart by family: the Home has wide grouped windows, the Studio neither nor a corner entrance', () => {
  for (const seed of SEEDS) {
    const home = opsOf(newLook(HOME, seed));
    const studio = opsOf(newLook(STUDIO, seed));
    assert.equal(groupAt(studio, NOTCH_POINT), 'concrete', `studio ${seed}: corner solid`);
    assert.ok(glassWidest(home) >= 8, `home ${seed}: grouped windows`);
    assert.ok(glassWidest(studio) <= 7.5, `studio ${seed}: modest windows`);
    // One window a face on the Studio
    assert.equal(studio.filter((op) => op.group === 'glass').length, 4, `studio ${seed}: one window per face`);
  }
});

// Ken, Run M8: not every Home has a roof feature, and a Studio may have a small one; neither shows one with a piece on top
test('roof features show only with nothing on top; some Homes and Studios have none', () => {
  const above = (ops, H) => ops.filter((op) => !op.cut && op.shape.kind === 'box' && op.shape.max[2] > H + 0.5).length;
  const counts = { home: 0, studio: 0 };
  for (const seed of SEEDS) {
    counts.home += above(opsOf(newLook(HOME, seed)), 25) > 0 ? 1 : 0;
    counts.studio += above(opsOf(newLook(STUDIO, seed)), 25) > 0 ? 1 : 0;
    assert.equal(above(opsOf(newLook(HOME, seed, { crown: 0 })), 25), 0, 'nothing above with a piece on top');
    assert.equal(above(opsOf(newLook(STUDIO, seed, { crown: 0 })), 25), 0, 'nothing above a Studio with a piece on top');
  }
  assert.ok(counts.home > 0 && counts.home < SEEDS.length, `Homes with a roof feature: ${counts.home}`);
  assert.ok(counts.studio < SEEDS.length, `Studios with a roof detail: ${counts.studio}`);
});

test('looks still vary: no two of thirty Home or Studio looks are the same', () => {
  for (const entry of [HOME, STUDIO]) assert.equal(new Set(SEEDS.map((seed) => JSON.stringify(opsOf(newLook(entry, seed))))).size, SEEDS.length, entry.id);
});

// Ken, Run M7: the looks from before the M5 band and door are the legacy skins, exactly as they were
test('older look eras build the old look exactly, and each legacy card reads its own style', () => {
  for (const entry of [HOME, STUDIO]) {
    for (const instance of withLooks(Array.from({ length: 12 }, (_, index) => ({ ...entry.variant, id: 1000 + index, x: index - 6, y: 2, z: 0, rot: 0 })))) {
      const plain = JSON.stringify(opsOf({ ...instance, lk: undefined, seed: instance.lk }));
      for (const le of [0, 1]) {
        assert.equal(JSON.stringify(opsOf({ ...instance, le })), plain, `${entry.id} era ${le}: the old look`);
        const natural = legacyIndexOf({ ...instance, le });
        assert.equal(LEGACY_STYLES[entry.variant.family][natural - 1], naturalStyle(entry.variant.family, instance.lk));
        assert.equal(JSON.stringify(opsOf({ ...instance, le: MAKEOVER_ERA, lg: natural })), plain, `${entry.id}: its matching legacy card is the same look`);
      }
      assert.equal(legacyStyleOf({ ...instance, le: 0, lg: 0 }), null, 'lg 0 asks for the new look');
    }
    assert.equal(new Set(LEGACY_STYLES[entry.variant.family].map((style, index) => meshKey({ ...newLook(entry, 77), lg: index + 1 }))).size, LEGACY_STYLES[entry.variant.family].length, 'each legacy card its own mesh');
  }
});

// Ken, Run M8: the look era rose to 3 for the PVC hydroponics; new pieces still lock a made-over era
test('new pieces lock the made-over era; tray pictures show the new look from the door side', () => {
  assert.ok(LOOK_ERA >= MAKEOVER_ERA);
  for (const entry of [HOME, STUDIO]) {
    const tray = trayLook(entry.variant);
    assert.equal(legacyStyleOf(tray), null, `${entry.id}: tray shows the new look`);
    const { toward } = viewBasis({ azimuth: doorView(tray) });
    const side = DOOR_SIDE[entry.variant.family];
    const normal = [[1, 0], [0, 1], [-1, 0], [0, -1]][side];
    assert.ok(toward[0] * normal[0] + toward[1] * normal[1] > 0.3, `${entry.id}: door face toward the thumbnail camera`);
  }
  assert.equal(doorView({ ...newLook(HOME, 5), le: 1 }), null, 'legacy looks keep the usual pick');
  assert.ok(Math.floor((LOOK_ERA * LOOK_SPAN + 5) / LOOK_SPAN) >= MAKEOVER_ERA);
});

test('made-over looks print as one watertight piece that passes the print checks', async () => {
  const { getSolids } = await import('./helpers.js');
  const { meshStats } = await import('../js/core/meshtools.js');
  const { checkPrintability } = await import('../js/core/printability.js');
  const solids = await getSolids();
  for (const entry of [HOME, STUDIO]) {
    for (const seed of SEEDS.slice(0, 3)) {
      const built = solids.buildVariant(newLook(entry, seed), { connectors: true });
      assert.equal(built.parts, 1, `${entry.id} ${seed} parts`);
      assert.equal(meshStats({ positions: built.solid.positions, index: built.solid.index }).watertight, true, `${entry.id} ${seed} watertight`);
      const check = checkPrintability(built.solid, { pieces: built.parts });
      assert.equal(check.status, 'pass', `${entry.id} ${seed}: ${JSON.stringify(check.rules)}`);
    }
  }
});

// Ken's live plan (read Dec 24, 2026): his placed Studios and Homes keep their exact look as the matching legacy look
const KEN_PIECES = [
  ...JSON.parse((await import('./fixtures/arcology-player2.json', { with: { type: 'json' } })).default.arcology.filed).pieces,
  { key: 'housing:1x1:1:4101:15:0:s3', cell: [-4, 5, 1], rot: 3, look: 5169298678, skin: 'housing:1x1:1:1021749643:12:1:384:j:x1' },
].filter((piece) => /^(housing|studio):/.test(piece.key));

test('Ken\'s placed Studios and Homes keep their exact look; the two wearing his designs never change', async () => {
  const { basicByKey } = await import('../js/core/arcology.js');
  const { lookParts } = await import('../js/core/basiclooks.js');
  assert.equal(KEN_PIECES.length, 8);
  for (const piece of KEN_PIECES) {
    const instance = { ...basicByKey(piece.key).variant, id: 1001, x: piece.cell[0], y: piece.cell[1], z: piece.cell[2], rot: piece.rot, ...lookParts(piece.look) };
    assert.ok(instance.le < MAKEOVER_ERA, `${piece.key} ${piece.look}: placed before the makeover`);
    if (piece.skin) {
      // A worn design is built from the design, whatever the look era or legacy pick
      const [, , , seed, mask, roof] = piece.skin.split(':');
      const worn = { ...instance, lk: Number(seed), wd: [Number(mask), Number(roof), 0] };
      const design = JSON.stringify(opsOf(worn));
      for (const extra of [{ le: MAKEOVER_ERA }, { lg: 0 }, { lg: 2 }]) assert.equal(JSON.stringify(opsOf({ ...worn, ...extra })), design, `${piece.skin}: design unchanged`);
      continue;
    }
    assert.equal(JSON.stringify(opsOf(instance)), JSON.stringify(opsOf({ ...instance, lk: undefined, seed: instance.lk })), `${piece.key} ${piece.look}: the look it had`);
    assert.ok(legacyIndexOf(instance) >= 1, 'worn as its matching legacy look');
  }
});

test('plans keep a legacy pick; without the badge picks become the new look; the badge is earned only by a new-era Studio or Home', async () => {
  const { cleanPlan, makeoverPlaced, withoutLegacy, newLooksKept, basicById } = await import('../js/core/arcology.js');
  const at = (id, x, extra) => ({ key: basicById(id).key, cell: [x, 0, 0], rot: 0, ...extra });
  const plan = cleanPlan({ pieces: [at('home', 0, { lg: 3 }), at('studio', 1, { lg: 9 }), at('studio', 2, { lg: -1 }), at('home', 3, { lg: 1.5 })], residents: {}, wires: null });
  assert.deepEqual(plan.pieces.map((piece) => piece.lg), [3, undefined, undefined, undefined], 'only whole picks up to the longest legacy list');
  assert.deepEqual(withoutLegacy({ pieces: [at('home', 0, { lg: 3 }), at('studio', 1), at('block', 2, { lg: 2 })] }).pieces.map((piece) => piece.lg), [0, undefined, 2]);
  const old = 1 * LOOK_SPAN + 9;
  const fresh = MAKEOVER_ERA * LOOK_SPAN + 9;
  assert.deepEqual(newLooksKept({ pieces: [at('home', 0, { look: old }), at('studio', 1), at('home', 2, { look: fresh }), at('home', 3, { look: old, lg: 2 })] }).pieces.map((piece) => piece.lg), [0, 0, undefined, 2]);
  assert.equal(makeoverPlaced({ pieces: [at('home', 0, { look: old }), at('studio', 1)] }), false, 'starter and older pieces');
  assert.equal(makeoverPlaced({ pieces: [at('block', 0, { look: fresh })] }), false, 'not a Studio or Home');
  assert.equal(makeoverPlaced({ pieces: [at('studio', 0, { look: fresh })] }), true);
});

// Save skin keeps the shown look: a made-over look saves as a made-over design; older designs keep their keys
// Ken, Run M8: saved designs never change, so the varied look saves marked :m2 and :m keeps the Run M7 shape
test('a made-over look saves as a design marked :m2 that wears and places as the same shape; legacy looks save as plain designs', async () => {
  const { savedLook, stampLook, withLooks: looks } = await import('../js/core/basiclooks.js');
  const { variantOf } = await import('../js/core/collection.js');
  const { variantKey, } = await import('../js/core/grid.js');
  const { designOf } = await import('../js/core/owned.js');
  const { wornShape } = await import('../js/core/skinfit.js');
  const { normalizeVariant } = await import('../js/core/catalog.js');
  for (const entry of [HOME, STUDIO]) {
    const placed = { ...entry.variant, id: 1001, x: 2, y: 1, z: 0, rot: 0 };
    const fresh = { ...placed, ...stampLook(placed) };
    const design = variantOf(savedLook(fresh));
    assert.ok(variantKey(design).endsWith(':m2'), `${entry.id}: marked`);
    const shown = JSON.stringify(opsOf(looks([fresh])[0]));
    // Worn as the Arcology wears it: the design's seed and shape
    const target = { ...placed, x: 5, id: 1002, look: undefined };
    const worn = { ...target, skin: variantKey(design), ws: design.seed, wd: wornShape(target, designOf(design)) };
    assert.equal(JSON.stringify(opsOf(looks([worn])[0])), shown, `${entry.id}: worn shows the saved look`);
    // Placed in the Sandbox, the design is that shape too
    assert.equal(JSON.stringify(opsOf({ ...design, id: 7, x: 0, y: 0, z: 0, rot: 0 })), shown, `${entry.id}: the Sandbox design`);
    // A legacy look saves as a plain design, as before
    const old = { ...placed, ...stampLook(placed, 1) };
    assert.equal(variantKey(variantOf(savedLook(old))).endsWith(':m'), false, `${entry.id}: legacy saves plain`);
  }
  assert.equal(normalizeVariant({ family: 'housing', fp: '1x2', h: 1, seed: 3, mask: 15, mo: 1 }).mo, undefined, 'only the 1x1 one-story shape');
  assert.equal(normalizeVariant({ family: 'hall', fp: '1x1', h: 1, seed: 3, mask: 15, mo: 1 }).mo, undefined, 'only Homes and Studios');
});
