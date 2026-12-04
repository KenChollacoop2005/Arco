import test from 'node:test';
import assert from 'node:assert/strict';
import { revealBeats, TIER_GAP_MS, LAST_HOLD_MS, FIRST_TIER_MS } from '../js/core/reveal.js';
import { RESIDENT_RARITIES } from '../js/config.js';

const tiersOf = (beats) => beats.filter((beat) => beat.phase === 'tier').map((beat) => beat.tier);

test('the rarity climbs one beat at a time and stops at the real rarity, never past it', () => {
  for (const [index, rarity] of RESIDENT_RARITIES.entries()) {
    const beats = revealBeats(rarity, 77);
    assert.deepEqual(tiersOf(beats), RESIDENT_RARITIES.slice(0, index + 1), rarity);
    assert.equal(beats.at(-1).phase, 'stamp');
    assert.equal(beats.at(-1).tier, rarity);
  }
});

test('envelope, sketch and linework come first, in order, and every beat is later than the one before', () => {
  const beats = revealBeats('exotic', 5);
  assert.deepEqual(beats.slice(0, 3).map((beat) => beat.phase), ['open', 'sketch', 'firm']);
  for (let index = 1; index < beats.length; index++) assert.ok(beats[index].at > beats[index - 1].at);
  assert.equal(beats.find((beat) => beat.phase === 'tier').at, FIRST_TIER_MS);
});

test('pacing varies with the seed within the gap range, and replays the same for one seed', () => {
  const gaps = (seed) => {
    const times = revealBeats('exotic', seed).filter((beat) => beat.phase === 'tier').map((beat) => beat.at);
    return times.slice(1).map((at, index) => at - times[index]);
  };
  assert.deepEqual(gaps(9), gaps(9));
  assert.notDeepEqual(gaps(9), gaps(10));
  for (const seed of [1, 2, 3, 99, 1234]) {
    const list = gaps(seed);
    list.forEach((gap, index) => {
      const hold = index === list.length - 1 ? LAST_HOLD_MS : 0;
      assert.ok(gap >= TIER_GAP_MS[0] + hold - 1 && gap <= TIER_GAP_MS[1] + hold + 1, `gap ${gap}`);
    });
  }
});
