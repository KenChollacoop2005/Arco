import { parsePlayerId, formatPlayerId } from './playerid.js';

export const BOARD_TABS = ['today', 'streak', 'wins', 'average']; // boards page tabs, today first

// Page route from the location hash: a player's profile, the boards, or none
export function parseRoute(hash) {
  const text = typeof hash === 'string' ? hash.replace(/^#/, '') : '';
  const [name, raw = ''] = text.split('=');
  let value = raw;
  try {
    value = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (name === 'player') {
    const id = parsePlayerId(value);
    return id ? { view: 'player', id, playerId: formatPlayerId(id) } : null;
  }
  if (name === 'boards') return { view: 'boards', tab: BOARD_TABS.includes(value) ? value : BOARD_TABS[0] };
  return null;
}

// Shareable hash of a profile: #player=000-002
export function playerHash(playerId) {
  const id = typeof playerId === 'number' ? playerId : parsePlayerId(String(playerId));
  return id ? `#player=${formatPlayerId(id).slice(1)}` : '';
}

export const boardsHash = (tab = BOARD_TABS[0]) => (tab === BOARD_TABS[0] ? '#boards' : `#boards=${tab}`);
