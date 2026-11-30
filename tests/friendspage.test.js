import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, settle } from './fakedom.js';
import { COPY } from '../js/ui/copy.js';

installFakeDom();
const { setupFriendsPage } = await import('../js/ui/friendspage.js');
const { setupSettingsPage } = await import('../js/ui/settingspage.js');

const reply = (data) => Promise.resolve({ ok: true, data });

test('friends pop-up lists each friend with avatar, name, id and today, linked to their profile', async () => {
  const page = document.createElement('section');
  const api = {
    user: () => ({ playerId: '#000-001' }),
    onChange: () => {},
    friends: () => reply({ max: 100, friends: [{ playerId: '#000-002', username: 'Ana', avatar: null, badges: [], today: 112 }, { playerId: '#000-003', username: 'Bo', avatar: { looks: 4, name: 'Bo' }, badges: [], today: null }] }),
  };
  setupFriendsPage(api, { page, close: () => {}, openSignIn: () => {} }).show();
  await settle();
  const rows = page.querySelectorAll('.friends-row');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].querySelector('a').href, '#player=000-002');
  assert.match(rows[0].textContent, /Ana#000-002112%/);
  assert.match(rows[1].textContent, new RegExp(`Bo#000-003${COPY.friendsNotPlayed}`));
  assert.ok(rows[1].querySelector('img'));
  assert.equal(page.querySelector('.friends-count').textContent, '2 of 100');
});

test('friends and settings say so calmly when the server is down or you are signed out', async () => {
  const page = document.createElement('section');
  const offline = { user: () => ({ playerId: '#000-001', username: 'Ken', renameAfter: 0 }), onChange: () => {}, friends: () => Promise.resolve({ ok: false, error: 'offline', data: {} }) };
  setupFriendsPage(offline, { page, close: () => {}, openSignIn: () => {} }).show();
  await settle();
  assert.equal(page.querySelector('.server-down').textContent, "Can't reach the server right now.");
  const settings = document.createElement('section');
  setupSettingsPage({ user: () => null, onChange: () => {} }, { page: settings, close: () => {}, openSignIn: () => {} }).show();
  assert.match(settings.textContent, new RegExp(COPY.settingsSignedOut));
});

test('settings: rename shows when the next change is allowed, the danger zone points at Delete', () => {
  const page = document.createElement('section');
  const later = Date.now() + 3600000;
  setupSettingsPage({ user: () => ({ playerId: '#000-001', username: 'Ken', renameAfter: later }), onChange: () => {} }, { page, close: () => {}, openSignIn: () => {} }).show();
  assert.match(page.querySelector('.settings-rename-note').textContent, /You can change it again after/);
  assert.equal(page.querySelector('.blueprint-danger-label').textContent, COPY.settingsDanger);
  assert.equal(page.querySelector('.settings-delete').textContent, COPY.accountDelete);
  assert.equal(page.querySelector('.settings-view-profile').href, '#player=000-001');
  page.querySelector('.settings-delete').click();
  assert.ok(page.querySelector('.settings-delete-form'));
});
