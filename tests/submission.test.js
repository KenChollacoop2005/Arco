import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom } from './fakedom.js';
import { PIECE_ID_BASE } from '../js/config.js';
import { parsePuzzle, easternDate, dailyId } from '../js/core/daily.js';
import { createBuild } from '../js/core/build.js';
import { streamFrom } from '../js/core/stream.js';
import { assignmentsOf } from '../js/core/roster.js';
import { anchorIds, layoutModules } from '../js/core/puzzle.js';
import { puzzleStart, layoutOf, playScore, submissionOf } from '../js/core/puzzleplay.js';
import { parseWiring, emptyWiring } from '../js/core/wiring.js';

const DAY = '2026-12-16'; // its rain catcher feeds two homes, so moving it costs happiness
const SOURCE_ID = 20; // the site rain catcher moved and put back
const file = parsePuzzle(readFileSync(new URL(`../puzzles/${DAY}.json`, import.meta.url), 'utf8'));
// Same puzzle under today's id, so the board treats it as ranked
const puzzle = { ...file, id: dailyId(easternDate(new Date())) };

function parBuild() {
  const modules = layoutModules(puzzle, puzzle.par.layout);
  const build = createBuild(modules, { stream: streamFrom(puzzle.stream) });
  build.restore({ modules, wiring: parseWiring(puzzle.par.layout.wires) || emptyWiring(), undoStack: [], redoStack: [], cap: Infinity, stream: streamFrom(puzzle.stream), rules: { locked: new Set(anchorIds(puzzle.site)), keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true } });
  const records = puzzleStart(puzzle).records.map((record) => ({ ...record, home: puzzle.par.layout.residents[record.id] ?? null }));
  const layoutNow = () => layoutOf(build.modules, assignmentsOf(records), puzzle.site, build.wiring).layout;
  return { build, layoutNow };
}

test('a submission scores the layout it sends, not an older report', async () => {
  const { build, layoutNow } = parBuild();
  const truth = submissionOf(puzzle, layoutNow());
  const source = build.modules.find((instance) => instance.id === SOURCE_ID);
  assert.equal(build.move(SOURCE_ID, { x: source.x + 1, y: source.y, z: source.z, rot: source.rot }).ok, true);
  const movedLayout = layoutNow();
  // An older scoring from mid-edit: source moved, one resident carried out
  const midLayout = { ...movedLayout, residents: { ...movedLayout.residents, r3: null } };
  const moved = playScore(puzzle, midLayout);
  build.undo();
  const undone = layoutNow();
  // The shown report still holds the moved scoring while the layout is the undone one
  const stale = { ...moved, puzzle, layout: undone };
  const movedMeters = submissionOf(puzzle, midLayout);
  assert.notDeepEqual(movedMeters.happiness, truth.happiness);
  installFakeDom();
  const { setupBoard } = await import('../js/ui/board.js');
  const sent = [];
  const api = { user: () => ({ playerId: 1 }), submit: async (body) => (sent.push(body), { ok: true, data: {} }), leaderboard: async () => ({ ok: false }), onChange: () => {} };
  const board = setupBoard(api, { section: document.createElement('section'), openProfile: () => {}, submission: async (given, layout) => submissionOf(given, layout) });
  await board.post({ puzzle, kind: 'daily' }, stale);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].layout, undone);
  assert.deepEqual(sent[0].happiness, truth.happiness);
  assert.equal(sent[0].percent, truth.percent);
  assert.equal(sent[0].points, truth.points);
});

test('an invalid layout gives no submission', () => {
  assert.equal(submissionOf(puzzle, { pieces: [{ key: 'nope', cell: [0, 0, 0], rot: 0 }], residents: {} }), null);
});
