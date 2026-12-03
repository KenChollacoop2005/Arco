import { readSetting, writeSetting } from './legend.js';

const OPEN = 'open'; // stored value for an open drawer
const CLOSED = 'closed'; // stored value for a closed drawer

const quiet = new WeakSet(); // drawers set by code, whose next toggle is not stored
const inPuzzle = () => document.body.dataset.mode === 'puzzle' || document.body.dataset.mode === 'arcology';

// One drawer: starts as stored, else its default, and remembers changes while remember() holds
export function bindDrawer(drawer, key, fallback = CLOSED, remember = () => true) {
  drawer.open = readSetting(key, fallback) === OPEN;
  drawer.addEventListener('toggle', () => {
    if (quiet.has(drawer)) quiet.delete(drawer);
    else if (remember()) writeSetting(key, drawer.open ? OPEN : CLOSED);
  });
}

// Opens or closes a drawer without storing it
export function setDrawer(drawer, open) {
  if (drawer.open === open) return;
  quiet.add(drawer);
  drawer.open = open;
}

// The stored state of a drawer, open or not
export const storedOpen = (drawer) => readSetting(drawer.dataset.drawerKey, drawer.dataset.drawerDefault === OPEN ? OPEN : CLOSED) === OPEN;

// Every details element with data-drawer-key under root; data-drawer-sandbox ones are stored outside puzzles only
export function setupDrawers(root = document) {
  for (const drawer of root.querySelectorAll('details[data-drawer-key]')) {
    bindDrawer(drawer, drawer.dataset.drawerKey, drawer.dataset.drawerDefault === OPEN ? OPEN : CLOSED, drawer.dataset.drawerSandbox !== undefined ? () => !inPuzzle() : () => true);
  }
}
