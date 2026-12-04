import { COPY } from './copy.js';
import { openPaperPop } from './paperpop.js';
import { rarityTag } from './residentcard.js';
import { applicationRows, applicationTimeline, pickState, formNumber } from '../core/application.js';
import { dailyNumber } from '../core/puzzleplay.js';
import { formatPlayerId } from '../core/playerid.js';
import { percentText, timesText } from './rewardsheet.js';

const SVG = 'http://www.w3.org/2000/svg';
const SHAKE_MS = 150; // row shake when a term lands
const STRIKE_MS = 200; // red pen line across a void row
const VOID_STROKE_MS = 95; // each VOID stroke after the last
const VOID_STROKES = ['M6 7 L15 33 L25 6', 'M44 8 C36 9 33 20 36 28 C39 35 50 35 54 26 C58 17 54 7 44 8', 'M68 7 L66 33', 'M82 7 L79 33 M82 8 C96 6 104 14 101 23 C98 31 89 33 79 33']; // VOID by hand, one stroke each
const VOID_BOX = '0 0 108 40'; // VOID drawing box
const CLIP_PATH = 'M6 34 L6 8 C6 3 14 3 14 8 L14 30 C14 34 20 34 20 30 L20 6 C20 0 10 0 10 6'; // paper clip wire
const DATE_STYLE = { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }; // Daily date on the form

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function svg(tag, attributes = {}) {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name === 'class') element.classList.add(value);
    else element.setAttribute(name, String(value));
  }
  return element;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));

// A term as printed on the form
export function termText(term) {
  if (term.kind === 'base') return fill(COPY.applicationBase, { value: percentText(term.value) });
  if (term.kind === 'happy') return fill(COPY.applicationHappy, { value: percentText(term.value) });
  if (term.kind === 'perk') return fill(COPY.applicationPerk, { value: percentText(term.value) });
  if (term.kind === 'times') return timesText(term.value);
  return `= ${percentText(term.value)}`;
}

// Handwritten VOID, drawn one stroke after another
function voidMark(at) {
  const mark = svg('svg', { class: 'app-void', viewBox: VOID_BOX, 'aria-hidden': 'true' });
  VOID_STROKES.forEach((path, index) => mark.append(svg('path', { d: path, pathLength: 1, style: `--at: ${at + STRIKE_MS + index * VOID_STROKE_MS}ms` })));
  return mark;
}

function stamp(at) {
  const mark = node('span', 'app-stamp', COPY.applicationApproved);
  mark.style.setProperty('--at', `${at}ms`);
  return mark;
}

// Terms and verdict of one line; times from the timeline
function lineParts(row, times) {
  const terms = node('span', 'app-terms');
  row.terms.forEach((term, index) => {
    const item = node('span', `app-term is-${term.kind}`, termText(term));
    item.style.setProperty('--at', `${times.terms[index]}ms`);
    terms.append(item);
  });
  const result = node('span', 'app-result');
  result.append(row.approved ? stamp(times.result) : voidMark(times.result));
  return { terms, result };
}

// Each landing shakes the line a little
const shakeList = (times) => times.terms.map((at) => `app-shake ${SHAKE_MS}ms ease-out ${at + 200}ms`).join(', ');

// Tenancy Application pop-up: itemised lines, stamps, the clipped Permit Delivery slip
// hooks: player() {name, playerId}, portrait(row), accept(id), openDelivery(id), moveIn(row), reducedMotion()
export function openApplication(reward, { points = null, hooks }) {
  const rows = applicationRows(reward);
  const times = applicationTimeline(rows);
  let finished = false;
  let timer = 0;
  const pop = openPaperPop({ className: 'application-sheet', kicker: COPY.applicationKicker, onKey: () => finish(), onClose: () => clearTimeout(timer) });
  const form = node('div', 'app-form');
  const player = hooks.player() || { name: '', playerId: 0 };

  // Header: title, Daily, applicant, score, form number and small print
  const head = node('header', 'app-head');
  const number = node('p', 'app-number', fill(COPY.applicationFormNo, { number: formNumber(reward.date, player.playerId) }));
  const title = node('h2', 'app-title', COPY.applicationTitle);
  const facts = node('dl', 'app-facts');
  const fact = (label, value) => facts.append(node('dt', '', label), node('dd', '', value));
  fact(COPY.applicationDaily, `#${dailyNumber(reward.date)}, ${new Date(`${reward.date}T00:00:00Z`).toLocaleDateString('en-US', DATE_STYLE)}`);
  fact(COPY.applicationApplicant, `${player.name} ${formatPlayerId(player.playerId)}`);
  fact(COPY.applicationScore, points === null ? `${reward.percent}% ${COPY.applicationOfPar}` : `${points} ${COPY.resultsPoints}, ${reward.percent}% ${COPY.applicationOfPar}`);
  head.append(number, title, facts, node('p', 'app-print', COPY.applicationPrint));

  const status = node('p', 'status app-status');
  status.setAttribute('role', 'status');
  const state = { picked: pickState(reward).picked, acceptable: pickState(reward).acceptable, expired: pickState(reward).expired };
  const acceptButtons = [];

  // Accept on approved lines while a pick is open
  function actions(row, at) {
    const box = node('span', 'app-actions');
    box.style.setProperty('--at', `${at}ms`);
    if (!row.approved) return box;
    if (state.picked === row.id) {
      box.append(node('span', 'app-moved', COPY.applicationMovedIn));
      return box;
    }
    if (!state.acceptable.includes(row.id)) return box;
    const button = node('button', 'primary app-accept', COPY.applicationAccept);
    button.type = 'button';
    button.addEventListener('click', async () => {
      for (const other of acceptButtons) other.disabled = true;
      status.textContent = COPY.rewardWorking;
      const result = await hooks.accept(row.id);
      if (!result.ok) {
        status.textContent = COPY.rewardErrors[result.error] || COPY.rewardErrors.server;
        if (!['already-picked', 'reward-expired'].includes(result.error)) for (const other of acceptButtons) other.disabled = false;
        return;
      }
      state.picked = row.id;
      status.textContent = fill(COPY.rewardTaken, { name: row.name });
      for (const other of acceptButtons) other.parentNode.replaceChildren(...(other === button ? [node('span', 'app-moved', COPY.applicationMovedIn)] : []));
      hooks.moveIn(row);
    });
    acceptButtons.push(button);
    box.append(button);
    return box;
  }

  const list = node('ol', 'app-rows');
  rows.residents.forEach((row, index) => {
    const at = times.residents[index];
    const line = node('li', `app-row ${row.approved ? 'is-approved' : 'is-void'}`);
    line.style.animation = shakeList(at);
    const who = node('span', 'app-who');
    const image = node('img', 'app-portrait');
    image.alt = '';
    image.src = hooks.portrait(row);
    who.append(image, node('strong', 'app-name', row.name), rarityTag(row.rarity));
    const { terms, result } = lineParts(row, at);
    line.append(who, terms, result, actions(row, at.done));
    if (!row.approved) {
      const strike = svg('svg', { class: 'app-strike', viewBox: '0 0 100 10', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
      strike.append(svg('path', { d: 'M1 6 C30 3 60 7 99 4', pathLength: 1, style: `--at: ${at.result}ms` }));
      line.append(strike);
    }
    list.append(line);
  });

  // The Permit Delivery slip, clipped on as a bonus
  const slip = node('aside', `app-slip ${rows.delivery.approved ? 'is-approved' : 'is-void'}`);
  slip.style.setProperty('--at', `${times.slip}ms`);
  const clip = svg('svg', { class: 'app-clip', viewBox: '0 0 26 38', 'aria-hidden': 'true' });
  clip.append(svg('path', { d: CLIP_PATH }));
  const slipHead = node('div', 'app-slip-head');
  slipHead.append(node('strong', 'app-name', COPY.deliveryName), node('span', 'app-slip-note', COPY.applicationBonus));
  const slipLine = node('div', 'app-row app-slip-row');
  slipLine.style.animation = shakeList(times.delivery);
  const parts = lineParts(rows.delivery, times.delivery);
  slipLine.append(parts.terms, parts.result);
  const slipActions = node('span', 'app-actions');
  slipActions.style.setProperty('--at', `${times.delivery.done}ms`);
  if (rows.delivery.approved && rows.delivery.id !== null && !rows.delivery.opened) {
    const openNow = node('button', 'primary', COPY.applicationOpenNow);
    openNow.type = 'button';
    const later = node('button', 'plain', COPY.applicationKeep);
    later.type = 'button';
    openNow.addEventListener('click', () => {
      pop.close();
      hooks.openDelivery(rows.delivery.id);
    });
    later.addEventListener('click', () => slipActions.replaceChildren(node('span', 'app-moved', COPY.applicationKept)));
    slipActions.append(openNow, later);
  } else if (rows.delivery.approved && rows.delivery.opened) slipActions.append(node('span', 'app-moved', COPY.applicationOpened));
  else if (rows.delivery.approved) slipActions.append(node('span', 'app-moved', COPY.applicationKept));
  slipLine.append(slipActions);
  slip.append(clip, slipHead, slipLine);

  const foot = node('p', 'app-foot', state.expired ? COPY.rewardExpired : state.picked ? '' : COPY.applicationExpiry);
  form.append(head, list, slip, foot, status);
  pop.body.append(form);

  // Skip: every animation lands at its end at once
  function finish() {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    form.classList.add('is-finished');
  }
  if (hooks.reducedMotion()) finish();
  else timer = setTimeout(finish, times.end + SHAKE_MS);
  pop.page.addEventListener('pointerdown', (event) => {
    if (finished) return;
    event.stopImmediatePropagation();
    finish();
  }, true);
  return { close: pop.close, finish, form };
}
