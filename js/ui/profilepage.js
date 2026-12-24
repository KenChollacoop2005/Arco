import { COPY } from './copy.js';
import { cardPortraitOf } from './portrait.js';
import { avatarFigure } from '../core/avatar.js';
import { frameFor } from '../core/frames.js';
import { applyFrame } from './residentview.js';
import { playerHash, settingsHash, friendsHash } from '../core/route.js';
import { badgeSvg, emptySlotSvg } from './badgeart.js';
import { ruledBox, ruledRule, tickSvg, portraitFrame } from './paper.js';
import { showToast } from './toast.js';
import { setupBadgeViewer } from './badgeviewer.js';
import { initialPicks, togglePick, slotOf, pickerColumns, pickerPages, PICKER_COLUMN_PX } from './showcasepick.js';

const SHOWCASE_SLOTS = 3; // stamps in the sheet header
const SHOWCASE_SIZE = 124; // header stamp size, px
const CASE_SIZE = 60; // badge case stamp size, px
const PORTRAIT_SIZE = 176; // avatar frame size, px
const PICKER_SIZE = 56; // avatar picker portrait size, px
const RECENT_SLOTS = 7; // cells in the recent dailies strip
const WIN_PERCENT = 100; // a daily at par or better gets a tick
const SHEET_DATE = { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }; // joined and granted dates
const STRIP_DATE = { month: 'short', day: 'numeric', timeZone: 'UTC' }; // recent strip dates

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function makeButton(className, text) {
  const element = node('button', className, text);
  element.type = 'button';
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));
const dayText = (date, format = SHEET_DATE) => (date ? new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', format) : COPY.profileNever);
const stampDate = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

// Portrait of an avatar in its sketched frame
// made: a figure already made {key, figure}, such as a resident's full rarity look
export function avatarFigureEl(avatar, key, size = PORTRAIT_SIZE, made = null) {
  const wrap = node('figure', 'sheet-portrait');
  wrap.style.setProperty('--portrait-size', `${size}px`);
  const { key: cacheKey, figure } = made || avatarFigure(avatar);
  const image = node('img', 'sheet-portrait-image');
  image.src = cardPortraitOf(cacheKey, figure);
  image.alt = '';
  applyFrame(image, avatar);
  const frame = frameFor(avatar);
  wrap.append(image, ...(frame.id === 'none' ? [] : [portraitFrame(key, size, frame.colour)]));
  return wrap;
}

// A stamp: name, description and date on hover or focus; a press opens the viewer
function stampButton(badge, size, key, onOpen, label = false) {
  const holder = node('div', 'sheet-stamp');
  const press = makeButton('sheet-stamp-press', '');
  press.setAttribute('aria-label', fill(COPY.profileOpenBadge, { name: badge.name }));
  press.setAttribute('aria-haspopup', 'dialog');
  press.append(badgeSvg(badge, { size, key }));
  const card = node('div', 'sheet-stamp-card');
  card.setAttribute('role', 'tooltip');
  card.append(node('strong', '', badge.name), node('span', '', badge.description), node('span', 'sheet-stamp-date', fill(COPY.profileGranted, { date: stampDate(badge.granted) })));
  press.addEventListener('click', () => onOpen(badge, press));
  holder.append(press, card);
  if (label) holder.append(node('span', 'sheet-stamp-name', badge.name));
  return holder;
}

function sectionHead(text, key) {
  const head = node('div', 'sheet-section-head');
  head.append(node('h2', 'sheet-label', text), ruledRule(key));
  return head;
}

// Title block cells, like the corner of a drawing sheet
function titleBlock(profile) {
  const block = node('dl', 'sheet-title-block');
  const cell = (label, value, className = '') => {
    const wrap = node('div', `sheet-title-cell ${className}`.trim());
    wrap.append(node('dt', 'sheet-label', label), node('dd', '', value));
    block.append(wrap);
  };
  cell(COPY.profileName, profile.username, 'sheet-title-name');
  cell(COPY.profileNumber, profile.playerId);
  cell(COPY.profileJoined, dayText(profile.joined));
  cell(COPY.profileLastDaily, dayText(profile.lastDaily));
  ruledBox(block, `title:${profile.playerId}`, { echo: false });
  return block;
}

function specBox(key, label, value, note, className = '') {
  const box = node('div', `spec-box ${className}`.trim());
  box.append(node('span', 'sheet-label', label), node('strong', 'spec-value', value === null ? '-' : String(value)));
  if (note) box.append(node('span', 'spec-note', note));
  ruledBox(box, key);
  return box;
}

function recordSection(profile) {
  const { stats } = profile;
  const days = (count) => (count === 1 ? COPY.profileDay : COPY.profileDays);
  const puzzles = (count) => (count === 1 ? COPY.profilePuzzle : COPY.profilePuzzles);
  const percent = (value) => (value === null ? null : `${value}%`);
  const grid = node('div', 'spec-grid');
  const id = profile.playerId;
  grid.append(
    specBox(`${id}:streak`, COPY.profileStreak, stats.streak, days(stats.streak)),
    specBox(`${id}:best-streak`, COPY.profileBestStreak, stats.bestStreak, days(stats.bestStreak)),
    specBox(`${id}:wins`, COPY.profileWins, stats.wins, COPY.profileWinsNote),
    specBox(`${id}:played`, COPY.profilePlayed, stats.played, puzzles(stats.played)),
    specBox(`${id}:average`, COPY.profileAverage, percent(stats.average), COPY.profileOfPar),
    specBox(`${id}:best`, COPY.profileBest, percent(stats.best), COPY.profileOfPar),
  );
  return [sectionHead(COPY.profileRecord, `${id}:record`), grid];
}

function recentSection(profile) {
  const strip = node('ol', 'recent-strip');
  // Newest on the far left; with fewer than seven the empty cells sit on the right
  const played = [...profile.recent].sort((first, second) => String(second.date).localeCompare(String(first.date)));
  for (let index = 0; index < RECENT_SLOTS; index++) {
    const entry = played[index];
    const cell = node('li', entry ? 'recent-cell' : 'recent-cell is-empty');
    if (entry) {
      cell.append(node('span', 'recent-date', dayText(entry.date, STRIP_DATE)), node('strong', 'recent-percent', `${entry.percent}%`));
      if (entry.percent >= WIN_PERCENT) {
        const tick = tickSvg(`${profile.playerId}:${entry.date}`);
        tick.setAttribute('role', 'img');
        tick.setAttribute('aria-label', COPY.profileAtPar);
        tick.removeAttribute('aria-hidden');
        cell.append(tick);
      }
    }
    strip.append(cell);
  }
  ruledBox(strip, `${profile.playerId}:recent`, { columns: RECENT_SLOTS });
  const parts = [sectionHead(COPY.profileRecent, `${profile.playerId}:recent-head`), strip];
  if (profile.recent.length === 0) parts.push(node('p', 'sheet-pencil', COPY.profileRecentEmpty));
  return parts;
}

function badgeCase(profile, onOpen) {
  const list = node('ul', 'badge-case');
  for (const badge of profile.badges) {
    const item = node('li', 'badge-case-item');
    item.append(stampButton(badge, CASE_SIZE, `case:${profile.playerId}`, onOpen, true));
    list.append(item);
  }
  const parts = [sectionHead(COPY.profileBadges, `${profile.playerId}:case`)];
  parts.push(profile.badges.length > 0 ? list : node('p', 'sheet-pencil', COPY.profileBadgesEmpty));
  return parts;
}

// Profile page: one drawing sheet per player, opened from #player=000-002
export function setupProfilePage(api, { page, close }) {
  let shown = null;
  let tool = null;
  let loadCount = 0;
  let current = null;
  const viewer = setupBadgeViewer();
  const openBadge = (badge, from) => viewer.open(badge, current.playerId, from);

  function header() {
    const head = node('header', 'sheet-head');
    const shut = makeButton('plain sheet-close', COPY.pageClose);
    shut.addEventListener('click', close);
    head.append(node('span', 'sheet-kicker', COPY.profileKicker), shut);
    return head;
  }

  function showcaseRow(profile) {
    const row = node('div', 'sheet-showcase');
    row.append(node('span', 'sheet-label', COPY.profileShowcase));
    const slots = node('div', 'showcase-slots');
    const pinned = profile.badges.filter((badge) => badge.showcase);
    for (let index = 0; index < SHOWCASE_SLOTS; index++) {
      const badge = pinned[index];
      if (badge) slots.append(stampButton(badge, SHOWCASE_SIZE, `show:${profile.playerId}:${index}`, openBadge));
      else {
        const empty = node('div', 'sheet-stamp is-empty');
        empty.title = COPY.profileShowcaseEmpty;
        empty.append(emptySlotSvg(`${profile.playerId}:${index}`, SHOWCASE_SIZE));
        slots.append(empty);
      }
    }
    row.append(slots);
    return row;
  }

  // Avatar picker: every owned resident from the server and the grey peg, searched by name
  function avatarTool(status) {
    const wrap = node('div', 'sheet-tool');
    wrap.append(node('p', 'sheet-pencil', COPY.profileAvatarHint));
    const search = node('input', 'avatar-search');
    search.type = 'search';
    search.placeholder = COPY.profileAvatarSearch;
    search.setAttribute('aria-label', COPY.profileAvatarSearch);
    const grid = node('div', 'avatar-picker');
    const choose = async (avatar) => {
      status.textContent = COPY.accountWorking;
      const result = await api.setAvatar(avatar);
      status.textContent = result.ok ? COPY.profileSaved : COPY.accountErrors[result.error] || COPY.accountErrors.server;
      if (result.ok) {
        tool = null;
        load(shown, COPY.profileSaved);
      }
    };
    // shown: the look drawn on the button, the resident's full look; avatar: what is sent
    const option = (avatar, label, key, shown = avatar) => {
      const pick = makeButton('avatar-option', '');
      pick.setAttribute('aria-label', label);
      pick.title = label;
      pick.dataset.name = label.toLowerCase();
      pick.append(avatarFigureEl(avatar, `pick:${key}`, PICKER_SIZE, avatarFigure(shown)));
      pick.addEventListener('click', () => choose(avatar));
      return pick;
    };
    const none = node('p', 'sheet-pencil', COPY.profileAvatarNone);
    none.hidden = true;
    const filter = () => {
      const text = search.value.trim().toLowerCase();
      for (const pick of grid.children) pick.hidden = text !== '' && pick.dataset.name !== COPY.profilePeg.toLowerCase() && !pick.dataset.name.includes(text);
    };
    search.addEventListener('input', filter);
    grid.append(option(null, COPY.profilePeg, 'peg'));
    wrap.append(search, grid, none);
    // Owned residents, the same list the Collection shows; equipped as from their card
    api.owned().then((result) => {
      const entries = result.ok ? result.data.residents || [] : [];
      for (const entry of entries) {
        const avatar = { looks: entry.record.looks, name: entry.record.name, owned: entry.id };
        grid.append(option(avatar, entry.record.name, `owned-${entry.id}`, { ...avatar, rarity: entry.rarity, exotic: entry.record.exotic, event: entry.record.event }));
      }
      none.hidden = entries.length > 0;
      filter();
      // The full row can reach past the fold once the list arrives
      if (wrap.isConnected && wrap.scrollIntoView) wrap.scrollIntoView({ block: 'nearest' });
    });
    return wrap;
  }

  // Showcase picker: up to three owned badges in pick order, five a column, paged when wide (Run M8)
  function showcaseTool(profile, status) {
    const wrap = node('form', 'sheet-tool showcase-tool');
    wrap.append(node('p', 'sheet-pencil', COPY.profileShowcaseHint));
    let chosen = initialPicks(profile.badges);
    const boxes = [];
    const marks = new Map();
    // Each picked box shows its slot number; full slots lock the rest
    const refresh = () => {
      for (const box of boxes) {
        const slot = slotOf(chosen, box.value);
        box.checked = slot > 0;
        box.disabled = slot === 0 && chosen.length >= SHOWCASE_SLOTS;
        marks.get(box.value).textContent = slot > 0 ? String(slot) : '';
      }
    };
    const columns = pickerColumns(profile.badges).map((group) => {
      const column = node('div', 'showcase-column');
      for (const badge of group) {
        const label = node('label', 'showcase-choice');
        const box = node('input');
        Object.assign(box, { type: 'checkbox', value: badge.id });
        box.addEventListener('change', () => {
          chosen = togglePick(chosen, badge.id, SHOWCASE_SLOTS);
          refresh();
        });
        boxes.push(box);
        const mark = node('span', 'pick-box');
        mark.setAttribute('aria-hidden', 'true');
        marks.set(badge.id, mark);
        label.append(box, mark, badgeSvg(badge, { size: 28, key: 'pick' }), node('span', '', badge.name));
        column.append(label);
      }
      return column;
    });
    const track = node('div', 'showcase-columns');
    track.append(...columns);
    const back = makeButton('plain showcase-page', '\u2039');
    const next = makeButton('plain showcase-page', '\u203a');
    back.setAttribute('aria-label', COPY.profileShowcaseBack);
    next.setAttribute('aria-label', COPY.profileShowcaseNext);
    const pager = node('div', 'showcase-pager');
    pager.append(back, track, next);
    let page = 0;
    // Pages of whole columns; arrows only when the columns do not fit
    const layout = () => {
      const width = track.clientWidth || 0;
      const column = (columns[0] && columns[0].offsetWidth) || PICKER_COLUMN_PX;
      const pages = pickerPages(columns.length, width > 0 ? Math.floor(width / column) : columns.length);
      page = Math.min(page, pages.length - 1);
      columns.forEach((each, index) => { each.hidden = !pages[page].includes(index); });
      back.hidden = next.hidden = pages.length < 2;
      back.disabled = page === 0;
      next.disabled = page >= pages.length - 1;
    };
    back.addEventListener('click', () => { page -= 1; layout(); });
    next.addEventListener('click', () => { page += 1; layout(); });
    wrap.append(pager);
    refresh();
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(layout);
    layout();
    if (profile.badges.length === 0) wrap.append(node('p', 'sheet-pencil', COPY.profileBadgesEmpty));
    const save = node('button', 'primary', COPY.profileSave);
    save.type = 'submit';
    save.disabled = profile.badges.length === 0;
    wrap.append(save);
    wrap.addEventListener('submit', async (event) => {
      event.preventDefault();
      status.textContent = COPY.accountWorking;
      const result = await api.setShowcase(chosen);
      status.textContent = result.ok ? COPY.profileSaved : COPY.accountErrors[result.error] || COPY.accountErrors.server;
      if (result.ok) {
        tool = null;
        load(shown, COPY.profileSaved);
      }
    });
    return wrap;
  }

  // Footer: your tools or the friend button on the left, Copy link on the right
  function footer(profile, own, signedIn) {
    const section = node('section', 'sheet-own');
    const status = node('p', 'sheet-status');
    status.setAttribute('role', 'status');
    const row = node('div', 'sheet-own-row');
    const left = node('div', 'sheet-own-left');
    if (own) {
      for (const [which, label] of [['avatar', COPY.profileChangeAvatar], ['showcase', COPY.profileChooseShowcase]]) {
        const open = makeButton(tool === which ? 'plain is-on' : 'plain', label);
        open.setAttribute('aria-expanded', String(tool === which));
        open.addEventListener('click', () => {
          tool = tool === which ? null : which;
          render(profile);
          // The tool opens under the buttons, often below the fold
          const opened = page.querySelector('.sheet-tool');
          if (!opened) return;
          opened.scrollIntoView({ block: 'nearest' });
          const first = opened.querySelector('.avatar-option') || opened.querySelector('button, input');
          if (first) first.focus({ preventScroll: true });
        });
        left.append(open);
      }
      const settings = node('a', 'plain sheet-settings-link', COPY.profileAccount);
      settings.href = settingsHash();
      const friends = node('a', 'plain sheet-friends-link', COPY.profileFriends);
      friends.href = friendsHash();
      left.append(friends, settings);
    } else if (signedIn) {
      const friend = makeButton(`plain sheet-friend${profile.following ? ' is-on' : ''}`, profile.following ? COPY.profileRemoveFriend : COPY.profileAddFriend);
      friend.setAttribute('aria-pressed', String(!!profile.following));
      friend.addEventListener('click', async () => {
        friend.disabled = true;
        status.textContent = COPY.accountWorking;
        const result = profile.following ? await api.removeFriend(profile.playerId) : await api.addFriend(profile.playerId);
        friend.disabled = false;
        if (!result.ok) {
          status.textContent = COPY.accountErrors[result.error] || COPY.accountErrors.server;
          return;
        }
        load(shown, profile.following ? COPY.profileFriendRemoved : COPY.profileFriendAdded);
      });
      left.append(friend);
    }
    row.append(left, shareButton(profile));
    section.append(row);
    if (own && tool === 'avatar') section.append(avatarTool(status));
    if (own && tool === 'showcase') section.append(showcaseTool(profile, status));
    section.append(status);
    return section;
  }

  function shareButton(profile) {
    const share = makeButton('plain sheet-share', COPY.profileShare);
    share.addEventListener('click', async () => {
      const link = `${location.origin}${location.pathname}${location.search}${playerHash(profile.playerId)}`;
      try {
        await navigator.clipboard.writeText(link);
        showToast(COPY.profileShared);
      } catch {
        showToast(link);
      }
    });
    return share;
  }

  function render(profile, note = '') {
    current = profile;
    const user = api.user();
    const own = !!user && user.playerId === profile.playerId;
    const sheet = node('article', 'sheet profile-sheet');
    const top = node('div', 'sheet-top');
    const portrait = avatarFigureEl(profile.avatar, `avatar:${profile.playerId}`);
    portrait.querySelector('img').alt = fill(COPY.profileAvatarAlt, { name: profile.username });
    top.append(portrait, titleBlock(profile), showcaseRow(profile));
    sheet.append(header(), top, ...recordSection(profile), ...recentSection(profile), ...badgeCase(profile, openBadge), footer(profile, own, !!user));
    if (note) sheet.append(node('p', 'sheet-status', note));
    page.replaceChildren(sheet);
  }

  function message(text) {
    const sheet = node('article', 'sheet profile-sheet is-message');
    sheet.append(header(), node('p', 'sheet-pencil', text));
    page.replaceChildren(sheet);
  }

  async function load(route, note = '') {
    const count = ++loadCount;
    const result = await api.profile(route.playerId);
    if (count !== loadCount || shown !== route) return;
    if (!result.ok) {
      message(result.error === 'no-player' ? COPY.profileMissing : result.error === 'offline' ? COPY.accountErrors.offline : COPY.profileOffline);
      return;
    }
    render(result.data, note);
  }

  function show(route) {
    if (shown && shown.id !== route.id) tool = null;
    // Another player's sheet never opens under an old badge
    if (!shown || shown.id !== route.id) viewer.close();
    shown = route;
    page.hidden = false;
    message(COPY.profileLoading);
    load(route);
  }

  function hide() {
    viewer.close();
    shown = null;
    tool = null;
    loadCount++;
    page.hidden = true;
    page.replaceChildren();
  }

  page.setAttribute('aria-label', COPY.profileKicker);
  // A click on the dimmed app around the sheet closes it
  page.addEventListener('click', (event) => {
    if (event.target === page) close();
  });
  api.onChange(() => {
    if (shown) load(shown);
  });
  return { show, hide };
}
