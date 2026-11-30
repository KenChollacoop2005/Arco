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
