import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePuzzle } from '../js/core/daily.js';
import { validateLayout } from '../js/core/puzzle.js';
import { playScore, submitStatus } from '../js/core/puzzleplay.js';

const puzzle = parsePuzzle(readFileSync(new URL('../puzzles/2026-12-07.json', import.meta.url), 'utf8'));

test('blocked submit: a broken line names its rule, its number and where it runs', () => {
  const layout = structuredClone(puzzle.par.layout);
  const line = layout.wires.connections.find((connection) => connection.type === 'water');
  const at = layout.wires.connections.indexOf(line);
  // A pipe with a bend off to one side cannot run straight
  line.pivots = [[0, 0, 300]];
  const state = submitStatus(playScore(puzzle, layout));
  assert.equal(state.problem, 'bad-wire');
  assert.equal(state.detail.index, at);
  assert.equal(state.detail.type, 'water');
  assert.ok(typeof state.detail.reason === 'string' && state.detail.reason.length > 0);
  assert.ok(state.detail.points.length >= 2, 'points to light the line');
});

test('blocked submit: a misplaced piece names the placement check and the module', () => {
  const layout = structuredClone(puzzle.par.layout);
  const first = layout.pieces[0];
  layout.pieces.push({ ...first });
  const validity = validateLayout(puzzle, layout);
  assert.equal(validity.ok, false);
  const detail = validity.details.placement;
  assert.ok(detail, JSON.stringify(validity.problems));
  assert.ok(detail.module >= 1000);
  assert.equal(typeof detail.family, 'string');
  assert.ok(detail.reason.length > 0);
});
