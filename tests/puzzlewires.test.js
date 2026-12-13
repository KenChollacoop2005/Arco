import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PIECE_ID_BASE } from '../js/config.js';
import { parsePuzzle } from '../js/core/daily.js';
import { createBuild, withoutLinesOf } from '../js/core/build.js';
import { streamFrom } from '../js/core/stream.js';
import { anchorIds } from '../js/core/puzzle.js';
import { puzzleStart } from '../js/core/puzzleplay.js';

const puzzle = parsePuzzle(readFileSync(new URL('./fixtures/daily-2026-12-18.json', import.meta.url), 'utf8'));
const variants = new Map(puzzle.tray.map((entry) => [entry.key, entry.variant]));

// A puzzle build with the puzzle rules, the par pieces placed and lines between every piece and the site
function wiredBuild() {
  const start = puzzleStart(puzzle);
  const build = createBuild(start.modules, { stream: streamFrom(puzzle.stream) });
  build.setRules({ locked: [...anchorIds(puzzle.site)], keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true });
  build.setCap(Infinity);
  const ids = puzzle.par.layout.pieces.map((piece) => build.place({ ...variants.get(piece.key), x: piece.cell[0], y: piece.cell[1], z: piece.cell[2], rot: piece.rot }).id);
  const site = puzzle.site.map((instance) => instance.id);
  const line = (a, b, index) => ({ a: { module: a, index }, b: { module: b, index }, type: 'power', pivots: [[0, 0, index]] });
  const connections = [line(site[0], site[1], 0), ...ids.map((id, index) => line(id, site[index % site.length], index + 1))];
  build.setWiring({ connections, cuts: [{ a: { module: ids[0], index: 7 }, b: { module: site[0], index: 7 }, type: 'power', ports: true }] });
  return { build, ids, site };
}

const touches = (wiring, id) => [...wiring.connections, ...wiring.cuts].some((item) => item.a.module === id || item.b.module === id);

test('placing a piece never adds lines', () => {
  const { build } = wiredBuild();
  const before = build.wiring;
  const spare = puzzle.tray.find((entry) => entry.count > puzzle.par.layout.pieces.filter((piece) => piece.key === entry.key).length);
  for (let x = -5; x <= 5 && spare; x++) {
    const placed = build.place({ ...spare.variant, x, y: -5, z: 0, rot: 0 });
    if (placed.ok) break;
  }
  assert.deepEqual(build.wiring, before);
});

test('picking up cuts a piece\'s lines at both ends; putting it back unmoved restores them', () => {
  const { build, ids } = wiredBuild();
  const before = build.wiring;
  const id = ids[ids.length - 1];
  const lifted = build.lift(id);
  assert.equal(lifted.ok, true, lifted.reason);
  assert.equal(lifted.cut, true);
  assert.equal(touches(build.wiring, id), false);
  assert.equal(build.wiring.connections.length, before.connections.length - before.connections.filter((item) => item.a.module === id || item.b.module === id).length);
  build.drop();
  assert.deepEqual(build.wiring, before);
});

test('moving, returning and removing a piece remove its lines, and undo brings them back exactly', () => {
  const { build, ids } = wiredBuild();
  const before = build.wiring;
  const id = ids[ids.length - 1];
  const current = build.modules.find((instance) => instance.id === id);
  // Move: lifted, then put down in its own spot
  build.lift(id);
  const moved = build.move(id, { x: current.x, y: current.y, z: current.z, rot: current.rot });
  assert.equal(moved.ok, true, moved.reason);
  assert.equal(touches(build.wiring, id), false);
  assert.equal(build.wiring.connections.length < before.connections.length, true);
  build.undo();
  assert.deepEqual(build.wiring, before);
  // Return to the tray while carried, then a plain remove
  build.lift(id);
  assert.equal(build.remove([id]).ok, true);
  assert.equal(touches(build.wiring, id), false);
  build.undo();
  assert.deepEqual(build.wiring, before);
  assert.equal(build.remove([ids[0]]).ok, true);
  assert.equal(touches(build.wiring, ids[0]), false);
  assert.equal(build.wiring.cuts.length, 0);
  build.undo();
  assert.deepEqual(build.wiring, before);
  build.redo();
  assert.equal(touches(build.wiring, ids[0]), false);
});

test('a snapshot taken while carrying holds the lines from before the pick-up', () => {
  const { build, ids } = wiredBuild();
  const before = build.wiring;
  build.lift(ids[ids.length - 1]);
  const parked = build.snapshot();
  assert.deepEqual(parked.wiring, before);
  build.restore(parked);
  assert.deepEqual(build.wiring, before);
});

test('the sandbox keeps lines on a move', () => {
  const build = createBuild();
  const first = build.place({ ...puzzle.site[0], x: 0, y: 0, z: 0, rot: 0 });
  const second = build.place({ ...puzzle.site[0], x: 3, y: 0, z: 0, rot: 0 });
  build.setWiring({ connections: [{ a: { module: first.id, index: 0 }, b: { module: second.id, index: 0 }, type: 'power' }], cuts: [] });
  build.lift(second.id);
  assert.equal(build.move(second.id, { x: 3, y: 2, z: 0, rot: 0 }).ok, true);
  assert.equal(build.wiring.connections.length, 1);
  assert.deepEqual(withoutLinesOf(build.wiring, [second.id]).connections, []);
});

test('a piece placed across drawn lines removes them whole: no route, string or hit target is left, and undo brings them back', async () => {
  const { planServices } = await import('../js/core/services.js');
  const { pairKey } = await import('../js/core/wiring.js');
  const daily = parsePuzzle(readFileSync(new URL('../puzzles/2026-12-12.json', import.meta.url), 'utf8'));
  const kinds = new Map(daily.tray.map((entry) => [entry.key, entry.variant]));
  const build = createBuild(puzzleStart(daily).modules, { stream: streamFrom(daily.stream) });
  build.setRules({ locked: [...anchorIds(daily.site)], keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true });
  build.setCap(Infinity);
  for (const piece of daily.par.layout.pieces) build.place({ ...kinds.get(piece.key), x: piece.cell[0], y: piece.cell[1], z: piece.cell[2], rot: piece.rot });
  build.setWiring(daily.par.layout.wires);
  const before = build.wiring;
  const strings = (modules, wiring) => {
    const services = planServices(modules, daily.seed, { wiring, auto: false, decor: false });
    return [...services.pipes, ...services.wires].map((string) => pairKey(string.from, string.to));
  };
  assert.equal(strings(build.modules, before).length, before.connections.length, 'every par line is drawn');
  const placed = build.place({ ...daily.tray[0].variant, x: -4, y: -4, z: 0, rot: 0 });
  assert.equal(placed.ok, true, placed.reason);
  const gone = before.connections.filter((connection) => !build.wiring.connections.includes(connection));
  assert.equal(gone.length, 4, 'the podium breaks four lines');
  const left = strings(build.modules, build.wiring);
  const kept = build.wiring.connections.map((connection) => pairKey(connection.a, connection.b));
  for (const connection of gone) assert.equal(left.filter((key) => key === pairKey(connection.a, connection.b)).length, kept.filter((key) => key === pairKey(connection.a, connection.b)).length, 'no string of a removed line, so nothing to see or click');
  assert.equal(left.length, build.wiring.connections.length, 'every line still in the wiring is drawn');
  build.undo();
  assert.deepEqual(build.wiring, before);
});
