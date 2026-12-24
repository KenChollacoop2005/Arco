import { COPY } from './copy.js';

// Happiness breakdown behind a small "?" beside the rent line (Run M7): hover shows it, a tap toggles it
const POP_GAP_PX = 6; // space between the button and its breakdown
const POP_EDGE_PX = 8; // breakdown kept this far inside the window

let shown = null; // the open breakdown and its button

function close() {
  if (!shown) return;
  shown.pop.remove();
  shown.button.setAttribute('aria-expanded', 'false');
  shown = null;
}

// Opens beside the button, kept inside the window; fixed, so a scrolling drawer never clips it
function open(button, lines) {
  if (shown && shown.button === button) return;
  close();
  const pop = document.createElement('ul');
  pop.className = 'happy-pop';
  pop.setAttribute('role', 'tooltip');
  for (const line of lines) {
    const item = document.createElement('li');
    item.textContent = line;
    pop.append(item);
  }
  document.body.append(pop);
  const spot = button.getBoundingClientRect();
  const size = pop.getBoundingClientRect();
  const left = Math.min(spot.right + POP_GAP_PX, window.innerWidth - size.width - POP_EDGE_PX);
  const top = Math.min(Math.max(POP_EDGE_PX, spot.top), window.innerHeight - size.height - POP_EDGE_PX);
  pop.style.left = `${Math.max(POP_EDGE_PX, left)}px`;
  pop.style.top = `${top}px`;
  button.setAttribute('aria-expanded', 'true');
  shown = { button, pop, pinned: false };
}

// A tap pins it open; a tap elsewhere or Esc closes it
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('pointerdown', (event) => {
    if (shown && !shown.button.contains(event.target)) close();
  }, true);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && shown) close();
  });
}

// The "?" button for one resident's breakdown lines
export function happyHelp(lines) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'plain happy-help';
  button.textContent = '?';
  button.setAttribute('aria-label', COPY.happyHelp);
  button.setAttribute('aria-expanded', 'false');
  button.addEventListener('mouseenter', () => open(button, lines));
  button.addEventListener('mouseleave', () => {
    if (shown && shown.button === button && !shown.pinned) close();
  });
  button.addEventListener('focus', () => open(button, lines));
  button.addEventListener('blur', () => {
    if (shown && shown.button === button && !shown.pinned) close();
  });
  // Touch and click: toggles, and never presses the card it sits on
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    if (shown && shown.button === button && shown.pinned) {
      close();
      return;
    }
    open(button, lines);
    shown.pinned = true;
  });
  button.addEventListener('keydown', (event) => event.stopPropagation());
  return button;
}

export const closeHappyHelp = close;
