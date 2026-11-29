import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { POINTS } from '../js/config.js';
import { parsePuzzle } from '../js/core/daily.js';
import { anchorIds, demolishedCount } from '../js/core/puzzle.js';
import { variantKey } from '../js/core/grid.js';
import { scoreLayout } from '../js/core/scoring.js';
import { trayLeft, puzzleStart } from '../js/core/puzzleplay.js';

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
