import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parsePuzzle } from '../js/core/daily.js';
import { layoutModules, scorePuzzleLayout } from '../js/core/puzzle.js';
import { serviceBase, stringTypeOf } from '../js/core/wiring.js';
import { playablePort } from '../js/core/portview.js';

const PUZZLES = new URL('../puzzles/', import.meta.url); // daily files
const WATER_ENDS = ['water-in', 'water-out']; // a water line joins one outlet to one inlet
// First daily under the water source rule (Run F4K); earlier pars may draw water from roof gutters, tanks or pumps, so they are exempt
const WATER_RULE_FROM = '2026-12-05';
// First daily under the floor rule (Run M9); today's and past pars were set under the lowest floor rule, which only ever scored lower
const FLOOR_RULE_FROM = '2026-12-25';

test('every daily from the water source rule on: par lines join shown ports of the right kind, and par scores exactly', () => {
  const files = readdirSync(PUZZLES).filter((file) => file.endsWith('.json') && file.slice(0, 10) >= WATER_RULE_FROM).sort();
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
    if (file >= FLOOR_RULE_FROM) assert.equal(scored.score.points, puzzle.par.points, `${file} par scores exactly`);
    else assert.ok(scored.score.points >= puzzle.par.points, `${file} par scores at least par`);
  }
});
