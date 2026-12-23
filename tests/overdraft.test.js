import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCOLOGY_BASE_BRICKS, PIECE_ID_BASE } from '../js/config.js';
import { basicById, bricksBreakdown, bricksOfKey, capacityOf, planProblems, rentOf, planModules } from '../js/core/arcology.js';
import { bricksLeft, overdrawn, canPlace, canFile } from '../js/core/overdraft.js';
import { assignResident } from '../js/core/roster.js';
import { createBuild } from '../js/core/build.js';

const RARE = { rarity: 'rare', status: 'collection', score: 0 }; // a Rare at score 0, the 50% floor (Run M6)
const OVER_BY = 2; // Bricks below 0 after the pick-up

// A home and enough blocks that the build uses the base allowance plus 2
const home = basicById('home');
const block = basicById('block');
const blockCount = ARCOLOGY_BASE_BRICKS + OVER_BY - home.bricks;
const pieces = [{ key: home.key, cell: [0, 1, 0], rot: 0 }, ...Array.from({ length: blockCount }, (unused, index) => ({ key: block.key, cell: [index % 6 - 3, -2 - Math.floor(index / 6), 0], rot: 0 }))];
const used = () => bricksBreakdown(pieces).used;
const totalWith = (payers) => capacityOf(payers).total;

test('overdraft: taking a Rare at the 50% rent floor out of their home always goes, and Bricks fall to -2', () => {
  assert.equal(used(), ARCOLOGY_BASE_BRICKS + OVER_BY);
  const before = bricksLeft(used(), totalWith([RARE]));
  assert.equal(before, rentOf('rare', { score: 0 }) - OVER_BY);
  assert.ok(before >= 0, 'not overdrawn while housed');
  const records = [{ id: 'o1', home: PIECE_ID_BASE }];
  const modules = planModules({ pieces });
  const out = assignResident(records, modules, 'o1', null);
  assert.ok(out, 'the pick-up is never refused');
  assert.equal(out[0].home, null);
  const after = bricksLeft(used(), totalWith([]));
  assert.equal(after, -OVER_BY);
  assert.equal(overdrawn(used(), totalWith([])), true);
});

test('overdraft: at -2 a 1 Brick piece cannot be placed; a free one can', () => {
  assert.equal(bricksOfKey(block.key), 1);
  assert.equal(canPlace(1, -OVER_BY), false);
  assert.equal(canPlace(0, -OVER_BY), true);
  assert.equal(canPlace(1, 0), false, 'no spare Brick at 0');
  assert.equal(canPlace(1, 1), true);
});

test('overdraft: at -2 moving and turning a piece still go and the Bricks stay at -2', () => {
  const build = createBuild([], { cap: Infinity });
  build.setRules({ keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true, arcology: true });
  const ghost = build.ghostCell(block.variant, 3, 3, 0);
  assert.ok(ghost.ok && build.place(ghost.instance).ok);
  const id = build.modules[0].id;
  assert.equal(build.lift(id).ok, true, 'picked up');
  build.drop();
  assert.equal(build.move(id, { x: 2, y: 3, z: 0, rot: 0 }).ok, true, 'moved');
  assert.equal(build.rotate(id).ok, true, 'turned');
  // A move or turn changes a cell or a turn, never a key, so the price is the same
  const moved = pieces.map((piece, index) => (index === 1 ? { ...piece, cell: [2, 3, 0], rot: 1 } : piece));
  assert.equal(bricksLeft(bricksBreakdown(moved).used, totalWith([])), -OVER_BY);
});

test('overdraft: filing at -2 fails in the browser check; back at 0 or more it goes', () => {
  assert.equal(canFile(used(), totalWith([])), false);
  assert.deepEqual(planProblems({ pieces, residents: {} }, { groups: [], residents: {} }).problems, ['over-bricks']);
  // Two blocks back to the tray: Bricks at 0
  const back = pieces.slice(0, pieces.length - OVER_BY);
  const level = bricksBreakdown(back).used;
  assert.equal(bricksLeft(level, totalWith([])), 0);
  assert.equal(canFile(level, totalWith([])), true);
  assert.deepEqual(planProblems({ pieces: back, residents: {} }, { groups: [], residents: {} }).problems, []);
  // Or the resident back home, paying rent again
  assert.equal(canFile(used(), totalWith([RARE])), true);
});
