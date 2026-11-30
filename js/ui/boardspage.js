import { COPY } from './copy.js';
import { BOARD_TABS, boardsHash, playerHash } from '../core/route.js';
import { parsePlayerId } from '../core/playerid.js';
import { dailyId, easternDate } from '../core/daily.js';
import { boardName } from './board.js';
import { ruledBox } from './paper.js';

const TAB_COPY = { today: 'boardsToday', streak: 'boardsStreak', wins: 'boardsWins', average: 'boardsAverage' }; // tab label copy keys

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));

// Value column per board
function valueText(tab, row) {
  if (tab === 'today') return `${row.percent}%`;
  if (tab === 'streak') return fill(COPY.boardsDays, { value: row.value });
  if (tab === 'average') return `${row.value}%`;
  return String(row.value);
}

// Boards page: today's Daily and the all-time boards, with a find-player box
export function setupBoardsPage(api, { page, close }) {
  let shown = null;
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

  function render(tab, board, problem) {
    const sheet = node('article', 'sheet boards-sheet');
    const head = node('header', 'sheet-head');
    const shut = node('button', 'plain sheet-close', COPY.pageClose);
    shut.type = 'button';
    shut.addEventListener('click', close);
    head.append(node('span', 'sheet-kicker', COPY.boardsKicker), shut);
    const tabs = node('nav', 'boards-tabs');
    for (const key of BOARD_TABS) {
      const link = node('a', key === tab ? 'is-on' : '', COPY[TAB_COPY[key]]);
      link.href = boardsHash(key);
      if (key === tab) link.setAttribute('aria-current', 'page');
      tabs.append(link);
    }
    const section = node('section', 'boards-body');
    if (problem) section.append(node('p', 'sheet-pencil', problem));
    if (board) {
      const list = node('ol', 'boards-list');
      for (const row of board.top) {
        const item = node('li', row.you ? 'is-you' : '');
        item.append(node('span', 'board-rank', String(row.rank)), boardName(row), node('span', 'board-id', row.playerId), node('span', 'board-value', valueText(tab, row)));
        list.append(item);
      }
      if (board.top.length === 0) list.append(node('li', 'board-empty', COPY.boardEmpty));
      ruledBox(list, `boards-list:${tab}`, { echo: false });
      section.append(list);
      if (board.you) section.append(node('p', 'boards-you', fill(COPY.boardYou, board.you)));
      if (tab === 'average') section.append(node('p', 'sheet-pencil', COPY.boardsAverageNote));
    }
    sheet.append(head, tabs, section, findBox());
    page.replaceChildren(sheet);
  }

  async function load(route) {
    const count = ++loadCount;
    render(route.tab, null, COPY.boardsLoading);
    const result = route.tab === 'today' ? await api.leaderboard(dailyId(easternDate())) : await api.board(route.tab);
    if (count !== loadCount || shown !== route) return;
    render(route.tab, result.ok ? result.data : null, result.ok ? '' : COPY.boardOffline);
  }

  function show(route) {
    shown = route;
    page.hidden = false;
    load(route);
  }

  function hide() {
    shown = null;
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
