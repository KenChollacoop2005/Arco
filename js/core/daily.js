import { PUZZLE_FORMAT_VERSION, DAILY_GRACE_MS } from '../config.js';
import { generatePuzzle } from './puzzle.js';
import { randomSeedText } from './rng.js';
import { migrateTrait, liveTraits } from './residents.js';

export const DAILY_ZONE = 'America/New_York'; // days roll over at midnight here
export const DAILY_PREFIX = 'arco-'; // puzzle id before the date
export const INFINITE_PREFIX = 'infinite-'; // seed before a random Infinite seed
export const PUZZLE_DIR = 'puzzles/'; // daily files, one per date
const DAY_MS = 86400000; // one day in milliseconds

// Calendar date in New York as YYYY-MM-DD
export function easternDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: DAILY_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (type) => parts.find((entry) => entry.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

const EASTERN_OFFSETS_H = [4, 5]; // New York is 4 hours behind UTC in summer, 5 in winter

// First instant of the next Eastern day after now, as ms
export function easternMidnightAfter(now = new Date()) {
  const next = new Date(Date.parse(easternDate(now) + 'T00:00:00Z') + DAY_MS).toISOString().slice(0, 10);
  for (const hours of EASTERN_OFFSETS_H) {
    const at = Date.parse(`${next}T0${hours}:00:00Z`);
    if (easternDate(new Date(at)) === next && easternDate(new Date(at - 1)) !== next) return at;
  }
  throw new Error(`no Eastern midnight after ${now.toISOString()}`);
}

// Time left as H:MM:SS, never below zero
export function countdownText(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const two = (value) => String(value).padStart(2, '0');
  return `${Math.floor(total / 3600)}:${two(Math.floor(total / 60) % 60)}:${two(total % 60)}`;
}

export const dailyId = (date) => DAILY_PREFIX + date;
export const dailyPath = (date) => `${PUZZLE_DIR}${date}.json`;

// Date a Daily id is ranked for now: today, or yesterday within the grace after midnight
export function rankedDailyDate(puzzleId, now = new Date()) {
  const today = easternDate(now);
  if (puzzleId === dailyId(today)) return today;
  const before = easternDate(new Date(now.getTime() - DAILY_GRACE_MS));
  return before !== today && puzzleId === dailyId(before) ? before : null;
}

// Dates from a YYYY-MM-DD start, count days long
export function datesFrom(start, count) {
  const base = Date.parse(start + 'T00:00:00Z');
  return Array.from({ length: count }, (unused, index) => new Date(base + index * DAY_MS).toISOString().slice(0, 10));
}

// Puzzle from file text, or null when it is not one this code reads
export function parsePuzzle(text) {
  let puzzle = null;
  try {
    puzzle = JSON.parse(text);
  } catch {
    return null;
  }
  const ok = puzzle && puzzle.format === PUZZLE_FORMAT_VERSION && typeof puzzle.id === 'string' && typeof puzzle.seed === 'string'
    && Array.isArray(puzzle.site) && Array.isArray(puzzle.tray) && Array.isArray(puzzle.residents) && puzzle.par && puzzle.par.layout && Number.isFinite(puzzle.par.points);
  if (!ok) return null;
  for (const resident of puzzle.residents) {
    if (Array.isArray(resident.wants)) resident.wants = liveTraits('want', resident.wants.map(migrateTrait));
    if (Array.isArray(resident.hates)) resident.hates = liveTraits('hate', resident.hates.map(migrateTrait));
    if (resident.dream) resident.dream = migrateTrait(resident.dream);
  }
  return puzzle;
}

// Daily for a date, same for everyone
export const makeDaily = (date) => generatePuzzle(dailyId(date), { id: dailyId(date), date });

// Today's puzzle; a missing file is reported
export async function loadDaily(readText, now = new Date()) {
  const date = easternDate(now);
  let puzzle = null;
  try {
    puzzle = parsePuzzle(await readText(dailyPath(date)));
  } catch {
    puzzle = null;
  }
  if (puzzle && puzzle.id === dailyId(date)) return { date, puzzle, ranked: true };
  return { date, puzzle: null, ranked: false, missing: true };
}

// Infinite puzzle from a seed, never ranked
export function infinitePuzzle(seed = randomSeedText(), onTry = null, week = null) {
  return { seed, puzzle: generatePuzzle(INFINITE_PREFIX + seed, { onTry, week }), ranked: false };
}
