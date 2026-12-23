import { COPY } from './copy.js';
import { openPaperPop } from './paperpop.js';
import { signatureChoices, signatureFromChoice } from '../core/playersign.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const WRITE_MS_PER_UNIT = 9; // write-out time per signature unit of stroke
const WRITE_MS_MIN = 90; // shortest stroke write-out, a dot
const WRITE_GAP_MS = 70; // pen lift between strokes

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const lengthOf = (points) => points.reduce((sum, point, index) => (index ? sum + Math.hypot(point[0] - points[index - 1][0], point[1] - points[index - 1][1]) : 0), 0);

// A signature as SVG: finished at rest, each stroke timed to write out in order
export function signatureSvg(choice) {
  const sign = signatureFromChoice(choice);
  const mark = document.createElementNS(SVG_NS, 'svg');
  mark.setAttribute('class', 'sign-mark');
  mark.setAttribute('viewBox', sign.box.join(' '));
  mark.setAttribute('aria-hidden', 'true');
  let at = 0;
  for (const part of sign.parts) {
    const ms = Math.max(WRITE_MS_MIN, Math.round(lengthOf(part.points) * WRITE_MS_PER_UNIT));
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', part.d);
    path.setAttribute('pathLength', '1');
    path.style.setProperty('--sign-at', `${at}ms`);
    path.style.setProperty('--sign-ms', `${ms}ms`);
    mark.append(path);
    at += ms + WRITE_GAP_MS;
  }
  return mark;
}

// A fresh roll seed from the browser's random source
function freshRoll() {
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  return value[0];
}

// Signature pick: 3 cards from different templates, Reroll, then Confirm or Back; resolves once saved
// save(choice) -> Promise<{ok, error}>
export function openSignaturePicker({ username, save, roll = freshRoll() }) {
  return new Promise((resolve) => {
    const pop = openPaperPop({ className: 'sign-sheet', kicker: COPY.signKicker, closable: false, onClose: resolve });
    let current = roll;

    function pickStep() {
      const cards = node('div', 'sign-cards');
      for (const choice of signatureChoices(username, current)) {
        const card = node('button', 'sign-card');
        card.type = 'button';
        card.dataset.template = choice.t;
        card.setAttribute('aria-label', COPY.signCardLabel);
        card.append(signatureSvg(choice));
        card.addEventListener('click', () => confirmStep(choice));
        cards.append(card);
      }
      const reroll = node('button', 'plain sign-reroll', COPY.signReroll);
      reroll.type = 'button';
      reroll.addEventListener('click', () => {
        current = freshRoll();
        pickStep();
        pop.body.querySelector('.sign-reroll').focus();
      });
      pop.body.replaceChildren(node('h2', 'paper-pop-title', COPY.signTitle), node('p', 'paper-pop-text', COPY.signText), cards, reroll);
      cards.querySelector('.sign-card').focus();
    }

    function confirmStep(choice) {
      const shown = node('div', 'sign-chosen');
      shown.append(signatureSvg(choice));
      const status = node('p', 'sheet-status sign-status');
      status.setAttribute('role', 'status');
      const back = node('button', 'plain sign-back', COPY.signBack);
      back.type = 'button';
      back.addEventListener('click', pickStep);
      const confirm = node('button', 'primary sign-confirm', COPY.signConfirm);
      confirm.type = 'button';
      confirm.addEventListener('click', async () => {
        confirm.disabled = back.disabled = true;
        status.textContent = '';
        const result = await save(choice);
        if (result && result.ok) {
          pop.close();
          return;
        }
        status.textContent = COPY.signFailed;
        confirm.disabled = back.disabled = false;
      });
      const row = node('div', 'sign-actions');
      row.append(confirm, back);
      pop.body.replaceChildren(node('h2', 'paper-pop-title', COPY.signTitle), shown, node('p', 'paper-pop-text sign-warning', COPY.signWarning), status, row);
      confirm.focus();
    }

    pickStep();
  });
}
