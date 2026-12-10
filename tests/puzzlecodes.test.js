import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { infinitePuzzle } from '../js/core/daily.js';
import { ARCH_FAMILY } from '../js/core/catalog.js';
import { layoutModules } from '../js/core/puzzle.js';

// Infinite codes and their puzzle hashes, measured on e14d3d2 (before stairs and arches)
const CODES = { k7m2qp: '97b9334aa1881f42', '8rh52a': '2fb66bfa8819a23f', h4ttn2: 'ad4b04436ed3dd43' };

test('old Infinite codes still make the same puzzles, with no arches', () => {
  for (const [code, hash] of Object.entries(CODES)) {
    const { puzzle } = infinitePuzzle(code);
    assert.equal(createHash('sha256').update(JSON.stringify(puzzle)).digest('hex').slice(0, 16), hash, code);
    const parts = [...layoutModules(puzzle, puzzle.par.layout), ...puzzle.tray.map((entry) => entry.variant)];
    assert.ok(parts.every((instance) => instance.family !== ARCH_FAMILY), `${code} arch`);
  }
});
