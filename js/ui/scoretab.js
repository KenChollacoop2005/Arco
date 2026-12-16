import { COPY } from './copy.js';
import { POINTS } from '../config.js';
import { traitText } from './residentview.js';
import { scoreChange } from '../core/puzzleplay.js';
import { barShare, barColour, parState, SCORE_BAR_MAX, SCORE_BAR_PAR } from '../core/scorebar.js';
import { confettiPuff } from './confetti.js';

const ROLL_MS = 650; // time for the number to roll to its new value
const FLOAT_MS = 1600; // how long a floating delta stays
const FLOAT_LIMIT = 3; // most floating deltas per change
const FLOAT_STAGGER_PX = 22; // vertical gap between deltas at one spot
const FLOAT_STAGGER_MS = 120; // delay between deltas of one change
const SPARKLE_COUNT = 16; // bits twinkling along a full bar
const SPARKLE_MS = 1400; // one bit's rise and fade
const PAR_CONFETTI = ['#3f9a4f', '#e0b23a', '#8a4fd0', '#1d1e20']; // par burst colours, the bar's own

// Label of one score contribution, for example "Level 3 or higher"
export function causeText(cause, recordOf, nameOf) {
  if (cause.kind === 'unused') return COPY.scoreUnused;
  if (cause.kind === 'demolition') return COPY.scoreDemolition;
  if (cause.kind === 'site-move') return COPY.scoreSiteMove;
  if (cause.kind === 'happy') return COPY.residentHappy;
  if (cause.kind === 'need') return cause.id === 'water' ? COPY.needWater : COPY.needPower;
  const record = recordOf(cause.resident);
  const list = !record ? [] : cause.kind === 'want' ? record.wants : cause.kind === 'hate' ? record.hates : record.dream ? [record.dream] : [];
  const trait = list.find((entry) => entry.id === cause.id) || { id: cause.id };
  return traitText(cause.kind, trait, nameOf);
}

const signed = (value) => (value > 0 ? `+${value}` : String(value));
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));

// Par in words for a share of par: "Par reached", "Par beaten" or nothing
export function parWords(percent) {
  const state = parState(percent);
  return state === 'beaten' ? COPY.parBeaten : state === 'reached' ? COPY.parReached : '';
}

// Score bar over the top bar
// hooks: recordOf(id), nameOf(id), screenOf(resident id) as [x, y] or null
export function setupScoreTab(app, residents, hooks) {
  const tab = document.querySelector('#scoreTab');
  const fillBar = document.querySelector('#scoreFill');
  const cursor = document.querySelector('#scoreCursor');
  const readout = document.querySelector('#scoreReadout');
  const flag = document.querySelector('#scoreFlag');
  const parLabel = document.querySelector('#scoreParLabel');
  const sparkles = document.querySelector('#scoreSparkles');
  const help = document.querySelector('#scoreHelp');
  const rules = document.querySelector('#scoreRules');
  flag.style.left = `${barShare(SCORE_BAR_PAR) * 100}%`;
  // Bits along a full bar, each with its own spot, pace and shade
  for (let index = 0; index < SPARKLE_COUNT; index++) {
    const bit = document.createElement('span');
    bit.className = 'score-sparkle';
    bit.style.setProperty('--x', `${((index + Math.random() * 0.8) / SPARKLE_COUNT) * 100}%`);
    bit.style.setProperty('--delay', `${Math.round(Math.random() * SPARKLE_MS)}ms`);
    bit.style.setProperty('--pace', `${Math.round(SPARKLE_MS * (0.7 + Math.random() * 0.6))}ms`);
    bit.style.setProperty('--shade', `${Math.round(Math.random() * 60)}%`);
    sparkles.append(bit);
  }
  // Every way to gain and lose points, from the fixed table
  document.querySelector('#scoreRuleList').replaceChildren(...Object.entries(COPY.scoreRules).map(([key, text]) => {
    const item = document.createElement('li');
    const value = document.createElement('span');
    value.className = `score-rule-value ${POINTS[key] > 0 ? 'is-gain' : 'is-loss'}`;
    value.textContent = signed(POINTS[key]);
    item.append(value, ` ${text}`);
    return item;
  }));
  const setHelp = (open) => {
    rules.hidden = !open;
    help.setAttribute('aria-expanded', String(open));
  };
  help.addEventListener('click', () => setHelp(rules.hidden));
  document.addEventListener('pointerdown', (event) => {
    if (!rules.hidden && !tab.contains(event.target)) setHelp(false);
  });
  let shownPuzzle = null;
  let last = null;
  let value = 0;
  let points = 0;
  let frame = 0;

  // Fill, colour, cursor and readout for a share of par and its points
  function setNumber(percent, pointsNow = points) {
    value = percent;
    points = pointsNow;
    const share = barShare(percent);
    fillBar.style.width = `${share * 100}%`;
    fillBar.style.background = barColour(percent);
    cursor.style.left = `${share * 100}%`;
    cursor.style.setProperty('--share', share.toFixed(4));
    const shown = Math.round(percent);
    readout.textContent = fill(COPY.scoreReadout, { points: Math.round(pointsNow), percent: shown });
    const words = parWords(shown);
    readout.setAttribute('aria-label', fill(COPY.scoreReadoutLabel, { points: Math.round(pointsNow), percent: shown }) + (words ? `, ${words}` : ''));
    tab.classList.toggle('is-full', percent >= SCORE_BAR_MAX);
  }

  // Fill grows from where it is to the target
  function roll(target, targetPoints) {
    cancelAnimationFrame(frame);
    if (app.reducedMotion) {
      setNumber(target, targetPoints);
      return;
    }
    const [from, fromPoints] = [value, points];
    const start = performance.now();
    const step = (now) => {
      const share = Math.min(1, (now - start) / ROLL_MS);
      const eased = 1 - (1 - share) ** 3;
      setNumber(from + (target - from) * eased, fromPoints + (targetPoints - fromPoints) * eased);
      if (share < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  // A small burst from the par flag when the score climbs past par
  function parBurst() {
    const box = flag.getBoundingClientRect();
    confettiPuff(box.left + box.width / 2, box.top + box.height * 0.2, PAR_CONFETTI);
  }

  function floatAt(change, index, point) {
    const label = document.createElement('p');
    label.className = `score-float ${change.delta > 0 ? 'is-gain' : 'is-loss'}`;
    label.textContent = `${signed(change.delta)} ${causeText(change, hooks.recordOf, hooks.nameOf)}`;
    label.style.left = `${point[0]}px`;
    label.style.top = `${point[1] - index * FLOAT_STAGGER_PX}px`;
    label.style.animationDelay = `${index * FLOAT_STAGGER_MS}ms`;
    label.style.animationDuration = `${FLOAT_MS}ms`;
    document.body.append(label);
    label.addEventListener('animationend', () => label.remove());
  }

  // Deltas float up from each cause's home, or under the tab
  function floatChanges(changes) {
    const box = tab.getBoundingClientRect();
    const fallback = [box.left + box.width / 2, box.bottom + FLOAT_STAGGER_PX];
    const counts = new Map();
    for (const change of changes.slice(0, FLOAT_LIMIT)) {
      const point = (change.resident && hooks.screenOf(change.resident)) || fallback;
      const key = point.join(',');
      counts.set(key, (counts.get(key) || 0) + 1);
      floatAt(change, counts.get(key) - 1, point);
    }
  }

  function render() {
    const report = residents.report();
    const puzzle = app.puzzle;
    // Only on the Puzzle tab, for a puzzle with a par; the par layout on show never moves the player's counter
    tab.hidden = !puzzle || !puzzle.par || app.mode !== 'puzzle';
    if (tab.hidden) setHelp(false);
    if (app.showingPar || (puzzle && app.mode !== 'puzzle')) return;
    if (!puzzle || !puzzle.par) {
      shownPuzzle = null;
      last = null;
      return;
    }
    parLabel.textContent = fill(COPY.scoreParFlag, { points: puzzle.par.points });
    if (!report || report.puzzle !== puzzle || !report.score) {
      if (shownPuzzle !== puzzle) {
        cancelAnimationFrame(frame);
        setNumber(0, 0);
        setHelp(false);
      }
      return;
    }
    const score = report.score;
    tab.classList.toggle('is-invalid', !report.valid);
    // A new puzzle shows its score without fanfare
    if (shownPuzzle !== puzzle || !last) {
      shownPuzzle = puzzle;
      last = score;
      cancelAnimationFrame(frame);
      setNumber(score.percent, score.points);
      return;
    }
    const change = scoreChange(last, score);
    const crossed = last.percent < SCORE_BAR_PAR && score.percent >= SCORE_BAR_PAR;
    last = score;
    if (change.total === 0 && change.changes.length === 0) return;
    if (change.total !== 0) roll(score.percent, score.points);
    if (crossed) parBurst();
    floatChanges(change.changes.filter((item) => item.delta !== 0));
  }

  residents.onChange(render);
  app.modeListeners.push(render);
  render();
  return { render };
}
