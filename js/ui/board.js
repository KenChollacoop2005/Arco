import { COPY } from './copy.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));

// Today's board in the results sheet: posts a Daily result, then lists the top and your rank
export function setupBoard(api, { section, openProfile }) {
  let pending = null;
  let shown = null;
  const title = node('h3', 'results-board-title', COPY.boardTitle);
  const list = node('ol', 'results-board-list');
  const you = node('p', 'results-board-you');
  const note = node('p', 'results-board-note');
  const signIn = node('button', 'plain', COPY.boardSignInButton);
  signIn.type = 'button';
  signIn.addEventListener('click', () => openProfile());
  section.replaceChildren(title, list, you, note, signIn);

  function showRows(board) {
    list.replaceChildren(...board.top.map((row) => {
      const item = node('li', row.you ? 'is-you' : '');
      item.append(node('span', 'board-rank', String(row.rank)), node('span', 'board-name', row.username), node('span', 'board-id', row.playerId), node('span', 'board-percent', `${row.percent}%`));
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
    note.textContent = COPY.boardLoading;
    const sent = await api.submit({ puzzleId, layout: report.layout, points: report.score.points, percent: report.score.percent });
    if (shown !== puzzleId) return;
    const message = sent.ok ? '' : sent.error === 'already-submitted' ? COPY.boardAlready : sent.error === 'offline' ? COPY.boardOffline : COPY.boardRefused;
    await refreshBoard(puzzleId, message);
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
