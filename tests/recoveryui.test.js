import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './fakedom.js';
import { COPY } from '../js/ui/copy.js';

installFakeDom();
const { showRecoveryCode, setupRecoveryCodes } = await import('../js/ui/recoverycode.js');
const { createSignInForm } = await import('../js/ui/account.js');

const CODE = 'ABCDE-FGHJK-MNPQR-STVWX'; // sample grouped code

// Ken, Run E1: shown once, Copy, and the player must tick I saved it to go on
test('the recovery code screen cannot be closed until I saved it is ticked', async () => {
  let done = false;
  const shown = showRecoveryCode(CODE).then(() => {
    done = true;
  });
  const sheet = document.body.querySelector('.recovery-sheet');
  assert.ok(sheet, 'pop-up open');
  assert.equal(sheet.querySelector('.recovery-code').textContent, CODE);
  assert.ok(sheet.textContent.includes(COPY.recoveryWarning));
  assert.ok(sheet.querySelector('.recovery-copy'));
  assert.equal(sheet.querySelector('.sheet-close'), null, 'no Close button');
  const go = sheet.querySelector('.recovery-continue');
  assert.equal(go.disabled, true);
  for (const handler of window.listeners.keydown || []) handler({ key: 'Escape', stopPropagation() {}, preventDefault() {} });
  assert.ok(document.body.querySelector('.recovery-sheet'), 'Esc does not close it');
  const tick = sheet.querySelector('.recovery-saved input');
  tick.checked = true;
  tick.dispatch('change');
  assert.equal(go.disabled, false);
  go.click();
  await shown;
  assert.ok(done);
  assert.equal(document.body.querySelector('.recovery-sheet'), null);
  assert.ok(!document.body.classList.contains('has-pop'));
});

test('a recovery ticket from any sign in makes a code and shows it', async () => {
  let listener = null;
  const api = { onRecoveryTicket: (handler) => { listener = handler; }, makeRecovery: async (ticket) => ({ ok: ticket === 't1', data: { code: CODE } }) };
  setupRecoveryCodes(api);
  listener('t1');
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(document.body.querySelector('.recovery-code').textContent, CODE);
  const tick = document.body.querySelector('.recovery-saved input');
  tick.checked = true;
  tick.dispatch('change');
  document.body.querySelector('.recovery-continue').click();
  assert.equal(document.body.querySelector('.recovery-sheet'), null);
});

test('Forgot password? opens username, recovery code and new password, and sends all three', async () => {
  const calls = [];
  const api = { recover: async (...args) => { calls.push(args); return { ok: true }; }, signIn: async () => ({ ok: true }), signUp: async () => ({ ok: true }) };
  const form = createSignInForm(api);
  const forgot = form.element.querySelectorAll('.account-link').find((link) => link.textContent === COPY.recoveryForgot);
  assert.ok(forgot, 'link under sign in');
  forgot.click();
  assert.equal(form.tab(), 'recover');
  const inputs = form.element.querySelectorAll('.account-recover input');
  assert.equal(inputs.length, 3);
  [inputs[0].value, inputs[1].value, inputs[2].value] = [' someone ', 'abcde fghjk mnpqr stvwx', 'new password'];
  form.element.querySelector('.account-recover').dispatch('submit', { preventDefault() {} });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(calls, [['someone', 'abcde fghjk mnpqr stvwx', 'new password']]);
  assert.equal(form.tab(), 'signin', 'back to sign in once done');
  form.setTab('signup');
  assert.equal(form.element.querySelectorAll('.account-link').length, 0, 'no forgot link on sign up');
});
