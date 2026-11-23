import test from 'node:test';
import assert from 'node:assert/strict';
import { LOAD_WEIGHTS } from '../js/config.js';
import { emptyLoad, advanceLoad, loadShare, loadReady, triesShare } from '../js/core/loadprogress.js';

test('the loading bar adds up its stages and is ready only when all are done', () => {
  let state = emptyLoad();
  assert.equal(loadShare(state), 0);
  assert.equal(loadReady(state), false);
  state = advanceLoad(state, 'puzzle', 1);
  assert.ok(Math.abs(loadShare(state) - LOAD_WEIGHTS.puzzle) < 1e-9);
  state = advanceLoad(state, 'shaders', 1);
  assert.equal(loadReady(state), false, 'the site is not built yet');
  state = advanceLoad(state, 'structure', 1);
  assert.equal(loadReady(state), true);
  assert.ok(Math.abs(loadShare(state) - 1) < 1e-9);
});

test('stages only move forward and stay inside 0 to 1; generation tries never fill the stage alone', () => {
  let state = advanceLoad(emptyLoad(), 'puzzle', 0.6);
  state = advanceLoad(state, 'puzzle', 0.2);
  assert.equal(state.puzzle, 0.6);
  assert.equal(advanceLoad(state, 'puzzle', 5).puzzle, 1);
  assert.deepEqual(advanceLoad(state, 'nonsense', 1), state);
  assert.equal(triesShare(0), 0);
  assert.ok(triesShare(1) > 0 && triesShare(10) < 1 && triesShare(10) > triesShare(3));
});
