import test from 'node:test';
import assert from 'node:assert/strict';
import { rankedDailyDate } from '../js/core/daily.js';
import { DAILY_GRACE_MS } from '../js/config.js';

test('a Daily stays ranked through its day and for the grace after Eastern midnight', () => {
  const midnight = Date.parse('2026-11-30T05:00:00Z');
  assert.equal(rankedDailyDate('arco-2026-11-29', new Date(midnight - 60000)), '2026-11-29');
  assert.equal(rankedDailyDate('arco-2026-11-29', new Date(midnight + 60000)), '2026-11-29', 'just after midnight');
  assert.equal(rankedDailyDate('arco-2026-11-29', new Date(midnight + DAILY_GRACE_MS - 1)), '2026-11-29');
  assert.equal(rankedDailyDate('arco-2026-11-29', new Date(midnight + DAILY_GRACE_MS)), null, 'grace over');
  assert.equal(rankedDailyDate('arco-2026-11-30', new Date(midnight + 60000)), '2026-11-30');
  assert.equal(rankedDailyDate('arco-2026-11-28', new Date(midnight + 60000)), null, 'two days back');
  assert.equal(rankedDailyDate('arco-2026-11-30', new Date(midnight - 60000)), null, 'tomorrow');
  assert.equal(rankedDailyDate('infinite-abc', new Date(midnight)), null);
  // Summer time: midnight is 04:00 UTC
  assert.equal(rankedDailyDate('arco-2026-07-01', new Date(Date.parse('2026-07-02T04:30:00Z'))), '2026-07-01');
});

test('the Daily countdown reads H:MM:SS and stops at zero', async () => {
  const { countdownText, easternMidnightAfter } = await import('../js/core/daily.js');
  assert.equal(countdownText((5 * 3600 + 12 * 60 + 33) * 1000), '5:12:33');
  assert.equal(countdownText(59500), '0:01:00', 'rounds up to the next second');
  assert.equal(countdownText(-5000), '0:00:00');
  const now = Date.parse('2026-12-10T23:47:27Z');
  assert.equal(countdownText(easternMidnightAfter(new Date(now)) - now), '5:12:33', 'winter midnight is 05:00 UTC');
});
