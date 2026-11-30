import { COPY } from './copy.js';
import { BOARD_TABS, boardsHash, playerHash } from '../core/route.js';
import { parsePlayerId } from '../core/playerid.js';
import { dailyId, easternDate } from '../core/daily.js';
import { rowStyleFor } from '../core/frames.js';
import { boardName } from './board.js';
import { smallAvatar } from './friendspage.js';
import { ruledBox } from './paper.js';

const TAB_COPY = { today: 'boardsToday', friends: 'boardsFriends', streak: 'boardsStreak', wins: 'boardsWins', average: 'boardsAverage' }; // tab label copy keys
const SCORE_COPY = { today: 'boardsScore', friends: 'boardsScore', streak: 'boardsDaysHead', wins: 'boardsWinsHead', average: 'boardsAverageHead' }; // score column heading per board
export const PAGE_ROWS = 10; // rows drawn per page, empty ones as dashes
const SVG_NS = 'http://www.w3.org/2000/svg';
// Hand inked numerals for the top three, in a 24 by 32 box: a flagged and footed 1, a 2, a 3
const NUMERALS = {
  1: 'M7.5 9.5Q11 7.5 13.6 3.8L13.2 27.4M8 27.6Q13 26.8 18.6 27.5',
  2: 'M5.8 10.4Q6.4 3.6 12.4 3.8Q18.6 4.2 17.8 10.2Q17 15 6 27.2Q12 26.4 19.2 27.2',
  3: 'M5.6 7Q9.6 2.8 14.6 4.2Q19.4 6 16.6 11Q14.6 14 10.4 14.6Q17.4 14 18.6 19.6Q19 26.4 12 27.8Q7.4 28.4 4.8 25',
};
const NUMERAL_ECHO = [0.9, -0.7]; // thin second pass offset, units

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));

// Score column text per board
export function valueText(tab, row) {
  if (tab === 'today' || tab === 'friends') return `${row.percent}%`;
  if (tab === 'streak') return fill(COPY.boardsDays, { value: row.value });
  if (tab === 'average') return `${row.value}%`;
  return String(row.value);
}

// Rank cell: inked numerals for 1 to 3, plain figures after
export function rankMark(rank) {
  const cell = node('span', 'board-rank');
  if (!NUMERALS[rank]) {
    cell.textContent = String(rank);
    return cell;
  }
  cell.classList.add(`is-top-${rank}`);
  cell.setAttribute('aria-label', String(rank));
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 32');
  svg.setAttribute('class', 'board-numeral');
  svg.setAttribute('aria-hidden', 'true');
  for (const [d, className, shift] of [[NUMERALS[rank], 'numeral-ink', [0, 0]], [NUMERALS[rank], 'numeral-echo', NUMERAL_ECHO]]) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('class', className);
    path.setAttribute('transform', `translate(${shift[0]} ${shift[1]})`);
    svg.append(path);
  }
  cell.append(svg);
  return cell;
}

// One board row; its look comes from the same frame lookup as the avatar
export function boardRow(tab, row) {
  const style = rowStyleFor(row.avatar);
  const item = node('li', `board-row ${style.className}${row.you ? ' is-you' : ''}`);
  item.dataset.frame = style.frame;
  item.style.setProperty('--row-accent', style.accent);
  const who = node('span', 'board-who');
  who.append(smallAvatar(row.avatar, 'board-avatar'), boardName(row));
  item.append(rankMark(row.rank), who, node('span', 'board-id', row.playerId), node('span', 'board-value', valueText(tab, row)));
  return item;
}

function emptyRow(rank) {
  const item = node('li', 'board-row is-empty');
  item.append(node('span', 'board-rank', String(rank)), node('span', 'board-who', '-'), node('span', 'board-id', '-'), node('span', 'board-value', '-'));
  return item;
}

// Boards page: a switch of boards, ten rows a page, your own row pinned under them; hooks: openSignIn()
export function setupBoardsPage(api, { page, close, openSignIn = () => {} }) {
  let shown = null;
  let offset = 0;
  let loadCount = 0;

  function findBox() {
    const form = node('form', 'boards-find');
    const label = node('label', 'account-field');
    const input = node('input');
    Object.assign(input, { type: 'text', inputMode: 'numeric', autocomplete: 'off', spellcheck: false, placeholder: COPY.boardsFindHint, maxLength: 8 });
    label.append(node('span', 'sheet-label', COPY.boardsFind), input);
    const go = node('button', 'primary', COPY.boardsFindGo);
    go.type = 'submit';
    const status = node('p', 'sheet-status');
    status.setAttribute('role', 'status');
    form.append(label, go, status);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const id = parsePlayerId(input.value);
      if (!id) {
        status.textContent = COPY.boardsFindBad;
        return;
      }
      location.hash = playerHash(id);
    });
    return form;
  }

  function switcher(tab) {
    const tabs = node('nav', 'boards-switch');
    tabs.setAttribute('aria-label', COPY.boardsKicker);
    for (const key of BOARD_TABS) {
      const link = node('a', key === tab ? 'is-on' : '', COPY[TAB_COPY[key]]);
      link.href = boardsHash(key);
      if (key === tab) link.setAttribute('aria-current', 'page');
      tabs.append(link);
    }
    return tabs;
  }

  function columns(tab) {
    const head = node('div', 'board-columns');
    head.setAttribute('aria-hidden', 'true');
    for (const [className, key] of [['board-rank', 'boardsRank'], ['board-who', 'boardsPlayer'], ['board-id', 'boardsNumber'], ['board-value', SCORE_COPY[tab]]]) head.append(node('span', `sheet-label ${className}`, COPY[key]));
    return head;
  }

  // Your row under the divider, or why there is none
  function pinned(tab, board) {
    const box = node('div', 'board-pinned');
    if (!api.user()) {
      const enter = node('button', 'plain board-signin', COPY.boardsSignInRank);
      enter.type = 'button';
      enter.addEventListener('click', () => {
        close();
        openSignIn();
      });
      box.append(enter);
      return box;
    }
    if (board && board.mine) {
      const list = node('ol', 'boards-list board-mine');
      list.append(boardRow(tab, { ...board.mine, you: true }));
      box.append(list);
    } else if (board) box.append(node('p', 'sheet-pencil', COPY.boardsNoRank));
    return box;
  }

  function pager(board) {
    const nav = node('div', 'board-pager');
    const prev = node('button', 'plain board-prev', COPY.boardsPrev);
    const next = node('button', 'plain board-next', COPY.boardsNext);
    for (const button of [prev, next]) button.type = 'button';
    prev.disabled = !board || offset === 0;
    next.disabled = !board || offset + PAGE_ROWS >= board.total;
    prev.setAttribute('aria-label', COPY.boardsPrevLabel);
    next.setAttribute('aria-label', COPY.boardsNextLabel);
    prev.addEventListener('click', () => turn(-PAGE_ROWS));
    next.addEventListener('click', () => turn(PAGE_ROWS));
    const where = board && board.total > 0 ? fill(COPY.boardsRange, { from: offset + 1, to: Math.min(offset + PAGE_ROWS, board.total), total: board.total }) : '';
    nav.append(prev, node('span', 'board-range', where), next);
    return nav;
  }

  function render(tab, board, problem) {
    const sheet = node('article', 'sheet boards-sheet');
    const head = node('header', 'sheet-head');
    const shut = node('button', 'plain sheet-close', COPY.pageClose);
    shut.type = 'button';
    shut.addEventListener('click', close);
    head.append(node('span', 'sheet-kicker', COPY.boardsKicker), shut);
    const section = node('section', 'boards-body');
    const list = node('ol', 'boards-list');
    const rows = board ? board.top : [];
    for (let index = 0; index < PAGE_ROWS; index++) {
      const row = rows[index];
      list.append(row ? boardRow(tab, row) : emptyRow(offset + index + 1));
    }
    ruledBox(list, `boards-list:${tab}`, { echo: false });
    section.append(columns(tab), list, node('hr', 'board-divider'), pinned(tab, board), pager(board));
    if (problem) section.append(node('p', `sheet-pencil${problem === COPY.boardOffline ? ' server-down' : ''}`, problem));
    if (tab === 'average') section.append(node('p', 'sheet-pencil', COPY.boardsAverageNote));
    sheet.append(head, switcher(tab), section, findBox());
    page.replaceChildren(sheet);
  }

  function fetchBoard(tab) {
    if (tab === 'today') return api.leaderboard(dailyId(easternDate()), { offset });
    if (tab === 'friends') return api.leaderboard(dailyId(easternDate()), { offset, scope: 'friends' });
    return api.board(tab, { offset });
  }

  async function load(route) {
    const count = ++loadCount;
    if (route.tab === 'friends' && !api.user()) {
      render(route.tab, null, COPY.boardsFriendsSignedOut);
      return;
    }
    render(route.tab, null, COPY.boardsLoading);
    const result = await fetchBoard(route.tab);
    if (count !== loadCount || shown !== route) return;
    render(route.tab, result.ok ? result.data : null, result.ok ? '' : COPY.boardOffline);
  }

  function turn(step) {
    if (!shown) return;
    offset = Math.max(0, offset + step);
    load(shown);
  }

  function show(route) {
    if (!shown || shown.tab !== route.tab) offset = 0;
    shown = route;
    page.hidden = false;
    load(route);
  }

  function hide() {
    shown = null;
    offset = 0;
    loadCount++;
    page.hidden = true;
    page.replaceChildren();
  }

  page.setAttribute('aria-label', COPY.boardsKicker);
  // A click on the dimmed app around the sheet closes it
  page.addEventListener('click', (event) => {
    if (event.target === page) close();
  });
  api.onChange(() => {
    if (shown) load(shown);
  });
  return { show, hide };
}
