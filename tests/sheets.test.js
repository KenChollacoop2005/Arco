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
  for (const tab of ['today', 'friends', 'streak', 'wins', 'average']) {
    boards.show({ view: 'boards', tab });
    await settle();
    const sheet = page.querySelector('.boards-sheet');
    assert.ok(sheet, tab);
    // Ken, Nov 30: a segmented switch with Friends second; rows 1 to 10 always drawn, dashes when empty
    assert.deepEqual(page.querySelectorAll('.boards-switch a').map((link) => link.textContent), [COPY.boardsToday, COPY.boardsFriends, COPY.boardsStreak, COPY.boardsWins, COPY.boardsAverage]);
    assert.equal(page.querySelector('.boards-switch .is-on').textContent, COPY[{ today: 'boardsToday', friends: 'boardsFriends', streak: 'boardsStreak', wins: 'boardsWins', average: 'boardsAverage' }[tab]]);
    assert.ok(page.querySelector('.boards-find'), `${tab} find box`);
    const rows = page.querySelectorAll('.boards-list li');
    assert.equal(rows.length, 10, `${tab} draws ten rows`);
    if (tab === 'today') assert.match(rows[0].textContent, /Ken.*#000-002.*100%/);
    else assert.match(rows[0].textContent, /^1-+$/);
    assert.equal(page.querySelector('.board-signin').textContent, COPY.boardsSignInRank, 'signed out, the pinned row asks to sign in');
  }
});

test('boards page pages ten rows at a time and pins your own row under the divider', async () => {
  const page = document.createElement('section');
  const asked = [];
  const top = (offset) => Array.from({ length: 10 }, (unused, index) => ({ rank: offset + index + 1, username: `p${offset + index}`, playerId: '#000-009', avatar: null, badges: [], percent: 90, you: false }));
  const mine = { rank: 4, username: 'Ken', playerId: '#000-002', avatar: null, badges: [], percent: 120, you: true };
  const api = fakeApi({ user: () => ({ playerId: '#000-002' }), leaderboard: (id, { offset }) => {
    asked.push(offset);
    return okReply({ total: 25, offset, top: top(offset), you: { rank: 4, total: 25 }, mine });
  } });
  const boards = setupBoardsPage(api, { page, close: () => {} });
  boards.show({ view: 'boards', tab: 'today' });
  await settle();
  assert.equal(page.querySelector('.board-prev').disabled, true);
  assert.match(page.querySelector('.board-mine').textContent, /Ken.*120%/);
  assert.equal(page.querySelector('.is-top-1').getAttribute('aria-label'), '1', 'ranks 1 to 3 are inked numerals');
  page.querySelector('.board-next').click();
  await settle();
  page.querySelector('.board-next').click();
  await settle();
  assert.deepEqual(asked, [0, 10, 20]);
  assert.equal(page.querySelector('.board-next').disabled, true);
  assert.equal(page.querySelectorAll('.boards-list li').length, 11, 'ten page rows plus the pinned row');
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
    profile: setupProfilePage(profileApi(), { page: profilePage, openAccount: () => {}, close }),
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
  // Run T6C: the picker lists owned residents from the server, not the local roster
  const sheet = setupProfilePage({ ...profileApi(), owned: () => okReply({ residents: [{ id: 7, record: { looks: 5, name: 'Ana' } }] }) }, { page, openAccount: () => {}, close: () => {} });
  sheet.show({ view: 'player', id: 2, playerId: '#000-002' });
  await settle();
  const button = (index) => page.querySelectorAll('.sheet-own-row button')[index];
  assert.equal(button(0).textContent, COPY.profileChangeAvatar);
  button(0).click();
  const picker = page.querySelector('.sheet-tool');
  assert.ok(page.querySelector('.avatar-picker'));
  assert.ok(picker.scrolledInto, 'scrolled into view');
  assert.ok(document.activeElement.classList.contains('avatar-option'), 'first choice focused');
  await settle();
  assert.equal(page.querySelectorAll('.avatar-option').length, 2, 'grey peg and one owned resident');
  button(1).click();
  assert.ok(page.querySelector('.showcase-tool').scrolledInto);
  assert.equal(page.querySelectorAll('.showcase-tool input').length, 1);
});

test('own profile: a Friends link sits in the bottom left group, before Account settings', async () => {
  const page = document.createElement('section');
  const sheet = setupProfilePage(profileApi(), { page, openAccount: () => {}, close: () => {} });
  sheet.show({ view: 'player', id: 2, playerId: '#000-002' });
  await settle();
  const links = page.querySelectorAll('.sheet-own-left a');
  assert.deepEqual(links.map((link) => link.textContent), [COPY.profileFriends, COPY.profileAccount]);
  assert.equal(links[0].href, '#friends');
});

test('a badge viewer left open closes when the sheet moves to another player', async () => {
  const page = document.createElement('section');
  const sheet = setupProfilePage(profileApi(), { page, openAccount: () => {}, close: () => {} });
  sheet.show({ view: 'player', id: 2, playerId: '#000-002' });
  await settle();
  page.querySelector('.showcase-slots button').click();
  const viewers = () => [...document.body.querySelectorAll('.badge-viewer')].filter((viewer) => !viewer.hidden);
  assert.equal(viewers().length, 1, 'viewer open');
  sheet.show({ view: 'player', id: 3, playerId: '#000-003' });
  assert.equal(viewers().length, 0, 'closed for the next player');
});

const { setupBadgeViewer } = await import('../js/ui/badgeviewer.js');
const { SCRAP_TURN_DEG, SCRAP_ZOOM } = await import('../js/core/scrap.js');

// Ken, Run D1: no pointer following; drag turns it and it stays, wheel zooms
test('badge viewer: a drag turns the scrap and it stays there, a drag never closes it, the wheel zooms within limits', () => {
  const host = document.createElement('div');
  const viewer = setupBadgeViewer({ host });
  viewer.open(ownProfile.badges[0], '#000-002');
  const stage = host.querySelector('.badge-viewer-stage');
  const scrap = host.querySelector('.badge-scrap');
  const before = scrap.style.transform;
  stage.dispatch('pointermove', { pointerId: 1, clientX: 400, clientY: 50 });
  assert.equal(scrap.style.transform, before, 'hovering does nothing');
  stage.dispatch('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 });
  stage.dispatch('pointermove', { pointerId: 1, clientX: 140, clientY: 100 });
  stage.dispatch('pointerup', { pointerId: 1 });
  const turned = scrap.style.transform;
  assert.match(turned, /rotateY\(12deg\)/);
  stage.click();
  assert.equal(viewer.isOpen(), true, 'the click that ends a drag keeps it open');
  stage.dispatch('pointermove', { pointerId: 1, clientX: 900, clientY: 900 });
  assert.equal(scrap.style.transform, turned, 'let go, it stays where it was left');
  stage.dispatch('pointerdown', { pointerId: 2, clientX: 0, clientY: 0 });
  stage.dispatch('pointermove', { pointerId: 2, clientX: 5000, clientY: 0 });
  stage.dispatch('pointerup', { pointerId: 2 });
  assert.ok(scrap.style.transform.includes(`rotateY(${SCRAP_TURN_DEG}deg)`), scrap.style.transform);
  for (let step = 0; step < 50; step++) stage.dispatch('wheel', { deltaY: -200 });
  assert.equal(scrap.style['--scrap-zoom'], String(SCRAP_ZOOM[1]));
  for (let step = 0; step < 50; step++) stage.dispatch('wheel', { deltaY: 200 });
  assert.equal(scrap.style['--scrap-zoom'], String(SCRAP_ZOOM[0]));
  stage.dispatch('pointerdown', { pointerId: 3, clientX: 10, clientY: 10 });
  stage.dispatch('pointerup', { pointerId: 3 });
  stage.click();
  assert.equal(viewer.isOpen(), false, 'a plain click on the dark closes it');
});

// Ken, Run F4C: newest daily on the far left; fewer than seven fill from the left
test('Last 7 dailies: newest on the far left, filled from the left', async () => {
  const page = document.createElement('section');
  const recent = [{ date: '2026-12-03', percent: 90 }, { date: '2026-12-01', percent: 70 }, { date: '2026-12-02', percent: 80 }];
  const api = fakeApi({ user: () => ({ playerId: '#000-002' }), profile: () => okReply({ ...ownProfile, recent }), setAvatar: () => okReply({ avatar: null }), setShowcase: () => okReply({ ok: true }) });
  const sheet = setupProfilePage(api, { page, openAccount: () => {}, close: () => {} });
  sheet.show({ view: 'player', id: 2, playerId: '#000-002' });
  await settle();
  const cells = page.querySelectorAll('.recent-strip li');
  assert.equal(cells.length, 7);
  assert.deepEqual(cells.slice(0, 3).map((cell) => cell.querySelector('.recent-percent').textContent), ['90%', '80%', '70%']);
  assert.ok(cells.slice(3).every((cell) => cell.classList.contains('is-empty')), 'empty cells on the right');
});

test('avatar picker: every owned resident as a small portrait in one scrolling row, with a name search', async () => {
  const page = document.createElement('section');
  const residents = Array.from({ length: 40 }, (unused, index) => ({ id: index + 1, record: { looks: 100 + index, name: index === 7 ? 'Jonas Hall' : `Resident ${index}` } }));
  const chosen = [];
  const api = { ...profileApi(), owned: () => okReply({ residents }), setAvatar: (avatar) => { chosen.push(avatar); return okReply({ avatar }); } };
  const sheet = setupProfilePage(api, { page, openAccount: () => {}, close: () => {} });
  sheet.show({ view: 'player', id: 2, playerId: '#000-002' });
  await settle();
  page.querySelectorAll('.sheet-own-row button')[0].click();
  await settle();
  const options = [...page.querySelectorAll('.avatar-option')];
  assert.equal(options.length, 41, 'the grey peg and all 40 owned residents');
  assert.ok(options.every((option) => !option.querySelector('.resident-pair, .avatar-option-name')), 'portraits only, no cards or names');
  const search = page.querySelector('.avatar-search');
  assert.ok(search, 'a name search above the row');
  search.value = 'jonas';
  search.dispatch('input');
  assert.deepEqual(options.filter((option) => !option.hidden).map((option) => option.title), [COPY.profilePeg, 'Jonas Hall']);
  options.find((option) => option.title === 'Jonas Hall').click();
  await settle();
  assert.deepEqual(chosen[0], { looks: 107, name: 'Jonas Hall', owned: 8 }, 'equipped as from the resident card');
});

