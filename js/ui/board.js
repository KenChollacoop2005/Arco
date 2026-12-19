import { COPY } from './copy.js';
import { boardsHash, playerHash } from '../core/route.js';
import { badgeSvg } from './badgeart.js';
import { rankedDailyDate } from '../core/daily.js';
import { happiness } from '../core/roster.js';

// Meter segments per resident, sent so the server can roll offers
export const happinessOf = (report) => Object.fromEntries((report.evaluations || []).map((evaluation) => [evaluation.id, happiness(evaluation).segments]));

export const NAME_BADGE_SIZE = 18; // small badge beside a board name, px

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));

export const NAME_BADGES = 3; // showcase badges after a board name

// Player name as a profile link, with up to three showcase badges small after it
export function boardName(row) {
  const link = node('a', 'board-link');
  link.href = playerHash(row.playerId);
  link.append(node('span', 'board-name', row.username));
  const badges = Array.isArray(row.badges) ? row.badges : row.badge ? [row.badge] : [];
  for (const badge of badges.slice(0, NAME_BADGES)) {
    const mark = node('span', 'board-badge');
    mark.title = badge.name;
    mark.append(badgeSvg(badge, { size: NAME_BADGE_SIZE, key: 'board' }));
    link.append(mark);
  }
  return link;
}

// Today's board in the results sheet
// hooks: openProfile(tab), onPosted(game)
// submission(puzzle, layout): the payload scored again from that exact layout
export function setupBoard(api, { section, openProfile, onPosted = () => {}, onReward = () => {}, submission = null }) {
  let pending = null;
  let shown = null;
  const title = node('h3', 'results-board-title', COPY.boardTitle);
  const list = node('ol', 'results-board-list');
  const you = node('p', 'results-board-you');
  const note = node('p', 'results-board-note');
  const signIn = node('div', 'results-board-enter');
  for (const [tab, label] of [['signin', COPY.boardSignInButton], ['signup', COPY.boardSignUpButton]]) {
    const button = node('button', tab === 'signup' ? 'primary' : 'plain', label);
    button.type = 'button';
    button.addEventListener('click', () => openProfile(tab));
    signIn.append(button);
  }
  const all = node('a', 'results-board-all', COPY.boardAll);
  all.href = boardsHash();
  section.replaceChildren(title, list, you, note, signIn, all);

  function showRows(board) {
    list.replaceChildren(...board.top.map((row) => {
      const item = node('li', row.you ? 'is-you' : '');
      item.append(node('span', 'board-rank', String(row.rank)), boardName(row), node('span', 'board-id', row.playerId), node('span', 'board-percent', `${row.percent}%`));
      return item;
    }));
    if (board.top.length === 0) list.replaceChildren(node('li', 'board-empty', COPY.boardEmpty));
    you.textContent = board.you ? fill(COPY.boardYou, board.you) : '';
  }

  async function refreshBoard(puzzleId, message) {
    const board = await api.leaderboard(puzzleId);
    if (shown !== puzzleId) return;
    if (!board.ok) {
      note.textContent = COPY.boardOffline;
      return;
    }
    showRows(board.data);
    note.textContent = message;
  }

  // Signed in results go up once; signed out ones wait for a sign in
  async function post(game, report) {
    const puzzleId = game.puzzle.id;
    shown = puzzleId;
    section.hidden = false;
    list.replaceChildren();
    you.textContent = '';
    signIn.hidden = !!api.user();
    if (!api.user()) {
      pending = { game, report };
      await refreshBoard(puzzleId, COPY.boardSignIn);
      return;
    }
    pending = null;
    // Past midnight and the grace, the board would refuse it
    if (!rankedDailyDate(puzzleId)) {
      await refreshBoard(puzzleId, COPY.boardClosed);
      onPosted(game);
      return;
    }
    note.textContent = COPY.boardLoading;
    const fresh = submission ? await submission(game.puzzle, report.layout).catch(() => null) : null;
    const sent = await api.submit(fresh || { puzzleId, layout: report.layout, points: report.score.points, percent: report.score.percent, happiness: happinessOf(report) });
    if (shown !== puzzleId) return;
    if (sent.ok && sent.data.reward) onReward(sent.data.reward, game);
    const message = sent.ok ? '' : sent.error === 'already-submitted' ? COPY.boardAlready : sent.error === 'not-today' ? COPY.boardClosed : sent.error === 'offline' ? COPY.boardOffline : COPY.boardRefused;
    await refreshBoard(puzzleId, message);
    onPosted(game);
  }

  function clear() {
    pending = null;
    shown = null;
    section.hidden = true;
  }

  api.onChange((user) => {
    if (user && pending && shown === pending.game.puzzle.id) post(pending.game, pending.report);
  });
  section.hidden = true;
  return { post, clear };
}
