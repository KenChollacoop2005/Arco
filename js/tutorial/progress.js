import { readSetting, writeSetting } from '../ui/legend.js';
export const BASICS_PROGRESS_KEY = 'arco.basics'; // finished chapters and lessons, started lessons, offered
const EMPTY = { done: [], lessons: [], started: [], finished: false, offered: false }; // progress before anything is played

// Per player through the settings scope
const browserStore = () => ({ getItem: (key) => readSetting(key, null), setItem: (key, value) => writeSetting(key, value) });

// Saved tutorial progress on this device
export function readProgress(store = browserStore()) {
  try {
    const raw = store ? store.getItem(BASICS_PROGRESS_KEY) : null;
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object') return { ...EMPTY };
    const ids = (list) => (Array.isArray(list) ? list.filter((id) => typeof id === 'string') : []);
    return {
      done: ids(parsed.done),
      lessons: ids(parsed.lessons),
      started: ids(parsed.started),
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
const withId = (list, id) => (list.includes(id) ? list : [...list, id]);
export const markLessonStarted = (id, store) => updateProgress((progress) => ({ ...progress, started: withId(progress.started, id) }), store);
export const markLessonDone = (id, store) => updateProgress((progress) => ({ ...progress, lessons: withId(progress.lessons, id) }), store);

// A lesson's card state: done, started or new
export function lessonState(progress, lesson) {
  if (progress.lessons.includes(lesson.id) || lesson.chapters.every((id) => progress.done.includes(id))) return 'done';
  if (progress.started.includes(lesson.id) || lesson.chapters.some((id) => progress.done.includes(id))) return 'started';
  return 'new';
}

// Chapter a lesson opens on: the first not finished, or its start when done or new
export function lessonResume(progress, lesson) {
  if (lessonState(progress, lesson) === 'done') return 0;
  const index = lesson.chapters.findIndex((id) => !progress.done.includes(id));
  return Math.max(0, index);
}

// The first-Daily offer: only before any Daily, only once, never after the tutorial
export const offerDue = ({ dailyPlayed, progress }) => !dailyPlayed && !progress.finished && !progress.offered;

// Step a Continue opens on: the first chapter not finished, or the start
export function resumeStep(progress, chapters, chapterStart) {
  if (progress.finished) return 0;
  const index = chapters.findIndex((chapter) => !progress.done.includes(chapter.id));
  return index <= 0 ? 0 : chapterStart(index);
}
