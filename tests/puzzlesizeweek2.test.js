import test from 'node:test';
import { checkPuzzles } from './puzzlesizecheck.js';

const PUZZLES = 7; // the second week of the two-week check in tests/puzzlesize.test.js
const SECOND_WEEK = '2027-01-11'; // FIRST_DAY plus 7, a Monday

test(`${PUZZLES} generated puzzles, every weekday once (week 2 of 2), keep every cap, size and the ramp, and par meets every need`, () => {
  checkPuzzles(PUZZLES, SECOND_WEEK);
});
