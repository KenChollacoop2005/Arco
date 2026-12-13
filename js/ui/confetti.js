// Small paper confetti puffs on screen: calm, short, gone after
const PUFF_MS = 800; // how long a puff lasts
const BITS = [12, 20]; // fewest and most coloured bits
const WHITE_BITS = 3; // paper-white bits on top
const REACH_PX = [12, 30]; // how far a bit drifts sideways
const RISE_PX = [8, 22]; // how high a bit goes before it settles
const FALL_PX = [6, 18]; // how far below the start a bit ends
const BIT_PX = [[3, 6], [2, 3]]; // bit length and width ranges
const SPIN_DEG = 360; // most a bit turns, either way
const STAGGER_MS = 60; // most a bit waits before it flies
const PAPER = '#f6f4ee'; // paper-white bits

const between = ([low, high]) => low + Math.random() * (high - low);
export const cssColor = (hex) => `#${hex.toString(16).padStart(6, '0')}`;

// A puff at a screen point; colours are CSS colours; ms and white bits may be set
export function confettiPuff(x, y, colors, { ms = PUFF_MS, white = WHITE_BITS } = {}) {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const layer = document.createElement('div');
  layer.className = 'confetti';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.left = `${Math.round(x)}px`;
  layer.style.top = `${Math.round(y)}px`;
  layer.style.setProperty('--puff-ms', `${ms}ms`);
  const count = Math.round(between(BITS));
  for (let index = 0; index < count + white; index++) {
    const bit = document.createElement('span');
    bit.className = 'confetti-bit';
    const angle = Math.random() * Math.PI * 2;
    const reach = between(REACH_PX);
    bit.style.setProperty('--dx', `${(Math.cos(angle) * reach).toFixed(1)}px`);
    bit.style.setProperty('--rise', `${(-between(RISE_PX) + Math.sin(angle) * reach * 0.3).toFixed(1)}px`);
    bit.style.setProperty('--dy', `${between(FALL_PX).toFixed(1)}px`);
    bit.style.setProperty('--spin', `${((Math.random() * 2 - 1) * SPIN_DEG).toFixed(0)}deg`);
    bit.style.animationDelay = `${(Math.random() * STAGGER_MS).toFixed(0)}ms`;
    bit.style.width = `${between(BIT_PX[0]).toFixed(1)}px`;
    bit.style.height = `${between(BIT_PX[1]).toFixed(1)}px`;
    bit.style.background = index < count ? colors[index % colors.length] : PAPER;
    layer.append(bit);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), ms + STAGGER_MS);
}
