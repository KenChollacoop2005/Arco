import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './fakedom.js';
import { COPY } from '../js/ui/copy.js';
import { PHONE_SHORT_SIDE_MAX } from '../js/config.js';

installFakeDom();
const { setupPhoneCard, isSmallTouch, phoneCardShown, PHONE_BLOCKED_MODES } = await import('../js/ui/phonecard.js');

test('phones and small touch screens count, in either orientation; mice and big tablets do not', () => {
  assert.equal(isSmallTouch({ coarse: true, width: 390, height: 844 }), true);
  assert.equal(isSmallTouch({ coarse: true, width: 844, height: 390 }), true);
  assert.equal(isSmallTouch({ coarse: true, width: PHONE_SHORT_SIDE_MAX, height: 1100 }), true);
  assert.equal(isSmallTouch({ coarse: true, width: 1024, height: 1366 }), false);
  assert.equal(isSmallTouch({ coarse: false, width: 390, height: 700 }), false, 'a narrow desktop window plays');
});

// Ken, Run E1 and Run F3-fix: Daily, Infinite, Sandbox and the Arcology show the card; profiles, boards, settings and the title keep working
test('the card stands in for the Daily, Infinite, Sandbox and the Arcology only', () => {
  assert.deepEqual(PHONE_BLOCKED_MODES, ['generate', 'puzzle', 'drawing', 'arcology']);
  const base = { small: true, titleOpen: false, tried: false };
  assert.equal(phoneCardShown({ ...base, mode: 'arcology' }), true, 'the Arcology is a 3D build screen');
  assert.equal(phoneCardShown({ ...base, mode: 'puzzle' }), true);
  assert.equal(phoneCardShown({ ...base, mode: 'generate' }), true);
  assert.equal(phoneCardShown({ ...base, mode: 'collection' }), false);
  assert.equal(phoneCardShown({ ...base, mode: 'puzzle', titleOpen: true }), false, 'the title screen works');
  assert.equal(phoneCardShown({ ...base, mode: 'puzzle', tried: true }), false);
  assert.equal(phoneCardShown({ ...base, mode: 'puzzle', small: false }), false);
});

test('the card offers Leaderboards, My profile or Sign in, Report a bug, and Try anyway hides it', () => {
  const calls = [];
  let user = null;
  const host = document.createElement('section');
  const card = setupPhoneCard({ host, hooks: { small: () => true, mode: () => 'puzzle', titleOpen: () => false, user: () => user, boards: () => calls.push('boards'), profile: () => calls.push('profile'), signIn: () => calls.push('signin'), feedback: () => calls.push('feedback') } });
  assert.equal(host.hidden, false);
  assert.ok(host.textContent.includes(COPY.phoneTitle));
  for (const name of ['.phone-boards', '.phone-signin', '.phone-feedback']) host.querySelector(name).click();
  assert.deepEqual(calls, ['boards', 'signin', 'feedback']);
  user = { username: 'ken' };
  card.update();
  assert.equal(host.querySelector('.phone-signin'), null);
  host.querySelector('.phone-profile').click();
  assert.equal(calls.at(-1), 'profile');
  host.querySelector('.phone-anyway').click();
  assert.equal(host.hidden, true);
  assert.ok(!document.body.classList.contains('has-phone-card'));
});
