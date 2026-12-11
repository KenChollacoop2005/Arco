import test from 'node:test';
import assert from 'node:assert/strict';
import { barColour, barShare, parState, SCORE_BAR_BASE, SCORE_BAR_STOPS, SCORE_BAR_BLEND } from '../js/core/scorebar.js';

test('score bar: red, yellow from 50, green from 100, violet from 150, blended near each threshold', () => {
  const [yellow, green, violet] = SCORE_BAR_STOPS.map(([, hex]) => hex);
  assert.equal(barColour(0), SCORE_BAR_BASE);
  assert.equal(barColour(40), SCORE_BAR_BASE);
  assert.equal(barColour(75), yellow);
  assert.equal(barColour(125), green);
  assert.equal(barColour(175), violet);
  assert.equal(barColour(260), violet, 'nothing changes past the end');
  const blending = barColour(50 - SCORE_BAR_BLEND / 2);
  assert.notEqual(blending, SCORE_BAR_BASE);
  assert.notEqual(blending, yellow);
  assert.equal(barColour(50), yellow, 'full colour at the threshold');
  assert.equal(barColour(100), green, 'par reads green');
  assert.equal(barColour(150), violet);
  assert.equal(barColour(100 - SCORE_BAR_BLEND), yellow, 'the blend starts a short way before');
});

test('score bar: 0 to 200 percent of par across, par words', () => {
  assert.equal(barShare(0), 0);
  assert.equal(barShare(100), 0.5);
  assert.equal(barShare(200), 1);
  assert.equal(barShare(320), 1);
  assert.equal(barShare(-5), 0);
  assert.equal(parState(99), null);
  assert.equal(parState(100), 'reached');
  assert.equal(parState(101), 'beaten');
});
