import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePuzzle } from '../../js/core/daily.js';
import { anchorIds, scorePuzzleLayout } from '../../js/core/puzzle.js';
import { percentOf } from '../../js/core/scoring.js';
import { lightProblems } from '../src/checks.js';
import { verifyRow, siteNote } from '../../tools/verify-scores.js';

const DATE = '2026-11-30'; // today's file, unchanged by the rule
const puzzle = parsePuzzle(readFileSync(new URL(`../../puzzles/${DATE}.json`, import.meta.url), 'utf8'));
const loaded = () => puzzle;

// The par layout with one movable site piece moved onto another module, valid under the rules
function movedLayout() {
  const anchors = anchorIds(puzzle.site);
  for (const piece of puzzle.site.filter((instance) => !anchors.has(instance.id))) {
    for (const under of puzzle.site.filter((instance) => instance.id !== piece.id)) {
      const layout = { ...puzzle.par.layout, site: { [piece.id]: { cell: [under.x, under.y, under.z + under.h], rot: piece.rot & 3 } } };
      const result = scorePuzzleLayout(puzzle, layout);
      if (result.valid) return { layout, score: result.score };
    }
  }
  return null;
}

test('the Worker refuses a moved site piece on the plinth before storing it', () => {
  const piece = puzzle.site.find((instance) => !anchorIds(puzzle.site).has(instance.id));
  const layout = { ...puzzle.par.layout, site: { [piece.id]: { cell: [piece.x, piece.y, 0], rot: 0 } } };
  assert.deepEqual(lightProblems(puzzle, layout, { points: puzzle.par.points, percent: 100 }), ['site-on-plinth']);
});

test('verify re-scores a moved site piece at 1 point and names it in the report', () => {
  const found = movedLayout();
  assert.ok(found, 'a valid move exists');
  const { layout, score } = found;
  assert.ok(score.contributions.some((entry) => entry.kind === 'site-move' && entry.points === -1));
  const row = { id: 3, puzzle_id: puzzle.id, puzzle_date: DATE, points: score.points, percent: percentOf(score.points, puzzle.par.points), layout: JSON.stringify(layout) };
  assert.equal(verifyRow(row, loaded).verified, 1);
  // A client that left the move out claims a point too many
  const free = score.points + 1;
  assert.equal(verifyRow({ ...row, points: free, percent: percentOf(free, puzzle.par.points) }, loaded).verified, -1);
  assert.equal(siteNote(row, loaded), ' (site: 1 moved, 0 returned)');
  assert.equal(siteNote({ ...row, layout: JSON.stringify(puzzle.par.layout) }, loaded), '');
});

test('a site piece turned in place counts as a move: the Worker takes it and verify scores it at 1 point', () => {
  const anchors = anchorIds(puzzle.site);
  let found = null;
  for (const piece of puzzle.site.filter((instance) => !anchors.has(instance.id))) {
    for (const turn of [1, 2, 3]) {
      const layout = { ...puzzle.par.layout, site: { [piece.id]: { cell: [piece.x, piece.y, piece.z], rot: (piece.rot + turn) & 3 } } };
      const result = scorePuzzleLayout(puzzle, layout);
      if (result.valid) found = found || { layout, score: result.score };
    }
  }
  assert.ok(found, 'a valid turn exists');
  const { layout, score } = found;
  assert.deepEqual(lightProblems(puzzle, layout, { points: score.points, percent: percentOf(score.points, puzzle.par.points) }), []);
  assert.ok(score.contributions.some((entry) => entry.kind === 'site-move' && entry.count === 1 && entry.points === -1));
  const row = { id: 4, puzzle_id: puzzle.id, puzzle_date: DATE, points: score.points, percent: percentOf(score.points, puzzle.par.points), layout: JSON.stringify(layout) };
  assert.equal(verifyRow(row, loaded).verified, 1);
  assert.equal(siteNote(row, loaded), ' (site: 1 moved, 0 returned)');
});
