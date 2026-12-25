import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rescoreDaily } from '../src/checks.js';
import { parsePuzzle } from '../../js/core/daily.js';

const DAY = '2026-12-25'; // par scores 98 on the covered floor rule, 90 on the lowest, 78 with a strict Floor N or lower
const puzzle = parsePuzzle(readFileSync(new URL(`../../puzzles/${DAY}.json`, import.meta.url), 'utf8'));
const layout = puzzle.par.layout;
// Stand-in scorer: the floor rule it was given, as a score
const byRule = (rules) => (given) => ({ valid: true, problems: [], score: rules[given.floorRule] });

// Run M10 (Ken): the Worker's own Daily score follows the rules of the Daily's date
test('rescoreDaily uses the dated rule, the old floor rule for listed accounts, and flags a difference', () => {
  const score = byRule({ covered: { points: 98, percent: 100 }, lowest: { points: 90, percent: 92 }, 'lowest-all': { points: 78, percent: 80 } });
  assert.deepEqual(rescoreDaily(puzzle, layout, DAY, false, { points: 98, percent: 100 }, score), { scored: true, valid: true, points: 98, percent: 100, differs: false, floorRule: 'covered' });
  assert.deepEqual(rescoreDaily(puzzle, layout, DAY, true, { points: 98, percent: 100 }, score), { scored: true, valid: true, points: 78, percent: 80, differs: true, floorRule: 'lowest-all' }, 'listed from Dec 25: strict Floor N or lower (Run M10A)');
  assert.equal(rescoreDaily(puzzle, layout, '2026-12-28', true, { points: 98, percent: 100 }, score).floorRule, 'covered', 'the old rule ends on Dec 28');
  assert.equal(rescoreDaily(puzzle, layout, DAY, false, { points: 120, percent: 122 }, score).differs, true, 'a tampered score differs');
});

test('rescoreDaily: deploy day keeps the earlier floor rule when it matches; old-code days are left alone; a throw is a bad layout', () => {
  const score = byRule({ covered: { points: 50, percent: 100 }, lowest: { points: 40, percent: 80 } });
  const deploy = rescoreDaily(puzzle, layout, '2026-12-24', false, { points: 40, percent: 80 }, score);
  assert.deepEqual([deploy.points, deploy.floorRule, deploy.differs], [40, 'lowest', false]);
  assert.deepEqual(rescoreDaily(puzzle, layout, '2026-11-19', false, { points: 1, percent: 1 }, score), { scored: false, reason: 'old-rules' });
  assert.deepEqual(rescoreDaily(puzzle, layout, DAY, false, { points: 1, percent: 1 }, () => { throw new Error('x'); }), { scored: true, valid: false, reason: 'bad-layout', floorRule: 'covered' });
});

test('rescoreDaily with the real scorer: the 12-25 par on both floor rules', () => {
  assert.deepEqual(rescoreDaily(puzzle, layout, DAY, false, { points: 98, percent: 100 }), { scored: true, valid: true, points: 98, percent: 100, differs: false, floorRule: 'covered' });
  const old = rescoreDaily(puzzle, layout, DAY, true, { points: 98, percent: 100 });
  assert.deepEqual([old.points, old.percent, old.floorRule], [78, 80, 'lowest-all']);
});
