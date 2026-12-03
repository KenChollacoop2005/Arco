import test from 'node:test';
import assert from 'node:assert/strict';
import { feedbackSql, feedbackText } from '../tools/read-feedback.js';

test('the feedback reader lists newest first, caps the count and names signed in senders', () => {
  assert.match(feedbackSql(), /ORDER BY feedback\.created DESC, feedback\.id DESC LIMIT 20;$/);
  assert.match(feedbackSql('5', 'bug'), /WHERE feedback\.kind = 'bug' .*LIMIT 5;$/);
  assert.match(feedbackSql(99999), /LIMIT 500;$/);
  assert.throws(() => feedbackSql(5, "bug' OR 1=1"));
  const row = { id: 3, user_id: 2, username: 'ken', kind: 'idea', body: 'More bridges.', tab: 'puzzle', version: '0.2.1', created: Date.UTC(2026, 11, 2, 3, 4) };
  assert.equal(feedbackText(row), '#3  2026-12-02 03:04 UTC  IDEA  ken #000-002  tab puzzle  v0.2.1\nMore bridges.\n');
  assert.ok(feedbackText({ ...row, user_id: null }).includes('signed out'));
});

test('the feedback reader filters by type, page errors included', () => {
  assert.match(feedbackSql(10, 'error'), /WHERE feedback\.kind = 'error' .*LIMIT 10;$/);
  assert.throws(() => feedbackSql(10, 'crash'));
  const row = { id: 9, user_id: null, kind: 'error', body: 'TypeError: x\nBrowser: Firefox 133', tab: 'puzzle', version: '0.3.3', created: Date.UTC(2026, 11, 2, 3, 4) };
  assert.ok(feedbackText(row).startsWith('#9  2026-12-02 03:04 UTC  ERROR  signed out  tab puzzle  v0.3.3\n'));
});
