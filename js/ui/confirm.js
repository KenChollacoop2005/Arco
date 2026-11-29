import { COPY } from './copy.js';

const POPOVER_GAP_PX = 6; // space between the anchor and the popover
const EDGE_PX = 8; // keep the popover this far inside the window

let open = null;

// Closes the open popover, if any, as a cancel
export function closeConfirm() {
  if (open) open(false);
}

// Keeps a start inside the window for a box of this size
const clampInside = (start, size, room) => Math.max(EDGE_PX, Math.min(room - size - EDGE_PX, start));

// Below a button (above when no room), or beside a pointer point {x, y}
function placeBox(box, anchor) {
  const width = box.offsetWidth;
  const height = box.offsetHeight;
  if (!(anchor instanceof Element)) {
    box.style.left = `${clampInside(anchor.x + POPOVER_GAP_PX, width, window.innerWidth)}px`;
    box.style.top = `${clampInside(anchor.y + POPOVER_GAP_PX, height, window.innerHeight)}px`;
    return;
  }
  const rect = anchor.getBoundingClientRect();
  const below = rect.bottom + POPOVER_GAP_PX;
  const top = below + height + EDGE_PX <= window.innerHeight ? below : rect.top - height - POPOVER_GAP_PX;
  box.style.left = `${clampInside(rect.right - width, width, window.innerWidth)}px`;
  box.style.top = `${clampInside(top, height, window.innerHeight)}px`;
}

// Small confirm popover anchored on a button; resolves true on confirm
export function confirmAt(anchor, text, confirmLabel = COPY.confirmDelete) {
  return confirmWithCheck(anchor, text, confirmLabel).then((answer) => answer.ok);
}

// Confirm popover with an optional checkbox, at a button or point; resolves {ok, checked}
export function confirmWithCheck(anchor, text, confirmLabel = COPY.confirmDelete, checkLabel = '') {
  closeConfirm();
  return new Promise((resolve) => {
    const box = document.createElement('div');
    box.className = 'popover';
    box.setAttribute('role', 'alertdialog');
    const message = document.createElement('p');
    message.textContent = text;
    const yes = document.createElement('button');
    yes.className = 'primary danger';
    yes.textContent = confirmLabel;
    const no = document.createElement('button');
    no.className = 'plain';
    no.textContent = COPY.cancel;
    const row = document.createElement('div');
    row.className = 'button-row';
    row.append(yes, no);
    const check = document.createElement('input');
    check.type = 'checkbox';
    box.append(message);
    if (checkLabel) {
      const label = document.createElement('label');
      label.className = 'check';
      const span = document.createElement('span');
      span.textContent = checkLabel;
      label.append(check, span);
      box.append(label);
    }
    box.append(row);
    document.body.append(box);
    placeBox(box, anchor);
    const finish = (answer) => {
      open = null;
      box.remove();
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', escape, true);
      resolve({ ok: answer, checked: answer && check.checked });
    };
    const away = (event) => {
      if (!box.contains(event.target)) finish(false);
    };
    const escape = (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      finish(false);
    };
    yes.addEventListener('click', () => finish(true));
    no.addEventListener('click', () => finish(false));
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', escape, true);
    open = finish;
    no.focus();
  });
}
