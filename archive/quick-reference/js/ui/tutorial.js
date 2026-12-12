import { COPY } from './copy.js';
import { TUTOR_COPY } from './tutorialcopy.js';
import { openPaperPop } from './paperpop.js';
import { traitIcon } from './residentview.js';
import { POINTS } from '../config.js';
import { TUTORIAL_CARDS, TUTORIAL_SEEN_KEY, TUTORIAL_PORTS, fillTutorial, loopTime, span, stepFor, tutorialDue } from '../core/tutorial.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const CURSOR_PATH = 'M1 1L1 17L5.5 12.8L8.6 19.6L11.4 18.3L8.4 11.7L14.4 11.4Z'; // drawn arrow, 16 unit box
const CURSOR_HOT = [1, 1]; // arrow tip in its box
const STILL_REDRAW_MS = 400; // still frame redraw while meshes arrive
const STILL_REDRAWS = 15; // still frame redraws before it rests
const RESIDENT_PICKED = 1; // tray resident the cursor picks up
const SAMPLE_RESULTS = { needs: 6, wants: 4, hates: 1, happy: 2, unused: 3 }; // counts on the sample results sheet
const SAMPLE_SHARE = 1.08; // sample result over par
const STREAK_FROM = 4; // sample streak before the page turns
const CALENDAR_DAY = 14; // sample calendar day before the page turns
const ARCOLOGY_STEP_MS = 900; // Arcology card: each step lights this long after the one before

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
const signed = (value) => (value > 0 ? `+${value}` : String(value));

// Sample results sheet lines, all from the points table
export function sampleResults(points = POINTS) {
  const unused = Math.min(points.unusedCap, SAMPLE_RESULTS.unused * points.unusedPiece);
  const rows = [
    ['needs', SAMPLE_RESULTS.needs * points.needMet],
    ['wants', SAMPLE_RESULTS.wants * points.wantMet],
    ['hates', SAMPLE_RESULTS.hates * points.hateTriggered],
    ['happy', SAMPLE_RESULTS.happy * points.happy],
    ['unused', unused],
  ];
  const total = rows.reduce((sum, [, value]) => sum + value, 0);
  return { rows, total, par: Math.round(total / SAMPLE_SHARE) };
}

function readSeen() {
  try {
    return localStorage.getItem(TUTORIAL_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function writeSeen() {
  try {
    localStorage.setItem(TUTORIAL_SEEN_KEY, '1');
  } catch {
    // storage blocked: the account still remembers when signed in
  }
}

// Learn the basics block: start or continue, and the chapters to replay
// basics: chapters(), progress(), start(at, origin), chapterStart(index)
function basicsBlock(basics, origin, close) {
  const copy = TUTOR_COPY.howTo;
  const chapters = basics.chapters();
  const progress = basics.progress();
  const done = chapters.filter((chapter) => progress.done.includes(chapter.id)).length;
  const block = node('section', 'basics-block');
  const head = node('div', 'basics-head');
  const words = node('div', 'basics-words');
  words.append(node('h2', 'paper-pop-title basics-title', copy.title), node('p', 'basics-line', copy.line));
  if (done > 0) words.append(node('p', 'basics-count', fill(copy.progress, { done, count: chapters.length })));
  const start = node('button', 'primary basics-start', progress.finished ? copy.again : done > 0 ? copy.continue : copy.start);
  start.type = 'button';
  start.addEventListener('click', () => {
    close();
    basics.start(progress.finished ? 0 : null, origin);
  });
  head.append(words, start);
  const list = node('ol', 'basics-chapters');
  list.setAttribute('aria-label', copy.chapters);
  chapters.forEach((chapter, index) => {
    const item = node('li');
    const finished = progress.done.includes(chapter.id);
    const replay = node('button', `basics-chapter${finished ? ' is-done' : ''}`);
    replay.type = 'button';
    replay.append(node('span', 'basics-chapter-number', String(index + 1)), node('span', 'basics-chapter-name', chapter.title));
    replay.disabled = !finished;
    replay.title = finished ? copy.replayTip : copy.lockedTip;
    replay.addEventListener('click', () => {
      close();
      basics.start(basics.chapterStart(index), origin);
    });
    item.append(replay);
    list.append(item);
  });
  block.append(head, list);
  return block;
}

// How to play: Learn the basics on top, then guided cards with a small looping scene each
// view: createView(canvas) returns the mini 3D view; hooks: startDaily(), basics
export function setupTutorial(api, { createView, reducedMotion, hooks = {} }) {
  let open = null;

  // A seen device tells the account once signed in
  api.onChange((user) => {
    if (user && !user.tutorialSeen && readSeen()) api.markTutorial();
  });

  function markSeen() {
    writeSeen();
    const user = api.user();
    if (user && !user.tutorialSeen) api.markTutorial();
  }

  // inDaily: the last card starts the Daily instead of just closing; origin: where a tutorial returns to
  function show({ inDaily = false, origin = 'menu' } = {}) {
    if (open) return open;
    let index = 0;
    let started = 0;
    let frameId = 0;
    let stillTimer = 0;
    let view = null;
    let hasScene = false;
    const pop = openPaperPop({
      className: 'tutorial-sheet',
      kicker: COPY.tutorialKicker,
      onKey(event) {
        const next = stepFor(event.key, index, TUTORIAL_CARDS.length);
        if (next === null) return;
        event.preventDefault();
        go(next);
      },
      onClose() {
        stop();
        document.removeEventListener('visibilitychange', visibility);
        if (view) view.dispose();
        markSeen();
        open = null;
      },
    });
    const stage = node('div', 'tutorial-stage');
    const canvas = node('canvas', 'tutorial-canvas');
    canvas.setAttribute('aria-hidden', 'true');
    const overlay = node('div', 'tutorial-overlay');
    overlay.setAttribute('aria-hidden', 'true');
    const cursor = svgNode('svg', { class: 'tutorial-cursor', viewBox: '0 0 16 21', width: 18, height: 24 });
    cursor.append(svgNode('circle', { class: 'tutorial-press', cx: CURSOR_HOT[0], cy: CURSOR_HOT[1], r: 6 }), svgNode('path', { d: CURSOR_PATH }));
    stage.append(canvas, overlay, cursor);
    const title = node('h2', 'paper-pop-title tutorial-title');
    const text = node('p', 'paper-pop-text tutorial-text');
    text.setAttribute('aria-live', 'polite');
    const dots = node('div', 'tutorial-dots');
    const dotList = TUTORIAL_CARDS.map((card, at) => {
      const dot = node('button', 'tutorial-dot');
      dot.type = 'button';
      dot.setAttribute('aria-label', fill(COPY.tutorialStep, { index: at + 1, count: TUTORIAL_CARDS.length }));
      dot.addEventListener('click', () => go(at));
      dots.append(dot);
      return dot;
    });
    const skip = node('button', 'account-link tutorial-skip', COPY.tutorialSkip);
    skip.type = 'button';
    skip.addEventListener('click', () => pop.close());
    const back = node('button', 'plain tutorial-back', COPY.tutorialBack);
    back.type = 'button';
    back.addEventListener('click', () => go(index - 1));
    const next = node('button', 'primary tutorial-next');
    next.type = 'button';
    next.addEventListener('click', () => {
      if (index < TUTORIAL_CARDS.length - 1) {
        go(index + 1);
        return;
      }
      pop.close();
      if (inDaily && hooks.startDaily) hooks.startDaily();
    });
    const nav = node('div', 'tutorial-nav');
    const buttons = node('div', 'tutorial-buttons');
    buttons.append(back, next);
    nav.append(skip, dots, buttons);
    if (hooks.basics) pop.body.append(basicsBlock(hooks.basics, origin, () => pop.close()), node('h3', 'tutorial-reference', TUTOR_COPY.howTo.reference));
    pop.body.append(stage, title, text, nav);

    // Overlay pieces made per card, moved each frame
    let parts = {};

    function place(element, [x, y]) {
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }

    function buildOverlay(card) {
      parts = {};
      overlay.replaceChildren();
      stage.dataset.card = card.id;
      if (card.id === 'goal') {
        const box = node('div', 'tutorial-score');
        const label = node('span', 'tutorial-score-label', COPY.tutorialScore);
        const value = node('strong', 'tutorial-score-value', '0');
        const bar = node('div', 'tutorial-score-bar');
        const fillBar = node('span', 'tutorial-score-fill');
        const par = node('span', 'tutorial-score-par', COPY.tutorialPar);
        par.style.left = `${(100 / SAMPLE_SHARE).toFixed(1)}%`;
        bar.append(fillBar, par);
        box.append(label, value, bar);
        overlay.append(box);
        parts = { value, fillBar };
      }
      // Daily, then residents and Deliveries, then your own Arcology
      if (card.id === 'arcology') {
        const chain = node('div', 'tutorial-arcology');
        const steps = COPY.tutorialArcologySteps.map((label) => node('span', 'tutorial-arcology-step', label));
        chain.append(...steps);
        overlay.append(chain);
        parts = { steps };
      }
      if (card.id === 'place') {
        const tray = node('div', 'tutorial-tray');
        const pick = node('span', 'tutorial-tray-card', COPY.tutorialTrayPiece);
        tray.append(node('span', 'sheet-kicker', COPY.tutorialTray), pick);
        overlay.append(tray);
        parts = { tray, pick };
      }
      if (card.id === 'move') {
        const undo = node('div', 'tutorial-undo');
        undo.append(node('kbd', '', COPY.tutorialUndoKeys), node('span', '', COPY.tutorialUndo));
        overlay.append(undo);
        parts = { undo };
      }
      if (card.id === 'residents') {
        const sheet = node('div', 'tutorial-resident id-card');
        const items = [];
        const row = (label, ...icons) => {
          const line = node('div', 'tutorial-resident-row');
          line.append(node('span', 'tutorial-resident-label', label));
          for (const icon of icons) {
            line.append(icon);
            items.push(icon);
          }
          sheet.append(line);
        };
        const need = (kind) => node('span', `tutorial-need is-${kind}`, COPY.tutorialCardItems[kind]);
        const trait = (kind) => {
          const wrap = node('span', 'tutorial-trait');
          wrap.append(traitIcon(kind, true, COPY.tutorialCardItems[kind]), node('span', '', COPY.tutorialCardItems[kind]));
          return wrap;
        };
        row(COPY.tutorialCardRows.needs, need('power'), need('water'));
        row(COPY.tutorialCardRows.wants, trait('want'));
        row(COPY.tutorialCardRows.hates, trait('hate'));
        row(COPY.tutorialCardRows.dream, trait('dream'));
        const tray = node('div', 'tutorial-tray tutorial-resident-tray');
        tray.append(node('span', 'sheet-kicker', COPY.tutorialResidentTray));
        const cards = COPY.tutorialResidentNames.map((name) => {
          const mini = node('span', 'tutorial-mini-card');
          const face = svgNode('svg', { class: 'tutorial-mini-face', viewBox: '0 0 12 16', width: 12, height: 16 });
          face.append(svgNode('circle', { cx: 6, cy: 4, r: 3 }), svgNode('rect', { x: 2.5, y: 8, width: 7, height: 8, rx: 3 }));
          mini.append(face, node('span', '', name));
          tray.append(mini);
          return mini;
        });
        overlay.append(tray, sheet);
        parts = { sheet, items, cards, pick: cards[RESIDENT_PICKED] };
      }
      if (card.id === 'ports') {
        const board = node('div', 'tutorial-ports');
        const spots = [];
        const labels = TUTORIAL_PORTS.map((skin) => {
          const entry = node('div', `tutorial-port is-${skin.startsWith('power') ? 'power' : 'water'}`);
          const spot = node('span', 'tutorial-port-spot');
          entry.append(spot, node('strong', 'tutorial-port-name', COPY.tutorialPorts[skin].name), node('span', 'tutorial-port-line', COPY.tutorialPorts[skin].line));
          board.append(entry);
          spots.push(spot);
          return entry;
        });
        overlay.append(board);
        parts = { labels, spots };
      }
      if (card.id === 'scoring') {
        const { rows, total, par } = sampleResults();
        const sheet = node('div', 'tutorial-results');
        const lines = rows.map(([key, value]) => {
          const line = node('div', 'tutorial-results-row');
          const amount = node('span', 'tutorial-results-value', '');
          line.append(node('span', '', COPY.tutorialResults[key]), amount);
          sheet.append(line);
          return { line, amount, value };
        });
        const totalLine = node('div', 'tutorial-results-row is-total');
        const totalValue = node('span', 'tutorial-results-value', '');
        totalLine.append(node('span', '', COPY.tutorialResults.total), totalValue);
        const shareLine = node('div', 'tutorial-results-share');
        const shareValue = node('strong', '', '');
        shareLine.append(node('span', 'sheet-kicker', COPY.tutorialResults.share), shareValue);
        sheet.append(totalLine, shareLine);
        overlay.append(sheet);
        parts = { lines, totalValue, shareValue, total, par };
      }
      if (card.id === 'daily') {
        const calendar = node('div', 'tutorial-calendar');
        const head = node('span', 'tutorial-calendar-head', COPY.tutorialCalendar);
        const under = node('span', 'tutorial-calendar-day', String(CALENDAR_DAY + 1));
        const page = node('span', 'tutorial-calendar-page');
        page.append(node('span', 'tutorial-calendar-day', String(CALENDAR_DAY)));
        const pad = node('div', 'tutorial-calendar-pad');
        pad.append(under, page);
        calendar.append(head, pad);
        const streak = node('div', 'tutorial-streak');
        const streakText = node('strong', '', '');
        streak.append(streakText, node('span', 'tutorial-midnight', COPY.tutorialMidnight));
        overlay.append(calendar, streak);
        parts = { page, streakText };
      }
      parts.tags = new Map();
    }

    // Tags float over scene points; made on first use
    function drawTags(tags = []) {
      for (const tag of tags) {
        let element = parts.tags.get(tag.key);
        if (!element) {
          element = node('span', 'tutorial-tag', tag.text);
          overlay.append(element);
          parts.tags.set(tag.key, element);
        }
        element.hidden = !tag.on;
        element.classList.toggle('is-cost', tag.text.startsWith('-'));
        element.classList.toggle('is-struck', !!tag.struck);
        if (tag.on) place(element, view.project(tag.point));
      }
    }

    function drawCursor(state, size) {
      if (!state) {
        cursor.style.visibility = 'hidden';
        return;
      }
      const point = state.screen ? [state.screen[0] * size[0], state.screen[1] * size[1]] : view.project(state.point);
      cursor.style.visibility = 'visible';
      cursor.classList.toggle('is-pressed', !!state.pressed);
      place(cursor, [point[0] - CURSOR_HOT[0], point[1] - CURSOR_HOT[1]]);
    }

    // Flat cards: results sheet and calendar, drawn from the loop time
    function drawFlat(card, t) {
      if (card.id === 'scoring') {
        parts.lines.forEach((entry, at) => {
          const share = span(t, 300 + at * 450, 650 + at * 450);
          entry.line.classList.toggle('is-on', share > 0);
          entry.amount.textContent = share > 0 ? signed(Math.round(entry.value * share)) : '';
        });
        const totalShare = span(t, 2700, 3300);
        parts.totalValue.textContent = totalShare > 0 ? String(Math.round(parts.total * totalShare)) : '';
        const shareShare = span(t, 3300, 4000);
        parts.shareValue.textContent = shareShare > 0 ? `${Math.round((parts.total / parts.par) * 100 * shareShare)}%` : '';
      }
      if (card.id === 'arcology') parts.steps.forEach((step, at) => step.classList.toggle('is-on', t >= ARCOLOGY_STEP_MS * at));
      if (card.id === 'daily') {
        const turn = span(t, 1000, 1900);
        parts.page.style.transform = `rotateX(${(turn * 100).toFixed(1)}deg)`;
        parts.page.style.opacity = String(1 - span(t, 1700, 1950));
        parts.streakText.textContent = fill(COPY.tutorialStreak, { streak: STREAK_FROM + (t > 2000 ? 1 : 0) });
        parts.streakText.classList.toggle('is-up', t > 2000 && t < 2600);
      }
    }

    function drawScene(out, card) {
      const size = view.size();
      drawCursor(out.cursor, size);
      drawTags(out.tags);
      if (card.id === 'goal') {
        parts.value.textContent = String(out.score);
        parts.fillBar.style.width = `${Math.min(100, (out.score / out.full) * 100).toFixed(1)}%`;
      }
      if (card.id === 'place') parts.tray.classList.toggle('is-lifted', out.tray === 0);
      if (card.id === 'move') parts.undo.classList.toggle('is-on', !!out.undo);
      if (card.id === 'ports') parts.labels.forEach((label, at) => label.classList.toggle('is-on', at < out.shown));
      if (card.id === 'residents') {
        parts.pick.classList.toggle('is-taken', !!out.picked);
        parts.sheet.classList.toggle('is-on', out.card >= 0);
        parts.items.forEach((item, at) => item.classList.toggle('is-lit', out.card > at));
      }
    }

    // Centre of an overlay element, as shares of the stage
    function shareOf(element) {
      if (!element || !element.getBoundingClientRect) return null;
      const box = stage.getBoundingClientRect();
      const rect = element.getBoundingClientRect();
      if (!box.width || !box.height) return null;
      return [(rect.left + rect.width / 2 - box.left) / box.width, (rect.top + rect.height / 2 - box.top) / box.height];
    }

    function anchors() {
      const pick = shareOf(parts.pick);
      const ports = parts.spots ? parts.spots.map(shareOf) : null;
      return { ...(pick ? { pick } : {}), ...(ports && ports.every(Boolean) ? { ports } : {}) };
    }

    function frame(now) {
      const card = TUTORIAL_CARDS[index];
      const t = loopTime(card, now - started, reducedMotion());
      if (hasScene) {
        const out = view.frame(t, anchors());
        if (out) drawScene(out, card);
      } else drawFlat(card, t);
    }

    function loop(now) {
      frame(now);
      frameId = requestAnimationFrame(loop);
    }

    function stop() {
      cancelAnimationFrame(frameId);
      clearInterval(stillTimer);
      frameId = 0;
      stillTimer = 0;
    }

    // Animates while open and shown; still frame under reduced motion
    function run() {
      stop();
      if (!pop.isOpen() || document.hidden) return;
      if (!reducedMotion()) {
        frameId = requestAnimationFrame(loop);
        return;
      }
      let left = STILL_REDRAWS;
      frame(performance.now());
      stillTimer = setInterval(() => {
        frame(performance.now());
        left -= 1;
        if (left <= 0) clearInterval(stillTimer);
      }, STILL_REDRAW_MS);
    }

    function visibility() {
      if (document.hidden) stop();
      else run();
    }
    document.addEventListener('visibilitychange', visibility);

    function go(at) {
      index = Math.max(0, Math.min(TUTORIAL_CARDS.length - 1, at));
      const card = TUTORIAL_CARDS[index];
      const copy = COPY.tutorialCards[card.id];
      title.textContent = copy.title;
      text.textContent = fillTutorial(copy.text);
      back.disabled = index === 0;
      const last = index === TUTORIAL_CARDS.length - 1;
      next.textContent = last ? (inDaily ? COPY.tutorialStartDaily : COPY.tutorialClose) : COPY.tutorialNext;
      dotList.forEach((dot, at) => {
        dot.classList.toggle('is-on', at === index);
        dot.setAttribute('aria-current', at === index ? 'step' : 'false');
      });
      if (!view) view = createView(canvas);
      hasScene = view.show(card.id);
      stage.classList.toggle('is-flat', !hasScene);
      buildOverlay(card);
      if (!hasScene) cursor.style.visibility = 'hidden';
      started = performance.now();
      run();
    }

    go(0);
    next.focus();
    open = { close: pop.close, go, index: () => index };
    return open;
  }

  return {
    show,
    // Opens by itself the first time a Daily starts
    maybeShow({ daily }) {
      if (!tutorialDue({ daily, deviceSeen: readSeen(), accountSeen: !!(api.user() && api.user().tutorialSeen) })) return false;
      show({ inDaily: true });
      return true;
    },
    isOpen: () => !!open,
  };
}
