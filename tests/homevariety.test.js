import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { basicPieces } from '../js/core/arcology.js';
import { variantMounts, seated, stemClear } from '../js/core/mounts.js';
import { groupAt } from '../js/core/kit.js';
import { buildRecipe } from '../js/core/recipes.js';
import { faceClashes, boundsOf } from '../js/core/facefit.js';
import { MAKEOVER_ERA, HOME_HOOKS, STUDIO_HOOKS, madeOverMark } from '../js/core/homelooks.js';
import { HOME_ENTRANCES, HOME_ROOFS, HOME_WINDOWS, ROOF_ITEMS, SUBSTANTIAL_ENTRANCES, VARIED_SHAPE } from '../js/core/homevariety.js';
import { floatingParts, clippingParts } from './lookchecks.js';

const HOME = basicPieces().find((entry) => entry.id === 'home');
const STUDIO = basicPieces().find((entry) => entry.id === 'studio');
const SEEDS = Array.from({ length: 160 }, (_, index) => (index + 1) * 7919);
const H = 25;
const DOOR_TALL = 11.5;
const look = (entry, seed, extra = {}) => ({ ...entry.variant, id: 1001, x: 0, y: 0, z: 0, rot: 0, lk: seed, le: MAKEOVER_ERA, ...extra });
const built = (entry, seed, extra) => buildRecipe(look(entry, seed, extra), 0.1);
const glassOps = (ops) => ops.filter((op) => op.group === 'glass' && op.shape.kind === 'box');
const widest = (op) => Math.max(op.shape.max[0] - op.shape.min[0], op.shape.max[1] - op.shape.min[1]);
const lipped = (ops) => ops.some((op) => op.group === 'concreteStub' && op.shape.kind === 'box' && Math.abs(op.shape.min[2] - 12.6) < 0.01 && widest(op) > 20);
const roofed = (ops) => ops.some((op) => !op.cut && op.shape.kind !== undefined && boundsOf(op.shape).max[2] > H + 0.5);
const doorLeaves = (ops) => ops.filter((op) => op.group === 'darkStub' && op.shape.kind === 'box' && Math.abs(op.shape.max[2] - op.shape.min[2] - DOOR_TALL) < 0.01);

// Ken, Run M8: a Home reads as a Home: grouped or larger windows, plus two floors, a roof feature or a substantial entrance
test('every Home look reads as a Home, with or without its roof feature', () => {
  for (const seed of SEEDS) {
    for (const crown of [1, 0]) {
      const { ops, kit } = built(HOME, seed, { crown });
      const plan = kit.homePlan;
      assert.ok(Math.max(...glassOps(ops).map(widest)) >= 8, `${seed}: grouped or larger windows`);
      const twoFloors = lipped(ops);
      assert.equal(twoFloors, plan.floors === 'two', `${seed}: the slab lip only on two floors`);
      const roofFeature = crown === 1 && roofed(ops);
      assert.ok(twoFloors || roofFeature || SUBSTANTIAL_ENTRANCES.includes(plan.entrance), `${seed} crown ${crown}: ${plan.entrance} ${plan.floors}`);
    }
  }
});

test('every Studio look stays a compact single-storey Studio: one modest window a face, no lip, a low roof detail at most', () => {
  for (const seed of SEEDS) {
    const { ops } = built(STUDIO, seed);
    const glass = glassOps(ops);
    assert.equal(glass.length, 4, `${seed}: one window a face`);
    assert.ok(Math.max(...glass.map(widest)) <= 7.5, `${seed}: modest windows`);
    assert.equal(lipped(ops), false, `${seed}: no slab lip`);
    const top = Math.max(...ops.filter((op) => !op.cut).map((op) => boundsOf(op.shape).max[2]));
    assert.ok(top <= H + 3, `${seed}: roof detail kept low (${top})`);
    assert.equal(roofed(built(STUDIO, seed, { crown: 0 }).ops), false, `${seed}: nothing on the roof with a piece on top`);
  }
});

test('Home and Studio looks never float, clip, cover a port or a line hook, and stand on their walls', () => {
  for (const entry of [HOME, STUDIO]) {
    const ports = variantMounts(entry.variant);
    const hooks = entry === HOME ? HOME_HOOKS : STUDIO_HOOKS;
    const lines = ports.filter((port) => port.type === 'line');
    for (const seed of SEEDS) {
      for (const crown of [1, 0]) {
        const { ops, kit } = built(entry, seed, { crown });
        assert.deepEqual(faceClashes(kit), [], `${entry.id} ${seed}: face clashes`);
        assert.deepEqual(floatingParts(ops).map((op) => op.group), [], `${entry.id} ${seed}: floating parts`);
        assert.deepEqual(clippingParts(ops), [], `${entry.id} ${seed}: clipping parts`);
        for (const port of ports.filter((each) => each.type !== 'line')) {
          assert.ok(seated(ops, port.position, port.normal), `${entry.id} ${seed}: ${port.type} seated`);
          assert.notEqual(stemClear(ops, port.position, port.normal), null, `${entry.id} ${seed}: ${port.type} stem clear`);
        }
        assert.equal(lines.length, hooks.length);
        for (const port of lines) assert.equal(groupAt(ops, port.position.map((value, index) => value + port.normal[index] * 0.1)), null, `${entry.id} ${seed}: hook open`);
      }
    }
  }
});

// Tray cards and the Arcology camera see sides 0 and 1: every door opens toward one of them
test('every Home and Studio door faces the opening camera', () => {
  for (const entry of [HOME, STUDIO]) {
    for (const seed of SEEDS) {
      const { ops } = built(entry, seed);
      const leaves = doorLeaves(ops);
      assert.equal(leaves.length, 1, `${entry.id} ${seed}: one door`);
      const { min, max } = leaves[0].shape;
      const thinX = max[0] - min[0] < max[1] - min[1];
      const middle = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
      const front = thinX ? [max[0] + 0.5, middle[1], middle[2]] : [middle[0], max[1] + 0.5, middle[2]];
      assert.equal(groupAt(ops, front), null, `${entry.id} ${seed}: open in front of the door`);
      assert.ok(thinX ? middle[0] > 12.5 : middle[1] > 12.5, `${entry.id} ${seed}: on the +x or +y side`);
    }
  }
});

test('the rolls reach every entrance, floor reading, roof, window kind, roof item and Studio option', () => {
  const seen = new Set();
  for (const seed of Array.from({ length: 600 }, (_, index) => index * 7907 + 3)) {
    const home = built(HOME, seed).kit.homePlan;
    seen.add(`e:${home.entrance}`).add(`f:${home.floors}`).add(`r:${home.roof}`);
    for (const slot of home.slots) seen.add(`w:${slot.kind}`);
    for (const item of home.items) seen.add(`i:${item}`);
    const studio = built(STUDIO, seed).kit.studioPlan;
    seen.add(`d:${studio.doorSide}`).add(`p:${studio.panel ? studio.panel.kind : 'none'}`).add(`t:${studio.roof || 'none'}`);
  }
  const expected = [
    ...Object.keys(HOME_ENTRANCES).map((name) => `e:${name}`), 'f:two', 'f:tall', ...Object.keys(HOME_ROOFS).map((name) => `r:${name}`),
    ...Object.keys(HOME_WINDOWS).map((name) => `w:${name}`), 'w:corrugated', ...ROOF_ITEMS.map((name) => `i:${name}`),
    'd:0', 'd:1', 'p:panel', 'p:slot', 'p:grille', 'p:none', 't:pipe', 't:box', 't:pair', 't:none',
  ];
  for (const name of expected) assert.ok(seen.has(name), name);
});

// Ken, Run M8: saved designs never change; a design saved from the Run M7 look (:m) builds exactly as it did
test('designs saved from the Run M7 look build the same ops as before the variety', () => {
  const PINNED = { home: ['c7765f030de7d1f5', '674179057a56bb3e', '57aac540cdcf6fc7'], studio: ['a851049917ce30d5', '73aa249aeeef6853', '85afee96da68bfdb'] };
  for (const entry of [HOME, STUDIO]) {
    const hashes = [11, 4242, 90001].map((seed) => createHash('sha1').update(JSON.stringify(buildRecipe({ ...entry.variant, seed, mo: 1, id: 7, x: 0, y: 0, z: 0, rot: 0 }, 0.1).ops)).digest('hex').slice(0, 16));
    assert.deepEqual(hashes, PINNED[entry.id], entry.id);
  }
  assert.equal(madeOverMark('housing:1x1:1:5:15:0:m'), 1);
  assert.equal(madeOverMark('housing:1x1:1:5:15:0:m2'), VARIED_SHAPE);
  assert.equal(madeOverMark('housing:1x1:1:5:15:0'), 0);
});

test('one look of every entrance and floor reading prints as one watertight piece that passes', async () => {
  const { getSolids } = await import('./helpers.js');
  const { meshStats } = await import('../js/core/meshtools.js');
  const { checkPrintability } = await import('../js/core/printability.js');
  const solids = await getSolids();
  const picked = new Map();
  for (const seed of SEEDS) {
    const { kit } = built(HOME, seed);
    const key = `${kit.homePlan.entrance}/${kit.homePlan.floors}/${kit.homePlan.slots.some((slot) => slot.kind === 'box') ? 'box' : ''}`;
    if (!picked.has(key)) picked.set(key, [HOME, seed]);
    const studio = built(STUDIO, seed).kit.studioPlan;
    const studioKey = `studio/${studio.doorSide}/${studio.panel ? studio.panel.kind : ''}`;
    if (!picked.has(studioKey)) picked.set(studioKey, [STUDIO, seed]);
  }
  assert.ok(picked.size >= 14, `${picked.size} kinds`);
  for (const [key, [entry, seed]] of picked) {
    const solid = solids.buildVariant(look(entry, seed), { connectors: true });
    assert.equal(solid.parts, 1, `${key} parts`);
    assert.equal(meshStats({ positions: solid.solid.positions, index: solid.solid.index }).watertight, true, `${key} watertight`);
    const check = checkPrintability(solid.solid, { pieces: solid.parts });
    assert.equal(check.status, 'pass', `${key}: ${JSON.stringify(check.rules)}`);
  }
});
