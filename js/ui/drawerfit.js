// Left column drawers share the column's height and scroll inside themselves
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

// Drawer minimums that fit the room: a kept card gives way to its tools first, then all shrink alike, so the column never overflows
export function fitFloors(room, mins, listMins = [], toolsOnly = mins.map(() => null)) {
  const total = (heights) => heights.reduce((sum, height) => sum + height, 0);
  let floors = [...mins];
  if (total(floors) + total(listMins) > room) floors = floors.map((min, index) => (toolsOnly[index] === null ? min : Math.min(min, toolsOnly[index])));
  const left = Math.max(0, room - total(listMins));
  const sum = total(floors);
  return sum > left && sum > 0 ? floors.map((min) => (min * left) / sum) : floors;
}

const bodyOf = (drawer) => drawer.querySelector(':scope > .drawer-body');
const shown = (element) => !element.hidden && element.getClientRects().length > 0; // offsetParent is null for the fixed column

// Keeps the named drawers of a column inside it; keepRow drawers always show a full row; squeeze lists in fixed boxes give up room too; returns refit()
// equal: drawers that share their room evenly when open together
export function setupDrawerFit(column, selectors, { keepRow = selectors, keepCard = [], squeeze = [], equal = [] } = {}) {
  let queued = false;
  let fitting = false;

  function reset(drawer) {
    const body = bodyOf(drawer);
    if (body) body.style.maxHeight = '';
    if (body) body.style.height = '';
  }

  // Card layout of a drawer: card height and where the first row starts
  function cardsOf(drawer) {
    const list = drawer.querySelector('.cards');
    const cards = list ? [...list.children].filter((card) => card.offsetParent !== null) : [];
    if (cards.length === 0) return null;
    const first = cards[0];
    return { height: first.offsetHeight, top: first.offsetTop };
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
      // A squeezed list keeps its own least room (data-min-px), else one line
      const listMins = lists.map((list) => Math.min(list.offsetHeight, list.dataset.minPx ? Number(list.dataset.minPx) : list.firstElementChild ? list.firstElementChild.offsetHeight : 0));
      const room = column.clientHeight - ROUND_SLACK_PX - (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0) - fixed + listNeeds.reduce((sum, need) => sum + need, 0) - paneGap * Math.max(0, parts.length - 1);
      const layouts = open.map(cardsOf);
      const needs = open.map((drawer) => bodyOf(drawer).scrollHeight);
      // Cards never change size: a drawer keeps its header and first row, then scrolls
      const mins = open.map((drawer, index) => {
        const cards = layouts[index];
        const whole = keepCard.some((selector) => drawer.matches(selector)); // keeps one full card plus header
        if (!cards || (!whole && !keepRow.some((selector) => drawer.matches(selector)))) return 0;
        const bottom = parseFloat(getComputedStyle(bodyOf(drawer)).paddingBottom) || 0;
        return cards.top - bodyOf(drawer).offsetTop + cards.height + bottom;
      });
      const total = (heights) => heights.reduce((sum, height) => sum + height, 0);
      const tight = total(mins) + total(listMins) > room;
      const floors = fitFloors(room, mins, listMins, open.map((drawer, index) => (layouts[index] && keepCard.some((selector) => drawer.matches(selector)) ? layouts[index].top - bodyOf(drawer).offsetTop : null)));
      // When tight, squeezed lists give up their room first
      const shared = shareHeights(room, [...needs, ...(tight ? listMins : listNeeds)], [...floors, ...listMins]);
      const heights = shared.slice(0, open.length);
      // Equal drawers split their combined room, never past the larger one's content
      const pair = open.map((drawer, index) => index).filter((index) => equal.some((selector) => open[index].matches(selector)));
      if (pair.length > 1) {
        const even = Math.min(pair.reduce((sum, index) => sum + heights[index], 0) / pair.length, Math.max(...pair.map((index) => needs[index])));
        for (const index of pair) {
          heights[index] = even;
          bodyOf(open[index]).style.height = `${Math.floor(even)}px`;
        }
      }
      // A squeezed list scrolls inside itself
      lists.forEach((list, index) => {
        const height = shared[open.length + index];
        const squeezed = height < listNeeds[index] - 1;
        if (squeezed) list.style.maxHeight = `${Math.floor(height)}px`;
        list.classList.toggle('is-squeezed', squeezed);
      });
      open.forEach((drawer, index) => {
        const body = bodyOf(drawer);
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

// True when a box scrolls: its content is taller than it
export const overflows = (box) => box.scrollHeight - box.clientHeight > 1;

// A column that scrolls takes the pointer, so its scrollbar scrolls and never moves the camera
export function grabScrollbar(column) {
  if (!column) return;
  const mark = () => column.classList.toggle('is-scrolling', overflows(column));
  mark();
  if (typeof ResizeObserver === 'function') {
    const sizes = new ResizeObserver(mark);
    sizes.observe(column);
    for (const child of column.children) sizes.observe(child);
  }
  if (typeof MutationObserver === 'function') {
    new MutationObserver(mark).observe(column, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'hidden', 'class', 'style'] });
    new MutationObserver(mark).observe(document.body, { attributes: true, attributeFilter: ['data-mode', 'class'] });
  }
  if (typeof window !== 'undefined') window.addEventListener('resize', mark);
}
