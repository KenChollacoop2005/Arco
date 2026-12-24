import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { basicPieces, cleanPlan, basicById, withoutLegacy } from '../js/core/arcology.js';
import { variantMounts, seated } from '../js/core/mounts.js';
import { groupAt } from '../js/core/kit.js';
import { buildRecipe } from '../js/core/recipes.js';
import { meshKey } from '../js/core/amenityfit.js';
import { SLAB_SKINS, SLAB_HOOKS, slabSkinOf } from '../js/core/slabskins.js';
import { drawerOffer } from '../js/ui/skincards.js';
import { COPY } from '../js/ui/copy.js';

const SLAB = basicPieces().find((entry) => entry.id === 'slab');
const slab = (extra = {}) => ({ ...SLAB.variant, id: 1001, x: 0, y: 0, z: 0, rot: 0, lk: 77, le: 2, ...extra });
const opsOf = (worn) => buildRecipe(worn, 0.1).ops;
const hash = (ops) => createHash('sha1').update(JSON.stringify(ops)).digest('hex').slice(0, 16);

// Ken, Run M8: the current slab look stays the default; Solid and Panelled are its two skins
test('the default slab look is unchanged; Solid is one plain block and Panelled has one recessed panel a side', () => {
  for (const extra of [{}, { lg: 0 }]) assert.equal(hash(opsOf(slab(extra))), '87b13677707020e2', 'default look as before the skins');
  assert.deepEqual(SLAB_SKINS, ['solid', 'panelled']);
  const solid = opsOf(slab({ lg: 1 }));
  assert.equal(solid.filter((op) => !op.cut).length, 1, 'one solid block, nothing on it');
  assert.equal(solid.filter((op) => op.group === 'glass').length, 0);
  const panelled = opsOf(slab({ lg: 2 }));
  assert.equal(panelled.filter((op) => !op.cut).length, 1);
  assert.equal(panelled.filter((op) => op.cut).length, solid.filter((op) => op.cut).length + 4, 'one panel recess a side');
  for (const [x, y] of [[0.4, 12.5], [24.6, 12.5], [12.5, 0.4], [12.5, 24.6]]) {
    assert.equal(groupAt(panelled, [x, y, 12.5]), null, 'panel recessed');
    assert.equal(groupAt(solid, [x, y, 12.5]), 'concrete', 'solid face');
  }
  assert.equal(new Set([slab(), slab({ lg: 1 }), slab({ lg: 2 })].map(meshKey)).size, 3, 'each skin its own mesh');
  assert.equal(slabSkinOf(slab({ lg: 3 })), null, 'no third skin');
});

test('both slab skins keep the line hook seated and open, and print as one watertight piece', async () => {
  const lines = variantMounts(SLAB.variant).filter((port) => port.type === 'line');
  assert.equal(lines.length, SLAB_HOOKS.length);
  for (const [side, along, height, depth] of SLAB_HOOKS) {
    const port = lines.find((each) => each.side === side);
    assert.ok(Math.abs(port.position[0] - along) < 0.02 && Math.abs(port.position[2] - height) < 0.02 && Math.abs(port.position[1] - 0.1 - depth) < 0.02, 'hook pinned');
  }
  const { getSolids } = await import('./helpers.js');
  const { meshStats } = await import('../js/core/meshtools.js');
  const { checkPrintability } = await import('../js/core/printability.js');
  const solids = await getSolids();
  for (const lg of [1, 2]) {
    const ops = opsOf(slab({ lg }));
    for (const port of lines) {
      assert.ok(seated(ops, port.position, port.normal), `skin ${lg}: hook seated`);
      assert.equal(groupAt(ops, port.position.map((value, index) => value + port.normal[index] * 0.1)), null, `skin ${lg}: hook open`);
    }
    const built = solids.buildVariant(slab({ lg }), { connectors: true });
    assert.equal(built.parts, 1);
    assert.equal(meshStats({ positions: built.solid.positions, index: built.solid.index }).watertight, true);
    assert.equal(checkPrintability(built.solid, { pieces: built.parts }).status, 'pass', `skin ${lg} prints`);
  }
});

test('a slab skin pick is kept in plans and by the server, whatever badges the player has', () => {
  const piece = { key: basicById('slab').key, cell: [2, 0, 0], rot: 0, lg: 2 };
  const plan = cleanPlan({ pieces: [piece], residents: {}, wires: null });
  assert.equal(plan.pieces[0].lg, 2);
  assert.equal(withoutLegacy(plan).pieces[0].lg, 2, 'not a legacy look');
});

// Ken, Run M8: a piece with no skins shows only the one line, without the note under it
test('the skin drawer offers designs, the slab skins, or only the no-skins line', () => {
  assert.equal(drawerOffer({ designsFit: true, slab: false }), 'designs');
  assert.equal(drawerOffer({ designsFit: false, slab: true }), 'slab');
  assert.equal(drawerOffer({ designsFit: false, slab: false }), 'none');
  assert.equal(COPY.arcologySkinNoneHere, 'There are currently no skins for this piece.');
  assert.deepEqual(COPY.arcologySlabSkins, { solid: 'Solid', panelled: 'Panelled' });
});
