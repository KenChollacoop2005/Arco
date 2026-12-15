import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutDiff } from '../js/core/puzzleplay.js';
import { COPY } from '../js/ui/copy.js';

// Pieces shaped like Ken's draft: a locked look on every basic piece, one skin, one plot with slots
const planPieces = [
  { key: 'housing:1x1:1:4101:15:0:s3', cell: [-1, -1, 0], rot: 0, look: 2718600441, skin: 'housing:1x1:1:888050412:6:1:j' },
  { key: 'farm:1x1:1:4114:15:1', cell: [0, -2, 0], rot: 0, look: 399656227, pid: 3, plot: [{ c: 'basil', t: 1 }, null, null, null, null, null, null, null, null] },
  { key: 'stair:1x1:2:4106:15:0', cell: [-1, 0, 0], rot: 0, look: 699553483 },
];
const wires = { connections: [{ a: { module: 1, index: 1 }, b: { module: 1001, index: 0 }, type: 'power', pivots: [] }], cuts: [] };
const plan = { pieces: planPieces, residents: { o1: 1001 }, wires, skins: {}, core: [0, 0], ports: 3 };
// The scorer's layout: only key, cell and rot per piece, every resident listed
const scored = { pieces: planPieces.map(({ key, cell, rot }) => ({ key, cell, rot })), residents: { o1: 1001, o2: null }, wires };

test('filing check: a plan with locked looks, skins and plots matches its own score (Ken, Run T7)', () => {
  assert.equal(layoutDiff(scored, plan), null);
});

test('filing check: a real change is still caught and named', () => {
  assert.equal(layoutDiff({ ...scored, pieces: scored.pieces.map((piece, index) => (index === 0 ? { ...piece, rot: 1 } : piece)) }, plan), 'pieces');
  assert.equal(layoutDiff({ ...scored, residents: { o1: 1002 } }, plan), 'residents');
  assert.equal(layoutDiff({ ...scored, wires: undefined }, plan), 'wires');
  assert.equal(layoutDiff(null, plan), 'missing');
});

test('filing check: each failed step has its own plain message', () => {
  const messages = [COPY.arcologyScoreSlow, COPY.arcologyScoreError, COPY.arcologyScoreChanged];
  assert.equal(new Set(messages).size, 3);
  for (const text of messages) assert.match(text, /^Not filed: /);
  assert.equal(COPY.arcologyScoreFailed, undefined);
});
