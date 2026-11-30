import { parseRoute } from '../core/route.js';

// Hash pages over the app: #player=000-002, #boards, #settings, #friends; one at a time, closing clears the hash
export function setupPages({ profile, boards, settings = null, friends = null, onOpen }) {
  const views = { player: profile, boards, settings, friends };
  let open = null;

  function apply() {
    const found = parseRoute(location.hash);
    const route = found && views[found.view] ? found : null;
    const next = route ? route.view : null;
    if (open && open !== next) views[open].hide();
    open = next;
    document.body.classList.toggle('has-sheet', !!route);
    if (!route) return;
    onOpen();
    views[route.view].show(route);
  }

  function close() {
    history.replaceState(null, '', location.pathname + location.search);
    apply();
  }

  window.addEventListener('hashchange', apply);
  // While a sheet is open the app's keys stay off; Esc closes the sheet
  window.addEventListener('keydown', (event) => {
    if (!open) return;
    event.stopPropagation();
    if (event.key === 'Escape') close();
  }, true);
  return { apply, close };
}
