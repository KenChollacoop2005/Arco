import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { POINTS, PIECE_ID_BASE } from '../js/config.js';
import { parsePuzzle } from '../js/core/daily.js';
import { anchorIds, demolishedCount, movedSiteCount } from '../js/core/puzzle.js';
import { createBuild } from '../js/core/build.js';
import { normalizeVariant } from '../js/core/catalog.js';
import { variantKey } from '../js/core/grid.js';
import { scoreLayout } from '../js/core/scoring.js';
import { trayLeft, puzzleStart, layoutOf } from '../js/core/puzzleplay.js';

const puzzle = parsePuzzle(readFileSync(new URL('./fixtures/daily-2026-12-18.json', import.meta.url), 'utf8'));

test('demolition costs 3 points per returned site piece, as a named constant', () => {
  assert.equal(POINTS.demolition, -3);
  const score = scoreLayout([], { demolished: 2 });
  const entry = score.contributions.find((item) => item.kind === 'demolition');
  assert.deepEqual([entry.count, entry.points, score.raw], [2, -6, -6]);
  assert.equal(scoreLayout([], {}).contributions.some((item) => item.kind === 'demolition'), false);
});

test('a returned site piece keeps its cost when placed back; the start has none', () => {
  const movable = puzzle.site.find((instance) => !anchorIds(puzzle.site).has(instance.id));
  assert.ok(movable, 'the fixture has a movable site piece');
  const key = variantKey(movable);
  const returned = { pieces: [], residents: {}, site: { [movable.id]: null } };
  assert.equal(demolishedCount(puzzle, returned), 1);
  // Placed back anywhere as a tray piece of its key: no refund
  const back = { ...returned, pieces: [{ key, cell: [movable.x, movable.y, movable.z], rot: movable.rot }] };
  assert.equal(demolishedCount(puzzle, back), 1);
  assert.equal(demolishedCount(puzzle, { pieces: [], residents: {} }), 0);
});

test('the tray marks a returned site piece until it is placed back', () => {
  const movable = puzzle.site.find((instance) => !anchorIds(puzzle.site).has(instance.id));
  const key = variantKey(movable);
  const start = puzzleStart(puzzle).modules;
  assert.equal(trayLeft(puzzle, start).every((entry) => entry.site === 0), true);
  const without = start.filter((instance) => instance.id !== movable.id);
  assert.equal(trayLeft(puzzle, without).find((entry) => entry.key === key).site, 1);
  const placed = [...without, { ...movable, id: 1000 }];
  assert.equal(trayLeft(puzzle, placed).find((entry) => entry.key === key).site, 0);
});

// A small puzzle build: a two story stack, a lone house, and a tall house to stand on
const unit = (id, x, y, z, h = 1) => ({ ...normalizeVariant({ family: 'housing', fp: '1x1', h, seed: 5, mask: 15, roof: false }), id, x, y, z, rot: 0 });
function siteBuild() {
  const site = [unit(1, 0, 0, 0), unit(2, 0, 0, 1), unit(4, 3, 0, 0), unit(6, -3, 0, 0, 2)];
  const build = createBuild(site);
  build.setRules({ locked: [1, 4, 6], keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true });
  return { build, site };
}

test('moving a site piece costs 1 point for good: it must land on a module, and only undo or reset clears the mark', () => {
  assert.equal(POINTS.siteMove, -1);
  const { build, site } = siteBuild();
  // Onto the plinth is refused, and the ghost says so
  assert.equal(build.lift(2).ok, true);
  assert.equal(build.ghostCell(site[1], 5, 0, 0).ok, false);
  assert.equal(build.move(2, { x: 5, y: 0, z: 0, rot: 0 }).ok, false);
  // Onto the tall house: marked, and the layout records it
  assert.equal(build.move(2, { x: -3, y: 0, z: 2, rot: 0 }).ok, true);
  assert.equal(build.modules.find((instance) => instance.id === 2).siteMoved, 1);
  // Back on its own spot it stays moved
  build.lift(2);
  assert.equal(build.move(2, { x: 0, y: 0, z: 1, rot: 0 }).ok, true);
  const back = build.modules.find((instance) => instance.id === 2);
  assert.deepEqual([back.x, back.y, back.z, back.siteMoved], [0, 0, 1, 1]);
  const { layout } = layoutOf(build.modules, {}, site);
  assert.deepEqual(layout.site, { 2: { cell: [0, 0, 1], rot: 0 } });
  assert.equal(scoreLayout([], { moved: movedSiteCount({ site }, layout) }).points, 0, 'floored at 0, raw below');
  assert.equal(scoreLayout([], { moved: movedSiteCount({ site }, layout) }).raw, -1);
  // Undo both moves: the mark goes with them
  build.undo();
  build.undo();
  assert.equal(build.modules.find((instance) => instance.id === 2).siteMoved, undefined);
  assert.equal(layoutOf(build.modules, {}, site).layout.site, undefined);
});

test('turning a site piece in place is a move, on the plinth too; a cancelled pick-up costs nothing', () => {
  const { build, site } = siteBuild();
  build.setRules({ locked: [1, 6], keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true });
  assert.equal(build.rotate(4).ok, true, 'a site piece on the plinth turns in place');
  const turned = build.modules.find((instance) => instance.id === 4);
  assert.deepEqual([turned.z, turned.rot, turned.siteMoved], [0, 1, 1]);
  const { layout: turnedLayout } = layoutOf(build.modules, {}, site);
  assert.deepEqual(turnedLayout.site, { 4: { cell: [3, 0, 0], rot: 1 } });
  assert.equal(movedSiteCount({ site }, turnedLayout), 1);
  assert.equal(scoreLayout([], { moved: 1 }).raw, POINTS.siteMove);
  // Lifted and put down turned on its own cell is allowed; a new plinth cell is not
  build.lift(4);
  assert.equal(build.ghostCell(turned, 3, 0, 2).ok, true);
  assert.equal(build.move(4, { x: 3, y: 0, z: 0, rot: 2 }).ok, true);
  build.lift(4);
  assert.equal(build.move(4, { x: 5, y: 0, z: 0, rot: 2 }).ok, false);
  build.drop();
  build.undo();
  build.undo();
  assert.equal(build.rotate(2).ok, true);
  assert.equal(build.modules.find((instance) => instance.id === 2).siteMoved, 1);
  build.undo();
  build.lift(2);
  build.drop();
  assert.equal(layoutOf(build.modules, {}, site).layout.site, undefined);
});
