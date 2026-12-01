import { COPY } from './copy.js';
import { openPaperPop } from './paperpop.js';
import { VERSION } from '../config.js';

export const FEEDBACK_MAX = 2000; // longest report, matches the server
const KINDS = ['bug', 'idea']; // feedback types, first is the default

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const errorText = (code) => COPY.feedbackErrors[code] || COPY.accountErrors[code] || COPY.accountErrors.server;

// Report a bug or idea: a type, a text box and Send; works signed out too
// tab is the part of the site the player was on
export function openFeedback(api, { tab = 'unknown' } = {}) {
  const pop = openPaperPop({ className: 'feedback-sheet', kicker: COPY.feedbackKicker });
  let kind = KINDS[0];
  const form = node('form', 'feedback-form');
  const types = node('div', 'feedback-types');
  types.setAttribute('role', 'radiogroup');
  types.setAttribute('aria-label', COPY.feedbackType);
  const typeButtons = KINDS.map((key) => {
    const choice = node('button', 'feedback-type', COPY.feedbackKinds[key]);
    choice.type = 'button';
    choice.setAttribute('role', 'radio');
    choice.addEventListener('click', () => {
      kind = key;
      paint();
    });
    types.append(choice);
    return [key, choice];
  });
  const text = node('textarea', 'feedback-text');
  Object.assign(text, { maxLength: FEEDBACK_MAX, rows: 7, required: true, placeholder: COPY.feedbackPlaceholder });
  text.setAttribute('aria-label', COPY.feedbackTextLabel);
  const count = node('span', 'feedback-count');
  const status = node('p', 'sheet-status feedback-status');
  status.setAttribute('role', 'status');
  const send = node('button', 'primary feedback-send', COPY.feedbackSend);
  send.type = 'submit';
  const foot = node('div', 'feedback-foot');
  foot.append(count, send);

  function paint() {
    for (const [key, choice] of typeButtons) {
      choice.classList.toggle('is-on', key === kind);
      choice.setAttribute('aria-checked', String(key === kind));
    }
    count.textContent = `${text.value.length} / ${FEEDBACK_MAX}`;
    send.disabled = text.value.trim().length === 0;
  }

  text.addEventListener('input', paint);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const body = text.value.trim();
    if (!body) return;
    for (const control of form.querySelectorAll('textarea, button')) control.disabled = true;
    status.textContent = COPY.accountWorking;
    const result = await api.sendFeedback({ text: body, kind, tab, version: VERSION });
    if (result.ok) {
      const done = node('p', 'paper-pop-text feedback-thanks', COPY.feedbackThanks);
      const shut = node('button', 'primary', COPY.pageClose);
      shut.type = 'button';
      shut.addEventListener('click', pop.close);
      pop.body.replaceChildren(node('h2', 'paper-pop-title', COPY.feedbackTitle), done, shut);
      shut.focus();
      return;
    }
    for (const control of form.querySelectorAll('textarea, button')) control.disabled = false;
    status.textContent = errorText(result.error);
    paint();
  });
  form.append(types, text, foot, status);
  pop.body.append(node('h2', 'paper-pop-title', COPY.feedbackTitle), node('p', 'paper-pop-text', COPY.feedbackIntro), form);
  paint();
  text.focus();
  return pop;
}
