import { COPY } from './copy.js';
import { dailyNumber } from '../core/puzzleplay.js';
import { emptyLoad, advanceLoad, loadShare, loadReady, triesShare } from '../core/loadprogress.js';

const DATE_FORMAT = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }; // card date
const PERCENT = 100; // bar width scale

// Loading card for a Daily or Infinite puzzle: name, date, par, residents, a real progress bar, Start once ready
// hooks: warm() -> Promise when shaders are compiled
export function setupLoadingCard(hooks) {
  const query = (selector) => document.querySelector(selector);
  const card = query('#loadingCard');
  const name = query('#loadingName');
  const when = query('#loadingWhen');
  const par = query('#loadingPar');
  const residents = query('#loadingResidents');
  const fill = query('#loadingFill');
  const bar = query('#loadingBar');
  const status = query('#loadingStatus');
  const start = query('#loadingStart');
  let state = emptyLoad();
  let open = false;
  let onPuzzleTab = true;
  let puzzle = null;
  let token = 0;

  function render() {
    const share = loadShare(state);
    fill.style.width = `${Math.round(share * PERCENT)}%`;
    bar.setAttribute('aria-valuenow', String(Math.round(share * PERCENT)));
    const ready = loadReady(state);
    start.disabled = !ready;
    status.textContent = ready ? COPY.loadingReady : state.puzzle < 1 ? COPY.loadingPuzzle : state.structure < 1 ? COPY.loadingStructure : COPY.loadingShaders;
  }

  function update(stage, share) {
    if (!open) return;
    state = advanceLoad(state, stage, share);
    render();
  }

  // Shown only while a puzzle waits for Start and the Puzzle tab is up
  const place = () => {
    card.hidden = !(open && onPuzzleTab);
  };

  function close() {
    open = false;
    place();
  }

  start.addEventListener('click', close);

  return {
    // A puzzle starts loading: blank card, shaders warm alongside
    open(kind) {
      open = true;
      puzzle = null;
      state = emptyLoad();
      const mine = ++token;
      name.textContent = kind === 'infinite' ? COPY.puzzleInfinite : COPY.puzzleNumber;
      when.textContent = kind === 'infinite' ? COPY.puzzleInfinite : '';
      par.textContent = '';
      residents.textContent = '';
      place();
      render();
      if (onPuzzleTab) start.focus({ preventScroll: true });
      hooks.warm().then(() => {
        if (mine === token) update('shaders', 1);
      });
    },
    // Failed tries so far while generating
    tries(count) {
      update('puzzle', triesShare(count));
    },
    // The puzzle arrived: fill in its name, date, par and residents
    arrived(game) {
      if (!open) return;
      puzzle = game.puzzle;
      if (game.kind === 'infinite') {
        name.textContent = COPY.puzzleInfinite;
        when.textContent = COPY.puzzleInfinite;
      } else {
        name.textContent = `${COPY.puzzleNumber} #${dailyNumber(game.date)}`;
        when.textContent = game.date ? new Date(game.date + 'T00:00:00Z').toLocaleDateString('en-US', DATE_FORMAT) : '';
      }
      par.textContent = `${COPY.loadingPar} ${puzzle.par.points}`;
      residents.textContent = `${puzzle.residents.length} ${COPY.puzzleResidents}`;
      update('puzzle', 1);
    },
    // The puzzle's structure is built and analysed
    built(shown) {
      if (open && puzzle && shown === puzzle) update('structure', 1);
    },
    failed() {
      close();
    },
    close,
    // Other tabs hide the card; back on Puzzle it shows again until Start
    setTab(isPuzzle) {
      onPuzzleTab = isPuzzle;
      place();
    },
    isOpen: () => open,
  };
}
