// Tutorial focus rules: which game panels a step uses, kept free of the DOM
export const PANEL_SELECTORS = {
  check: '#puzzlePanel',
  residents: '#residentsDrawer',
  build: '#buildDrawer',
  inspector: '#rightColumn > .inspector-panel',
  actions: '#rightColumn > .action-panel',
  card: '#residentPanel',
  score: '#scoreTab',
}; // game panels a tutorial step can show, by key
const UI_PANELS = [
  [/^#buildDrawer|^#buildPalette/, 'build'],
  [/^#buildRotate|^#buildReturn/, 'actions'],
  [/^#inspectorBody/, 'inspector'],
  [/^#puzzleSubmit|^#puzzlePanel/, 'check'],
  [/^#scoreTab/, 'score'],
  [/^#resident(Detail|Panel|Tools)/, 'card'],
  [/^#residentCards|^#residentsDrawer/, 'residents'],
]; // UI selectors and the panel that holds them
const ACTION_PANELS = {
  place: ['build'],
  pick: ['build'],
  turn: ['build'],
  house: ['residents'],
  'pick-resident': ['residents'],
  card: ['residents'],
  check: ['check'],
  rotate: ['actions'],
  return: ['actions'],
}; // game actions and the panels they are done in

// Panel a target sits in, or null for the scene and the tutorial's own parts
export function targetPanel(target) {
  if (!target) return null;
  if (target.resident) return 'residents';
  if (target.tray) return 'build';
  if (target.ui) {
    const found = UI_PANELS.find(([pattern]) => pattern.test(target.ui));
    return found ? found[1] : null;
  }
  return null;
}

// Every target a step names: its focus, its box anchor and its highlights
export function stepTargets(step) {
  if (!step) return [];
  const focus = step.focus ? (Array.isArray(step.focus) ? step.focus : [step.focus]) : [];
  return [...focus, ...(step.bubble && step.bubble.at ? [step.bubble.at] : []), ...(step.highlight || [])];
}

// Panels a step uses: its targets, its wait and allow lists, and any it names
export function stepPanels(step) {
  if (!step) return [];
  const used = new Set(step.panels || []);
  for (const target of stepTargets(step)) {
    const panel = targetPanel(target);
    if (panel) used.add(panel);
  }
  const actions = [...(step.mode === 'do' && step.wait && step.wait.action ? [step.wait.action] : []), ...(step.mode === 'do' ? step.allow || [] : [])];
  for (const action of actions) for (const panel of ACTION_PANELS[action.kind] || []) used.add(panel);
  return Object.keys(PANEL_SELECTORS).filter((key) => used.has(key));
}

// Panels by state: used now, or resting once an earlier step used them
export function panelStates(earlier, step) {
  const used = stepPanels(step);
  const seen = new Set(earlier.flatMap(stepPanels));
  return { used, resting: Object.keys(PANEL_SELECTORS).filter((key) => seen.has(key) && !used.includes(key)) };
}

export const SCENE_TARGETS = ['piece', 'module', 'spot', 'cell', 'port', 'plinth']; // target kinds that live in the 3D scene
const CENTER_SHARE = 0.1; // a box with nothing to point at sits this far down the free screen
const TARGET_WEIGHT = 12; // covering the target costs this much more than covering a work area
const EDGE_WEIGHT = 4; // running out of the free screen costs this much per pixel of area

export const isSceneTarget = (target) => !!target && SCENE_TARGETS.some((kind) => target[kind] !== undefined);
export const focusList = (step) => (!step || !step.focus ? [] : Array.isArray(step.focus) ? step.focus : [step.focus]);

// What a step points at: 3d, ui or none
export function stepFocus(step) {
  const targets = focusList(step);
  if (targets.length === 0) return { kind: 'none', targets };
  return { kind: targets.every(isSceneTarget) ? '3d' : 'ui', targets };
}

const inside = (point, rect) => point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom;

// Whether a click lands: tutorial controls, a UI cut-out, or the scene and used panels
export function clickAllowed(spot, focus) {
  if (spot.zone === 'tutorial') return true;
  if (focus.kind === 'ui') return (focus.rects || []).some((rect) => inside(spot.point, rect));
  if (spot.zone === 'canvas') return true;
  if (spot.zone === 'panel') return (focus.panels || []).includes(spot.panel);
  return false;
}

const area = (first, second) => Math.max(0, Math.min(first.right, second.right) - Math.max(first.left, second.left)) * Math.max(0, Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top));
const boxAt = (x, y, size) => ({ left: x, top: y, right: x + size.width, bottom: y + size.height });
const clampInto = (value, low, high) => (high < low ? low : Math.min(Math.max(value, low), high));

const KEEP_STEP_PX = 6; // a kept path is tested at points this far apart
const GRID_STEP_PX = 32; // spots tried over the free screen when no spot beside the target is clear
const GRID_DISTANCE_WEIGHT = 40;
const SIDE_WEIGHT = 1e9; // a spot off the step's chosen side loses to any clear spot on it // a grid spot costs this much per pixel from the anchor

// True when a box covers a kept rect or any point of a kept straight path
export function coversKept(box, keep = {}) {
  if ((keep.rects || []).some((rect) => area(box, rect) > 0)) return true;
  return (keep.segments || []).some(([from, to]) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / KEEP_STEP_PX));
    for (let index = 0; index <= steps; index++) if (inside({ x: from.x + ((to.x - from.x) * index) / steps, y: from.y + ((to.y - from.y) * index) / steps }, box)) return true;
    return false;
  });
}

// Text box spot beside its target, clear of work areas, inside the free screen; never over what keep names
export function placeBox({ size, anchor = null, target = null, avoid = [], safe, gap = 64, lead = 20, margin = 12, keep = null, side = null }) {
  const room = { left: safe.left + margin, top: safe.top + margin, right: safe.right - margin, bottom: safe.bottom - margin };
  const fit = (spot) => ({ ...spot, x: clampInto(spot.x, room.left, room.right - size.width), y: clampInto(spot.y, room.top, room.bottom - size.height) });
  const cost = (spot) => {
    const box = boxAt(spot.x, spot.y, size);
    const outside = size.width * size.height - area(box, room);
    return (target ? area(box, target) * TARGET_WEIGHT : 0) + avoid.reduce((sum, rect) => sum + area(box, rect), 0) + outside * EDGE_WEIGHT;
  };
  let options;
  if (!anchor) {
    const x = (room.left + room.right - size.width) / 2;
    const top = room.top + (room.bottom - room.top - size.height) * CENTER_SHARE;
    options = [0, 0.25, 0.5, 0.75, 1].map((share) => ({ x, y: top + (room.bottom - size.height - top) * share, side: 'none' }));
  } else {
    const aim = target || { left: anchor.x, top: anchor.y, right: anchor.x, bottom: anchor.y };
    options = [
      { x: aim.right + gap, y: anchor.y - lead, side: 'right' },
      { x: aim.left - gap - size.width, y: anchor.y - lead, side: 'left' },
      { x: aim.right + gap, y: aim.top - size.height - gap / 2, side: 'right' },
      { x: aim.left - gap - size.width, y: aim.top - size.height - gap / 2, side: 'left' },
      { x: anchor.x - size.width / 2, y: aim.top - gap - size.height, side: 'above' },
      { x: anchor.x - size.width / 2, y: aim.bottom + gap, side: 'below' },
      { x: aim.right + gap, y: aim.bottom + gap / 2, side: 'right' },
      { x: aim.left - gap - size.width, y: aim.bottom + gap / 2, side: 'left' },
    ];
  }
  const clearOf = (spot) => !keep || !coversKept(boxAt(spot.x, spot.y, size), keep);
  let fitted = options.map(fit);
  if (keep && !fitted.some(clearOf)) {
    const sideOf = (spot) => (!anchor ? 'none' : spot.x >= anchor.x ? 'right' : spot.x + size.width <= anchor.x ? 'left' : spot.y + size.height <= anchor.y ? 'above' : 'below');
    for (let y = room.top; y <= room.bottom - size.height; y += GRID_STEP_PX) for (let x = room.left; x <= room.right - size.width; x += GRID_STEP_PX) fitted.push({ x, y, side: sideOf({ x, y }), grid: true });
  }
  let best = null;
  for (const option of fitted) {
    const near = option.grid && anchor ? Math.hypot(option.x + size.width / 2 - anchor.x, option.y + size.height / 2 - anchor.y) * GRID_DISTANCE_WEIGHT : 0;
    const offSide = side && anchor && option.side !== side ? SIDE_WEIGHT : 0;
    const spent = cost(option) + near + offSide + (clearOf(option) ? 0 : Number.MAX_SAFE_INTEGER / 4);
    if (!best || spent < best.cost - 0.5) best = { ...option, cost: spent, own: spent - offSide };
  }
  return { x: best.x, y: best.y, side: best.side, clear: best.own < 1, keptClear: clearOf(best) };
}

// Leader start: the box side facing the anchor, level with the first line
export function leaderStart(box, anchor, lead = 20) {
  const level = clampInto(anchor.y, box.top + lead, box.bottom - lead);
  if (anchor.x <= box.left) return { x: box.left, y: level };
  if (anchor.x >= box.right) return { x: box.right, y: level };
  const across = clampInto(anchor.x, box.left + lead, box.right - lead);
  return { x: across, y: anchor.y < box.top ? box.top : box.bottom };
}
