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
