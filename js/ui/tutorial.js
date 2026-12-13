import { COPY } from './copy.js';
import { TUTOR_COPY } from './tutorialcopy.js';
import { openPaperPop } from './paperpop.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const TICK_PATH = 'M3 8.5 L6.5 12 L13 4.5'; // drawn tick, 16 unit box

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function tick() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.classList.add('lesson-tick');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', TICK_PATH);
  svg.append(path);
  return svg;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => (values[name] !== undefined ? String(values[name]) : match));

// One lesson card: number, name, topics and its state
function lessonCard(lesson, index, state, onStart) {
  const copy = TUTOR_COPY.howTo;
  const card = node('button', `lesson-card is-${state}`);
  card.type = 'button';
  card.dataset.lesson = lesson.id;
  const number = node('span', 'lesson-number', fill(copy.lesson, { number: index + 1 }));
  const name = node('strong', 'lesson-name', lesson.title);
  const topics = node('span', 'lesson-topics', lesson.topics.join(', '));
  const foot = node('span', 'lesson-state');
  if (state === 'done') {
    foot.append(tick(), node('span', 'lesson-state-word', copy.replay));
    foot.setAttribute('aria-label', `${copy.doneLabel}, ${copy.replay}`);
  } else foot.append(node('span', 'lesson-state-word', state === 'started' ? copy.continue : copy.start));
  card.append(number, name, topics, foot);
  card.addEventListener('click', () => onStart(index));
  return card;
}

// How to play: a short menu of lessons; each card starts its lesson
// hooks.lessons: list() of {id, title, topics}, state(index) new, started or done, start(index, origin)
export function setupTutorial({ hooks }) {
  let open = null;

  // origin: where a lesson returns to on Exit
  function show({ origin = 'menu' } = {}) {
    if (open) return open;
    const copy = TUTOR_COPY.howTo;
    const pop = openPaperPop({
      className: 'lesson-sheet',
      kicker: COPY.tutorialKicker,
      onClose() {
        open = null;
      },
    });
    const list = node('div', 'lesson-list');
    list.setAttribute('role', 'list');
    list.setAttribute('aria-label', copy.lessons);
    hooks.lessons.list().forEach((lesson, index) => {
      const card = lessonCard(lesson, index, hooks.lessons.state(index), (at) => {
        pop.close();
        hooks.lessons.start(at, origin);
      });
      card.setAttribute('role', 'listitem');
      list.append(card);
    });
    pop.body.append(node('h2', 'paper-pop-title lesson-title', copy.title), node('p', 'paper-pop-text lesson-line', copy.line), list, node('p', 'lesson-note', copy.head));
    const first = list.querySelector('.lesson-card:not(.is-done)') || list.querySelector('.lesson-card');
    if (first) first.focus();
    open = { close: pop.close };
    return open;
  }

  return {
    show,
    isOpen: () => !!open,
    close: () => open && open.close(),
  };
}
