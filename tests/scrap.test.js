import test from 'node:test';
import assert from 'node:assert/strict';
import { scrapKey, scrapShape, scrapPath, scrapDrag, scrapZoom, SCRAP_VIEW, SCRAP_TILT_DEG, SCRAP_TURN_DEG, SCRAP_DRAG_DEG_PER_PX, SCRAP_ZOOM, SCRAP_PINHOLES, SCRAP_STAINS } from '../js/core/scrap.js';

const grant = { id: 'creator', granted: '2026-11-15T03:00:00Z' };

test('one grant always gives the same scrap; another player or grant gives another', () => {
  const key = scrapKey('000-002', grant);
  assert.deepEqual(scrapShape(key), scrapShape(key));
  assert.notDeepEqual(scrapShape(key).outline, scrapShape(scrapKey('000-001', grant)).outline);
  assert.notDeepEqual(scrapShape(key).outline, scrapShape(scrapKey('000-002', { ...grant, granted: '2026-11-16T03:00:00Z' })).outline);
});

test('the scrap stays inside its box with worn marks in their ranges and a small resting tilt', () => {
  for (const id of ['000-001', '000-002', '000-003', '123-456']) {
    const shape = scrapShape(scrapKey(id, grant));
    const [w, h] = SCRAP_VIEW;
    for (const [x, y] of shape.outline) assert.ok(x >= 0 && x <= w && y >= 0 && y <= h, `${x},${y}`);
    assert.ok(shape.outline.length > 20);
    assert.ok(shape.pinholes.length >= SCRAP_PINHOLES[0] && shape.pinholes.length <= SCRAP_PINHOLES[1]);
    assert.ok(shape.stains.length >= SCRAP_STAINS[0] && shape.stains.length <= SCRAP_STAINS[1]);
    assert.ok(Math.abs(shape.tilt) <= SCRAP_TILT_DEG);
    assert.match(scrapPath(shape.outline), /^M[\d.\s L]+Z$/);
  }
});

// Ken, Run D1: drag turns it and it stays put; twice the old 14 degree limit, still short of edge on
test('a drag turns the scrap from where it was, clamped so the back never shows', () => {
  assert.equal(SCRAP_TURN_DEG, 28);
  assert.ok(SCRAP_TURN_DEG < 90);
  const start = { rotateX: 0, rotateY: 0 };
  assert.deepEqual(scrapDrag(start, 0, 0), start);
  const moved = scrapDrag(start, 20, -10);
  assert.equal(moved.rotateY, 20 * SCRAP_DRAG_DEG_PER_PX);
  assert.equal(moved.rotateX, 10 * SCRAP_DRAG_DEG_PER_PX);
  assert.deepEqual(scrapDrag(moved, 0, 0), moved, 'letting go keeps the turn');
  assert.deepEqual(scrapDrag(start, 5000, -5000), { rotateY: SCRAP_TURN_DEG, rotateX: SCRAP_TURN_DEG });
  assert.deepEqual(scrapDrag(start, -5000, 5000), { rotateY: -SCRAP_TURN_DEG, rotateX: -SCRAP_TURN_DEG });
});

test('zoom multiplies and stops at its limits', () => {
  assert.equal(scrapZoom(1, 1.5), 1.5);
  assert.equal(scrapZoom(1, 100), SCRAP_ZOOM[1]);
  assert.equal(scrapZoom(1, 0.01), SCRAP_ZOOM[0]);
  assert.ok(SCRAP_ZOOM[0] < 1 && SCRAP_ZOOM[1] > 1);
});
