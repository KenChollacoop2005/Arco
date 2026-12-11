import { openPaperPop } from '../ui/paperpop.js';

const node = (tag, className, text = '') => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
};

// First Daily offer: Start the tutorial, or Skip; closing counts as Skip
export function showBasicsOffer({ copy, onStart, onSkip }) {
  let chosen = false;
  const pop = openPaperPop({
    className: 'basics-offer',
    kicker: copy.kicker,
    onClose() {
      if (!chosen) onSkip();
    },
  });
  const start = node('button', 'primary basics-offer-start', copy.start);
  start.type = 'button';
  start.addEventListener('click', () => {
    chosen = true;
    pop.close();
    onStart();
  });
  const skip = node('button', 'plain basics-offer-skip', copy.skip);
  skip.type = 'button';
  skip.addEventListener('click', () => {
    chosen = true;
    pop.close();
    onSkip();
  });
  const buttons = node('div', 'basics-offer-buttons');
  buttons.append(start, skip);
  pop.body.append(node('h2', 'paper-pop-title', copy.title), node('p', 'paper-pop-text', copy.line), buttons);
  start.focus();
  return pop;
}
