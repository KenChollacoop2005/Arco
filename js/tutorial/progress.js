export const BASICS_PROGRESS_KEY = 'arco.basics'; // finished chapters, finished and offered
const EMPTY = { done: [], finished: false, offered: false }; // progress before anything is played

const browserStore = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

// Saved tutorial progress on this device
export function readProgress(store = browserStore()) {
  try {
    const raw = store ? store.getItem(BASICS_PROGRESS_KEY) : null;
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object') return { ...EMPTY };
    return {
      done: Array.isArray(parsed.done) ? parsed.done.filter((id) => typeof id === 'string') : [],
      finished: parsed.finished === true,
      offered: parsed.offered === true,
    };
  } catch {
    return { ...EMPTY };
  }
}

function write(progress, store) {
  try {
    if (store) store.setItem(BASICS_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // storage blocked: progress lasts this visit only
  }
  return progress;
}

// One change to the saved progress; change(progress) returns the new one
export function updateProgress(change, store = browserStore()) {
  return write(change(readProgress(store)), store);
}

export const markChapter = (id, store) => updateProgress((progress) => ({ ...progress, done: progress.done.includes(id) ? progress.done : [...progress.done, id] }), store);
export const markFinished = (store) => updateProgress((progress) => ({ ...progress, finished: true }), store);
export const markOffered = (store) => updateProgress((progress) => ({ ...progress, offered: true }), store);

// The first-Daily offer: only before any Daily, only once, never after the tutorial
export const offerDue = ({ dailyPlayed, progress }) => !dailyPlayed && !progress.finished && !progress.offered;

// Step a Continue opens on: the first chapter not finished, or the start
export function resumeStep(progress, chapters, chapterStart) {
  if (progress.finished) return 0;
  const index = chapters.findIndex((chapter) => !progress.done.includes(chapter.id));
  return index <= 0 ? 0 : chapterStart(index);
}
