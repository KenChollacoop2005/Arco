export const PLAYER_ID_DIGITS = 6; // digits shown in a player id
export const PLAYER_ID_MAX = 999999; // largest id the format can show
const PLAYER_ID_TEXT = /^#?\s*(\d{3})-?(\d{3})$/; // six digits, dash and hash optional

// Player id as shown everywhere: #000-001
export function formatPlayerId(id) {
  if (!Number.isInteger(id) || id < 1 || id > PLAYER_ID_MAX) return '';
  const digits = String(id).padStart(PLAYER_ID_DIGITS, '0');
  return `#${digits.slice(0, 3)}-${digits.slice(3)}`;
}

// Typed or searched id back to a number, or null
export function parsePlayerId(text) {
  if (typeof text !== 'string') return null;
  const match = PLAYER_ID_TEXT.exec(text.trim());
  if (!match) return null;
  const id = Number(match[1] + match[2]);
  return id >= 1 ? id : null;
}
