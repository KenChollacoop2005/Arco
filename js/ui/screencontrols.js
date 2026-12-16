// On-screen controls: Undo, Redo, a zoom slider and Reset view, for players without a wheel or shortcuts
import { CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX } from '../config.js';
import { COPY } from './copy.js';
import { readSetting, writeSetting } from './legend.js';

const STORE_KEY = 'arco.onscreenControls'; // on this device: 'on' or 'off'
const SHOWN_MODES = ['puzzle', 'arcology', 'generate']; // puzzle, Arcology and Sandbox screens
const SLIDER_STEPS = 200; // slider positions across the zoom range
const LOG_MIN = Math.log(CAMERA_ZOOM_MIN); // the slider moves in even zoom ratios, as the wheel does
const LOG_SPAN = Math.log(CAMERA_ZOOM_MAX) - LOG_MIN;
export const zoomToSlider = (zoom) => Math.round(((Math.log(zoom) - LOG_MIN) / LOG_SPAN) * SLIDER_STEPS);
export const sliderToZoom = (value) => Math.exp(LOG_MIN + (value / SLIDER_STEPS) * LOG_SPAN);

// The setting: device first, the account's value wins when signed in
export function createControlsSetting(api) {
  const listeners = [];
  let on = readSetting(STORE_KEY, 'off') === 'on';
  const apply = (next) => {
    if (next === on) return;
    on = next;
    writeSetting(STORE_KEY, on ? 'on' : 'off');
    for (const listener of listeners) listener(on);
  };
  const fromAccount = () => {
    const user = api.user();
    if (user && user.settings && typeof user.settings.onscreenControls === 'boolean') apply(user.settings.onscreenControls);
  };
  api.onChange(fromAccount);
  fromAccount();
  return {
    on: () => on,
    set(next) {
      apply(!!next);
      if (api.user()) api.saveSettings({ onscreenControls: on });
    },
    onChange: (listener) => listeners.push(listener),
  };
}

const button = (label, title) => {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'screen-control';
  element.textContent = label;
  element.title = title;
  element.setAttribute('aria-label', title);
  return element;
};
// Undo and Redo go through the same path as Ctrl+Z and Ctrl+Y
const press = (key, shiftKey = false) => window.dispatchEvent(new KeyboardEvent('keydown', { key, code: `Key${key.toUpperCase()}`, ctrlKey: true, shiftKey, bubbles: true, cancelable: true }));

// The bar at the bottom centre; hidden in the tutorial and on other screens
export function setupScreenControls(app, rig, setting) {
  const bar = document.createElement('div');
  bar.className = 'screen-controls';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', COPY.controlsBar);
  const undo = button('\u21B6', COPY.controlsUndo);
  const redo = button('\u21B7', COPY.controlsRedo);
  const zoom = document.createElement('input');
  zoom.type = 'range';
  zoom.className = 'screen-zoom';
  zoom.min = '0';
  zoom.max = String(SLIDER_STEPS);
  zoom.setAttribute('aria-label', COPY.controlsZoom);
  zoom.title = COPY.controlsZoom;
  const reset = button(COPY.controlsReset, COPY.controlsResetTitle);
  reset.classList.add('is-word');
  bar.append(undo, redo, zoom, reset);
  bar.hidden = true;
  document.body.append(bar);
  undo.addEventListener('click', () => press('z'));
  redo.addEventListener('click', () => press('y'));
  reset.addEventListener('click', () => rig.home(false));
  let sliding = false;
  zoom.addEventListener('input', () => {
    sliding = true;
    rig.zoomTo(sliderToZoom(Number(zoom.value)));
  });
  zoom.addEventListener('change', () => {
    sliding = false;
  });
  // The wheel, a pinch or a glide moves the slider too
  let frame = 0;
  function follow() {
    frame = 0;
    if (bar.hidden) return;
    if (!sliding) zoom.value = String(zoomToSlider(rig.zoom()));
    frame = requestAnimationFrame(follow);
  }
  function refresh() {
    const shown = setting.on() && SHOWN_MODES.includes(app.mode) && !document.body.classList.contains('tutorial-on') && !document.body.classList.contains('has-title');
    bar.hidden = !shown;
    document.body.classList.toggle('has-screen-controls', shown);
    // Bars docked at the bottom sit just above this one
    if (shown && bar.offsetHeight > 0) document.body.style.setProperty('--screen-controls-height', `${bar.offsetHeight}px`);
    if (shown && !frame) follow();
  }
  setting.onChange(refresh);
  app.modeListeners.push(refresh);
  if (typeof MutationObserver === 'function') new MutationObserver(refresh).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-mode'] });
  refresh();
  return { refresh, element: bar };
}
