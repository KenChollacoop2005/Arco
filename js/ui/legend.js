import { GUEST_SCOPE, isPlayerSetting, scopedKey } from '../core/devicescope.js';

const STORAGE_KEY = 'arco.legend'; // remembered open state

// Play settings are stored per player; device settings are shared
let settingScope = GUEST_SCOPE;
export const setSettingScope = (scope) => {
  settingScope = scope;
};
export const settingKey = (key) => (isPlayerSetting(key) ? scopedKey(key, settingScope) : key);

export function readSetting(key, fallback) {
  try {
    const stored = localStorage.getItem(settingKey(key));
    return stored === null ? fallback : stored;
  } catch {
    return fallback;
  }
}

export function writeSetting(key, value) {
  try {
    localStorage.setItem(settingKey(key), value);
    return true;
  } catch {
    return false;
  }
}

export function setupLegend(legend) {
  legend.open = readSetting(STORAGE_KEY, 'closed') === 'open';
  legend.querySelector('summary').addEventListener('click', () => {
    writeSetting(STORAGE_KEY, legend.open ? 'closed' : 'open');
  });
  // Its height, so a column can end just above it
  if (typeof ResizeObserver === 'undefined') return;
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--legend-height', `${legend.offsetHeight}px`);
  }).observe(legend);
}
