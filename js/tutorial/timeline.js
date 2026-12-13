// Scrubbable timeline: chapters of equal width, a tick per step, a knob to drag
const fillCopy = (text, values) => text.replace(/\{(\w+)\}/g, (match, key) => (values[key] !== undefined ? values[key] : match));

// Where each step starts along the track, 0 to 1: chapters equal, steps even within one; a final last step sits at the very end
export function stepPositions(chapters) {
  const out = [];
  chapters.forEach((chapter, chapterIndex) => {
    const closing = chapterIndex === chapters.length - 1 && chapter.steps.length > 0 && !!chapter.steps[chapter.steps.length - 1].final;
    const spans = closing ? Math.max(1, chapter.steps.length - 1) : chapter.steps.length;
    chapter.steps.forEach((step, inChapter) => out.push((chapterIndex + (closing && chapter.steps.length === 1 ? 1 : inChapter / spans)) / chapters.length));
  });
  return out;
}

// End of a step along the track: the next one's start, or the end
export const stepEnd = (positions, index) => (index + 1 < positions.length ? positions[index + 1] : 1);

// Step whose start is nearest a share of the track, never past the last one reached
export function nearestStep(positions, share, reached) {
  let best = 0;
  for (let index = 0; index <= Math.min(reached, positions.length - 1); index++) if (Math.abs(positions[index] - share) < Math.abs(positions[best] - share)) best = index;
  return best;
}

// Step under a share of the track, reached or not, for hover
export function stepUnder(positions, share) {
  let best = 0;
  for (let index = 0; index < positions.length; index++) if (Math.abs(positions[index] - share) < Math.abs(positions[best] - share)) best = index;
  return best;
}

const node = (tag, className, text = '') => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
};

// The track and its parts; seek(index) rewinds, run() gives the run for progress
export function createTimeline({ copy, run, seek }) {
  const root = node('div', 'tut-timeline');
  root.setAttribute('role', 'slider');
  root.setAttribute('aria-label', copy.timeline);
  const track = node('div', 'tut-track');
  const reachedFill = node('div', 'tut-track-reached');
  const nowFill = node('div', 'tut-track-now');
  const marks = node('div', 'tut-track-marks');
  const hoverLine = node('div', 'tut-track-hover');
  hoverLine.hidden = true;
  const knob = node('div', 'tut-knob');
  knob.append(node('span'), node('span'));
  track.append(reachedFill, nowFill, marks, hoverLine, knob);
  const names = node('div', 'tut-chapter-names');
  const preview = node('div', 'tut-preview');
  preview.hidden = true;
  const previewHead = node('span', 'tut-preview-head');
  const previewText = node('span', 'tut-preview-text');
  preview.append(previewHead, previewText);
  root.append(preview, track, names);

  let positions = [];
  let state = null;
  let dragging = null;
  let frame = 0;

  const pct = (share) => `${(share * 100).toFixed(3)}%`;
  const shareAt = (event) => {
    const box = track.getBoundingClientRect();
    return Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
  };
  const reachedEnd = () => (state ? stepEnd(positions, state.reached) : 0);

  function build(next) {
    positions = stepPositions(next.chapters);
    marks.replaceChildren();
    names.replaceChildren();
    const starts = new Set(next.chapters.map((chapter, chapterIndex) => (chapterIndex === 0 ? -1 : positions.findIndex((position) => Math.abs(position - chapterIndex / next.chapters.length) < 1e-9))));
    positions.forEach((position, index) => {
      if (index === 0 || position >= 1) return;
      const mark = node('span', starts.has(index) ? 'tut-divider' : 'tut-step-tick');
      mark.style.left = pct(position);
      marks.append(mark);
    });
    next.chapters.forEach((chapter, chapterIndex) => {
      const name = node('span', 'tut-chapter-name', chapter.title);
      name.style.left = pct(chapterIndex / next.chapters.length);
      name.style.width = pct(1 / next.chapters.length);
      name.title = chapter.title;
      names.append(name);
    });
    root.setAttribute('aria-valuemin', '1');
    root.setAttribute('aria-valuemax', String(positions.length));
  }

  function placeKnob(share) {
    knob.style.left = pct(share);
    nowFill.style.width = pct(share);
  }

  function knobShare() {
    if (!state) return 0;
    const live = run();
    const progress = live && live.progress ? live.progress() : 0;
    return positions[state.index] + (stepEnd(positions, state.index) - positions[state.index]) * progress;
  }

  // Knob follows the step's time while it plays
  function tick() {
    frame = 0;
    if (!state || dragging) return;
    placeKnob(knobShare());
    if (state.playing && !state.ended) frame = requestAnimationFrame(tick);
  }

  // Yellow line and preview box over a step
  function showPreview(index) {
    if (!state || index > state.reached) {
      hideHover();
      return;
    }
    const step = state.steps[index];
    const chapter = state.chapters[step.chapter];
    hoverLine.hidden = false;
    hoverLine.style.left = pct(positions[index]);
    previewHead.textContent = fillCopy(copy.previewHead, { number: step.chapter + 1, title: chapter.title, step: step.inChapter + 1 });
    previewText.textContent = step.act || (step.bubble ? step.bubble.text : '');
    preview.hidden = false;
    const box = track.getBoundingClientRect();
    const half = preview.offsetWidth / 2;
    const x = Math.min(Math.max(positions[index] * box.width, half - box.left + 8), window.innerWidth - box.left - half - 8);
    preview.style.left = `${x}px`;
  }
  function hideHover() {
    hoverLine.hidden = true;
    preview.hidden = true;
  }

  function onMove(event) {
    if (!state) return;
    const share = shareAt(event);
    if (dragging) {
      placeKnob(Math.min(share, reachedEnd()));
      showPreview(nearestStep(positions, share, state.reached));
      return;
    }
    const under = stepUnder(positions, share);
    track.classList.toggle('is-locked-hover', share > reachedEnd());
    if (under > state.reached || share > reachedEnd()) {
      hideHover();
      track.title = copy.timelineLocked;
    } else {
      track.title = '';
      showPreview(under);
    }
  }
  function onDown(event) {
    if (!state || event.button !== 0) return;
    const share = shareAt(event);
    if (share > reachedEnd() && event.target !== knob && !knob.contains(event.target)) return;
    event.preventDefault();
    dragging = { pointer: event.pointerId };
    track.setPointerCapture(event.pointerId);
    root.classList.add('is-dragging');
    cancelAnimationFrame(frame);
    onMove(event);
  }
  function onUp(event) {
    if (!dragging) return;
    const target = nearestStep(positions, shareAt(event), state.reached);
    dragging = null;
    root.classList.remove('is-dragging');
    if (track.hasPointerCapture(event.pointerId)) track.releasePointerCapture(event.pointerId);
    hideHover();
    seek(target);
    tick();
  }
  track.addEventListener('pointermove', onMove);
  track.addEventListener('pointerleave', () => {
    if (!dragging) hideHover();
  });
  track.addEventListener('pointerdown', onDown);
  track.addEventListener('pointerup', onUp);
  track.addEventListener('pointercancel', (event) => {
    dragging = null;
    root.classList.remove('is-dragging');
    if (track.hasPointerCapture(event.pointerId)) track.releasePointerCapture(event.pointerId);
    hideHover();
    tick();
  });

  return {
    element: root,
    render(next) {
      if (!next || !next.step) return;
      if (positions.length !== next.steps.length) build(next);
      state = next;
      reachedFill.style.width = pct(reachedEnd());
      for (const [chapterIndex, name] of [...names.children].entries()) {
        name.classList.toggle('is-current', chapterIndex === next.chapter);
        name.classList.toggle('is-locked', positions[next.chapters.slice(0, chapterIndex).reduce((sum, chapter) => sum + chapter.steps.length, 0)] > reachedEnd() - 1e-9 && chapterIndex !== next.chapter);
      }
      root.setAttribute('aria-valuenow', String(next.index + 1));
      root.setAttribute('aria-valuetext', `${next.chapters[next.chapter].title}, ${fillCopy(copy.stepOf, { number: next.step.inChapter + 1, count: next.chapters[next.chapter].steps.length })}`);
      if (!dragging) {
        cancelAnimationFrame(frame);
        tick();
      }
    },
    remove() {
      cancelAnimationFrame(frame);
      root.remove();
    },
  };
}
