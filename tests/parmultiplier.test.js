import test from 'node:test';
import assert from 'node:assert/strict';
import { OFFER_BASE, OFFER_HAPPY_BONUS, OVER_PAR_MULTIPLIER, DELIVERY_CHANCE } from '../js/config.js';
import { offerChance, offerMultiplier, overParMultiplier, deliveryChance } from '../js/core/rewards.js';
import { timesText, offerMaths } from '../js/ui/rewardsheet.js';

const close = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 1e-9, `${label}: ${actual} against ${expected}`);

test('offer multiplier: below par keeps the old steps', () => {
  assert.equal(offerMultiplier(99), 0.75);
  assert.equal(offerMultiplier(99), overParMultiplier(99));
  assert.equal(offerMultiplier(60), 0.5);
  assert.equal(offerMultiplier(10), 0.25);
});

test('offer multiplier: at or above par it is par itself, no cap', () => {
  for (const [percent, expected] of [[100, 1], [125, 1.25], [154, 1.54], [173, 1.73], [250, 2.5]]) close(offerMultiplier(percent), expected, `${percent}%`);
});

test('offer chance: (base + happiness + luck) times par, at most 100%', () => {
  const common = OFFER_BASE.common + OFFER_HAPPY_BONUS[4];
  for (const [percent, expected] of [[99, 0.75], [100, 1], [125, 1.25], [154, 1.54], [173, 1.73], [250, 2.5]]) {
    const maths = offerChance('common', 4, percent);
    close(maths.multiplier, expected, `${percent}% multiplier`);
    close(maths.chance, common * expected, `${percent}% chance`);
  }
  const lucky = offerChance('common', 5, 250, 0.3);
  close(lucky.multiplier, 2.5, 'lucky multiplier');
  assert.equal(lucky.chance, 1);
  assert.ok((OFFER_BASE.common + OFFER_HAPPY_BONUS[5] + 0.3) * 2.5 > 1);
});

test('Delivery chance keeps its stepped table', () => {
  assert.equal(deliveryChance(173).multiplier, OVER_PAR_MULTIPLIER.at(-1)[1]);
  close(deliveryChance(173).chance, DELIVERY_CHANCE * OVER_PAR_MULTIPLIER.at(-1)[1], 'delivery');
});

test('the multiplier shows its real value, two decimals at most', () => {
  assert.equal(timesText(1.73), 'x1.73');
  assert.equal(timesText(1.5), 'x1.5');
  assert.equal(timesText(1), 'x1');
  assert.equal(timesText(173 / 100), 'x1.73');
  assert.equal(offerMaths(offerChance('common', 4, 173)), 'Base 10% + happiness 7%, times x1.73 = 29.4%');
});
