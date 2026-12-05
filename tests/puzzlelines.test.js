import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { PIECE_ID_BASE } from '../js/config.js';
import { parsePuzzle } from '../js/core/daily.js';
import { layoutModules, scorePuzzleLayout, autoFor } from '../js/core/puzzle.js';
import { layoutOf, puzzleStart } from '../js/core/puzzleplay.js';
import { planServices } from '../js/core/services.js';
import { serviceBase, checkWiring, withCut, parseWiring, isDrawn } from '../js/core/wiring.js';
import { nearWall } from '../js/core/drawn.js';

const PUZZLES = new URL('../puzzles/', import.meta.url);
const files = readdirSync(PUZZLES).filter((name) => name.endsWith('.json')).sort();
const readPuzzle = (name) => parsePuzzle(readFileSync(new URL(name, PUZZLES), 'utf8'));
const FAST_DAY = '2026-12-18.json'; // a daily used across the puzzle tests
// First daily under the water source rule (Run F4L); earlier par lines may use old gutter outlets (2026-11-23 cannot be built), so they are exempt
const WATER_RULE_FROM = '2026-12-05';

test('every daily arrives pre-wired and par lines pass the drawing rules where a hand could draw them', () => {
  for (const name of files) {
    const puzzle = readPuzzle(name);
    assert.ok(puzzle.wires, `${name} has site lines`);
    assert.equal(autoFor(puzzle), false, `${name} uses drawn lines only`);
    const parWires = parseWiring(puzzle.par.layout.wires);
    assert.ok(parWires && parWires.connections.length > 0, `${name} par has lines`);
    const modules = layoutModules(puzzle, puzzle.par.layout);
    const base = serviceBase(modules);
    const checked = checkWiring(base, parWires).connections;
    if (name >= WATER_RULE_FROM) checked.forEach((result, index) => assert.ok(result.ok, `${name} par line ${index}: ${result.reason}`));
    for (const connection of parWires.connections) {
      assert.ok(isDrawn(connection), `${name} par lines carry pivots`);
      for (const pivot of connection.pivots) assert.ok(nearWall(base.context, pivot), `${name} pivot off the real wall`);
    }
    // Site lines join site pieces only, and pass on the site alone
    for (const connection of puzzle.wires.connections) assert.ok(connection.a.module < PIECE_ID_BASE && connection.b.module < PIECE_ID_BASE, name);
    // No line joins two ports of one module, and site pivots sit on the real wall too
    for (const connection of [...parWires.connections, ...puzzle.wires.connections]) assert.notEqual(connection.a.module, connection.b.module, `${name} line within one module`);
    const siteContext = serviceBase(puzzleStart(puzzle).modules).context;
    for (const connection of puzzle.wires.connections) for (const pivot of connection.pivots || []) assert.ok(nearWall(siteContext, pivot), `${name} site pivot off the real wall`);
    const siteBase = serviceBase(puzzleStart(puzzle).modules);
    if (name >= WATER_RULE_FROM) for (const result of checkWiring(siteBase, puzzle.wires).connections) assert.ok(result.ok, `${name} site line: ${result.reason}`);
  }
});

test('placed pieces get no automatic lines: par without its lines scores less', () => {
  const puzzle = readPuzzle(FAST_DAY);
  const bare = { ...puzzle.par.layout };
  delete bare.wires;
  const scored = scorePuzzleLayout(puzzle, bare);
  assert.equal(scored.valid, true);
  assert.ok(scored.score.points < puzzle.par.points, `${scored.score.points} under par ${puzzle.par.points}`);
});

test('a site line can be cut, and restoring the stored lines brings par back', () => {
  const puzzle = readPuzzle(FAST_DAY);
  const wires = parseWiring(puzzle.par.layout.wires);
  const site = puzzle.wires.connections[0];
  assert.ok(site, 'the daily has a site line');
  const cut = withCut(wires, site.a, site.b, site.type, true);
  assert.equal(cut.connections.length, wires.connections.length - 1);
  const scored = scorePuzzleLayout(puzzle, { ...puzzle.par.layout, wires: cut });
  assert.equal(scored.valid, true);
  assert.ok(scored.score.points <= puzzle.par.points);
  assert.equal(scorePuzzleLayout(puzzle, { ...puzzle.par.layout, wires }).score.points, puzzle.par.points);
  // Reset puts the site's own lines back
  assert.deepEqual(parseWiring(puzzle.wires), puzzle.wires);
});

test('a layout keeps its drawn lines with their pivots through saving', () => {
  const puzzle = readPuzzle(FAST_DAY);
  const modules = layoutModules(puzzle, puzzle.par.layout);
  const { layout } = layoutOf(modules, puzzle.par.layout.residents, puzzle.site, puzzle.par.layout.wires);
  const back = JSON.parse(JSON.stringify(layout));
  assert.deepEqual(parseWiring(back.wires), parseWiring(puzzle.par.layout.wires));
  assert.ok(back.wires.connections.some((connection) => connection.pivots.length > 0), 'some lines bend');
  assert.equal(scorePuzzleLayout(puzzle, back).score.points, puzzle.par.points);
});

test('puzzle cut: a site line goes and nothing reconnects on its own', () => {
  const puzzle = readPuzzle(FAST_DAY);
  const wires = parseWiring(puzzle.par.layout.wires);
  const site = puzzle.wires.connections[0];
  const modules = layoutModules(puzzle, puzzle.par.layout);
  const base = serviceBase(modules);
  const count = (services) => services.pipes.length + services.wires.length;
  const ends = (services) => [...services.pipes, ...services.wires].flatMap((string) => [string.from, string.to]).map((end) => `${end.module}:${end.index}`);
  const before = planServices(modules, puzzle.seed, { base, wiring: wires, auto: autoFor(puzzle) });
  const cut = withCut(wires, site.a, site.b, site.type, true);
  const after = planServices(modules, puzzle.seed, { base, wiring: cut, auto: autoFor(puzzle) });
  assert.equal(autoFor(puzzle), false, 'puzzles have no live automatic wiring');
  assert.ok(count(after) < count(before), 'the cut line is gone');
  // Every remaining string is one of the stored drawn lines, nothing new
  const drawnEnds = new Set(cut.connections.flatMap((connection) => [connection.a, connection.b]).map((end) => `${end.module}:${end.index}`));
  assert.ok(ends(after).every((end) => drawnEnds.has(end)), 'no automatic line appears');
  for (const end of [site.a, site.b]) assert.ok(!ends(after).includes(`${end.module}:${end.index}`) || cut.connections.some((connection) => [connection.a, connection.b].some((other) => other.module === end.module && other.index === end.index)), 'the cut ports carry only other drawn lines');
});

test('puzzles hang no clotheslines, tarps or string lights', () => {
  const puzzle = readPuzzle(FAST_DAY);
  const cache = new Map();
  scorePuzzleLayout(puzzle, puzzle.par.layout, { cache });
  const results = [...cache.values()].find((entry) => entry && entry.services);
  assert.ok(results, 'par was scored');
  const { services, lights } = results;
  assert.deepEqual([services.lines.length, services.laundry.length, services.tarps.length, services.lights.length], [0, 0, 0, 0]);
  assert.ok(lights.sources.every((source) => source.kind !== 'stringlights'));
});
