import { PUZZLE_DIFFICULTY } from '../config.js';
import { COPY } from './copy.js';

const DATE_PARTS = { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }; // NOV 29 2026
const JOIN = ' · '; // middle dot between facts

// Daily date in caps without the comma
export const capsDate = (date) => new Date(date + 'T00:00:00Z').toLocaleDateString('en-US', DATE_PARTS).replace(',', '').toUpperCase();

// Weekday, difficulty and residents in caps
export function weekLine(puzzle) {
  const week = Number.isInteger(puzzle.week) ? puzzle.week : 0;
  const count = `${puzzle.residents.length} ${COPY.puzzleResidents}`;
  return [COPY.puzzleWeekdays[week], COPY.puzzleDifficulty[PUZZLE_DIFFICULTY[week]], count].join(JOIN).toUpperCase();
}

// Lines of the puzzle info card: title, seed, weekday line, description or null
export function introLines(game) {
  const puzzle = game.puzzle;
  const description = typeof puzzle.description === 'string' && puzzle.description.trim() ? puzzle.description.trim() : null;
  if (game.kind === 'daily') return { title: capsDate(game.date), seed: `${COPY.puzzleSeed} ${puzzle.seed}`, line: weekLine(puzzle), description };
  return { title: COPY.puzzleInfinite.toUpperCase(), seed: `${COPY.puzzleSeed} ${game.seed}`, line: `${COPY.puzzlePlaysAs.toUpperCase()} ${weekLine(puzzle)}`, description };
}
