import test from 'node:test';
import assert from 'node:assert/strict';
import { localPuzzleBase } from '../src/index.js';
import { PUZZLE_BASE_HEADER } from '../../js/config.js';

const ask = (value) => new Request('http://127.0.0.1:8787/submit', { method: 'POST', headers: value ? { [PUZZLE_BASE_HEADER]: value } : {} });
const dev = { LOCAL_PUZZLES: '1' };

test('the dev Worker reads daily files from any local page and port', () => {
  assert.equal(localPuzzleBase(ask('http://127.0.0.1:5500/puzzles/'), dev), 'http://127.0.0.1:5500/puzzles/');
  assert.equal(localPuzzleBase(ask('http://localhost:3000/Arco/puzzles/'), dev), 'http://localhost:3000/Arco/puzzles/');
  assert.equal(localPuzzleBase(ask('http://localhost/puzzles/'), dev), 'http://localhost/puzzles/');
});

test('the folder is refused off localhost, off the puzzles folder, or outside dev', () => {
  assert.equal(localPuzzleBase(ask('https://example.com/puzzles/'), dev), null);
  assert.equal(localPuzzleBase(ask('http://127.0.0.1.evil.com/puzzles/'), dev), null);
  assert.equal(localPuzzleBase(ask('http://127.0.0.1:5500/secrets/'), dev), null);
  assert.equal(localPuzzleBase(ask('not a url'), dev), null);
  assert.equal(localPuzzleBase(ask(''), dev), null);
  assert.equal(localPuzzleBase(ask('http://127.0.0.1:5500/puzzles/'), {}), null, 'production ignores it');
});
