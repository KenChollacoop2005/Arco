import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePuzzle } from '../js/core/daily.js';
import { layoutModules } from '../js/core/puzzle.js';
import { serviceBase, drawnStart, emptyWiring } from '../js/core/wiring.js';
import { checkSegment, checkLine, stemLine, pivotOnWall } from '../js/core/drawn.js';

const DAY = '2026-12-05'; // the first daily under the water source rule (Run F4L), never changed again

test('a pipe pivot run straight out from its outlet into the air passes the segment rule but not the wall rule, so the preview refuses it too', () => {
  const puzzle = parsePuzzle(readFileSync(new URL(`../puzzles/${DAY}.json`, import.meta.url), 'utf8'));
  const base = serviceBase(layoutModules(puzzle, puzzle.par.layout));
  const port = (module, index) => base.mounts.find((entry) => entry.module === module && entry.index === index);
  const [outlet, inlet] = [port(17, 3), port(10, 2)];
  assert.equal(outlet.type, 'water-out');
  assert.equal(inlet.type, 'water-in');
  // A straight run from the outlet toward the wall port, as the line tool offers it
  const pivot = [outlet.position[0], 25, outlet.position[2]];
  assert.ok(checkSegment(base.context, 'water', outlet.position, pivot, [stemLine(outlet)]).ok, 'the segment alone passes');
  assert.equal(pivotOnWall(base.context, pivot, [stemLine(outlet)]), false, 'the pivot hangs in the air');
  const start = drawnStart(base, emptyWiring(), { type: 'water' }, outlet, outlet);
  assert.equal(checkLine(base.context, 'water', [outlet.position, pivot, inlet.position], start, [stemLine(outlet), stemLine(inlet)]).reason, 'off-surface');
});
