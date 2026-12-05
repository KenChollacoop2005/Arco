import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parsePuzzle } from '../js/core/daily.js';

const PUZZLES = new URL('../puzzles/', import.meta.url); // daily files
const LAST_FIXED = '2026-12-03'; // today when the farm want and named Exotics came in (Run F4b)
// SHA-256 of today's and past files before Run F4b (LF line ends), first 16 hex digits
const KEPT = JSON.parse(readFileSync(new URL('./fixtures/dailies-kept.json', import.meta.url), 'utf8'));
const LINE_ENDS = /\r\n/g; // Windows checkouts add carriage returns

// Par is not checked here: these days predate the water source rule (Run F4K), see tests/dailyports.test.js
test('today\'s and past dailies are byte for byte as before and load', () => {
  const files = readdirSync(PUZZLES).filter((file) => file.endsWith('.json') && file.slice(0, 10) <= LAST_FIXED).sort();
  assert.deepEqual(files, Object.keys(KEPT).sort());
  for (const file of files) {
    const text = readFileSync(new URL(file, PUZZLES), 'utf8');
    assert.equal(createHash('sha256').update(text.replace(LINE_ENDS, '\n')).digest('hex').slice(0, 16), KEPT[file], `${file} unchanged`);
    const puzzle = parsePuzzle(text);
    assert.ok(puzzle, `${file} loads`);
    assert.ok(puzzle.residents.every((resident) => !resident.exotic && resident.wants.every((trait) => trait.id !== 'farm')), `${file} has no new traits`);
  }
});
