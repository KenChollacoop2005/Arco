import { COPY } from './copy.js';
import { cardPortraitOf } from './portrait.js';
import { avatarFigure } from '../core/avatar.js';
import { usernameProblem, USERNAME_MIN, USERNAME_MAX } from '../core/username.js';
import { applyFrame } from './residentview.js';
import { playerHash, boardsHash, friendsHash, settingsHash } from '../core/route.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const errorText = (code) => COPY.accountErrors[code] || COPY.accountErrors.server;

function makeButton(className, text, type = 'button') {
  const element = node('button', className, text);
  element.type = type;
  return element;
}

// Labelled input for the account forms
function field(label, input) {
  const wrap = node('label', 'account-field');
  wrap.append(node('span', 'account-label', label), input);
  return wrap;
}

function textInput(type, autocomplete, extra = {}) {
  const input = node('input');
  Object.assign(input, { type, autocomplete, required: true, spellcheck: false, ...extra });
  return input;
}

// Profile button and its panel: sign in and sign up, or who you are
export function setupAccount(api, { button, panel }) {
  let tab = 'signin';
  const status = node('p', 'account-status');
  status.setAttribute('role', 'status');

  // Runs a request with the form locked and the reason shown on failure; a name is checked here first
  async function busy(form, work, name = null) {
    const problem = name === null ? null : usernameProblem(name);
    if (problem) {
      status.textContent = errorText(problem);
      return { ok: false, error: problem };
    }
    const controls = [...form.querySelectorAll('input, button')];
    for (const control of controls) control.disabled = true;
    status.textContent = COPY.accountWorking;
    const result = await work();
    for (const control of controls) control.disabled = false;
    status.textContent = result.ok ? '' : errorText(result.error);
    return result;
  }

  function signedOutView() {
    const tabs = node('div', 'account-tabs');
    for (const [key, label] of [['signin', COPY.accountSignIn], ['signup', COPY.accountSignUp]]) {
      const choice = node('button', tab === key ? 'is-on' : '', label);
      choice.type = 'button';
      choice.setAttribute('aria-pressed', String(tab === key));
      choice.addEventListener('click', () => {
        tab = key;
        status.textContent = '';
        render();
      });
      tabs.append(choice);
    }
    const form = node('form', 'account-form');
    const username = textInput('text', 'username', { minLength: USERNAME_MIN, maxLength: USERNAME_MAX });
    const password = textInput('password', tab === 'signup' ? 'new-password' : 'current-password', { minLength: tab === 'signup' ? 8 : 1 });
    form.append(field(COPY.accountUsername, username));
    if (tab === 'signup') form.append(node('p', 'account-hint', COPY.accountUsernameHint));
    form.append(field(COPY.accountPassword, password));
    if (tab === 'signup') form.append(node('p', 'account-hint', COPY.accountPasswordHint));
    const go = node('button', 'primary', tab === 'signup' ? COPY.accountSignUp : COPY.accountSignIn);
    go.type = 'submit';
    form.append(go);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const name = username.value.trim();
      const result = await busy(form, () => (tab === 'signup' ? api.signUp(name, password.value) : api.signIn(name, password.value)), tab === 'signup' ? name : null);
      if (!result.ok) password.select();
    });
    return [tabs, form, node('p', 'account-hint', COPY.accountOptional)];
  }

  // Menu links: each opens a pop-up page and closes this menu
  const MENU = [
    ['profile', COPY.accountViewProfile, (user) => playerHash(user.playerId)],
    ['boards', COPY.accountBoards, () => boardsHash()],
    ['friends', COPY.accountFriends, () => friendsHash()],
    ['settings', COPY.accountSettings, () => settingsHash()],
  ];

  function signedInView(user) {
    const head = node('div', 'account-head');
    const { key, figure } = avatarFigure(user.avatar);
    const avatar = node('img', 'account-avatar');
    avatar.alt = '';
    avatar.src = cardPortraitOf(key, figure);
    applyFrame(avatar, user.avatar);
    const who = node('div', 'account-who');
    who.append(node('strong', 'account-name', user.username), node('span', 'account-id', user.playerId));
    head.append(avatar, who);
    const menu = node('nav', 'account-menu');
    for (const [which, label, hash] of MENU) {
      const link = node('a', `account-menu-link account-${which}`, label);
      link.href = hash(user);
      link.addEventListener('click', () => close());
      menu.append(link);
    }
    const out = makeButton('plain account-signout', COPY.accountSignOut);
    out.addEventListener('click', () => api.signOut());
    menu.append(out);
    return [head, menu];
  }

  function render() {
    const user = api.user();
    button.textContent = user ? user.username : COPY.profile;
    panel.replaceChildren(...(user ? signedInView(user) : signedOutView()), status);
  }

  function open(which = null) {
    if (which) tab = which;
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    render();
    const first = panel.querySelector('input');
    if (first) first.focus();
  }

  function close() {
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    status.textContent = '';
  }

  panel.setAttribute('aria-label', COPY.profile);
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  button.addEventListener('click', () => (panel.hidden ? open() : close()));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) close();
  });
  document.addEventListener('pointerdown', (event) => {
    if (!panel.hidden && !panel.contains(event.target) && !button.contains(event.target)) close();
  });
  api.onChange(() => {
    const keep = status.textContent;
    render();
    status.textContent = keep;
  });
  render();
  api.refresh();
  return { open, close };
}
