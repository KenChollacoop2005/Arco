import { COPY } from './copy.js';
import { cardPortraitOf } from './portrait.js';
import { avatarFigure } from '../core/avatar.js';
import { usernameProblem, USERNAME_MIN, USERNAME_MAX } from '../core/username.js';
import { applyFrame } from './residentview.js';
import { playerHash, boardsHash, friendsHash, settingsHash } from '../core/route.js';
import { VERSION } from '../config.js';
import { withEye } from './passwordeye.js';

const RECOVERY_INPUT_MAX = 40; // typed recovery code with spaces or dashes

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

// Sign in or sign up form
export function createSignInForm(api, { tab: first = 'signin', withTabs = true, className = '' } = {}) {
  let tab = first;
  const element = node('div', `account-signin${className ? ` ${className}` : ''}`);
  const status = node('p', 'account-status');
  status.setAttribute('role', 'status');

  // Runs a request with the form locked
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

  function render() {
    const parts = [];
    if (withTabs) {
      const tabs = node('div', 'account-tabs');
      for (const [key, label] of [['signin', COPY.accountSignIn], ['signup', COPY.accountSignUp]]) {
        const choice = node('button', tab === key ? 'is-on' : '', label);
        choice.type = 'button';
        choice.setAttribute('aria-pressed', String(tab === key));
        choice.addEventListener('click', () => setTab(key));
        tabs.append(choice);
      }
      parts.push(tabs);
    }
    if (tab === 'recover') {
      parts.push(recoverForm(), status);
      element.replaceChildren(...parts);
      return;
    }
    const form = node('form', 'account-form');
    const username = textInput('text', 'username', { minLength: USERNAME_MIN, maxLength: USERNAME_MAX });
    const password = textInput('password', tab === 'signup' ? 'new-password' : 'current-password', { minLength: tab === 'signup' ? 8 : 1 });
    form.append(field(COPY.accountUsername, username));
    if (tab === 'signup') form.append(node('p', 'account-hint', COPY.accountUsernameHint));
    form.append(field(COPY.accountPassword, withEye(password)));
    if (tab === 'signup') form.append(node('p', 'account-hint', COPY.accountPasswordHint));
    // Sign up: the password typed twice; no account until both match
    const confirm = tab === 'signup' ? textInput('password', 'new-password', { minLength: 8 }) : null;
    const mismatch = node('p', 'account-mismatch', COPY.accountPasswordMismatch);
    mismatch.setAttribute('role', 'alert');
    mismatch.hidden = true;
    if (confirm) form.append(field(COPY.accountConfirmPassword, withEye(confirm)), mismatch);
    const go = node('button', 'primary', tab === 'signup' ? COPY.accountSignUp : COPY.accountSignIn);
    go.type = 'submit';
    form.append(go);
    const matches = () => !confirm || confirm.value === password.value;
    const checkMatch = () => {
      if (!confirm) return;
      mismatch.hidden = confirm.value === '' || matches();
      go.disabled = !matches() || confirm.value === '';
    };
    if (confirm) {
      password.addEventListener('input', checkMatch);
      confirm.addEventListener('input', checkMatch);
      checkMatch();
    }
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!matches()) {
        checkMatch();
        return;
      }
      const name = username.value.trim();
      const result = await busy(form, () => (tab === 'signup' ? api.signUp(name, password.value) : api.signIn(name, password.value)), tab === 'signup' ? name : null);
      checkMatch();
      if (!result.ok) password.select();
    });
    parts.push(form);
    if (tab === 'signin') parts.push(linkButton(COPY.recoveryForgot, 'recover'));
    parts.push(node('p', 'account-hint', COPY.accountOptional), status);
    element.replaceChildren(...parts);
  }

  // Small text button that switches the form
  function linkButton(label, next) {
    const link = makeButton('account-link', label);
    link.addEventListener('click', () => {
      setTab(next);
      focus();
    });
    return link;
  }

  // Forgot password: username, recovery code and a new password
  function recoverForm() {
    const form = node('form', 'account-form account-recover');
    const username = textInput('text', 'username', { minLength: USERNAME_MIN, maxLength: USERNAME_MAX });
    const code = textInput('text', 'off', { maxLength: RECOVERY_INPUT_MAX, className: 'account-code' });
    const password = textInput('password', 'new-password', { minLength: 8 });
    const go = makeButton('primary', COPY.recoverySubmit, 'submit');
    form.append(node('p', 'account-hint', COPY.recoveryFormHint), field(COPY.accountUsername, username), field(COPY.recoveryCodeLabel, code), field(COPY.accountNewPassword, withEye(password)), node('p', 'account-hint', COPY.accountPasswordHint), go);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const result = await busy(form, () => api.recover(username.value.trim(), code.value, password.value));
      if (result.ok) setTab('signin');
      else code.select();
    });
    const wrap = node('div', 'account-recover-wrap');
    wrap.append(form, linkButton(COPY.recoveryBack, 'signin'));
    return wrap;
  }

  function setTab(next) {
    tab = next;
    status.textContent = '';
    render();
  }

  function focus() {
    const first = element.querySelector('input');
    if (first) first.focus();
  }

  render();
  return { element, setTab, focus, tab: () => tab, clear: () => { status.textContent = ''; } };
}

// Profile button and its panel: sign in and sign up, or who you are
export function setupAccount(api, { button, panel, feedback = null }) {
  const signIn = createSignInForm(api);
  const status = node('p', 'account-status');
  status.setAttribute('role', 'status');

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

  // Menu foot: the version, small
  const foot = () => {
    const element = node('div', 'account-foot');
    // Settings hold game options too, so signed out players reach them here
    if (!api.user()) {
      const settings = node('a', 'account-link account-settings-link', COPY.settingsKicker);
      settings.href = settingsHash();
      settings.addEventListener('click', () => close());
      element.append(settings);
    }
    if (feedback) {
      const report = makeButton('account-link account-feedback', COPY.feedbackOpen);
      report.addEventListener('click', () => {
        close();
        feedback();
      });
      element.append(report);
    }
    element.append(node('span', 'account-version', COPY.versionLine.replace('{version}', VERSION)));
    return element;
  };

  function render() {
    const user = api.user();
    button.textContent = user ? user.username : COPY.profile;
    // Signed in, the form is redrawn empty for the next sign in
    if (user) signIn.setTab(signIn.tab());
    if (user) panel.replaceChildren(...signedInView(user), status, foot());
    else panel.replaceChildren(signIn.element, foot());
  }

  function open(which = null) {
    if (which) signIn.setTab(which);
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
    signIn.clear();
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
