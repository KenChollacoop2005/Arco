import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { generatePuzzle } from '../js/core/puzzle.js';

// Saved generated puzzles: tests read these instead of generating each run
// Rebuild after a generator or rule change: node tools/puzzle-fixtures.js
export const PUZZLE_FIXTURES = new URL('./fixtures/puzzles/', import.meta.url);
export const RECORD_ENV = 'ARCO_RECORD_PUZZLES'; // set to 1 by the rebuild: generate and save instead of reading

const fileOf = (seed, { date = null, week = null } = {}) => new URL(`${`${seed}${date ? `@${date}` : ''}${week !== null ? `~w${week}` : ''}`.replace(/[^\w@~.-]/g, '_')}.json`, PUZZLE_FIXTURES);

// The saved puzzle for a seed and its options, as generatePuzzle(seed, options) made it
export function savedPuzzle(seed, options = {}) {
  const file = fileOf(seed, options);
  if (process.env[RECORD_ENV] === '1') {
    const text = JSON.stringify(generatePuzzle(seed, options));
    mkdirSync(PUZZLE_FIXTURES, { recursive: true });
    writeFileSync(file, text);
    return JSON.parse(text);
  }
  if (!existsSync(file)) throw new Error(`No saved puzzle for ${seed}: run node tools/puzzle-fixtures.js`);
  return JSON.parse(readFileSync(file, 'utf8'));
}
