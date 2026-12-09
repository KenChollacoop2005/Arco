import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECE_ID_BASE } from '../js/config.js';
import { basicById, planModules } from '../js/core/arcology.js';
import { withLooks } from '../js/core/basiclooks.js';
import { plotJoins, withJoins, slotLayout } from '../js/core/plots.js';
import { plotFacts, neighboursOf } from '../js/core/breeding.js';
import { meshKey } from '../js/core/amenityfit.js';
import { buildRecipe } from '../js/core/recipes.js';
import { getSolids } from './helpers.js';

const EAST = 1; // world side bits: east, north, west, south
const NORTH = 2;
const WEST = 4;

let nextId = PIECE_ID_BASE;
const piece = (id, x, y, z = 0, rot = 0, extra = {}) => ({ ...basicById(id).variant, id: nextId++, x, y, z, rot, ...extra });

test('touching planters and farm plots join, each only with its own type and level', () => {
  const left = piece('farm', 0, 0);
  const right = piece('farm', 1, 0);
  const plotA = piece('plot', 0, 3);
  const plotB = piece('plot', 0, 4);
  const mixed = piece('plot', 2, 0);
  const raised = piece('farm', 0, 1, 1);
  const diagonal = piece('farm', 2, 1);
  const joins = plotJoins([left, right, plotA, plotB, mixed, raised, diagonal]);
  assert.equal(joins.get(left.id), EAST);
  assert.equal(joins.get(right.id), WEST, 'the farm plot east of it is another type');
  assert.equal(joins.get(plotA.id), NORTH);
  assert.equal(joins.get(plotB.id), 8);
  assert.equal(joins.has(mixed.id), false, 'a farm plot beside a planter stays apart');
  assert.equal(joins.has(raised.id), false, 'a planter a level up stays apart');
  assert.equal(joins.has(diagonal.id), false, 'corners do not join');
});

test('the scrappy hydroponic never joins', () => {
  const joins = plotJoins([piece('hydro', 0, 0), piece('hydro', 1, 0), piece('hydro', 0, 1)]);
  assert.equal(joins.size, 0);
});

test('joined sides turn into the piece frame, seam details go to one side of each seam, and the seed follows the cell', () => {
  const left = piece('farm', 0, 0, 0, 1);
  const right = piece('farm', 1, 0, 0, 0);
  const [shownLeft, shownRight] = withJoins(withLooks([left, right]));
  // Left plot turned a quarter: world east is its local south (side 3), and it draws that seam
  assert.equal(shownLeft.jn, (1 << 3) | (1 << 7));
  assert.equal(shownRight.jn, 1 << 2, 'the west side joins, the seam is drawn by its neighbour');
  const again = withJoins(withLooks([{ ...left, id: 99 }, { ...right, id: 98 }]));
  assert.equal(again[0].js, shownLeft.js, 'the seam seed comes from the cell, so it holds between loads');
  assert.notEqual(meshKey(shownLeft), meshKey(withLooks([left])[0]), 'a joined bed is its own mesh');
});

test('plain pieces never join: only looked Arcology plots do, so the Sandbox draws the same', () => {
  const plain = [piece('farm', 0, 0), piece('farm', 1, 0)];
  assert.equal(withJoins(plain), plain);
});

test('plots from a plan saved before joining existed join on load', () => {
  const plan = { pieces: [{ key: 'farm:1x1:1:4103:15:1', cell: [2, 2, 0], rot: 0 }, { key: 'farm:1x1:1:4103:15:1', cell: [3, 2, 0], rot: 2 }], residents: {}, core: [0, 0] };
  const modules = planModules(plan).filter((instance) => instance.id >= PIECE_ID_BASE);
  assert.equal(modules.length, 2, 'both planters load');
  const shown = withJoins(withLooks(modules));
  assert.ok(shown.every((instance) => instance.jn > 0), 'both draw as one bed');
});

test('slots along a joined edge count as breeding neighbours, across planters and across farm plots', () => {
  for (const id of ['farm', 'plot']) {
    const left = piece(id, 0, 0, 0, 0, { pid: 1 });
    const right = piece(id, 1, 0, 0, 0, { pid: 2 });
    const facts = plotFacts([left, right]);
    const plot = facts.find((fact) => fact.pid === 1);
    const across = Math.round(Math.sqrt(slotLayout(left).length));
    const edge = across - 1;
    const touching = neighboursOf(facts, plot, edge).filter((spot) => spot.pid === 2);
    assert.ok(touching.length >= 2, `${id}: the east edge slot sees the plot beside it (${touching.length})`);
    const joined = withJoins(withLooks([left, right]));
    assert.deepEqual(joined.map(slotLayout), withLooks([left, right]).map(slotLayout), `${id}: joining moves no slot`);
  }
});

test('joined beds build as printable solids with seam details', async () => {
  const solids = await getSolids();
  const shown = withJoins(withLooks([piece('farm', 0, 0), piece('farm', 1, 0), piece('plot', 0, 3), piece('plot', 0, 4)]));
  for (const instance of shown) {
    const built = solids.buildVariant(instance);
    assert.ok(built.render.positions.length > 0, meshKey(instance));
    const plain = buildRecipe(withLooks([{ ...instance, jn: undefined, js: undefined }])[0], 0.2);
    const joined = buildRecipe(instance, 0.2);
    assert.notEqual(joined.ops.length, plain.ops.length, 'the joined bed differs from the plain one');
  }
});
