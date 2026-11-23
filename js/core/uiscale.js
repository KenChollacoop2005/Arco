import { UI_REF_HEIGHT, UI_MIN_SCALE } from '../config.js';

// One UI scale from the window height: full size from the reference height up, never under the floor
export function uiScale(height) {
  if (!Number.isFinite(height) || height <= 0) return 1;
  return Math.max(UI_MIN_SCALE, Math.min(1, height / UI_REF_HEIGHT));
}
