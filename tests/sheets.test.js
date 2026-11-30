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
