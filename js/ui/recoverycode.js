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

// Shows a recovery code once; resolves when the player ticks I saved it and continues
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

// Any sign in that hands back a recovery ticket makes a code and shows it once
export function setupRecoveryCodes(api) {
  api.onRecoveryTicket(async (ticket) => {
    const result = await api.makeRecovery(ticket);
    if (result.ok) await showRecoveryCode(result.data.code);
  });
}
