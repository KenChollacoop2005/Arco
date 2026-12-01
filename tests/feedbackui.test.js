import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './fakedom.js';
import { COPY } from '../js/ui/copy.js';
import { VERSION } from '../js/config.js';

installFakeDom();
const { openFeedback, FEEDBACK_MAX } = await import('../js/ui/feedback.js');
const { setupAccount } = await import('../js/ui/account.js');

// Ken, Run E1: text up to 2000 characters, Bug or Idea, Send; version and tab go along
test('the feedback pop-up sends the text, type, tab and version, then thanks the player', async () => {
  const sent = [];
  const api = { sendFeedback: async (entry) => { sent.push(entry); return { ok: true }; } };
  openFeedback(api, { tab: 'puzzle' });
  const sheet = document.body.querySelector('.feedback-sheet');
  const text = sheet.querySelector('.feedback-text');
  assert.equal(text.maxLength, FEEDBACK_MAX);
  assert.equal(FEEDBACK_MAX, 2000);
  const send = sheet.querySelector('.feedback-send');
  assert.equal(send.disabled, true, 'nothing to send yet');
  const idea = sheet.querySelectorAll('.feedback-type').find((choice) => choice.textContent === COPY.feedbackKinds.idea);
  idea.click();
  text.value = '  More bridge pieces.  ';
  text.dispatch('input');
  assert.equal(send.disabled, false);
  sheet.querySelector('.feedback-form').dispatch('submit', { preventDefault() {} });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(sent, [{ text: 'More bridge pieces.', kind: 'idea', tab: 'puzzle', version: VERSION }]);
  assert.ok(sheet.textContent.includes(COPY.feedbackThanks));
  sheet.querySelector('.primary').click();
  assert.equal(document.body.querySelector('.feedback-sheet'), null);
});

test('a failed send keeps the text and shows why', async () => {
  const api = { sendFeedback: async () => ({ ok: false, error: 'too-many' }) };
  const pop = openFeedback(api);
  const text = pop.sheet.querySelector('.feedback-text');
  text.value = 'Broken tray';
  text.dispatch('input');
  pop.sheet.querySelector('.feedback-form').dispatch('submit', { preventDefault() {} });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(pop.sheet.querySelector('.feedback-status').textContent, COPY.accountErrors['too-many']);
  assert.equal(text.value, 'Broken tray');
  pop.close();
});

test('the profile menu ends with Report a bug or idea and the version, signed in or out', () => {
  let user = null;
  let opened = 0;
  const api = { user: () => user, onChange() {}, refresh() {}, signIn: async () => ({ ok: true }), signUp: async () => ({ ok: true }) };
  const button = document.createElement('button');
  const panel = document.createElement('div');
  const account = setupAccount(api, { button, panel, feedback: () => opened++ });
  account.open();
  assert.ok(panel.querySelector('.account-version').textContent.includes(VERSION));
  panel.querySelector('.account-feedback').click();
  assert.equal(opened, 1);
  assert.equal(panel.hidden, true, 'the menu closes');
  user = { username: 'ken', playerId: '#000-002', avatar: null };
  account.open();
  assert.ok(panel.querySelector('.account-feedback'));
  assert.ok(panel.querySelector('.account-version'));
});
