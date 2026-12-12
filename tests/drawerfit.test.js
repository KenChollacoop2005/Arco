import test from 'node:test';
import assert from 'node:assert/strict';
import { shareHeights, cardWidth } from '../js/ui/drawerfit.js';
import { DRAWER_CARD_MIN_PX } from '../js/config.js';

test('drawers share the room fairly and pass on what one does not need', () => {
  assert.deepEqual(shareHeights(500, [400, 400]), [250, 250]);
  assert.deepEqual(shareHeights(500, [100, 600]), [100, 400]);
  assert.deepEqual(shareHeights(500, [100, 200]), [100, 200]);
  assert.deepEqual(shareHeights(500, [700]), [500]);
  assert.deepEqual(shareHeights(-20, [300]), [0]);
});

test('each open drawer keeps at least its header and one row', () => {
  assert.deepEqual(shareHeights(300, [400, 400], [180, 180]), [180, 180]);
  assert.deepEqual(shareHeights(300, [100, 400], [180, 180]), [100, 200]);
  assert.deepEqual(shareHeights(407, [400, 400], [0, 214]), [193, 214], 'a kept row is taken from the other drawer');
});

test('cards shrink to fit before a drawer scrolls, never under the minimum', () => {
  assert.equal(DRAWER_CARD_MIN_PX, 110);
  assert.equal(cardWidth({ natural: 130, need: 300, share: 320, rows: 2 }), 130);
  assert.equal(cardWidth({ natural: 130, need: 330, share: 300, rows: 2 }), 115);
  assert.equal(cardWidth({ natural: 130, need: 600, share: 300, rows: 2 }), DRAWER_CARD_MIN_PX);
  assert.equal(cardWidth({ natural: 100, need: 600, share: 300, rows: 2 }), 100);
});
