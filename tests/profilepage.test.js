import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseRoute, playerHash, boardsHash, BOARD_TABS } from '../js/core/route.js';
import { parsePlayerId, formatPlayerId } from '../js/core/playerid.js';
import { sketchRng, inkLine, inkRect, inkCircle, inkTick, sketchWeight, SKETCH_WEIGHT } from '../js/core/sketch.js';
import { COPY } from '../js/ui/copy.js';

test('profile route: #player= with or without the dash or hash, anything else is no page', () => {
  for (const hash of ['#player=000-002', '#player=000002', 'player=000-002', '#player=%23000-002', '#player=%23000002', '#player= 000-002']) {
    assert.deepEqual(parseRoute(hash), { view: 'player', id: 2, playerId: '#000-002' }, hash);
  }
  for (const hash of ['', '#', '#player=', '#player=2', '#player=00-002', '#player=0000-002', '#player=abc-def', '#player=000-000', '#player=%E0%A4%A', '#profile=000-002', null]) {
    assert.equal(parseRoute(hash), null, String(hash));
  }
  assert.deepEqual(parseRoute('#player=123-456'), { view: 'player', id: 123456, playerId: '#123-456' });
});

test('boards route: today by default, the three all-time tabs by name', () => {
  assert.deepEqual(parseRoute('#boards'), { view: 'boards', tab: 'today' });
  for (const tab of BOARD_TABS) assert.deepEqual(parseRoute(boardsHash(tab)), { view: 'boards', tab });
  assert.equal(boardsHash('today'), '#boards');
  assert.deepEqual(parseRoute('#boards=points'), { view: 'boards', tab: 'today' }, 'unknown tab falls back');
});

test('share links round trip: id, #000-002 and plain digits all give the same hash', () => {
  assert.equal(playerHash('#000-002'), '#player=000-002');
  assert.equal(playerHash('000002'), '#player=000-002');
  assert.equal(playerHash(2), '#player=000-002');
  assert.equal(playerHash(999999), '#player=999-999');
  assert.equal(playerHash('nope'), '');
  for (const id of [1, 42, 1000, 654321]) assert.equal(parseRoute(playerHash(id)).id, id);
});

test('find-player box: six digits with or without the dash', () => {
  for (const text of ['000-002', '000002', '#000-002', ' 000002 ', '#000002']) assert.equal(parsePlayerId(text), 2, text);
  for (const text of ['2', '00002', '0000002', '000 002', '000--002', 'abcdef', '', '000-000']) assert.equal(parsePlayerId(text), null, text);
  assert.equal(formatPlayerId(parsePlayerId('123456')), '#123-456');
});

test('hand drawn strokes are seeded per element: same key, same path; other keys differ', () => {
  const draw = (key) => {
    const rng = sketchRng(key);
    return [...inkRect(rng, 0, 0, 100, 60), inkCircle(rng, 50, 50, 40), inkTick(rng, 0, 0, 20), inkLine(rng, 0, 0, 10, 10)].join(' ');
  };
  assert.equal(draw('box:#000-002:wins'), draw('box:#000-002:wins'));
  assert.notEqual(draw('box:#000-002:wins'), draw('box:#000-002:played'));
  assert.notEqual(draw('box:#000-002:wins'), draw('box:#000-001:wins'));
  const rng = sketchRng('weights');
  for (let index = 0; index < 200; index++) {
    const weight = sketchWeight(rng, 1);
    assert.ok(weight >= SKETCH_WEIGHT[0] - 0.01 && weight <= SKETCH_WEIGHT[1] + 0.01, String(weight));
  }
});

test('a ruled line runs past both ends by the overshoot and stays near its line', () => {
  const rng = sketchRng('line');
  for (let index = 0; index < 50; index++) {
    const numbers = inkLine(rng, 10, 20, 110, 20, { overshoot: [1, 3] }).match(/-?\d+(\.\d+)?/g).map(Number);
    const [sx, sy, cx, cy, ex, ey] = numbers;
    assert.ok(sx <= 9.05 && sx >= 6.95, `start ${sx}`);
    assert.ok(ex >= 110.95 && ex <= 113.05, `end ${ex}`);
    assert.equal(sy, 20);
    assert.equal(ey, 20);
    assert.ok(Math.abs(cy - 20) <= 1.3 + 0.05 && cx > sx && cx < ex, `control ${cx} ${cy}`);
  }
});

test('the profile page is wired: hash pages, copy for every label, its stylesheet linked', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="profilePage"/);
  assert.match(html, /id="boardsPage"/);
  assert.match(html, /href="css\/profile\.css"/);
  const used = new Set();
  for (const file of ['profilepage.js', 'boardspage.js', 'board.js', 'account.js']) {
    const text = readFileSync(new URL(`../js/ui/${file}`, import.meta.url), 'utf8');
    for (const match of text.matchAll(/COPY\.(\w+)/g)) used.add(match[1]);
  }
  for (const key of used) assert.ok(key in COPY, key);
  const css = readFileSync(new URL('../css/profile.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /backdrop-filter|radial-gradient/, 'no glass panels or gradient blobs');
});
