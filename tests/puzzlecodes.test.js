import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { infinitePuzzle } from '../js/core/daily.js';
import { ARCH_FAMILY } from '../js/core/catalog.js';
import { layoutModules } from '../js/core/puzzle.js';

// Infinite codes and their puzzle hashes without the generator stamp, measured on e14d3d2
const CODES = { k7m2qp: 'd465288ddedcaf16', '8rh52a': '7bf1a7110945b5ad', h4ttn2: 'b75ff0bc7ca82d76' };

test('old Infinite codes still make the same puzzles, with no arches', () => {
  for (const [code, hash] of Object.entries(CODES)) {
    const { puzzle } = infinitePuzzle(code);
    const { generator, ...made } = puzzle; // the stamp moves with every generator bump
    assert.equal(createHash('sha256').update(JSON.stringify(made)).digest('hex').slice(0, 16), hash, code);
    const parts = [...layoutModules(puzzle, puzzle.par.layout), ...puzzle.tray.map((entry) => entry.variant)];
    assert.ok(parts.every((instance) => instance.family !== ARCH_FAMILY), `${code} arch`);
  }
});
