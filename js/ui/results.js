import { COPY } from './copy.js';
import { causeText, parWords } from './scoretab.js';
import { shareText, shortShareText, dailyNumber } from '../core/puzzleplay.js';
import { applyFrame } from './residentview.js';
import { applicationWaiting } from '../core/application.js';
import { makeEnvelope, setWaiting, swoopEnvelope } from './envelope.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const signed = (value) => (value > 0 ? `+${value}` : String(value));

// Title of the share text, before the share of par
export function shareTitle(game) {
  return game.kind === 'daily' ? `${COPY.resultsShareTitle} ${COPY.puzzleDaily} #${dailyNumber(game.date)}` : `${COPY.resultsShareTitle} ${COPY.puzzleInfinite} ${game.seed}`;
}

const SHARE_DATE = { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }; // date in the short share

// Title of the short share: the Daily's date, or the Infinite seed
export function shortShareTitle(game) {
  return game.kind === 'daily' ? `${COPY.resultsShareTitle} ${COPY.puzzleDaily} ${new Date(`${game.date}T00:00:00Z`).toLocaleDateString('en-US', SHARE_DATE).replace(',', '')}` : `${COPY.resultsShareTitle} ${COPY.puzzleInfinite} ${game.seed}`;
}

// Link shared under the grid: this page without its query
const siteLink = () => `${location.origin}${location.pathname}`;

// Results sheet after Submit: score, breakdown, share grid, Show par
// hooks: recordOf(id), nameOf(id), portrait(record), showPar(), hidePar(), stats(game) as [label, value] pairs,
// loadReward(game) for a Daily's application, openApplication(reward, game, points)
export function setupResults(app, hooks) {
  const query = (selector) => document.querySelector(selector);
  const sheet = query('#results');
  const status = query('#resultsStatus');
  const share = query('#resultsShare');
  const parBar = query('#parBar');
  const parPanel = query('#parPanel');
  let shown = null;

  function residentBlock(resident, evaluation, contributions) {
    const record = hooks.recordOf(resident.id) || resident;
    const item = node('li', 'results-resident');
    const head = node('div', 'results-resident-head');
    const image = node('img', 'resident-portrait');
    image.alt = '';
    image.src = hooks.portrait(record);
    applyFrame(image, record);
    const total = contributions.reduce((sum, entry) => sum + entry.points, 0);
    head.append(image, node('strong', 'results-name', resident.name), node('span', 'results-total', signed(total)));
    item.append(head);
    if (!evaluation || evaluation.home === null) item.append(node('p', 'need-reason', COPY.resultsUnplaced));
    const lines = node('ul', 'results-lines');
    for (const entry of contributions) {
      const line = node('li', `results-line ${entry.points > 0 ? 'is-gain' : entry.points < 0 ? 'is-loss' : ''}`);
      line.append(node('span', '', causeText(entry, hooks.recordOf, hooks.nameOf)), node('span', 'results-value', signed(entry.points)));
      lines.append(line);
    }
    item.append(lines);
    return item;
  }

  // Per-resident breakdown of one report into a list
  function fillResidents(list, report, game) {
    list.replaceChildren();
    const score = report.score;
    const byId = new Map(report.evaluations.map((entry) => [entry.id, entry]));
    for (const resident of game.puzzle.residents) {
      list.append(residentBlock(resident, byId.get(resident.id), score.contributions.filter((entry) => entry.resident === resident.id)));
    }
    // Unused pieces, demolition and site moves, each as one line
    for (const [kind, label] of [['unused', COPY.resultsUnusedLine], ['demolition', COPY.resultsDemolitionLine], ['site-move', COPY.resultsSiteMoveLine]]) {
      const entry = score.contributions.find((item) => item.kind === kind);
      if (!entry) continue;
      const line = node('li', 'results-resident results-unused');
      line.append(node('span', '', `${label} (${entry.count})`), node('span', 'results-value', signed(entry.points)));
      list.append(line);
    }
  }

  // Played, streak, wins and best: the account's when signed in
  function fillStats() {
    const stats = query('#resultsStats');
    stats.replaceChildren();
    for (const [label, value] of hooks.stats(shown.game)) stats.append(node('dt', '', label), node('dd', '', String(value)));
    stats.hidden = stats.children.length === 0;
  }

  function render() {
    const { game, report } = shown;
    const score = report.score;
    query('#resultsPoints').textContent = String(score.points);
    const words = parWords(score.percent);
    query('#resultsPercent').textContent = `${score.percent}% ${COPY.scoreOfPar} (${COPY.resultsPar} ${game.puzzle.par.points})${words ? ` · ${words}` : ''}`;
    fillStats();
    fillResidents(query('#resultsResidents'), report, game);
    share.textContent = shareText({ title: shareTitle(game), residents: game.puzzle.residents, evaluations: report.evaluations, score, par: game.puzzle.par.points, link: siteLink() });
  }

  // A sealed rewards envelope opens the Tenancy Application; its note says when it waits
  const envelope = makeEnvelope();
  envelope.id = 'resultsEnvelope';
  query('#resultsApplication').append(envelope);
  function showReward(reward, game) {
    if (!shown || shown.game !== game) return;
    shown.reward = reward;
    query('#resultsApplication').hidden = !reward;
    setWaiting(envelope, Boolean(reward && applicationWaiting(reward)));
  }

  function open(report, game, note = '') {
    leavePar();
    query('#resultsApplication').hidden = true;
    query('#resultsBreakdown').open = false;
    shown = { report, game, par: null, reward: null };
    if (game.kind === 'daily') hooks.loadReward(game).then((reward) => reward && !shown.reward && showReward(reward, game));
    status.textContent = note;
    render();
    sheet.hidden = false;
    query('#resultsClose').focus();
  }

  // Par mode ends: back to the player's layout
  function leavePar() {
    if (parBar.hidden) return;
    parBar.hidden = true;
    parPanel.hidden = true;
    hooks.hidePar();
  }

  function close() {
    sheet.hidden = true;
    leavePar();
  }

  // New account stats arrived for the shown result
  function refreshStats() {
    if (shown) fillStats();
  }

  query('#resultsClose').addEventListener('click', close);
  // The results go, the envelope flies to the middle and opens into the form
  envelope.addEventListener('click', async () => {
    if (!shown || !shown.reward) return;
    const { reward, game, report } = shown;
    const flight = hooks.reducedMotion && hooks.reducedMotion() ? null : swoopEnvelope(envelope);
    close();
    hooks.openApplication(reward, game, report.score.points, flight ? await flight : null);
  });
  // Share: the short result, Wordle style
  query('#resultsShareButton').addEventListener('click', async () => {
    const { game, report } = shown;
    const text = shortShareText({ title: shortShareTitle(game), percent: report.score.percent, residents: game.puzzle.residents, evaluations: report.evaluations, link: siteLink() });
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = COPY.resultsShared;
    } catch {
      share.textContent = text;
      query('#resultsBreakdown').open = true;
      window.getSelection().selectAllChildren(share);
      status.textContent = COPY.resultsCopyFailed;
    }
  });
  query('#resultsCopy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(share.textContent);
      status.textContent = COPY.resultsCopied;
    } catch {
      // The grid stays selectable when the clipboard is blocked
      query('#resultsBreakdown').open = true;
      window.getSelection().selectAllChildren(share);
      status.textContent = COPY.resultsCopyFailed;
    }
  });
  // Show par: the sheet steps aside, par builds in, its breakdown waits in a side panel
  query('#resultsPar').addEventListener('click', async () => {
    sheet.hidden = true;
    parBar.hidden = false;
    parPanel.hidden = false;
    parPanel.open = true;
    query('#parText').textContent = `${shown.game.puzzle.par.points} ${COPY.scorePts}`;
    query('#parStatus').textContent = COPY.resultsParLoading;
    query('#parResidents').replaceChildren();
    hooks.showPar();
    const current = shown;
    try {
      current.par = current.par || (await hooks.parReport(current.game.puzzle));
    } catch {
      query('#parStatus').textContent = '';
      return;
    }
    if (shown !== current || parBar.hidden) return;
    query('#parStatus').textContent = '';
    fillResidents(query('#parResidents'), current.par, current.game);
  });
  query('#parBack').addEventListener('click', leavePar);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !sheet.hidden) close();
  });
  // Another world or tab closes the sheet and any par on show
  app.modeListeners.push((mode) => {
    if (mode !== 'puzzle' && mode !== 'drawing') close();
  });

  return {
    open,
    close,
    refreshStats,
    showReward,
    // A pick or opening elsewhere updates the shown note
    rewardChanged(reward) {
      if (shown && shown.reward && reward && shown.reward.date === reward.date) showReward(reward, shown.game);
    },
    isOpen: () => !sheet.hidden || !parBar.hidden,
  };
}
