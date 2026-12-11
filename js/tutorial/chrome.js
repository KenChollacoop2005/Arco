import { createIdentify } from './identify.js';

const EXIT_NOTE_MS = 4200; // the come-back note stays this long
const KEYS = ['ArrowLeft', 'ArrowRight', ' ', 'Escape', 'q', 'Q']; // keys the tutorial takes over

const node = (tag, className, text = '') => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
};
const button = (className, text, onPress) => {
  const element = node('button', `tut-btn ${className}`, text);
  element.type = 'button';
  element.addEventListener('click', onPress);
  return element;
};
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (match, key) => (values[key] !== undefined ? values[key] : match));

// Drafting chrome for a tutorial: title block, timeline, controls, Identify and keys
// hooks: copy, identify (identifyAt hooks), busy() true while the game holds something, cancelBusy(), exit(reason)
export function createTutorialChrome(session, hooks) {
  const copy = hooks.copy;
  const title = node('div', 'tut-chrome tut-chrome-title');
  const titleLabel = node('span', 'tut-title-label', copy.title);
  const titleName = node('strong', 'tut-title-name');
  const titleCount = node('span', 'tut-title-count');
  title.append(titleLabel, titleName, titleCount);

  const bar = node('div', 'tut-chrome tut-chrome-bar');
  const timeline = node('div', 'tut-timeline');
  timeline.setAttribute('role', 'group');
  const controls = node('div', 'tut-controls');
  const prev = button('tut-prev', copy.prev, () => session.run().prev());
  const play = button('tut-play', copy.pause, () => {
    const run = session.run();
    if (run.state().playing) run.pause();
    else run.play();
  });
  const replay = button('tut-replay', copy.replay, () => session.run().replayChapter());
  const next = button('tut-next is-primary', copy.next, () => session.run().next());
  const identifyButton = button('tut-identify-btn', copy.identify, () => identify.toggle());
  identifyButton.setAttribute('aria-keyshortcuts', 'Q');
  const comfyLabel = node('label', 'tut-comfy');
  const comfyBox = node('input');
  comfyBox.type = 'checkbox';
  comfyBox.addEventListener('change', () => session.run().setComfy(comfyBox.checked));
  comfyLabel.append(comfyBox, document.createTextNode(copy.comfy));
  const exit = button('tut-exit', copy.exit, () => hooks.exit('exit'));
  exit.title = copy.exitNote;
  const stepCount = node('span', 'tut-step-count');
  const left = node('div', 'tut-controls-side');
  left.append(prev, play, replay, next, stepCount);
  const right = node('div', 'tut-controls-side');
  right.append(identifyButton, comfyLabel, exit);
  controls.append(left, right);
  bar.append(timeline, controls);
  const column = document.querySelector('#puzzlePanel .drawer-body');
  if (column) column.prepend(title);
  else document.body.append(title);
  document.body.append(bar);
  // Bar spans the free stage between the side columns
  function placeBar() {
    const leftPanel = document.querySelector('#puzzlePanel');
    const rightPanel = document.querySelector('#inspectorBody');
    const gap = 16;
    const leftEdge = leftPanel && leftPanel.offsetParent ? leftPanel.getBoundingClientRect().right + gap : gap;
    const rightEdge = rightPanel && rightPanel.offsetParent ? rightPanel.getBoundingClientRect().left - gap : window.innerWidth - gap;
    bar.style.left = `${Math.round(leftEdge)}px`;
    bar.style.width = `${Math.round(rightEdge - leftEdge)}px`;
  }
  window.addEventListener('resize', placeBar);

  // Identify pauses the run while it is on
  let playingBefore = false;
  const identify = createIdentify({
    ...hooks.identify,
    copy,
    changed(on) {
      identifyButton.setAttribute('aria-pressed', String(on));
      identifyButton.textContent = on ? copy.identifyOn : copy.identify;
      const run = session.run();
      if (!run) return;
      run.notify({ kind: 'identify', on });
      if (on) {
        playingBefore = run.state().playing;
        run.pause();
      } else if (playingBefore) run.play();
    },
  });

  // Timeline: a block per chapter, a tick per step; ticks reached can be pressed
  let built = 0;
  function buildTimeline(state) {
    timeline.replaceChildren();
    state.chapters.forEach((chapter, chapterIndex) => {
      const block = node('div', 'tut-chapter');
      block.style.flexGrow = String(chapter.steps.length);
      block.title = chapter.title;
      block.dataset.chapter = String(chapterIndex);
      const start = session.run().chapterStart(chapterIndex);
      chapter.steps.forEach((step, inChapter) => {
        const tick = node('button', 'tut-tick');
        tick.type = 'button';
        tick.dataset.index = String(start + inChapter);
        tick.setAttribute('aria-label', fill(copy.stepOf, { number: start + inChapter + 1, count: state.steps.length }));
        tick.addEventListener('click', () => {
          const target = start + inChapter;
          if (target <= session.run().state().reached) session.run().jump(target);
        });
        block.append(tick);
      });
      timeline.append(block);
    });
    built = state.steps.length;
  }

  function render(state) {
    if (!state || !state.step) return;
    if (built !== state.steps.length) buildTimeline(state);
    placeBar();
    const chapter = state.chapters[state.chapter];
    titleName.textContent = chapter.title;
    titleCount.textContent = fill(copy.chapterOf, { number: state.chapter + 1, count: state.chapters.length });
    stepCount.textContent = fill(copy.stepOf, { number: state.index + 1, count: state.steps.length });
    for (const tick of timeline.querySelectorAll('.tut-tick')) {
      const index = Number(tick.dataset.index);
      tick.classList.toggle('is-current', index === state.index);
      tick.classList.toggle('is-reached', index <= state.reached);
      tick.disabled = index > state.reached;
      tick.title = index > state.reached ? copy.timelineLocked : '';
    }
    for (const block of timeline.querySelectorAll('.tut-chapter')) {
      const index = Number(block.dataset.chapter);
      block.classList.toggle('is-current', index === state.chapter);
      block.classList.toggle('is-past', index < state.chapter);
    }
    prev.disabled = !state.canPrev;
    next.disabled = !state.canNext;
    play.textContent = state.playing ? copy.pause : copy.play;
    play.setAttribute('aria-pressed', String(!state.playing));
    comfyBox.checked = state.comfy;
    bar.classList.toggle('is-do', state.step.mode === 'do');
  }

  // Keys: arrows step, Space plays, Q identifies, Esc exits once nothing is held
  function onKey(event) {
    if (!KEYS.includes(event.key) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName) && event.target.type !== 'checkbox') return;
    const run = session.run();
    if (!run) return;
    if (event.key === 'Escape') {
      if (identify.active()) identify.set(false);
      else if (hooks.busy()) return;
      else hooks.exit('exit');
    } else if (event.key === 'q' || event.key === 'Q') identify.toggle();
    else if (event.key === ' ') {
      if (run.state().playing) run.pause();
      else run.play();
    } else if (event.key === 'ArrowLeft') run.prev();
    else if (event.key === 'ArrowRight') run.next();
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  window.addEventListener('keydown', onKey, true);

  return {
    render,
    identify,
    remove() {
      identify.remove();
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', placeBar);
      title.remove();
      bar.remove();
    },
  };
}

// Short note after leaving: where to find the tutorial again
export function showExitNote(text) {
  const note = node('div', 'tut-exit-note', text);
  note.setAttribute('role', 'status');
  document.body.append(note);
  setTimeout(() => note.remove(), EXIT_NOTE_MS);
}
