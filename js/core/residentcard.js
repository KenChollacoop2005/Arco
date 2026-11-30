import { FIGURE_HEIGHT_M } from '../config.js';
import { figureParams, BUILDS, HEAD_SIZES } from './figure.js';

export const CARD_TIME_ZONE = 'America/New_York'; // collected dates read in Eastern time

const share = (value, low, high) => (high > low ? Math.min(1, Math.max(0, (value - low) / (high - low))) : 0.5);
export const hexColour = (value) => `#${value.toString(16).padStart(6, '0').toUpperCase()}`;

// One bar: the value and where it sits in the generator's range
function bar(key, value, low, high, extra = {}) {
  return { key, value, min: low, max: high, share: share(value, low, high), ...extra };
}

// Build facts of one resident from their looks seed, for the ID card
export function residentSpec(looks) {
  const params = figureParams(looks);
  const builds = Object.values(BUILDS);
  return {
    bars: [
      bar('head', params.headSize, Math.min(...HEAD_SIZES), Math.max(...HEAD_SIZES)),
      bar('height', params.height, FIGURE_HEIGHT_M[0], FIGURE_HEIGHT_M[1]),
      bar('build', BUILDS[params.build], Math.min(...builds), Math.max(...builds), { name: params.build }),
    ],
    clothing: hexColour(params.accent),
    bottom: hexColour(params.bottom),
    item: hexColour(params.item),
    accessory: params.feature,
    held: params.accessory,
    profile: params.profile,
    pattern: params.pattern ? { kind: params.pattern.kind, on: params.pattern.on, colour: hexColour(params.pattern.color) } : null,
    looks,
  };
}

// Collected time as a short Eastern date, like NOV 30 2026
export function collectedText(ms) {
  const parts = new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: CARD_TIME_ZONE });
  return parts.replace(',', '').toUpperCase();
}
