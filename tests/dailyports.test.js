import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parsePuzzle } from '../js/core/daily.js';
import { layoutModules, scorePuzzleLayout } from '../js/core/puzzle.js';
import { serviceBase, stringTypeOf } from '../js/core/wiring.js';
import { playablePort } from '../js/core/portview.js';

const PUZZLES = new URL('../puzzles/', import.meta.url); // daily files
const WATER_ENDS = ['water-in', 'water-out']; // a water line joins one outlet to one inlet

test('every daily par line joins ports the game shows, of the right kind, and par scores exactly', () => {
  const files = readdirSync(PUZZLES).filter((file) => file.endsWith('.json')).sort();
  assert.ok(files.length > 0);
  for (const file of files) {
    const puzzle = parsePuzzle(readFileSync(new URL(file, PUZZLES), 'utf8'));
    assert.ok(puzzle, `${file} loads`);
    const layout = puzzle.par.layout;
    // Ports as the game shows them: active and playable on the par structure
    const shown = new Map();
    for (const port of serviceBase(layoutModules(puzzle, layout)).mounts) if (playablePort(port)) shown.set(`${port.module}:${port.index}`, port);
    for (const line of (layout.wires && layout.wires.connections) || []) {
      const ends = [line.a, line.b].map((end) => shown.get(`${end.module}:${end.index}`));
      for (const [at, port] of ends.entries()) {
        const end = at === 0 ? line.a : line.b;
        assert.ok(port, `${file}: ${line.type} line end ${end.module}#${end.index} is a shown port`);
        assert.equal(stringTypeOf(port.type), line.type, `${file}: ${end.module}#${end.index} takes a ${line.type} line`);
      }
      if (line.type === 'water') assert.deepEqual(ends.map((port) => port.type).sort(), WATER_ENDS, `${file}: water line joins an outlet and an inlet`);
    }
    const scored = scorePuzzleLayout(puzzle, layout);
    assert.equal(scored.valid, true, `${file} par is valid`);
    assert.equal(scored.score.points, puzzle.par.points, `${file} par scores exactly`);
  }
});
