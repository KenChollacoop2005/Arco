import { COPY } from './copy.js';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href]'; // tab stops inside a pop-up

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

let openCount = 0; // pop-ups open now, for the blur behind
const closers = new Set(); // close() of every open pop-up

// Closes every open pop-up
export function closePaperPops() {
  for (const close of [...closers]) close();
}

// Paper sheet over the dimmed app
// options: className, kicker, closable, onClose(), onKey(event)
export function openPaperPop({ className = '', kicker = '', closable = true, onClose = null, onKey = null } = {}) {
  const page = node('div', 'sheet-page paper-pop-page');
  const sheet = node('article', `sheet paper-pop${className ? ` ${className}` : ''}`);
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  if (kicker) sheet.setAttribute('aria-label', kicker);
  const head = node('header', 'sheet-head');
  head.append(node('span', 'sheet-kicker', kicker));
  const body = node('div', 'paper-pop-body');
  sheet.append(head, body);
  page.append(sheet);
  const before = document.activeElement;
  let open = true;

  function close() {
    if (!open) return;
    open = false;
    closers.delete(close);
    window.removeEventListener('keydown', keys, true);
    page.remove();
    openCount -= 1;
    if (openCount === 0) document.body.classList.remove('has-pop');
    if (before && before.focus) before.focus();
    if (onClose) onClose();
  }

  // App keys stay off while a pop-up is open; Tab keeps to the sheet
  function keys(event) {
    event.stopPropagation();
    if (event.key === 'Escape' && closable) {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === 'Tab') {
      const stops = [...sheet.querySelectorAll(FOCUSABLE)];
      if (stops.length === 0) return;
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
      return;
    }
    if (onKey) onKey(event);
  }

  if (closable) {
    const shut = node('button', 'plain sheet-close', COPY.pageClose);
    shut.type = 'button';
    shut.addEventListener('click', close);
    head.append(shut);
    page.addEventListener('pointerdown', (event) => {
      if (event.target === page) close();
    });
  }
  window.addEventListener('keydown', keys, true);
  document.body.append(page);
  closers.add(close);
  openCount += 1;
  document.body.classList.add('has-pop');
  return { page, sheet, body, close, isOpen: () => open };
}
