import test from 'node:test';
import assert from 'node:assert/strict';
import { revealBeats, ladderOdds, gapRange, FIRST_TIER_MS } from '../js/core/reveal.js';
import { RESIDENT_RARITIES, DELIVERY_RARITY_ODDS } from '../js/config.js';
import { installFakeDom } from './fakedom.js';

const tiersOf = (beats) => beats.filter((beat) => beat.phase === 'tier').map((beat) => beat.tier);

test('the rarity climbs one rung at a time and stops at the real rarity, never past it', () => {
  for (const [index, rarity] of RESIDENT_RARITIES.entries()) {
    const beats = revealBeats(rarity, 77);
    assert.deepEqual(tiersOf(beats), RESIDENT_RARITIES.slice(0, index + 1), rarity);
    assert.deepEqual(beats.slice(-2).map((beat) => beat.phase), ['stamp', 'turn']);
    assert.ok(beats.slice(-2).every((beat) => beat.tier === rarity));
  }
});

// Ken, Run F4E: plinth, then the pencil sketch, then linework, then the climb
test('plinth, sketch and linework come first, in order, and every beat is later than the one before', () => {
  const beats = revealBeats('exotic', 5);
  assert.deepEqual(beats.slice(0, 3).map((beat) => beat.phase), ['plinth', 'sketch', 'firm']);
  assert.equal(beats[0].at, 0);
  for (let index = 1; index < beats.length; index++) assert.ok(beats[index].at > beats[index - 1].at);
  assert.equal(beats.find((beat) => beat.phase === 'tier').at, FIRST_TIER_MS);
});

test('pacing varies with the seed, slows at each rung, and replays the same for one seed', () => {
  const gaps = (seed) => {
    const times = revealBeats('exotic', seed).filter((beat) => beat.phase === 'tier').map((beat) => beat.at);
    return times.slice(1).map((at, index) => at - times[index]);
  };
  assert.deepEqual(gaps(9), gaps(9));
  assert.notDeepEqual(gaps(9), gaps(10));
  const top = RESIDENT_RARITIES.length - 1;
  for (const seed of [1, 2, 3, 99, 1234]) {
    gaps(seed).forEach((gap, index) => {
      const [low, high] = gapRange(index + 1, top);
      assert.ok(gap >= low - 1 && gap <= high + 1, `gap ${gap}`);
    });
  }
  for (let index = 2; index <= top; index++) assert.ok(gapRange(index, top)[0] > gapRange(index - 1, top)[0], 'each rung waits longer');
});

test('the ladder shows each tier with its chance from the module rarity odds, Common taking the rest', () => {
  const rungs = ladderOdds(DELIVERY_RARITY_ODDS);
  assert.deepEqual(rungs.map((rung) => rung.rarity), RESIDENT_RARITIES);
  assert.equal(rungs.find((rung) => rung.rarity === 'rare').chance, DELIVERY_RARITY_ODDS.rare);
  assert.ok(Math.abs(rungs.reduce((sum, rung) => sum + rung.chance, 0) - 1) < 1e-9);
});

test('the overlay borrows the stage, ends on the real rarity with Keep and Close, and puts the stage back', async () => {
  installFakeDom();
  globalThis.requestAnimationFrame ??= () => 0;
  globalThis.cancelAnimationFrame ??= () => {};
  const { openReveal, revealLadder, lightRungs, oddsText } = await import('../js/ui/revealview.js');
  assert.equal(oddsText(0.73), '73%');
  const ladder = revealLadder();
  lightRungs(ladder, 1);
  assert.deepEqual(ladder.children.map((rung) => [rung.classList.contains('is-lit'), rung.classList.contains('is-current')]), [[true, false], [true, true], [false, false], [false, false]]);
  const holder = document.createElement('div');
  const stage = document.createElement('div');
  holder.append(stage);
  document.body.append(holder);
  const calls = [];
  const showroom = { drawTo: (share) => calls.push(['draw', share]), setTurning: (on) => calls.push(['turn', on]) };
  let kept = false;
  const view = openReveal({ stage, showroom, name: 'Library', rarity: 'landmark', seed: 3, ready: null, reducedMotion: true, onKeep: () => { kept = true; } });
  await Promise.resolve();
  await Promise.resolve();
  const page = document.body.children.find((child) => child.className === 'reveal-page');
  assert.ok(page, 'overlay open');
  assert.equal(page.dataset.phase, 'turn');
  assert.equal(page.dataset.tier, 'landmark');
  assert.ok(document.body.classList.contains('has-reveal'));
  assert.deepEqual(calls.slice(0, 2), [['turn', false], ['draw', 0]]);
  assert.deepEqual(calls.slice(-1), [['turn', true]]);
  const keep = page.querySelector('.reveal-actions').children[0];
  keep.click();
  assert.equal(kept, true);
  assert.equal(view.isOpen(), false);
  assert.equal(stage.parentNode, holder, 'stage put back');
  assert.equal(document.body.classList.contains('has-reveal'), false);
});
