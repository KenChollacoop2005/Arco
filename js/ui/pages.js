import { parseRoute } from '../core/route.js';

// Hash pages over the app: #player=000-002 and #boards; closing clears the hash
export function setupPages({ profile, boards, onOpen }) {
  let open = null;

  function apply() {
    const route = parseRoute(location.hash);
    const next = route ? route.view : null;
    if (open && open !== next) (open === 'player' ? profile : boards).hide();
    open = next;
    document.body.classList.toggle('has-sheet', !!route);
    if (!route) return;
    onOpen();
    (route.view === 'player' ? profile : boards).show(route);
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
