import test from 'node:test';
import assert from 'node:assert/strict';
import { apiBase, createApi, localPuzzleBase } from '../js/ui/api.js';
import { API_BASE, PUZZLE_BASE_HEADER } from '../js/config.js';

const memory = () => {
  const items = new Map();
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value), removeItem: (key) => items.delete(key) };
};

test('local pages on any port use the dev Worker', () => {
  assert.equal(apiBase('127.0.0.1'), API_BASE.dev);
  assert.equal(apiBase('localhost'), API_BASE.dev);
  assert.equal(apiBase('kenchollacoop2005.github.io'), API_BASE.production);
  assert.equal(localPuzzleBase('http://127.0.0.1:5500/index.html#player=000-002'), 'http://127.0.0.1:5500/puzzles/');
  assert.equal(localPuzzleBase('http://localhost:8080/Arco/'), 'http://localhost:8080/Arco/puzzles/');
});

test('a submit to the dev Worker names the page folder; production sends none', async () => {
  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url, headers: init.headers });
    return new Response('{}', { status: 200 });
  };
  await createApi(memory(), API_BASE.dev, 'http://127.0.0.1:5500/puzzles/').submit({});
  await createApi(memory(), API_BASE.production, null).submit({});
  assert.equal(sent[0].headers[PUZZLE_BASE_HEADER], 'http://127.0.0.1:5500/puzzles/');
  assert.equal(sent[1].headers[PUZZLE_BASE_HEADER], undefined);
  delete globalThis.fetch;
});

test('no answer or a gateway error page reads as the server being down; the Worker own errors stay', async () => {
  const replies = [() => Promise.reject(new TypeError('Failed to fetch')), () => new Response('<html>502</html>', { status: 502 }), () => new Response('{"error":"server"}', { status: 500 }), () => new Response('{"error":"no-player"}', { status: 404 })];
  const errors = [];
  for (const reply of replies) {
    globalThis.fetch = async () => reply();
    errors.push((await createApi(memory(), API_BASE.production, null).profile('000-002')).error);
  }
  delete globalThis.fetch;
  assert.deepEqual(errors, ['offline', 'offline', 'server', 'no-player']);
});
