import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { infinitePuzzle } from '../js/core/daily.js';
import { ARCH_FAMILY } from '../js/core/catalog.js';
import { layoutModules } from '../js/core/puzzle.js';

// Infinite codes and their puzzle hashes without the generator stamp, measured again after a2a928f (Run T8)
// a2a928f's power rule changed the drawn lines of the first two and re-rolled h4ttn2
const CODES = { k7m2qp: 'bb311224e3dab202', '8rh52a': '416e509f2c24164b', h4ttn2: '31b4717136a8e233' };

test('old Infinite codes still make the same puzzles, with no arches', () => {
  for (const [code, hash] of Object.entries(CODES)) {
    const { puzzle } = infinitePuzzle(code);
    const { generator, ...made } = puzzle; // the stamp moves with every generator bump
    assert.equal(createHash('sha256').update(JSON.stringify(made)).digest('hex').slice(0, 16), hash, code);
    const parts = [...layoutModules(puzzle, puzzle.par.layout), ...puzzle.tray.map((entry) => entry.variant)];
    assert.ok(parts.every((instance) => instance.family !== ARCH_FAMILY), `${code} arch`);
  }
});
