// Left column drawers share the column's height and scroll inside themselves
import { DRAWER_CARD_MIN_PX, DRAWER_CARD_TIGHT_PX } from '../config.js';

const ROUND_SLACK_PX = 1; // room held back for sub-pixel rounding

// Runs a re-render and puts each scroller back where it was, so a list never jumps to the top
export function keepScroll(scrollers, work) {
  const kept = scrollers.filter(Boolean).map((element) => [element, element.scrollTop]);
  const result = work();
  for (const [element, top] of kept) if (element.scrollTop !== top) element.scrollTop = top;
  return result;
}

// Heights for drawers sharing room: mins first, then a fair share each, unused share goes to the rest
export function shareHeights(room, needs, mins = needs.map(() => 0)) {
  const floors = needs.map((need, index) => Math.min(need, mins[index]));
  const fixed = new Set();
  for (;;) {
    const heights = needs.map((need, index) => (fixed.has(index) ? floors[index] : 0));
    let left = Math.max(0, room - heights.reduce((sum, height) => sum + height, 0));
    let open = needs.map((need, index) => index).filter((index) => !fixed.has(index));
    while (open.length) {
      const fair = left / open.length;
      const small = open.filter((index) => needs[index] <= fair);
      if (small.length === 0) {
        for (const index of open) heights[index] = fair;
        break;
      }
      for (const index of small) {
        heights[index] = needs[index];
        left -= needs[index];
      }
      open = open.filter((index) => !small.includes(index));
    }
    const short = heights.map((height, index) => index).filter((index) => !fixed.has(index) && heights[index] < floors[index]);
    if (short.length === 0) return heights;
    for (const index of short) fixed.add(index);
  }
}

// Card width that fits a list into its share: shrinks each row, never under the minimum
export function cardWidth({ natural, need, share, rows, min = DRAWER_CARD_MIN_PX }) {
  if (need <= share || rows <= 0 || natural <= min) return natural;
  return Math.max(min, natural - (need - share) / rows);
}

const bodyOf = (drawer) => drawer.querySelector(':scope > .drawer-body');
const shown = (element) => !element.hidden && element.getClientRects().length > 0; // offsetParent is null for the fixed column

// Keeps the named drawers of a column inside it; keepRow drawers always show a full row; squeeze lists in fixed boxes give up room too; returns refit()
export function setupDrawerFit(column, selectors, { keepRow = selectors, keepCard = [], squeeze = [] } = {}) {
  let queued = false;
  let fitting = false;

  function reset(drawer) {
    const body = bodyOf(drawer);
    if (body) body.style.maxHeight = '';
    for (const list of drawer.querySelectorAll('.cards')) list.style.gridTemplateColumns = '';
  }

  // Natural card layout of a drawer: width, height, rows and where the first row starts
  function cardsOf(drawer) {
    const list = drawer.querySelector('.cards');
    const cards = list ? [...list.children].filter((card) => card.offsetParent !== null) : [];
    if (cards.length === 0) return null;
    const first = cards[0];
    const rows = new Set(cards.map((card) => card.offsetTop)).size;
    return { list, width: first.offsetWidth, height: first.offsetHeight, rows, top: first.offsetTop };
  }

  function fit() {
    queued = false;
    if (fitting || !shown(column)) return;
    fitting = true;
    const pane = [...column.children].find((child) => child.classList.contains('mode-pane') && shown(child)) || column;
    const drawers = selectors.map((selector) => column.querySelector(selector)).filter((drawer) => drawer && pane.contains(drawer) && shown(drawer));
    const scrolled = drawers.map((drawer) => (bodyOf(drawer) ? bodyOf(drawer).scrollTop : 0));
    drawers.forEach(reset);
    const open = drawers.filter((drawer) => drawer.open && bodyOf(drawer));
    // Squeezed lists start at their own cap (data-cap-px) or full height
    const lists = squeeze.flatMap((selector) => [...pane.querySelectorAll(selector)]).filter(shown);
    for (const list of lists) list.style.maxHeight = list.dataset.capPx ? `${list.dataset.capPx}px` : '';
    if (open.length > 0) {
      const style = getComputedStyle(column);
      const paneGap = parseFloat(getComputedStyle(pane).rowGap) || 0;
      const parts = [...pane.children].filter(shown);
      const fixed = parts.reduce((sum, part) => sum + (open.includes(part) ? part.offsetHeight - bodyOf(part).offsetHeight : part.offsetHeight), 0);
      const listNeeds = lists.map((list) => list.offsetHeight);
      const listMins = lists.map((list) => Math.min(list.offsetHeight, list.firstElementChild ? list.firstElementChild.offsetHeight : 0));
      const room = column.clientHeight - ROUND_SLACK_PX - (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0) - fixed + listNeeds.reduce((sum, need) => sum + need, 0) - paneGap * Math.max(0, parts.length - 1);
      const layouts = open.map(cardsOf);
      const needs = open.map((drawer) => bodyOf(drawer).scrollHeight);
      const minsAt = (floor) => open.map((drawer, index) => {
        const cards = layouts[index];
        const whole = keepCard.some((selector) => drawer.matches(selector)); // keeps one full card plus header
        if (!cards || (!whole && !keepRow.some((selector) => drawer.matches(selector)))) return 0;
        const bottom = parseFloat(getComputedStyle(bodyOf(drawer)).paddingBottom) || 0;
        const shrink = whole && floor === DRAWER_CARD_MIN_PX ? 0 : Math.max(0, cards.width - floor);
        return cards.top - bodyOf(drawer).offsetTop + cards.height - shrink + bottom;
      });
      const total = (heights) => heights.reduce((sum, height) => sum + height, 0);
      // Short windows: cards shrink further rather than cut a drawer's first row
      const tight = total(minsAt(DRAWER_CARD_MIN_PX)) + total(listMins) > room;
      const floor = tight ? DRAWER_CARD_TIGHT_PX : DRAWER_CARD_MIN_PX;
      const mins = minsAt(floor);
      // When tight, squeezed lists give up their room first
      const shared = shareHeights(room, [...needs, ...(tight ? listMins : listNeeds)], [...mins, ...listMins]);
      const heights = shared.slice(0, open.length);
      // A squeezed list scrolls inside itself
      lists.forEach((list, index) => {
        const height = shared[open.length + index];
        const squeezed = height < listNeeds[index] - 1;
        if (squeezed) list.style.maxHeight = `${Math.floor(height)}px`;
        list.classList.toggle('is-squeezed', squeezed);
      });
      open.forEach((drawer, index) => {
        const body = bodyOf(drawer);
        const cards = layouts[index];
        if (cards && needs[index] > heights[index]) {
          const width = cardWidth({ natural: cards.width, need: needs[index], share: heights[index], rows: cards.rows, min: floor });
          if (width < cards.width) cards.list.style.gridTemplateColumns = `repeat(auto-fill, ${Math.floor(width)}px)`;
        }
        if (body.scrollHeight > heights[index] + 1) body.style.maxHeight = `${Math.floor(heights[index])}px`;
      });
    }
    drawers.forEach((drawer, index) => {
      if (bodyOf(drawer) && scrolled[index]) bodyOf(drawer).scrollTop = scrolled[index];
    });
    fitting = false;
  }

  const refit = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(fit);
  };
  if (typeof ResizeObserver === 'function') new ResizeObserver(refit).observe(column);
  if (typeof MutationObserver === 'function') {
    new MutationObserver(refit).observe(column, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'hidden'] });
    new MutationObserver(refit).observe(document.body, { attributes: true, attributeFilter: ['data-mode', 'class'] });
  }
  window.addEventListener('resize', refit);
  column.addEventListener('toggle', refit, true);
  refit();
  return refit;
}
