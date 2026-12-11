import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './fakedom.js';

installFakeDom();
const { createSignInForm } = await import('../js/ui/account.js');
const { COPY } = await import('../js/ui/copy.js');

const fakeApi = (calls) => ({ signUp: async (name, password) => { calls.push(['signUp', name, password]); return { ok: true }; }, signIn: async () => ({ ok: true }), recover: async () => ({ ok: true }) });
const type = (input, value) => {
  input.value = value;
  input.dispatch('input');
};

test('sign up: a confirm field under the password; no account until both match, with an inline note', async () => {
  const calls = [];
  const form = createSignInForm(fakeApi(calls), { tab: 'signup' });
  const inputs = form.element.querySelectorAll('input');
  const [username, password, confirm] = inputs;
  assert.equal(inputs.length, 3);
  assert.ok(form.element.textContent.includes(COPY.accountConfirmPassword));
  const go = form.element.querySelector('.primary');
  const note = form.element.querySelector('.account-mismatch');
  assert.equal(go.disabled, true, 'blocked before the confirm is typed');
  assert.equal(note.hidden, true);
  type(username, 'gardener');
  type(password, 'longenough1');
  type(confirm, 'longenough2');
  assert.equal(note.hidden, false, 'mismatch shown');
  assert.equal(go.disabled, true);
  form.element.querySelector('form').dispatch('submit', { preventDefault() {} });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(calls, [], 'no account while they differ');
  type(confirm, 'longenough1');
  assert.equal(note.hidden, true);
  assert.equal(go.disabled, false);
  form.element.querySelector('form').dispatch('submit', { preventDefault() {} });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(calls, [['signUp', 'gardener', 'longenough1']]);
});

test('every password field gets an eye that shows and hides it; sign in has no confirm', () => {
  const form = createSignInForm(fakeApi([]), { tab: 'signin' });
  assert.equal(form.element.querySelectorAll('input').length, 2);
  const password = form.element.querySelectorAll('input')[1];
  const eye = form.element.querySelector('.password-eye');
  assert.ok(eye, 'eye beside the password');
  assert.equal(password.type, 'password');
  eye.dispatch('click', { preventDefault() {} });
  assert.equal(password.type, 'text');
  assert.equal(eye.getAttribute('aria-pressed'), 'true');
  eye.dispatch('click', { preventDefault() {} });
  assert.equal(password.type, 'password');
  form.setTab('recover');
  assert.equal(form.element.querySelectorAll('.password-eye').length, 1, 'the recovery form too');
});
