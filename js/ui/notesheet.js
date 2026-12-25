import { COPY } from './copy.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// A paper note over the page: title, short paragraphs, optional link; closes by its button, Esc or the shade
// link: {label, href} opens in a new tab, {label, onClick} runs after closing, or {label} alone shows as a plain placeholder
export function openNoteSheet({ title, lines = [], link = null, close = COPY.noteClose, opener = null, onClose = null }) {
  document.querySelector('.note-sheet')?.remove();
  const sheet = node('div', 'note-sheet');
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-label', title);
  const box = node('div', 'note-sheet-box');
  const done = () => {
    sheet.remove();
    document.removeEventListener('keydown', onKey, true);
    if (opener && opener.focus) opener.focus();
    if (onClose) onClose();
  };
  const onKey = (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    done();
  };
  const closer = node('button', 'plain note-sheet-close', close);
  closer.type = 'button';
  closer.addEventListener('click', done);
  box.append(node('h2', 'note-sheet-title', title), ...lines.map((line) => node('p', 'note-sheet-line', line)));
  if (link) {
    const target = link.href ? node('a', 'note-sheet-link', link.label) : link.onClick ? node('button', 'plain note-sheet-link', link.label) : node('span', 'note-sheet-link is-placeholder', link.label);
    if (link.onClick) {
      target.type = 'button';
      target.addEventListener('click', () => {
        done();
        link.onClick();
      });
    }
    if (link.href) {
      target.href = link.href;
      target.target = '_blank';
      target.rel = 'noopener';
    }
    box.append(target);
  }
  box.append(closer);
  sheet.append(box);
  sheet.addEventListener('click', (event) => {
    if (event.target === sheet) done();
  });
  document.addEventListener('keydown', onKey, true);
  document.body.append(sheet);
  closer.focus();
  return { close: done, element: sheet };
}
