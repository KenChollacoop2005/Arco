const STORAGE_KEY = 'arco.legend'; // remembered open state

export function readSetting(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored === null ? fallback : stored;
  } catch {
    return fallback;
  }
}

export function writeSetting(key, value) {
  try {
    localStorage.setItem(key, value);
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
