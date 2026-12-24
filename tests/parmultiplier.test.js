import test from 'node:test';
import assert from 'node:assert/strict';
import { OFFER_BASE, OFFER_HAPPY_BONUS, DELIVERY_CHANCE } from '../js/config.js';
import { offerChance, offerMultiplier, overParMultiplier, deliveryChance, rollRewards } from '../js/core/rewards.js';
import { residentTerms, deliveryTerms } from '../js/core/application.js';
import { termText } from '../js/ui/application.js';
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

test('Delivery chance uses the same par multiplier as offers, at most 100% (Run M9B)', () => {
  for (const [percent, expected] of [[60, 0.5], [99, 0.75], [100, 1], [154, 1.54], [173, 1.73], [250, 2.5]]) {
    const maths = deliveryChance(percent);
    close(maths.multiplier, expected, `${percent}% multiplier`);
    close(maths.chance, DELIVERY_CHANCE * expected, `${percent}% chance`);
  }
  assert.equal(deliveryChance(900, 0.05).chance, 1);
  close(deliveryChance(173, 0.02).chance, (DELIVERY_CHANCE + 0.02) * 1.73, 'Courier luck before the multiplier');
});

test('each luck perk is its own line, only when the player has it', () => {
  const plain = rollRewards({ residents: [{ id: 'r1', name: 'A', looks: 1 }], happiness: { r1: 3 }, percent: 150, seed: 5 });
  assert.deepEqual(residentTerms(plain.residents[0]).map((term) => term.kind), ['base', 'happy', 'times', 'equals']);
  assert.deepEqual(deliveryTerms(plain.delivery).map((term) => term.kind), ['base', 'times', 'equals']);
  const luck = { offer: 0.04, delivery: 0.015, odds: 0, parts: { offer: [{ id: 'lucky', share: 0.015 }, { id: 'school', share: 0.025 }], delivery: [{ id: 'courier', share: 0.015 }] } };
  const lucky = rollRewards({ residents: [{ id: 'r1', name: 'A', looks: 1 }], happiness: { r1: 3 }, percent: 150, seed: 5, luck });
  const offer = residentTerms(lucky.residents[0]);
  assert.deepEqual(offer.map((term) => term.id ?? term.kind), ['base', 'happy', 'lucky', 'school', 'times', 'equals']);
  assert.deepEqual(offer.slice(2, 4).map(termText), ['+ Lucky 1.5%', '+ School 2.5%']);
  const delivery = deliveryTerms(lucky.delivery);
  assert.deepEqual(delivery.map((term) => term.id ?? term.kind), ['base', 'courier', 'times', 'equals']);
  assert.equal(termText(delivery[1]), "+ Courier's Friend 1.5%");
  assert.equal(termText(delivery[2]), 'x1.5');
  close(lucky.delivery.chance, (DELIVERY_CHANCE + 0.015) * 1.5, 'delivery chance');
  assert.deepEqual(lucky.residents.map((row) => row.roll), plain.residents.map((row) => row.roll), 'luck never moves the rolls');
  // A stored older reward: one perks total, Delivery luck inside its base
  const old = { base: 0.1, bonus: 0.04, luck: 0.03, multiplier: 1.25, chance: 0.2125 };
  assert.deepEqual(residentTerms(old).map((term) => [term.kind, term.value]), [['base', 0.1], ['happy', 0.04], ['perk', 0.03], ['times', 1.25], ['equals', 0.2125]]);
  assert.deepEqual(deliveryTerms({ base: 0.21, multiplier: 1.25, chance: 0.2625 }).map((term) => term.kind), ['base', 'times', 'equals']);
});

test('the multiplier shows its real value, two decimals at most', () => {
  assert.equal(timesText(1.73), 'x1.73');
  assert.equal(timesText(1.5), 'x1.5');
  assert.equal(timesText(1), 'x1');
  assert.equal(timesText(173 / 100), 'x1.73');
  assert.equal(offerMaths(offerChance('common', 4, 173)), 'Base 10% + happiness 7%, times x1.73 = 29.4%');
});
