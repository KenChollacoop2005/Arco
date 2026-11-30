import { COPY } from './copy.js';
import { cardPortraitOf } from './portrait.js';
import { avatarFigure } from '../core/avatar.js';
import { usernameProblem, USERNAME_MIN, USERNAME_MAX } from '../core/username.js';
import { applyFrame } from './residentview.js';
import { playerHash, boardsHash } from '../core/route.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const errorText = (code) => COPY.accountErrors[code] || COPY.accountErrors.server;
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));
const RENAME_DATE = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }; // when a rename opens again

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
  let asking = null;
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

  // Inline form under the account head, with Save and Cancel
  function actionForm(hint, fields, saveText, saveClass, submitWork) {
    const form = node('form', 'account-form');
    if (hint) form.append(node('p', 'account-hint', hint));
    for (const [label, input] of fields) form.append(field(label, input));
    const row = node('div', 'button-grid');
    const cancel = makeButton('plain', COPY.accountCancel);
    cancel.addEventListener('click', () => {
      asking = null;
      status.textContent = '';
      render();
    });
    row.append(makeButton(saveClass, saveText, 'submit'), cancel);
    form.append(row);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      submitWork(form);
    });
    return form;
  }

  function renameForm(user) {
    const waiting = user.renameAfter > Date.now();
    const input = textInput('text', 'username', { minLength: USERNAME_MIN, maxLength: USERNAME_MAX, value: user.username, disabled: waiting });
    const hint = waiting ? fill(COPY.accountRenameWait, { when: new Date(user.renameAfter).toLocaleString('en-US', RENAME_DATE) }) : COPY.accountRenameHint;
    return actionForm(hint, [[COPY.accountNewUsername, input]], COPY.accountSave, 'primary', async (form) => {
      if (waiting) return;
      const name = input.value.trim();
      const result = await busy(form, () => api.changeUsername(name), name);
      if (result.ok) {
        asking = null;
        render();
        status.textContent = COPY.accountRenamed;
      }
    });
  }

  function passwordForm() {
    const current = textInput('password', 'current-password');
    const next = textInput('password', 'new-password', { minLength: 8 });
    return actionForm(COPY.accountPasswordHint, [[COPY.accountCurrentPassword, current], [COPY.accountNewPassword, next]], COPY.accountSave, 'primary', async (form) => {
      const result = await busy(form, () => api.changePassword(current.value, next.value));
      if (result.ok) {
        asking = null;
        render();
        status.textContent = COPY.accountPasswordChanged;
      } else current.select();
    });
  }

  function deleteForm() {
    const password = textInput('password', 'current-password');
    return actionForm(COPY.accountDeleteAsk, [[COPY.accountPassword, password]], COPY.accountDeleteConfirm, 'primary danger', async (form) => {
      const result = await busy(form, () => api.deleteAccount(password.value));
      if (result.ok) status.textContent = COPY.accountDeleted;
    });
  }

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
    const pages = node('div', 'account-pages');
    for (const [label, hash] of [[COPY.accountViewProfile, playerHash(user.playerId)], [COPY.accountBoards, boardsHash()]]) {
      const link = node('a', 'account-page-link', label);
      link.href = hash;
      pages.append(link);
    }
    const actions = node('div', 'button-grid');
    const choices = [['rename', COPY.accountChangeName, 'plain'], ['password', COPY.accountChangePassword, 'plain'], ['delete', COPY.accountDelete, 'plain danger']];
    for (const [which, label, className] of choices) {
      const choice = makeButton(className, label);
      choice.setAttribute('aria-expanded', String(asking === which));
      choice.addEventListener('click', () => {
        asking = asking === which ? null : which;
        status.textContent = '';
        render();
        const first = panel.querySelector('form input:not([disabled])');
        if (first) first.focus();
      });
      actions.append(choice);
    }
    const out = makeButton('plain', COPY.accountSignOut);
    out.addEventListener('click', () => api.signOut());
    actions.append(out);
    const forms = { rename: () => renameForm(user), password: passwordForm, delete: deleteForm };
    return asking ? [head, pages, actions, forms[asking]()] : [head, pages, actions];
  }

  function render() {
    const user = api.user();
    button.textContent = user ? user.username : COPY.profile;
    if (!user) asking = null;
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
    asking = null;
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
