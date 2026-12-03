import { COPY } from './copy.js';
import { PHONE_SHORT_SIDE_MAX } from '../config.js';

export const PHONE_BLOCKED_MODES = ['generate', 'puzzle', 'drawing', 'arcology']; // 3D build views a phone gets the card for

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// A phone or small touch screen: touch first, short side at most PHONE_SHORT_SIDE_MAX
export function isSmallTouch({ coarse, width, height }) {
  return coarse && Math.min(width, height) <= PHONE_SHORT_SIDE_MAX;
}

// True when the card stands in for the game
export const phoneCardShown = ({ small, mode, titleOpen, tried }) => small && !titleOpen && !tried && PHONE_BLOCKED_MODES.includes(mode);

// Paper card over the game on phones, with the pages that do work there
// hooks: small(), mode(), titleOpen(), user(), boards(), profile(), signIn(), feedback()
export function setupPhoneCard({ host, hooks }) {
  let tried = false;
  const card = node('article', 'phone-card');
  card.setAttribute('aria-labelledby', 'phoneCardTitle');
  host.append(card);

  const button = (className, label, action) => {
    const element = node('button', className, label);
    element.type = 'button';
    element.addEventListener('click', action);
    return element;
  };

  function render() {
    const title = node('h2', 'phone-card-title', COPY.phoneTitle);
    title.id = 'phoneCardTitle';
    const actions = node('div', 'phone-card-actions');
    actions.append(
      button('primary phone-boards', COPY.phoneBoards, hooks.boards),
      hooks.user() ? button('plain phone-profile', COPY.phoneProfile, hooks.profile) : button('plain phone-signin', COPY.phoneSignIn, hooks.signIn),
      button('plain phone-feedback', COPY.phoneFeedback, hooks.feedback),
    );
    const anyway = button('phone-anyway', COPY.phoneTryAnyway, () => {
      tried = true;
      update();
    });
    card.replaceChildren(node('span', 'sheet-kicker', COPY.phoneKicker), title, node('p', 'phone-card-text', COPY.phoneText), actions, anyway);
  }

  function update() {
    const shown = phoneCardShown({ small: hooks.small(), mode: hooks.mode(), titleOpen: hooks.titleOpen(), tried });
    if (shown) render();
    host.hidden = !shown;
    document.body.classList.toggle('has-phone-card', shown);
  }

  update();
  return { update, isShown: () => !host.hidden };
}
