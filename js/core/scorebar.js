export const SCORE_BAR_MAX = 200; // right end of the score bar, percent of par
export const SCORE_BAR_PAR = 100; // par flag, percent of par
export const SCORE_BAR_BLEND = 6; // colour blend width just below each threshold, percent points
export const SCORE_BAR_BASE = '#c8463c'; // fill below the first threshold, red
export const SCORE_BAR_STOPS = [[50, '#e0b23a'], [100, '#3f9a4f'], [150, '#8a4fd0']]; // threshold and colour from it: yellow, green, violet

const channels = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
const toHex = (values) => `#${values.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`;

// Share of the bar a score fills, 0 to 1, flat past the right end
export const barShare = (percent) => Math.min(1, Math.max(0, percent / SCORE_BAR_MAX));

// Fill colour for a share of par, blended in just below each threshold so it is full at it
export function barColour(percent) {
  let colour = channels(SCORE_BAR_BASE);
  for (const [threshold, hex] of SCORE_BAR_STOPS) {
    const mix = Math.min(1, Math.max(0, (percent - (threshold - SCORE_BAR_BLEND)) / SCORE_BAR_BLEND));
    if (mix <= 0) break;
    const next = channels(hex);
    colour = colour.map((value, index) => value + (next[index] - value) * mix);
  }
  return toHex(colour);
}

// Par in words: reached at exactly 100, beaten above, nothing below
export const parState = (percent) => (percent > SCORE_BAR_PAR ? 'beaten' : percent === SCORE_BAR_PAR ? 'reached' : null);
