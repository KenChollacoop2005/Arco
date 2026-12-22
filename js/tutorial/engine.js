// Tutorial runner: chapters of steps, waits, input gates and a snapshot per step for rewind
import { DONE_PAUSE_MS, COMFY_FACTOR, PORT_READ_FACTOR, LONG_READ_FACTOR, LONG_READ_SENTENCES, readTime } from './pace.js';

export { DONE_PAUSE_MS, COMFY_FACTOR };
export const ALWAYS_ALLOWED = ['camera', 'identify', 'select', 'hover']; // actions no step locks

// Steps in order, each knowing its chapter
export function flattenChapters(chapters) {
  const steps = [];
  chapters.forEach((chapter, chapterIndex) => {
    chapter.steps.forEach((step, inChapter) => steps.push({ ...step, chapter: chapterIndex, chapterId: chapter.id, inChapter, index: steps.length }));
  });
  return steps;
}

// First step index of each chapter
export const chapterStarts = (steps) => steps.reduce((starts, step) => (step.inChapter === 0 ? [...starts, step.index] : starts), []);

const sameValue = (first, second) => JSON.stringify(first) === JSON.stringify(second);

// An action fits a pattern: same kind and every field the pattern names; ends match in any order
export function matchAction(pattern, action) {
  if (!pattern || !action || pattern.kind !== action.kind) return false;
  return Object.entries(pattern).every(([field, value]) => {
    if (field === 'kind') return true;
    if (field === 'ends') return Array.isArray(action.ends) && sameValue([...value].sort(), [...action.ends].sort());
    return sameValue(value, action[field]);
  });
}

// A step's wait matches its action, or its other trigger when it has one
const waitMatches = (wait, action) => !!wait && ((!!wait.action && matchAction(wait.action, action)) || (!!wait.also && matchAction(wait.also, action)));

// Whether a step lets an action through: always-allowed kinds, its wait, or its allow list
export function stepAllows(step, action) {
  if (!step || !action) return false;
  if (ALWAYS_ALLOWED.includes(action.kind)) return true;
  if (step.mode !== 'do') return false;
  if (waitMatches(step.wait, action)) return true;
  return (step.allow || []).some((pattern) => matchAction(pattern, action));
}

// Everything a step's box gives to read: its text and any tag lines under it
export const stepText = (step) => [step.bubble ? step.bubble.text : '', step.note ? step.note.text : '', ...(step.chips || []).map((chip) => `${chip.label} ${chip.line}`), ...(step.ports || []).map((row) => `${row.name} ${row.line}`)].filter(Boolean).join(' ');

// Sentences in a step's box text and note
export const sentenceCount = (step) => [step.bubble && step.bubble.text, step.note && step.note.text].filter(Boolean).join(' ').split(/[.!?](?:\s|$)/).filter((part) => part.trim()).length;

// Extra reading time: port cards longest, then text of more than two sentences
export const readFactor = (step) => (step.ports && step.ports.length ? PORT_READ_FACTOR : sentenceCount(step) > LONG_READ_SENTENCES ? LONG_READ_FACTOR : 1);

// Time a read-only step stays up: its text's reading time, stretched for port cards and long text; a held step waits for a button
export function stepTime(step, comfy) {
  if (step.wait && step.wait.ms === Infinity) return Infinity;
  if (step.wait && Number.isFinite(step.wait.ms)) return step.wait.ms; // fixed time, for engine tests only
  return Math.round(readTime(stepText(step), comfy) * readFactor(step));
}

const realClock = { now: () => Date.now(), setTimeout: (callback, ms) => setTimeout(callback, ms), clearTimeout: (handle) => clearTimeout(handle) };

// scene: {snapshot(), restore(snap), apply(op, {instant}), leave(step)}
// hooks: {changed(state), refused(step, action), chapterDone(chapter), finished()}
// waitForShow: a timed step counts only once shown() says its box is on screen
// prelude: steps before this run, played with their outcomes to make the first snapshot
export function createTutorialRun({ chapters, scene, hooks = {}, clock = realClock, comfy = false, waitForShow = false, prelude = [] }) {
  const steps = flattenChapters(chapters);
  const starts = chapterStarts(steps);
  const snapshots = new Map();
  const done = new Set();
  let index = -1;
  let reached = 0;
  let playing = true;
  let timer = null;
  let timerEnds = 0;
  let timerLeft = 0;
  let comfyOn = comfy;
  let ended = false;
  // True while a timed step waits for its box to show
  let unseen = false;
  // Counts step entries, so a step entered again reads as new
  let visit = 0;
  // True once the current step was finished on this visit, so the scene holds its outcome
  let doneHere = false;

  const current = () => steps[index] || null;
  // A joined step needs the one before it live, so going back lands there
  const landing = (target) => {
    while (target > 0 && steps[target].joined) target--;
    return target;
  };
  const tell = () => hooks.changed && hooks.changed(state());

  function stopTimer() {
    if (timer !== null) clock.clearTimeout(timer);
    timer = null;
  }

  // Timed steps count down only while playing
  function startTimer(ms, then) {
    stopTimer();
    timerLeft = ms;
    if (!playing || !Number.isFinite(ms)) return;
    timerEnds = clock.now() + ms;
    timer = clock.setTimeout(() => {
      timer = null;
      timerLeft = 0;
      then();
    }, ms);
  }

  // Ops of one step, and its expected outcome when skipping past it
  function applyStep(step, { instant, outcome }) {
    for (const op of step.scene || []) scene.apply(op, { instant });
    if (outcome) for (const op of step.result || []) scene.apply(op, { instant: true });
  }

  // Scene at the start of a step: its snapshot, or the nearest earlier one played forward
  function sceneAt(target) {
    if (snapshots.has(target)) {
      scene.restore(snapshots.get(target));
      return;
    }
    let from = target;
    while (from > 0 && !snapshots.has(from)) from--;
    if (snapshots.has(from)) scene.restore(snapshots.get(from));
    else {
      for (const step of prelude) applyStep(step, { instant: true, outcome: true });
      snapshots.set(from, scene.snapshot());
    }
    for (let at = from; at < target; at++) {
      applyStep(steps[at], { instant: true, outcome: true });
      snapshots.set(at + 1, scene.snapshot());
    }
  }

  // live: the scene already stands where the target starts, so it is kept, not restored
  function enter(target, { live = false } = {}) {
    stopTimer();
    if (current() && scene.leave) scene.leave(current());
    if (live) {
      // A hands-on step finished differently replaces everything after it
      if (doneHere && current() && current().mode === 'do') for (const key of [...snapshots.keys()]) if (key > target) snapshots.delete(key);
      snapshots.set(target, scene.snapshot());
    } else sceneAt(target);
    index = target;
    visit++;
    doneHere = false;
    reached = Math.max(reached, target);
    const step = current();
    applyStep(step, { instant: false, outcome: false });
    unseen = waitForShow && step.mode !== 'do';
    if (step.mode !== 'do' && !unseen) startTimer(stepTime(step, comfyOn), () => complete(index));
    else timerLeft = 0;
    tell();
  }

  // A step counts as done once; the last one of a chapter finishes it
  function markDone(at) {
    const step = steps[at];
    const first = !done.has(at);
    done.add(at);
    if (at + 1 < steps.length) reached = Math.max(reached, at + 1);
    if (first && step.inChapter === chapters[step.chapter].steps.length - 1 && hooks.chapterDone) hooks.chapterDone(chapters[step.chapter]);
  }

  function complete(at) {
    if (at !== index || ended) return;
    const step = current();
    markDone(at);
    doneHere = true;
    tell();
    if (!playing) return;
    if (step.mode === 'do') startTimer(DONE_PAUSE_MS, () => advance());
    else advance();
  }

  // On to the next step; past the last one the tutorial is finished
  function advance() {
    if (index + 1 >= steps.length) {
      stopTimer();
      if (scene.leave) scene.leave(current());
      ended = true;
      tell();
      if (hooks.finished) hooks.finished();
      return;
    }
    const step = current();
    enter(index + 1, { live: step.mode !== 'do' || doneHere });
  }

  function state() {
    const step = current();
    return {
      index,
      visit,
      step,
      steps,
      chapter: step ? step.chapter : 0,
      chapters,
      reached,
      done: new Set(done),
      playing,
      comfy: comfyOn,
      ended,
      doneHere,
      canNext: !!step && !ended && !step.final && (step.mode !== 'do' || done.has(index)),
      canPrev: index > 0,
    };
  }

  return {
    state,
    steps,
    // Share of the current step's time gone, 0 to 1; hands-on steps sit at 0 until done
    progress() {
      const step = current();
      if (!step || ended) return 0;
      if (doneHere) return 1;
      const total = stepTime(step, comfyOn);
      if (!Number.isFinite(total) || total <= 0) return 0;
      const left = timer !== null ? Math.max(0, timerEnds - clock.now()) : timerLeft > 0 ? timerLeft : total;
      return Math.min(1, Math.max(0, 1 - left / total));
    },
    // Begins at a step, the scene played forward to it
    start(at = 0) {
      ended = false;
      enter(Math.max(0, Math.min(at, steps.length - 1)));
    },
    // The player did something; a matching wait finishes the step
    notify(action) {
      const step = current();
      if (!step || ended || step.mode !== 'do' || doneHere || !step.wait || !step.wait.action) return false;
      if (!waitMatches(step.wait, action)) return false;
      complete(index);
      return true;
    },
    // Whether an action may happen now; a refused one is reported
    allow(action) {
      const step = current();
      if (ended || !step) return true;
      if (stepAllows(step, action)) return true;
      if (hooks.refused) hooks.refused(step, action);
      return false;
    },
    next() {
      const step = current();
      if (!step || ended) return false;
      if (step.final || (step.mode === 'do' && !done.has(index))) return false;
      if (step.mode !== 'do') markDone(index);
      advance();
      return true;
    },
    prev() {
      if (index <= 0) return false;
      ended = false;
      enter(landing(index - 1));
      return true;
    },
    // Any step already reached
    jump(target) {
      if (target < 0 || target > reached || target >= steps.length) return false;
      ended = false;
      enter(landing(target));
      return true;
    },
    replayChapter() {
      const step = current();
      if (!step) return false;
      ended = false;
      enter(starts[step.chapter]);
      return true;
    },
    play() {
      if (playing) return;
      playing = true;
      const step = current();
      if (step && !ended) {
        if (step.mode !== 'do' && !doneHere && !unseen) startTimer(timerLeft > 0 ? timerLeft : stepTime(step, comfyOn), () => complete(index));
        else if (doneHere) advance();
      }
      tell();
    },
    // The current step's box is on screen: its time starts now
    shown(atVisit) {
      if (!unseen || atVisit !== visit) return false;
      unseen = false;
      const step = current();
      if (step && step.mode !== 'do' && !doneHere && !ended) startTimer(stepTime(step, comfyOn), () => complete(index));
      return true;
    },
    pause() {
      if (!playing) return;
      playing = false;
      if (timer !== null) timerLeft = Math.max(0, timerEnds - clock.now());
      stopTimer();
      tell();
    },
    setComfy(on) {
      comfyOn = !!on;
      tell();
    },
    // Ends timers; the scene stays as it is
    stop() {
      stopTimer();
      if (current() && scene.leave) scene.leave(current());
      ended = true;
    },
    chapterStart: (chapter) => starts[chapter],
  };
}
