import { badgeSvg } from './badgeart.js';
import { COPY } from './copy.js';

const ART_PX = 112; // badge art size in the pop-up

// A badge just earned: its stamp, name and line, closed by the button or Esc (Run M7)
export function showBadgeEarned(badge) {
  document.querySelector('.badge-earned')?.remove();
  const box = document.createElement('div');
  box.className = 'badge-earned';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'false');
  const title = document.createElement('p');
  title.className = 'badge-earned-title';
  title.textContent = COPY.badgeEarned.replace('{name}', badge.name);
  const line = document.createElement('p');
  line.className = 'badge-earned-line';
  line.textContent = badge.description || '';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'primary';
  close.textContent = COPY.badgeEarnedClose;
  const done = () => {
    box.remove();
    document.removeEventListener('keydown', onKey, true);
  };
  const onKey = (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    done();
  };
  close.addEventListener('click', done);
  document.addEventListener('keydown', onKey, true);
  box.append(badgeSvg(badge, { size: ART_PX, key: 'earned' }), title, line, close);
  document.body.append(box);
  close.focus();
  return box;
}
