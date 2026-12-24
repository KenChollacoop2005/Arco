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

test('every look is told apart by family: the Home has its corner entrance and wide grouped windows, the Studio neither', () => {
  for (const seed of SEEDS) {
    const home = opsOf(newLook(HOME, seed));
    const studio = opsOf(newLook(STUDIO, seed));
    assert.equal(groupAt(home, NOTCH_POINT), null, `home ${seed}: corner entrance open`);
    assert.equal(groupAt(studio, NOTCH_POINT), 'concrete', `studio ${seed}: corner solid`);
    assert.ok(glassWidest(home) >= 8, `home ${seed}: grouped windows`);
    assert.ok(glassWidest(studio) <= 7.5, `studio ${seed}: modest windows`);
    // One window a face on the Studio
    assert.equal(studio.filter((op) => op.group === 'glass').length, 4, `studio ${seed}: one window per face`);
  }
});

test('the Home roof hut and rail show only with nothing on top; the Studio keeps a flat roof', () => {
  const above = (ops, H) => ops.filter((op) => !op.cut && op.shape.kind === 'box' && op.shape.max[2] > H + 0.5).length;
  for (const seed of SEEDS.slice(0, 10)) {
    assert.ok(above(opsOf(newLook(HOME, seed)), 25) > 0, 'hut when crowned');
    assert.equal(above(opsOf(newLook(HOME, seed, { crown: 0 })), 25), 0, 'nothing above with a piece on top');
    assert.equal(above(opsOf(newLook(STUDIO, seed)), 25), 0, 'Studio flat');
  }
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

test('new pieces lock the made-over era; tray pictures show the new look from the door side', () => {
  assert.equal(LOOK_ERA, MAKEOVER_ERA);
  for (const entry of [HOME, STUDIO]) {
    const tray = trayLook(entry.variant);
    assert.equal(legacyStyleOf(tray), null, `${entry.id}: tray shows the new look`);
    const { toward } = viewBasis({ azimuth: doorView(tray) });
    const side = DOOR_SIDE[entry.variant.family];
    const normal = [[1, 0], [0, 1], [-1, 0], [0, -1]][side];
    assert.ok(toward[0] * normal[0] + toward[1] * normal[1] > 0.3, `${entry.id}: door face toward the thumbnail camera`);
  }
  assert.equal(doorView({ ...newLook(HOME, 5), le: 1 }), null, 'legacy looks keep the usual pick');
  assert.equal(Math.floor((LOOK_ERA * LOOK_SPAN + 5) / LOOK_SPAN), MAKEOVER_ERA);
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
