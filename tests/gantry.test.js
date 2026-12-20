import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeVariant } from '../js/core/catalog.js';
import { worldFromModules, instanceCells, toBody } from '../js/core/grid.js';
import { checkPlacement, spanHolds } from '../js/core/placement.js';
import { checkStability } from '../js/core/stability.js';
import { jointGroups, moduleItems } from '../js/core/supports.js';

const at = (id, family, x, y, z = 0, fp = '1x1', h = 1, rot = 0) => ({ ...normalizeVariant({ family, fp, h, seed: 3 }), id, x, y, z, rot });
// A 1x3 gantry one story up, along y from cell (0, 1)
const gantryAt = (rot) => {
  const probe = at(9, 'gantry', 0, 1, 1, '1x3', 1, rot);
  return instanceCells(probe);
};
const ROT = [0, 1].find((rot) => new Set(gantryAt(rot).map((cell) => cell[0])).size === 1);
const gantry = () => at(9, 'gantry', 0, 1, 1, '1x3', 1, ROT);
const ends = () => {
  const ys = instanceCells(gantry()).map((cell) => cell[1]);
  return [Math.min(...ys), Math.max(...ys)];
};
const tower = (id, y) => at(id, 'housing', 0, y, 0, '1x1', 2);
const low = (id, y) => at(id, 'housing', 0, y, 0, '1x1', 1);

test('Arcology gantry: each end may join a wall at its level or rest on a top; the Daily rule is unchanged', () => {
  const [first, last] = ends();
  const walls = [tower(1, first - 1), tower(2, last + 1)];
  const between = worldFromModules(walls);
  assert.equal(checkPlacement(between, gantry(), { freeSides: true, arcology: true }).ok, true, 'walls at both ends');
  assert.equal(checkPlacement(between, gantry(), { freeSides: true }).ok, false, 'outside the Arcology both ends still need a top');
  assert.deepEqual(spanHolds(between, gantry()).map((hold) => hold.kind), ['wall', 'wall']);
  const mixed = worldFromModules([low(1, first), tower(2, last + 1)]);
  assert.equal(checkPlacement(mixed, gantry(), { freeSides: true, arcology: true }).ok, true, 'a deck at one end, a wall at the other');
  assert.deepEqual(spanHolds(mixed, gantry()).map((hold) => hold.kind), ['floor', 'wall']);
  const loose = worldFromModules([tower(2, last + 1)]);
  assert.equal(checkPlacement(loose, gantry(), { freeSides: true, arcology: true }).ok, false, 'one end with nothing');
  const lowWall = worldFromModules([low(1, first - 1), tower(2, last + 1)]);
  assert.equal(checkPlacement(lowWall, gantry(), { freeSides: true, arcology: true }).ok, false, 'a wall must reach the gantry level');
});

test('a wall-held gantry stands with its walls; a gantry on two tops keeps its own groups', () => {
  const [first, last] = ends();
  const modules = [tower(1, first - 1), tower(2, last + 1), gantry()];
  assert.equal(checkStability(modules.map(toBody)).status, 'pass');
  const groups = jointGroups(moduleItems(modules, instanceCells));
  assert.ok(groups.some((group) => group.members.includes(9) && group.members.includes(1) && group.members.includes(2)), 'joined to both walls');
  const onTops = [low(1, first), low(2, last), gantry()];
  const items = moduleItems(onTops, instanceCells);
  const plain = jointGroups(items.map(({ spanEnds, ...rest }) => rest));
  assert.deepEqual(jointGroups(items), plain, 'resting ends join nothing');
});
