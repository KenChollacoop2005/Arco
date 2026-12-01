import test from 'node:test';
import { checkPuzzles } from '../puzzlesizecheck.js';

const PUZZLES = 200; // generated puzzles checked, one per day

test(`${PUZZLES} generated puzzles keep every cap, size and the ramp, and par meets every need`, () => {
  checkPuzzles(PUZZLES);
});
