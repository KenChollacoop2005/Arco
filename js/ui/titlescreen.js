import { COPY } from './copy.js';
import { titleStrokes, TITLE_VIEW } from '../core/titleart.js';
import { capsDate } from './puzzleintro.js';
import { cardPortraitOf } from './portrait.js';
import { avatarFigure } from '../core/avatar.js';
import { applyFrame } from './residentview.js';
import { createSignInForm } from './account.js';
import { betaStampSvg } from './badgeart.js';
import { VERSION, FEEDBACK_URL } from '../config.js';
import { openNoteSheet } from './notesheet.js';
import { createDailyClock } from './dailyclock.js';
import { openHelp } from './helpwiki.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const LOCK_PATH = 'M5 7V5a3 3 0 0 1 6 0v2M3.5 7h9v7h-9z'; // small padlock, 16 unit box

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function svgNode(tag, attributes = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));

// Timing and motion of one piece as CSS variables
function timed(element, { at, dur, motion = 'fade', turn, origin, drop, reel }) {
  element.setAttribute('data-motion', motion);
  element.style.setProperty('--at', `${at}ms`);
  element.style.setProperty('--dur', `${dur}ms`);
  if (turn !== undefined) element.style.setProperty('--turn', `${turn}deg`);
  if (drop !== undefined) element.style.setProperty('--drop', `${-drop}px`);
  if (reel !== undefined) element.style.setProperty('--reel', String(reel));
  if (origin) element.style.setProperty('--origin', `${origin[0]}px ${origin[1]}px`);
}

// The drawn ARCO title as an SVG; each piece carries its start, length and motion
export function titleArtSvg() {
  const { strokes, labels, total } = titleStrokes();
  const svg = svgNode('svg', { class: 'title-art', viewBox: `0 0 ${TITLE_VIEW[0]} ${TITLE_VIEW[1]}`, role: 'img', 'aria-label': COPY.wordmark });
  svg.style.setProperty('--title-total', `${total}ms`);
  svg.setAttribute('data-total', String(total));
  for (const stroke of strokes) {
    const path = svgNode('path', { d: stroke.d, class: `title-${stroke.kind}${stroke.fill ? ' is-filled' : ''}`, 'stroke-width': stroke.width, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': stroke.fill ? 'miter' : 'round', pathLength: 1 });
    if (stroke.fill) path.setAttribute('fill-rule', 'evenodd');
    timed(path, stroke);
    svg.append(path);
  }
  for (const label of labels) {
    const text = svgNode('text', { class: 'title-dim-label', x: label.x, y: label.y, 'text-anchor': 'middle', transform: label.rotate ? `rotate(${label.rotate} ${label.x} ${label.y})` : '' });
    text.textContent = label.key === 'width' ? COPY.titleDimWidth : COPY.titleDimHeight;
    timed(text, label);
    svg.append(text);
  }
  return svg;
}

// The padlock drawn on locked buttons and tabs
export const lockIcon = (className = 'title-lock') => {
  const svg = svgNode('svg', { class: className, viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': 'true' });
  svg.append(svgNode('path', { d: LOCK_PATH, fill: 'none', 'stroke-width': 1.4, 'stroke-linejoin': 'round' }));
  return svg;
};

// About sheet: a short draft about Arco and the feedback link
export function openAbout(opener = null, feedbackUrl = FEEDBACK_URL) {
  return openNoteSheet({
    title: COPY.aboutTitle,
    lines: [COPY.aboutLine1, COPY.aboutLine2, COPY.aboutLine3],
    link: feedbackUrl ? { label: COPY.aboutFeedback, href: feedbackUrl } : { label: COPY.aboutFeedbackSoon },
    opener,
  });
}

// Title screen: drawn ARCO, the tagline and the main menu
// hooks: today(), dailyDone(), daily(), arcology(), collection(), profile(), afterSignIn(then), accountDailies()
export function setupTitleScreen(api, { screen, reducedMotion, hooks }) {
  let shown = false;
  let played = false;
  const art = node('div', 'title-art-wrap');
  const drawing = titleArtSvg();
  // A click or a key skips the build to the finished title
  const skip = () => {
    drawing.classList.remove('is-drawing');
    art.classList.remove('is-drawing');
  };
  art.append(drawing);
  // Beta stamp pressed beside the title once it is drawn
  const stamp = node('div', 'beta-stamp');
  stamp.setAttribute('role', 'img');
  stamp.setAttribute('aria-label', fill(COPY.titleBetaLabel, { version: VERSION }));
  stamp.append(betaStampSvg(VERSION, COPY.titleBeta));
  art.style.setProperty('--title-total', `${drawing.getAttribute('data-total')}ms`);
  art.append(stamp);
  const tagline = node('p', 'title-tagline', COPY.titleTagline);
  const menu = node('nav', 'title-menu');
  menu.setAttribute('aria-label', COPY.titleMenu);
  // A small text link under the menu: About and feedback
  const about = node('button', 'title-about', COPY.titleAbout);
  about.type = 'button';
  about.addEventListener('click', () => openAbout(about));
  screen.replaceChildren(art, tagline, menu, about);

  const button = (className, label) => {
    const element = node('button', `title-button ${className}`);
    element.type = 'button';
    element.append(node('span', 'title-button-label', label));
    return element;
  };
  const daily = button('is-primary title-daily', COPY.titleDaily);
  const dailyDate = node('span', 'title-button-note');
  const dailyStatus = node('span', 'title-button-status');
  daily.append(dailyDate, dailyStatus);
  const arcology = button('title-arcology', COPY.titleArcology);
  const collection = button('title-collection', COPY.titleCollection);
  const howTo = button('title-howto', COPY.tutorialOpen);
  const help = button('title-help', COPY.titleHelp);
  help.addEventListener('click', () => openHelp('start', { opener: help }));
  const account = node('div', 'title-account');
  menu.append(daily, howTo, help, collection, arcology, account);
  // Second line on a finished Daily, counting down to the next one
  const clock = createDailyClock({
    onTick: (time) => { dailyStatus.textContent = fill(COPY.titleDailyDone, { time }); },
    onEnd: () => render(),
  });
  // Sign in and sign up open here, under their pair, as wide as the menu
  const signInForm = createSignInForm(api, { withTabs: false, className: 'title-signin-form' });
  let formTab = null;

  daily.addEventListener('click', () => hooks.daily());
  arcology.addEventListener('click', () => {
    if (api.user()) hooks.arcology();
    else openForm('signin', 'arcology');
  });
  howTo.addEventListener('click', () => hooks.howToPlay && hooks.howToPlay());
  collection.addEventListener('click', () => {
    if (api.user()) hooks.collection();
    else openForm('signin', 'collection');
  });

  // The same button again folds the form away
  function openForm(tab, then = null) {
    hooks.afterSignIn(then);
    if (formTab === tab && !then) formTab = null;
    else {
      formTab = tab;
      signInForm.setTab(tab);
    }
    renderAccount(api.user());
    if (!formTab) return;
    signInForm.focus();
    // Bring the whole form, button included, on screen
    signInForm.element.scrollIntoView({ block: 'nearest' });
  }

  function renderAccount(user) {
    if (!user) {
      const signIn = button('title-signin', COPY.titleSignIn);
      const signUp = button('title-signup', COPY.titleSignUp);
      for (const [element, tab] of [[signIn, 'signin'], [signUp, 'signup']]) {
        element.setAttribute('aria-expanded', String(formTab === tab));
        element.classList.toggle('is-on', formTab === tab);
        element.addEventListener('click', () => openForm(tab));
      }
      account.replaceChildren(signIn, signUp);
      if (formTab) account.append(signInForm.element);
      account.classList.remove('is-signed-in');
      return;
    }
    if (formTab) signInForm.setTab('signin');
    formTab = null;
    const me = node('button', 'title-button title-me');
    me.type = 'button';
    me.setAttribute('aria-label', fill(COPY.titleProfileLabel, user));
    const { key, figure } = avatarFigure(user.avatar);
    const image = node('img', 'title-avatar');
    image.alt = '';
    image.src = cardPortraitOf(key, figure);
    applyFrame(image, user.avatar);
    const who = node('span', 'title-who');
    who.append(node('span', 'title-name', user.username), node('span', 'title-id', user.playerId));
    me.append(image, who);
    me.addEventListener('click', () => hooks.profile());
    account.replaceChildren(me);
    account.classList.add('is-signed-in');
  }

  // Date always; Played or the streak only from the account
  function render() {
    const user = api.user();
    const today = hooks.today();
    dailyDate.textContent = capsDate(today);
    const stats = user ? hooks.accountDailies() : null;
    const done = !!(hooks.dailyDone && hooks.dailyDone());
    let status = '';
    if (!done && stats && stats.stats.streak > 0) status = fill(COPY.titleStreak, { streak: stats.stats.streak });
    dailyStatus.textContent = status;
    dailyStatus.hidden = !status && !done;
    daily.classList.toggle('is-done', done);
    if (done && shown) clock.start();
    else clock.stop();
    for (const [element, locked] of [[collection, COPY.collectionLocked], [arcology, COPY.arcologyLocked]]) {
      element.classList.toggle('is-locked', !user);
      element.querySelector('.title-lock')?.remove();
      if (!user) element.append(lockIcon());
      element.title = user ? '' : locked;
    }
    renderAccount(user);
  }

  function show({ animate = false } = {}) {
    shown = true;
    render();
    screen.hidden = false;
    document.body.classList.add('has-title');
    // The build plays once per page load
    const play = animate && !played && !reducedMotion();
    played = played || animate;
    drawing.classList.toggle('is-drawing', play);
    art.classList.toggle('is-drawing', play);
    daily.focus();
  }

  function hide() {
    shown = false;
    formTab = null;
    clock.stop();
    screen.hidden = true;
    document.body.classList.remove('has-title');
    skip();
  }

  screen.addEventListener('pointerdown', skip);
  // The app's keys stay off behind the title screen
  window.addEventListener('keydown', (event) => {
    if (shown) skip();
    if (shown && !(event.target.closest && event.target.closest('.account-panel'))) event.stopPropagation();
  }, true);
  api.onChange(() => {
    if (shown) render();
  });
  return { show, hide, render, isOpen: () => shown };
}
