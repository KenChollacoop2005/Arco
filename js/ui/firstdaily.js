import { COPY } from './copy.js';
import { openNoteSheet } from './notesheet.js';
import { openHelp } from './helpwiki.js';

export const FIRST_DAILY_KEY = 'arco.firstDaily'; // accounts shown the explainer on this device
export const FIRST_DAILY_SETTING = 'firstDailySeen'; // account setting once it was shown
const FIRST_PLAYED_MAX = 1; // counted Dailies at most, so only a first result

// Player ids shown it on this device
const shownHere = (storage) => {
  try {
    const list = JSON.parse(storage.getItem(FIRST_DAILY_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

// True when a signed-in account has its first Daily result and has never seen the explainer
export const firstDailyDue = (user, played, storage) => !!user && !(user.settings && user.settings[FIRST_DAILY_SETTING] === true)
  && !shownHere(storage).includes(user.playerId) && Number.isInteger(played) && played <= FIRST_PLAYED_MAX;

// The explainer after a first Daily result, once per account; played() gives the account's counted Dailies
export function createFirstDaily(api, storage, played) {
  return {
    maybeShow() {
      const user = api.user();
      if (!firstDailyDue(user, played(), storage)) return null;
      storage.setItem(FIRST_DAILY_KEY, JSON.stringify([...shownHere(storage), user.playerId]));
      api.saveSettings({ [FIRST_DAILY_SETTING]: true });
      return openNoteSheet({ title: COPY.firstDailyTitle, lines: [COPY.firstDailyLine1, COPY.firstDailyLine2, COPY.firstDailyLine3], link: { label: COPY.firstDailyHelp, onClick: () => openHelp('daily#signing') }, close: COPY.firstDailyClose });
    },
  };
}
