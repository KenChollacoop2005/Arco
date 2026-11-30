import { COPY } from './copy.js';
import { cardPortraitOf } from './portrait.js';
import { avatarFigure } from '../core/avatar.js';
import { applyFrame } from './residentview.js';
import { playerHash, boardsHash } from '../core/route.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));

// Small framed avatar for lists and board rows
export function smallAvatar(avatar, className = 'list-avatar') {
  const { key, figure } = avatarFigure(avatar);
  const image = node('img', className);
  image.alt = '';
  image.src = cardPortraitOf(key, figure);
  applyFrame(image, avatar);
  return image;
}

// Friends pop-up: everyone on your list with today's score, each a link to their profile
export function setupFriendsPage(api, { page, close, openSignIn }) {
  let shown = false;
  let loadCount = 0;

  function sheet(...children) {
    const article = node('article', 'sheet friends-sheet');
    const head = node('header', 'sheet-head');
    const shut = node('button', 'plain sheet-close', COPY.pageClose);
    shut.type = 'button';
    shut.addEventListener('click', close);
    head.append(node('span', 'sheet-kicker', COPY.friendsKicker), shut);
    article.append(head, ...children);
    page.replaceChildren(article);
  }

  function row(friend) {
    const item = node('li', 'friends-row');
    const link = node('a', 'friends-link');
    link.href = playerHash(friend.playerId);
    const who = node('span', 'friends-who');
    who.append(node('span', 'friends-name', friend.username), node('span', 'friends-id', friend.playerId));
    link.append(smallAvatar(friend.avatar), who);
    const score = node('span', 'friends-today', friend.today === null ? COPY.friendsNotPlayed : `${friend.today}%`);
    item.append(link, score);
    return item;
  }

  async function load() {
    const count = ++loadCount;
    if (!api.user()) {
      const signIn = node('button', 'primary', COPY.accountSignIn);
      signIn.type = 'button';
      signIn.addEventListener('click', () => {
        close();
        openSignIn();
      });
      sheet(node('p', 'sheet-pencil', COPY.friendsSignedOut), signIn);
      return;
    }
    sheet(node('p', 'sheet-pencil', COPY.profileLoading));
    const result = await api.friends();
    if (count !== loadCount || !shown) return;
    if (!result.ok) {
      sheet(node('p', 'sheet-pencil server-down', result.error === 'offline' ? COPY.accountErrors.offline : COPY.accountErrors[result.error] || COPY.accountErrors.server));
      return;
    }
    const { friends, max } = result.data;
    const title = node('div', 'friends-title');
    title.append(node('h2', 'friends-heading', COPY.accountFriends), node('span', 'friends-count', fill(COPY.friendsCount, { count: friends.length, max })));
    const board = node('a', 'friends-board-link', COPY.friendsBoard);
    board.href = boardsHash('friends');
    const head = node('div', 'friends-columns');
    head.append(node('span', 'sheet-label', COPY.boardsPlayer), node('span', 'sheet-label', COPY.friendsToday));
    if (friends.length === 0) {
      sheet(title, node('p', 'sheet-pencil', COPY.friendsEmpty), board);
      return;
    }
    const list = node('ul', 'friends-list');
    for (const friend of friends) list.append(row(friend));
    sheet(title, head, list, board);
  }

  function show() {
    shown = true;
    page.hidden = false;
    load();
  }

  function hide() {
    shown = false;
    loadCount++;
    page.hidden = true;
    page.replaceChildren();
  }

  page.setAttribute('aria-label', COPY.friendsKicker);
  page.addEventListener('click', (event) => {
    if (event.target === page) close();
  });
  api.onChange(() => {
    if (shown) load();
  });
  return { show, hide };
}
