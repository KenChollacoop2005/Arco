import test from 'node:test';
import assert from 'node:assert/strict';
import { scrapKey, scrapShape, scrapPath, scrapTilt, SCRAP_VIEW, SCRAP_TILT_DEG, SCRAP_PINHOLES, SCRAP_STAINS } from '../js/core/scrap.js';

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

test('pointer tilt is clamped to the limit, so the back never shows', () => {
  assert.deepEqual(scrapTilt(0.5, 0.5, 12), { rotateY: 0, rotateX: 0 });
  assert.deepEqual(scrapTilt(1, 0, 12), { rotateY: 12, rotateX: 12 });
  const far = scrapTilt(-3, 5, 12);
  assert.equal(far.rotateY, -12);
  assert.equal(far.rotateX, -12);
});
