import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePuzzle } from '../js/core/daily.js';
import { scorePuzzleLayout } from '../js/core/puzzle.js';
import { FLOOR_RULES } from '../js/core/residents.js';
import { SCORE_RULES, scoreRulesOn, FLOOR_LIVE_FROM } from '../js/core/scorerules.js';
import { verifyRow, updateSql } from '../tools/verify-scores.js';

const PUZZLES = new URL('../puzzles/', import.meta.url); // daily files
const LAST_PAST = '2026-12-24'; // last Daily played before this run
const readDaily = (date) => parsePuzzle(readFileSync(new URL(`${date}.json`, PUZZLES), 'utf8'));
const DATES = ['2026-12-05', '2026-12-08', '2026-12-16', '2026-12-17', '2026-12-21', '2026-12-23', '2026-12-26', '2026-12-28']; // a day under each rule row

// A stored row as the client sent it under a floor rule
function sentRow(date, floorRule, id = 1, user = 9) {
  const puzzle = readDaily(date);
  const layout = puzzle.par.layout;
  const score = scorePuzzleLayout({ ...puzzle, floorRule }, layout).score;
  return { id, user_id: user, puzzle_id: puzzle.id, puzzle_date: date, points: score.points, percent: score.percent, layout: JSON.stringify(layout) };
}

test('rule versions are dated, in order and start at the first Daily', () => {
  const days = SCORE_RULES.map((rules) => rules.from);
  assert.deepEqual(days, [...days].sort());
  assert.equal(new Set(days).size, days.length);
  for (const day of days) assert.match(day, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(days[0], '2026-11-19');
  assert.equal(scoreRulesOn('2026-12-04').name, 'first-dailies');
  assert.equal(scoreRulesOn('2026-12-05').name, 'water-sources');
  assert.equal(scoreRulesOn('2026-12-23').floorRule, FLOOR_RULES.lowest);
  assert.equal(scoreRulesOn('2026-12-25').floorRule, FLOOR_RULES.covered);
  assert.equal(scoreRulesOn('2026-12-24', true).floorRule, FLOOR_RULES.lowest, 'an old-floor account keeps the lowest floor');
  assert.equal(scoreRulesOn('2026-12-25', true).floorRule, FLOOR_RULES.lowestAll, 'from Dec 25 with a strict Floor N or lower (Run M10A)');
  assert.equal(scoreRulesOn('2026-12-25', true).storedFloor, FLOOR_RULES.covered, 'results sent before the deploy used the live covered rule');
  assert.equal(scoreRulesOn('2026-12-28', true).floorRule, FLOOR_RULES.covered);
});

test('verify-scores never flags a result scored under its own day\'s rules', () => {
  for (const date of DATES) {
    // An old-floor account only where its floor rule differs
    for (const oldFloor of scoreRulesOn(date, true).floorRule === scoreRulesOn(date).floorRule ? [false] : [false, true]) {
      const rules = scoreRulesOn(date, oldFloor);
      const row = sentRow(date, rules.floorRule);
      const verdict = verifyRow(row, undefined, new Set(oldFloor ? [row.user_id] : []));
      assert.equal(verdict.verified, 1, `${date}${oldFloor ? ' old floor' : ''} matches (${verdict.points} vs ${row.points})`);
    }
  }
});

test('the floor rule deploy day accepts either floor rule, other days only their own', () => {
  const before = sentRow(FLOOR_LIVE_FROM, FLOOR_RULES.lowest);
  const after = sentRow(FLOOR_LIVE_FROM, FLOOR_RULES.covered);
  assert.notEqual(before.points, after.points, 'the deploy day par layout scores differently under the two rules');
  assert.equal(verifyRow(before).verified, 1);
  assert.equal(verifyRow(after).verified, 1);
  assert.ok(FLOOR_LIVE_FROM <= LAST_PAST);
  const wrong = sentRow('2026-12-23', FLOOR_RULES.covered);
  const right = sentRow('2026-12-23', FLOOR_RULES.lowest);
  if (wrong.points !== right.points) assert.equal(verifyRow(wrong).verified, -1, 'a past day is held to its own floor rule');
});

test('a result whose rules need older code is skipped when that code is not at hand, never flagged or written', () => {
  const row = { id: 4, user_id: 2, puzzle_id: 'arco-2026-12-03', puzzle_date: '2026-12-03', points: 116, percent: 166, layout: '{}' };
  const verdict = verifyRow(row, undefined, new Set(), new Map());
  assert.equal(verdict.verified, 0);
  assert.equal(verdict.reason, 'old-rules');
  assert.equal(updateSql([verdict], [row]), '');
});

test('a listed account on Dec 25 to 27: a stored result is left alone, whether sent under the live rule or the strict one', () => {
  for (const date of ['2026-12-25', '2026-12-26', '2026-12-27']) {
    for (const rule of [FLOOR_RULES.covered, FLOOR_RULES.lowestAll]) {
      const row = sentRow(date, rule);
      assert.equal(verifyRow(row, undefined, new Set([row.user_id])).verified, 1, `${date} sent under ${rule}`);
    }
  }
});
