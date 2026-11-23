import test from 'node:test';
import assert from 'node:assert/strict';
import { segmentSketch, pairsOf } from '../js/core/linesketch.js';

const TUBE_MM = 0.6; // tube radius under test
const FROM = [0, 0, 10];
const TO = [30, 0, 10];
const LOOSE_MM = 3; // no pencil mark strays further than this from the segment

// Distance from a point to the segment's line, and how far along it sits
function offAxis(point) {
  return { along: point[0], off: Math.hypot(point[1], point[2] - 10) };
}

test('a segment gets two or three rough lines, two to four rings and one doodle', () => {
  for (const key of ['a', 'b', 'c', 'd', 'e']) {
    const sketch = segmentSketch(FROM, TO, TUBE_MM, key);
    assert.ok(sketch.strokes.length >= 2 && sketch.strokes.length <= 3);
    assert.ok(sketch.rings.length >= 2 && sketch.rings.length <= 4);
    assert.equal(sketch.doodle.length, 1);
  }
});

test('pencil marks stay close round the segment and cover its length', () => {
  const sketch = segmentSketch(FROM, TO, TUBE_MM, 'k');
  const points = [...sketch.strokes, ...sketch.rings, ...sketch.doodle].flat();
  for (const point of points) {
    const { along, off } = offAxis(point);
    assert.ok(off <= LOOSE_MM, `off ${off}`);
    assert.ok(along >= -LOOSE_MM && along <= 30 + LOOSE_MM);
  }
  for (const stroke of sketch.strokes) {
    assert.ok(stroke[0][0] <= 0);
    assert.ok(stroke[stroke.length - 1][0] >= 30);
  }
});

test('the same key gives the same marks, a zero length segment gives none', () => {
  assert.deepEqual(segmentSketch(FROM, TO, TUBE_MM, 'x'), segmentSketch(FROM, TO, TUBE_MM, 'x'));
  assert.notDeepEqual(segmentSketch(FROM, TO, TUBE_MM, 'x'), segmentSketch(FROM, TO, TUBE_MM, 'y'));
  const none = segmentSketch(FROM, FROM, TUBE_MM, 'x');
  assert.deepEqual([none.strokes.length, none.rings.length, none.doodle.length], [0, 0, 0]);
  const upright = segmentSketch([0, 0, 0], [0, 0, 20], TUBE_MM, 'x');
  assert.ok(upright.strokes.flat().flat().every(Number.isFinite));
});

test('polylines become line segment pairs', () => {
  assert.deepEqual(pairsOf([[[0, 0, 0], [1, 0, 0], [2, 0, 0]]]), [0, 0, 0, 1, 0, 0, 1, 0, 0, 2, 0, 0]);
});
