import test from 'node:test';
import assert from 'node:assert/strict';
import { pickUpEnd, withConnection, emptyWiring } from '../js/core/wiring.js';
import { createBuild } from '../js/core/build.js';

const line = (a, b, pivots, type = 'power') => ({ a, b, type, pivots });
const first = line({ module: 1, index: 0 }, { module: 2, index: 3 }, [[1, 0, 0], [2, 0, 0]]);
const second = line({ module: 2, index: 3 }, { module: 5, index: 1 }, [[3, 0, 0]]);
const plain = { a: { module: 1, index: 0 }, b: { module: 7, index: 2 }, type: 'power' };
const wired = withConnection(withConnection(withConnection(emptyWiring(), first), plain), second);

test('picking up a line end: the newest drawn line at the port comes out, redrawn from its other end', () => {
  const atB = pickUpEnd(wired, { module: 5, index: 1 });
  assert.equal(atB.connection, second);
  assert.deepEqual(atB.from, { module: 2, index: 3 });
  assert.deepEqual(atB.pivots, [[3, 0, 0]]);
  assert.deepEqual(atB.wiring.connections, [first, plain]);
  // Port 2:3 holds two lines; the newer one goes, pivots run from its other end
  const shared = pickUpEnd(wired, { module: 2, index: 3 });
  assert.equal(shared.connection, second);
  assert.deepEqual(shared.from, { module: 5, index: 1 });
  const atA = pickUpEnd(withConnection(emptyWiring(), first), { module: 1, index: 0 });
  assert.deepEqual(atA.from, { module: 2, index: 3 });
  assert.deepEqual(atA.pivots, [[2, 0, 0], [1, 0, 0]], 'pivots reversed to start at the kept end');
  assert.notEqual(atA.pivots[0], first.pivots[1], 'copies, not the stored points');
  // Automatic connections without pivots and empty ports give nothing
  assert.equal(pickUpEnd(wired, { module: 7, index: 2 }), null);
  assert.equal(pickUpEnd(wired, { module: 9, index: 0 }), null);
});

test('a held line makes no undo step: put back restores it, a landed line is one step that undo takes back to the old line', () => {
  const build = createBuild([]);
  build.setWiring(wired);
  const picked = pickUpEnd(build.wiring, { module: 5, index: 1 });
  assert.equal(build.holdWiring(picked.wiring), true);
  assert.equal(build.holdingWiring(), true);
  assert.equal(build.holdWiring(picked.wiring), false, 'one held line at a time');
  assert.deepEqual(build.wiring.connections, [first, plain]);
  assert.equal(build.releaseWiring(), true);
  assert.equal(build.wiring, wired, 'Esc or right-click puts it back');
  assert.equal(build.releaseWiring(), false);
  // Picked up again and landed on another port
  build.holdWiring(pickUpEnd(build.wiring, { module: 5, index: 1 }).wiring);
  const moved = line({ module: 2, index: 3 }, { module: 6, index: 0 }, [[3, 0, 0], [4, 1, 0]]);
  build.setWiring(withConnection(build.wiring, moved));
  assert.equal(build.holdingWiring(), false);
  assert.deepEqual(build.wiring.connections, [first, plain, moved]);
  assert.equal(build.undo(), true);
  assert.equal(build.wiring, wired, 'undo brings the old line back');
  assert.equal(build.redo(), true);
  assert.deepEqual(build.wiring.connections, [first, plain, moved]);
  assert.equal(build.undo(), true);
  assert.equal(build.undo(), true);
  assert.deepEqual(build.wiring, emptyWiring(), 'and the step before it is still there');
});

test('undo while a line is held puts the line back first', () => {
  const build = createBuild([]);
  build.setWiring(wired);
  build.holdWiring(pickUpEnd(build.wiring, { module: 1, index: 0 }).wiring);
  build.undo();
  assert.deepEqual(build.wiring, emptyWiring());
  build.redo();
  assert.equal(build.wiring, wired);
});
