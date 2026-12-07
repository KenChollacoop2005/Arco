import test from 'node:test';
import assert from 'node:assert/strict';
import { arcologyPuzzle, planLayout, starterPlan, starterSeed } from '../js/core/arcology.js';
import { playScore } from '../js/core/puzzleplay.js';

// The Arcology stand-in has no par; a layout not valid yet must still score
test('filing: an Arcology layout that is not valid yet scores without throwing', () => {
  const plan = starterPlan(starterSeed(2, '2026-12-07'));
  const puzzle = arcologyPuzzle({ seed: 2653121778, groups: [], residents: [] });
  const layout = planLayout(plan);
  const broken = { ...layout, pieces: [...layout.pieces, { ...layout.pieces[0] }] };
  const started = Date.now();
  const report = playScore(puzzle, broken);
  assert.equal(report.valid, false);
  assert.ok(report.problems.length > 0);
  assert.ok(report.score, 'a loose score is given');
  assert.ok(Array.isArray(report.evaluations));
  assert.ok(Date.now() - started < 5000, 'within a few seconds');
});
