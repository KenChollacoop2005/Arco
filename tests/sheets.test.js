import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, settle } from './fakedom.js';
import { COPY } from '../js/ui/copy.js';

installFakeDom();
const { setupBoardsPage } = await import('../js/ui/boardspage.js');

const okReply = (data) => Promise.resolve({ ok: true, data });
const fakeApi = (overrides = {}) => ({
  user: () => null,
  onChange: () => {},
  leaderboard: () => okReply({ puzzleId: 'arco-2026-11-30', total: 1, top: [{ rank: 1, username: 'Ken', playerId: '#000-002', badge: null, points: 60, percent: 100, you: false }], you: null }),
  board: (kind) => okReply({ kind, total: 0, top: [], you: null }),
  ...overrides,
});

test('boards page renders its tabs, rows and find box for every tab', async () => {
  const page = document.createElement('section');
  const boards = setupBoardsPage(fakeApi(), { page, close: () => {} });
  for (const tab of ['today', 'streak', 'wins', 'average']) {
    boards.show({ view: 'boards', tab });
    await settle();
    const sheet = page.querySelector('.boards-sheet');
    assert.ok(sheet, tab);
    assert.deepEqual(page.querySelectorAll('.boards-tabs a').map((link) => link.textContent), [COPY.boardsToday, COPY.boardsStreak, COPY.boardsWins, COPY.boardsAverage]);
    assert.equal(page.querySelector('.boards-tabs .is-on').textContent, COPY[{ today: 'boardsToday', streak: 'boardsStreak', wins: 'boardsWins', average: 'boardsAverage' }[tab]]);
    assert.ok(page.querySelector('.boards-find'), `${tab} find box`);
    const rows = page.querySelectorAll('.boards-list li');
    if (tab === 'today') assert.match(rows[0].textContent, /Ken.*#000-002.*100%/);
    else assert.equal(rows[0].textContent, COPY.boardEmpty);
  }
});

const { setupProfilePage } = await import('../js/ui/profilepage.js');
const { setupPages } = await import('../js/ui/pages.js');

const ownProfile = { username: 'Ken', playerId: '#000-002', joined: '2026-11-29', avatar: null, badges: [{ id: 'creator', name: 'Creator', description: 'Made Arco.', art: 'creator', colour: '#2b2b2b', granted: 1, showcase: true }], stats: { streak: 0, bestStreak: 0, wins: 0, played: 0, average: null, best: null }, lastDaily: null, recent: [] };
const profileApi = () => fakeApi({ user: () => ({ playerId: '#000-002' }), profile: () => okReply(ownProfile), setAvatar: () => okReply({ avatar: null }), setShowcase: () => okReply({ ok: true }) });

test('pop-ups: #player and #boards links open them, a click on the dimmed app or Esc closes them', async () => {
  const profilePage = document.createElement('section');
  const boardsPage = document.createElement('section');
  document.body.append(profilePage, boardsPage);
  let pages = null;
  const close = () => pages.close();
  pages = setupPages({
    profile: setupProfilePage(profileApi(), { page: profilePage, residentStore: { list: () => [] }, openAccount: () => {}, close }),
    boards: setupBoardsPage(fakeApi(), { page: boardsPage, close }),
    onOpen: () => {},
  });
  location.hash = '#boards=wins';
  pages.apply();
  await settle();
  assert.equal(boardsPage.hidden, false);
  assert.ok(document.body.classList.contains('has-sheet'), 'app dimmed');
  boardsPage.querySelector('.boards-sheet').click();
  assert.equal(boardsPage.hidden, false, 'a click on the sheet keeps it');
  boardsPage.click();
  assert.equal(boardsPage.hidden, true, 'a click around it closes');
  assert.equal(location.hash, '');
  assert.ok(!document.body.classList.contains('has-sheet'));
  location.hash = '#player=000-002';
  pages.apply();
  await settle();
  assert.ok(profilePage.querySelector('.profile-sheet'));
  for (const handler of window.listeners.keydown) handler({ key: 'Escape', stopPropagation() {} });
  assert.equal(profilePage.hidden, true, 'Esc closes');
  profilePage.remove();
  boardsPage.remove();
});

test('own profile: Change avatar and Choose showcase open their tools in view, focused', async () => {
  const page = document.createElement('section');
  const sheet = setupProfilePage(profileApi(), { page, residentStore: { list: () => [{ looks: 5, name: 'Ana' }] }, openAccount: () => {}, close: () => {} });
  sheet.show({ view: 'player', id: 2, playerId: '#000-002' });
  await settle();
  const button = (index) => page.querySelectorAll('.sheet-own-row button')[index];
  assert.equal(button(0).textContent, COPY.profileChangeAvatar);
  button(0).click();
  const picker = page.querySelector('.sheet-tool');
  assert.ok(page.querySelector('.avatar-picker'));
  assert.ok(picker.scrolledInto, 'scrolled into view');
  assert.ok(document.activeElement.classList.contains('avatar-option'), 'first choice focused');
  assert.equal(page.querySelectorAll('.avatar-option').length, 2, 'grey peg and one saved resident');
  button(1).click();
  assert.ok(page.querySelector('.showcase-tool').scrolledInto);
  assert.equal(page.querySelectorAll('.showcase-tool input').length, 1);
});
