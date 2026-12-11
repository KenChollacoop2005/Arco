import { withEye } from './passwordeye.js';
import { COPY } from './copy.js';
import { openPaperPop } from './paperpop.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// Copies text; false when the clipboard is blocked
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// Shows a code once; resolves after I saved it
export function showRecoveryCode(code) {
  return new Promise((resolve) => {
    const pop = openPaperPop({ className: 'recovery-sheet', kicker: COPY.recoveryKicker, closable: false, onClose: resolve });
    const shown = node('p', 'recovery-code', code);
    shown.setAttribute('aria-label', code.split('').join(' '));
    const status = node('p', 'sheet-status recovery-status');
    status.setAttribute('role', 'status');
    const copy = node('button', 'plain recovery-copy', COPY.recoveryCopy);
    copy.type = 'button';
    copy.addEventListener('click', async () => {
      status.textContent = (await copyText(code)) ? COPY.recoveryCopied : COPY.recoveryCopyFailed;
    });
    const tick = node('input');
    tick.type = 'checkbox';
    const saved = node('label', 'recovery-saved');
    saved.append(tick, node('span', '', COPY.recoverySaved));
    const go = node('button', 'primary recovery-continue', COPY.recoveryContinue);
    go.type = 'button';
    go.disabled = true;
    tick.addEventListener('change', () => {
      go.disabled = !tick.checked;
    });
    go.addEventListener('click', () => {
      if (tick.checked) pop.close();
    });
    const row = node('div', 'recovery-row');
    row.append(shown, copy);
    pop.body.append(node('h2', 'paper-pop-title', COPY.recoveryTitle), node('p', 'paper-pop-text recovery-warning', COPY.recoveryWarning), row, status, saved, go);
    copy.focus();
  });
}

const errorText = (code) => COPY.accountErrors[code] || COPY.accountErrors.server;

// No code yet: the password buys one; Later asks again next load
function askRecoveryPassword(api, problem = null) {
  return new Promise((resolve) => {
    let code = null;
    const pop = openPaperPop({ className: 'recovery-sheet recovery-ask', kicker: COPY.recoveryKicker, onClose: () => resolve(code) });
    const form = node('form', 'recovery-ask-form');
    const password = node('input', 'recovery-password');
    password.type = 'password';
    password.autocomplete = 'current-password';
    password.required = true;
    const label = node('label', 'recovery-field');
    label.append(node('span', '', COPY.accountPassword), withEye(password));
    const status = node('p', 'sheet-status recovery-status', problem ? errorText(problem) : '');
    status.setAttribute('role', 'status');
    const go = node('button', 'primary recovery-continue', COPY.recoveryAskMake);
    go.type = 'submit';
    const later = node('button', 'plain recovery-later', COPY.recoveryAskLater);
    later.type = 'button';
    later.addEventListener('click', () => pop.close());
    const row = node('div', 'recovery-row');
    row.append(go, later);
    form.append(label, status, row);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      go.disabled = true;
      status.textContent = '';
      const result = await api.newRecovery(password.value);
      go.disabled = false;
      if (!result.ok) {
        status.textContent = errorText(result.error);
        password.select();
        return;
      }
      code = result.data.code;
      pop.close();
    });
    pop.body.append(node('h2', 'paper-pop-title', COPY.recoveryAskTitle), node('p', 'paper-pop-text', COPY.recoveryAskText), form);
    password.focus();
  }).then((code) => (code ? showRecoveryCode(code) : null));
}

// Every account with no code sees one: sign in tickets, then saved sessions
export function setupRecoveryCodes(api) {
  let busy = false; // a code flow is on screen
  let asked = false; // saved session asked once per page load
  api.onRecoveryTicket(async (ticket) => {
    busy = true;
    asked = true;
    const result = await api.makeRecovery(ticket);
    if (result.ok) await showRecoveryCode(result.data.code);
    else await askRecoveryPassword(api, result.error);
    busy = false;
  });
  // Waits a microtask, so a sign in ticket goes first
  api.onChange((user) => {
    if (!user) asked = false;
    if (!user || user.hasRecovery !== false || asked) return;
    queueMicrotask(async () => {
      const now = api.user();
      if (busy || asked || !now || now.hasRecovery !== false) return;
      asked = true;
      busy = true;
      await askRecoveryPassword(api);
      busy = false;
    });
  });
}
