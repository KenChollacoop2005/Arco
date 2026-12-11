import { createIdentify } from './identify.js';

const EXIT_NOTE_MS = 4200; // the come-back note stays this long
const SVG_NS = 'http://www.w3.org/2000/svg';
const ICONS = {
  prev: '<path d="M15 4 L7 12 L15 20"/>',
  exit: '<path d="M6 6 L18 18 M18 6 L6 18"/>',
  identify: '<circle cx="10" cy="10" r="5.5"/><path d="M14 14 L20 20"/>',
  pause: '<path d="M8 5 V19 M16 5 V19"/>',
  play: '<path d="M8 5 L18 12 L8 19 Z" class="is-solid"/>',
  replay: '<path d="M19 12 A7 7 0 1 1 15.5 5.9"/><path d="M14 2.5 L17 6 L13 8.5" class="is-tip"/>',
  next: '<path d="M9 4 L17 12 L9 20"/>',
  comfy: '<text x="12" y="17" text-anchor="middle">Aa</text>',
}; // button glyphs on a 24 unit grid
const TITLE_CUBE = '<path d="M16 3 L28 9.5 L16 16 L4 9.5 Z" class="cube-top"/><path d="M4 9.5 L16 16 L16 29 L4 22.5 Z" class="cube-left"/><path d="M28 9.5 L16 16 L16 29 L28 22.5 Z" class="cube-right"/>'; // drawn cube in the title box

const node = (tag, className, text = '') => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
};
const glyph = (markup, size = 24) => {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = markup;
  return svg;
};
// Square button: icon, its key in the corner, a name for readers
function squareButton(className, icon, key, label, onPress) {
  const element = node('button', `tut-btn tut-sq ${className}`);
  element.type = 'button';
  element.setAttribute('aria-label', label);
  element.title = key ? `${label} (${key})` : label;
  element.append(glyph(ICONS[icon]));
  if (key) element.append(node('span', 'tut-key', key));
  element.addEventListener('click', onPress);
  return element;
}
const setIcon = (button, icon) => button.querySelector('svg').replaceWith(glyph(ICONS[icon]));
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (match, key) => (values[key] !== undefined ? values[key] : match));

// Tutorial frame: title block, timeline, button row, Comfy reading, Identify and keys
// hooks: copy, identify (identifyAt hooks), busy() true while the game holds something, exit(reason)
export function createTutorialChrome(session, hooks) {
  const copy = hooks.copy;
  const title = node('div', 'tut-chrome tut-title');
  const titleIcon = node('div', 'tut-title-icon');
  titleIcon.append(glyph(TITLE_CUBE, 32));
  const titleWords = node('div', 'tut-title-words');
  const titleLabel = node('span', 'tut-title-label', copy.title);
  const titleName = node('strong', 'tut-title-name');
  const titleCount = node('span', 'tut-title-count');
  titleWords.append(titleLabel, titleName, titleCount);
  title.append(titleIcon, titleWords);

  const bar = node('div', 'tut-chrome tut-bar');
  const timeline = node('div', 'tut-timeline');
  timeline.setAttribute('role', 'group');
  timeline.setAttribute('aria-label', copy.timeline);
  const buttons = node('div', 'tut-buttons');
  const prev = squareButton('tut-prev', 'prev', 'A', copy.prev, () => session.run().prev());
  const exit = squareButton('tut-exit', 'exit', 'Esc', copy.exit, () => hooks.exit('exit'));
  const identifyButton = squareButton('tut-identify-btn', 'identify', 'Q', copy.identify, () => identify.toggle());
  identifyButton.setAttribute('aria-keyshortcuts', 'Q');
  const play = squareButton('tut-play', 'pause', 'Space', copy.pause, () => {
    const run = session.run();
    if (run.state().playing) run.pause();
    else run.play();
  });
  const replay = squareButton('tut-replay', 'replay', 'S', copy.replay, () => session.run().replayChapter());
  const next = squareButton('tut-next', 'next', 'D', copy.next, () => session.run().next());
  buttons.append(prev, exit, identifyButton, play, replay, next);
  bar.append(timeline, buttons);
  const comfy = squareButton('tut-comfy-btn', 'comfy', '', copy.comfy, () => session.run().setComfy(!session.run().state().comfy));
  comfy.setAttribute('aria-pressed', 'false');
  const comfyWrap = node('div', 'tut-chrome tut-comfy');
  comfyWrap.append(comfy, node('span', 'tut-comfy-label', copy.comfyShort));
  document.body.append(title, bar, comfyWrap);

  // Identify pauses the run while it is on
  let playingBefore = false;
  const identify = createIdentify({
    ...hooks.identify,
    copy,
    changed(on) {
      identifyButton.setAttribute('aria-pressed', String(on));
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
        tick.setAttribute('aria-label', fill(copy.stepOf, { number: inChapter + 1, count: chapter.steps.length }));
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
    const chapter = state.chapters[state.chapter];
    titleName.textContent = fill(copy.chapterTitle, { number: state.chapter + 1, title: chapter.title });
    titleCount.textContent = fill(copy.stepOf, { number: state.step.inChapter + 1, count: chapter.steps.length });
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
    setIcon(play, state.playing ? 'pause' : 'play');
    play.setAttribute('aria-label', state.playing ? copy.pause : copy.play);
    play.setAttribute('aria-pressed', String(!state.playing));
    comfy.setAttribute('aria-pressed', String(state.comfy));
    bar.classList.toggle('is-do', state.step.mode === 'do');
  }

  // Keys: A and D step, Space plays, S replays, Q identifies, Esc exits once nothing is held
  function onKey(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName) && event.target.type !== 'checkbox') return;
    const run = session.run();
    if (!run) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (key === 'Escape') {
      if (identify.active()) identify.set(false);
      else if (hooks.busy()) return;
      else hooks.exit('exit');
    } else if (key === 'q') identify.toggle();
    else if (key === ' ') {
      if (run.state().playing) run.pause();
      else run.play();
    } else if (key === 'a' || key === 'ArrowLeft') run.prev();
    else if (key === 'd' || key === 'ArrowRight') run.next();
    else if (key === 's') run.replayChapter();
    else return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  window.addEventListener('keydown', onKey, true);

  return {
    render,
    identify,
    element: bar,
    remove() {
      identify.remove();
      window.removeEventListener('keydown', onKey, true);
      title.remove();
      bar.remove();
      comfyWrap.remove();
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
