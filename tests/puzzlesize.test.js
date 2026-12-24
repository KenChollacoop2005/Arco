import test from 'node:test';
import assert from 'node:assert/strict';
import { PUZZLE_WEEK, PUZZLE_CAPS } from '../js/config.js';
import { overCaps, capLimit, weekIndex, capKinds } from '../js/core/puzzlecaps.js';
import { checkPuzzles, FIRST_DAY } from './puzzlesizecheck.js';

const PUZZLES = 7; // generated puzzles checked here, the first week; tests/puzzlesizeweek2.test.js checks the second

test('the weekly ramp: Monday 2 residents, no hates or dream; Sunday 4, more hates and a dream', () => {
  assert.equal(PUZZLE_WEEK.length, 7);
  assert.deepEqual(PUZZLE_WEEK[0], { residents: 2, hates: [0, 0], dream: 0 });
  assert.equal(PUZZLE_WEEK[6].residents, 4);
  assert.equal(PUZZLE_WEEK[6].dream, 1);
  for (let day = 1; day < 7; day++) {
    assert.ok(PUZZLE_WEEK[day].residents >= PUZZLE_WEEK[day - 1].residents, `residents rise by day ${day}`);
    assert.ok(PUZZLE_WEEK[day].hates[1] >= PUZZLE_WEEK[day - 1].hates[1], `hates rise by day ${day}`);
    assert.ok(PUZZLE_WEEK[day].dream >= PUZZLE_WEEK[day - 1].dream, `dreams rise by day ${day}`);
  }
  assert.deepEqual(['2027-01-04', '2027-01-09', '2027-01-10'].map(weekIndex), [0, 5, 6]);
});

test('cap kinds and limits by hand', () => {
  assert.deepEqual(capKinds({ family: 'pumproom' }), ['pump', 'pumproom']);
  assert.deepEqual(capKinds({ family: 'generator' }), ['power', 'generator', 'industrial']);
  assert.deepEqual(capKinds({ family: 'housing', jb: 1 }), ['relay']);
  assert.deepEqual(capKinds({ family: 'antenna', bc: 1 }), ['light']);
  assert.deepEqual([2, 3, 4].map((residents) => capLimit('water', residents)), [3, 4, 4]);
  assert.deepEqual([2, 4].map((residents) => capLimit('utility', residents)), [6, 8]);
  assert.deepEqual(overCaps([{ family: 'pumproom' }, { family: 'pumproom' }], 2), ['pumproom']);
  assert.equal(PUZZLE_CAPS.amenity.max, 2);
});

// Ken, Run E1: two weeks, split over two files so they run side by side (Run M9B); the 200 puzzle run is npm run test:slow
test(`${PUZZLES} generated puzzles, every weekday once (week 1 of 2), keep every cap, size and the ramp, and par meets every need`, () => {
  checkPuzzles(PUZZLES, FIRST_DAY);
});
