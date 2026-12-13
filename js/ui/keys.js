// Shortcut reading that works on any keyboard layout

const LATIN = /^[a-z]$/i; // a letter the shortcut tables name
const CODE_LETTER = /^Key([A-Z])$/; // physical letter key, for non-Latin layouts

// The letter a key names: event.key first, its physical key when the layout has no Latin letter
export function letterOf(event) {
  const key = typeof event.key === 'string' ? event.key : '';
  if (LATIN.test(key)) return key.toLowerCase();
  const physical = CODE_LETTER.exec(event.code || '');
  if (key.length === 1 && physical) return physical[1].toLowerCase();
  return key.toLowerCase();
}

// Ctrl or Cmd held as a command, not AltGr typing a character
export function isCommand(event) {
  const altGraph = typeof event.getModifierState === 'function' && event.getModifierState('AltGraph');
  return !!(event.ctrlKey || event.metaKey) && !altGraph && !(event.ctrlKey && event.altKey && !event.metaKey);
}

// 'undo' for Ctrl/Cmd+Z; 'redo' for Ctrl/Cmd+Y or Ctrl/Cmd+Shift+Z; otherwise null
export function historyOf(event) {
  if (!isCommand(event)) return null;
  const letter = letterOf(event);
  if (letter === 'z') return event.shiftKey ? 'redo' : 'undo';
  if (letter === 'y') return 'redo';
  return null;
}
