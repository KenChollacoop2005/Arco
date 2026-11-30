import { COPY } from './copy.js';
import { cardPortraitOf } from './portrait.js';
import { avatarFigure } from '../core/avatar.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const errorText = (code) => COPY.accountErrors[code] || COPY.accountErrors.server;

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
  let asking = false;
  const status = node('p', 'account-status');
  status.setAttribute('role', 'status');

  // Runs a request with the form locked and the reason shown on failure
  async function busy(form, work) {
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
    const username = textInput('text', 'username', { minLength: 3, maxLength: 20, pattern: '[A-Za-z0-9_]{3,20}' });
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
      const result = await busy(form, () => (tab === 'signup' ? api.signUp(username.value.trim(), password.value) : api.signIn(username.value.trim(), password.value)));
      if (!result.ok) password.select();
    });
    return [tabs, form, node('p', 'account-hint', COPY.accountOptional)];
  }

  function signedInView(user) {
    const head = node('div', 'account-head');
    const { key, figure } = avatarFigure(user.avatar);
    const avatar = node('img', 'account-avatar');
    avatar.alt = '';
    avatar.src = cardPortraitOf(key, figure);
    const who = node('div', 'account-who');
    who.append(node('strong', 'account-name', user.username), node('span', 'account-id', user.playerId));
    head.append(avatar, who);
    const actions = node('div', 'button-grid');
    const out = node('button', 'plain', COPY.accountSignOut);
    out.type = 'button';
    out.addEventListener('click', () => api.signOut());
    const remove = node('button', 'plain danger', COPY.accountDelete);
    remove.type = 'button';
    remove.addEventListener('click', () => {
      asking = true;
      status.textContent = '';
      render();
    });
    actions.append(out, remove);
    if (!asking) return [head, actions];
    // Delete asks for the password first
    const form = node('form', 'account-form');
    const password = textInput('password', 'current-password');
    form.append(node('p', 'account-hint', COPY.accountDeleteAsk), field(COPY.accountPassword, password));
    const confirm = node('button', 'primary danger', COPY.accountDeleteConfirm);
    confirm.type = 'submit';
    const cancel = node('button', 'plain', COPY.accountCancel);
    cancel.type = 'button';
    cancel.addEventListener('click', () => {
      asking = false;
      status.textContent = '';
      render();
    });
    const row = node('div', 'button-grid');
    row.append(confirm, cancel);
    form.append(row);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const result = await busy(form, () => api.deleteAccount(password.value));
      if (result.ok) status.textContent = COPY.accountDeleted;
    });
    return [head, form];
  }

  function render() {
    const user = api.user();
    button.textContent = user ? user.username : COPY.profile;
    if (!user) asking = false;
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
    asking = false;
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
