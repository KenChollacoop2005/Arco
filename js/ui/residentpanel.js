import { renderResidentCards, renderResidentDetail } from './residentview.js';
import { portraitOf, cardPortraitOf, accentCss } from './portrait.js';
import { occupantsOf, roomIn } from '../core/roster.js';
import { figureKey } from '../core/figure.js';
import { isHome } from '../core/residents.js';
import { traitFocus } from '../core/focus.js';
import { STATE_NORMAL, STATE_SELECTED, STATE_ROOM, STATE_FULL } from '../render/materials.js';
import { COPY } from './copy.js';
import { FAMILIES } from '../core/catalog.js';
import { confirmAt } from './confirm.js';
import { setupResidentFilters } from './residentfilters.js';
import { keepScroll } from './drawerfit.js';

const TYPING_TAGS = ['INPUT', 'TEXTAREA', 'SELECT']; // keys go to these instead

// Residents box on the left, Resident drawer on the right
// hooks: select(module id), face(module id), idAt(event), setState(id, state), canvas, carry(record), drop(), save(record)
// extraOf(record): {rent, perks} for the open world, or null
// Arcology: traitsOf(record) -> {perk, like}, frame(module id), clearAll() -> status text
// Owned residents newest first: by when they were collected, then later in the server's order first
export const newestFirst = (list) => list.map((record, index) => [record, index]).sort((first, second) => (second[0].collected || 0) - (first[0].collected || 0) || second[1] - first[1]).map(([record]) => record);

export function setupResidentPanel(app, residents, hooks) {
  const query = (selector) => document.querySelector(selector);
  const box = query('#residentsDrawer');
  const list = query('#residentCards');
  const count = query('#residentsCount');
  const drawer = query('#residentPanel');
  const detail = query('#residentDetail');
  const nav = query('#residentNav');
  const page = query('#residentPage');
  const moveButton = query('#residentMove');
  const backButton = query('#residentBack');
  const status = query('#residentStatus');
  const tools = query('#residentTools');
  // Amenities chips under Water and Power: off by default, kept until the page reloads
  const amenitiesButton = query('#residentAmenities');
  let amenitiesShown = false;
  if (amenitiesButton) amenitiesButton.addEventListener('click', () => {
    amenitiesShown = !amenitiesShown;
    renderDrawer();
  });
  const records = () => residents.list();
  const recordOf = (id) => records().find((entry) => entry.id === id) || null;
  // A piece by its family's name, for a hate's trigger line
  const pieceName = (id) => {
    const instance = (app.structure ? app.structure.modules : []).find((item) => item.id === id);
    return instance && FAMILIES[instance.family] ? FAMILIES[instance.family].label : String(id);
  };
  const nameOf = (id) => {
    const record = recordOf(id);
    return record ? record.name : id;
  };
  const portrait = (record) => portraitOf(figureKey(record), residents.figureOf(record));
  const cardPortrait = (record) => cardPortraitOf(figureKey(record), residents.figureOf(record));
  const accentOf = (record) => accentCss(residents.figureOf(record).params.accent);
  const housemates = (record) => (record.home === null ? [record] : occupantsOf(records(), record.home));
  let pressed = null;
  let placing = null;
  const boxStatus = query('#residentsStatus');
  // A guided run may refuse picking up, housing or moving someone
  const allowed = (action) => !hooks.allow || hooks.allow(action);
  const peek = document.createElement('p');
  peek.className = 'score-peek';
  peek.hidden = true;
  document.body.append(peek);

  // The Arcology tray narrows by name, rarity and tick boxes; other worlds show everyone
  const filters = setupResidentFilters(query('#residentFilters'), { onChange: () => renderBox() });
  const arcology = () => app.mode === 'arcology' && !!hooks.traitsOf;
  function shownRecords() {
    if (!arcology()) return records();
    // Newest first in every filter, like the Collection; the server sends oldest first
    const kept = newestFirst(filters.apply(records(), hooks.traitsOf));
    return kept.map((record) => (record.home !== null ? { ...record, deployed: true } : record));
  }

  // The card list, the drawer body and the left column all keep their scroll through a re-render
  const scrollers = () => [box.querySelector('.drawer-body'), box.closest('.column')];
  function renderBox() {
    keepScroll(scrollers(), drawBox);
  }
  function drawBox() {
    // In the sandbox the box shows once someone exists
    box.hidden = records().length === 0;
    const shown = shownRecords();
    count.textContent = records().length === 0 ? '' : arcology() && filters.filtering() ? `${shown.length} / ${records().length}` : String(records().length);
    renderResidentCards(list, shown, { evaluationOf: residents.evaluation, portrait: cardPortrait, accentOf, nameOf, onPress: press, onDrag: drag, pressedId: pressed, shownId: residents.selected(), extraOf: hooks.extraOf || null, meterShown: !arcology(), pieceName });
  }

  function renderDrawer() {
    const record = recordOf(residents.selected());
    drawer.hidden = !record;
    if (!record) return;
    const mates = housemates(record);
    const index = mates.findIndex((mate) => mate.id === record.id);
    for (const button of nav.querySelectorAll('button')) button.disabled = mates.length < 2;
    page.textContent = `${index + 1} ${COPY.residentOf} ${mates.length}`;
    const extra = hooks.extraOf ? hooks.extraOf(record) : null;
    if (amenitiesButton) amenitiesButton.setAttribute('aria-pressed', String(amenitiesShown));
    renderResidentDetail(detail, record, residents.evaluation(record.id), { portrait, nameOf, home: residents.homeOf(record.id), actions: tools, extra: extra ? { ...extra, servedShown: amenitiesShown } : null, pieceName });
    moveButton.disabled = record.home === null || !!placing;
    backButton.disabled = record.home === null || !!placing;
    // Daily residents join the Collection only through the server's offers
    query('#residentSave').hidden = (app.mode === 'puzzle' && app.world === 'daily') || app.mode === 'arcology' || !!app.tutorial;
  }

  function render() {
    renderBox();
    renderDrawer();
  }

  // Same as clicking their home: select it, open the drawer, turn the camera
  function open(record) {
    status.textContent = '';
    residents.select(record.id);
    if (record.home === null) return;
    hooks.select(record.home);
    // In the Arcology the camera frames their home
    if (app.mode === 'arcology' && hooks.frame) hooks.frame(record.home);
    else hooks.face(record.home);
  }

  const modulesNow = () => (app.structure ? app.structure.modules : []);
  // The open world's room rule when it has one (wards, packed rooms), else plain capacity
  const roomy = (instance, id) => {
    if (!isHome(instance)) return false;
    const moving = records().find((record) => record.id === id);
    const ruled = hooks.fits && moving ? hooks.fits(instance, [...occupantsOf(records(), instance.id).filter((record) => record.id !== id), moving]) : null;
    return ruled === null ? roomIn(instance, records(), id) > 0 : ruled;
  };

  // Homes with room glow green, everything else greys out
  function glow(id) {
    for (const instance of modulesNow()) hooks.setState(instance.id, id === null ? (app.selection.includes(instance.id) ? STATE_SELECTED : STATE_NORMAL) : roomy(instance, id) ? STATE_ROOM : STATE_FULL);
  }

  // Starts placing (from a card) or moving (from the drawer) one resident
  function start(record, mode, quiet = false) {
    if (placing) stop();
    // A click carries the figure on the cursor; a drag shows the card instead
    placing = { id: record.id, mode, previews: null, raw: 0, structure: app.structure, carried: !quiet && !!hooks.carry };
    pressed = mode === 'place' ? record.id : null;
    boxStatus.textContent = mode === 'place' ? COPY.residentPlacing : '';
    status.textContent = mode === 'move' ? COPY.residentMoving : '';
    glow(record.id);
    if (placing.carried) hooks.carry(record);
    // A drag keeps its card in place; the list redraws after the drop
    if (quiet) for (const card of list.children) card.setAttribute('aria-pressed', String(card.dataset.id === record.id));
    else render();
    const homes = modulesNow().filter((instance) => roomy(instance, record.id)).map((instance) => instance.id);
    const current = placing;
    residents.preview(record.id, homes).then((report) => {
      if (placing !== current || !report) return;
      placing.previews = report.previews;
      placing.raw = report.raw;
    }, () => {});
  }

  function stop() {
    if (!placing) return;
    if (placing.carried && hooks.drop) hooks.drop();
    placing = null;
    pressed = null;
    peek.hidden = true;
    glow(null);
  }

  function cancel() {
    if (!placing) return;
    stop();
    boxStatus.textContent = '';
    status.textContent = '';
    render();
  }

  // A click on a module while placing; true when it was used
  function click(id) {
    if (!placing) return false;
    const instance = modulesNow().find((candidate) => candidate.id === id);
    if (!instance) {
      if (placing.mode === 'place') cancel();
      return true;
    }
    if (!roomy(instance, placing.id)) {
      (placing.mode === 'place' ? boxStatus : status).textContent = COPY.residentNoRoom;
      return true;
    }
    if (!allowed({ kind: 'house', resident: placing.id, home: id })) return true;
    const record = recordOf(placing.id);
    stop();
    boxStatus.textContent = '';
    // Only a move that happened is reported
    if (!residents.assign(record.id, id)) return true;
    status.textContent = '';
    residents.select(record.id);
    hooks.select(id);
    return true;
  }

  // Change in points if the resident moved in here
  function hover(event) {
    if (!placing) return;
    const id = hooks.idAt(event);
    const instance = modulesNow().find((candidate) => candidate.id === id);
    const value = placing.previews && instance && roomy(instance, placing.id) ? placing.previews[id] : undefined;
    peek.hidden = value === undefined;
    if (value === undefined) return;
    const change = value - placing.raw;
    peek.textContent = change > 0 ? `+${change}` : String(change);
    peek.className = `score-peek${change > 0 ? ' is-gain' : change < 0 ? ' is-loss' : ''}`;
    peek.style.left = `${event.clientX}px`;
    peek.style.top = `${event.clientY}px`;
  }

  function press(record) {
    if (placing && placing.mode === 'place' && placing.id === record.id) {
      cancel();
      return;
    }
    if (record.home === null) {
      residents.select(record.id);
      if (allowed({ kind: 'pick-resident', resident: record.id, quiet: true })) start(record, 'place'); // quiet: the select alone may be the step
      return;
    }
    cancel();
    open(record);
  }

  // Dragging an unplaced card starts placing without redrawing the list
  function drag(record) {
    if (record.home !== null || !allowed({ kind: 'pick-resident', resident: record.id })) return;
    start(record, 'place', true);
  }

  // New resident from the Build drawer joins the box
  query('#newResident').addEventListener('click', () => {
    const record = residents.roll();
    box.open = true;
    boxStatus.textContent = `${record.name} ${COPY.newResidentAdded}`;
  });
  // Clear asks first, beside the pointer (at the button from the keyboard), then every deployed resident goes back in the tray
  const clearButton = query('#residentsClear');
  clearButton.addEventListener('click', async (event) => {
    if (placing || !hooks.clearAll || document.body.dataset.mode !== 'arcology' || !residents.list().some((record) => record.home !== null)) return;
    const at = event.detail > 0 ? { x: event.clientX, y: event.clientY } : clearButton;
    if (!(await confirmAt(at, COPY.confirmClearResidents, COPY.clear)) || placing) return;
    boxStatus.textContent = hooks.clearAll();
  });
  query('#residentSave').addEventListener('click', () => {
    const record = recordOf(residents.selected());
    if (record) status.textContent = hooks.save(record);
  });

  // Back to tray: unplaced again, in the Residents box
  backButton.addEventListener('click', () => {
    const record = recordOf(residents.selected());
    if (!record || record.home === null || placing || !allowed({ kind: 'unhouse', resident: record.id })) return;
    const home = record.home;
    if (!residents.assign(record.id, null)) return;
    status.textContent = '';
    boxStatus.textContent = `${record.name} ${COPY.residentBackDone}`;
    showHomeAfter(home);
  });
  moveButton.addEventListener('click', () => {
    const record = recordOf(residents.selected());
    if (record && record.home !== null && allowed({ kind: 'move-resident', resident: record.id })) start(record, 'move');
  });
  hooks.canvas.addEventListener('pointermove', hover);
  hooks.canvas.addEventListener('pointerleave', () => {
    peek.hidden = true;
  });
  // Cards dragged onto a home place there
  hooks.canvas.addEventListener('dragover', (event) => {
    if (!placing) return;
    event.preventDefault();
    hover(event);
  });
  hooks.canvas.addEventListener('drop', (event) => {
    if (!placing) return;
    event.preventDefault();
    click(hooks.idAt(event));
  });
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !placing || TYPING_TAGS.includes(event.target.tagName)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    cancel();
  }, true);
  // Right-click puts a carried resident back where they came from
  window.addEventListener('contextmenu', (event) => {
    if (!placing) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    cancel();
  }, true);
  // A moved resident pressed back onto the residents tray leaves their home
  function toTray() {
    const record = recordOf(placing.id);
    if (record && !allowed({ kind: 'unhouse', resident: record.id })) {
      cancel();
      return;
    }
    stop();
    status.textContent = '';
    const home = record ? record.home : null;
    if (!record || !residents.assign(record.id, null)) {
      render();
      return;
    }
    boxStatus.textContent = `${record.name} ${COPY.residentBackDone}`;
    showHomeAfter(home);
  }
  // After a return the drawer shows a housemate left behind, else closes
  function showHomeAfter(home) {
    const left = home === null ? [] : occupantsOf(records(), home);
    residents.select(left.length > 0 ? left[0].id : null);
  }
  // Pressing the tray puts a moved resident in the tray; the drawer puts them back home
  let swallowClick = false;
  for (const area of [box, drawer]) {
    area.addEventListener('pointerdown', (event) => {
      swallowClick = false;
      if (!placing || placing.mode !== 'move' || event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      if (area === box) toTray();
      else cancel();
      swallowClick = true;
    }, true);
    area.addEventListener('click', (event) => {
      if (!swallowClick) return;
      swallowClick = false;
      event.preventDefault();
      event.stopPropagation();
    }, true);
  }
  // A new structure or another mode ends placing
  app.structureListeners.push((result, phase) => {
    if (phase === 'start' && placing && placing.structure !== result) cancel();
  });
  app.modeListeners.push(cancel);

  function step(offset) {
    const record = recordOf(residents.selected());
    if (!record) return;
    const mates = housemates(record);
    const index = mates.findIndex((mate) => mate.id === record.id);
    residents.select(mates[(index + offset + mates.length) % mates.length].id);
  }
  query('#residentPrev').addEventListener('click', () => step(-1));
  query('#residentNext').addEventListener('click', () => step(1));

  // Clicking a home opens its first resident; anything else closes the drawer
  app.selectListeners.push((ids) => {
    const last = ids[ids.length - 1];
    const living = last === undefined ? [] : occupantsOf(records(), last);
    const current = recordOf(residents.selected());
    if (living.length > 0) {
      if (!current || current.home !== last) residents.select(living[0].id);
    } else if (!current || current.home !== null || last !== undefined) residents.select(null);
  });

  // Hovering or tapping a trait shows what it is about in the scene
  let focused = null;
  function focusOn(target) {
    const record = recordOf(residents.selected());
    const line = target && target.closest ? target.closest('.trait-line, [data-need]') : null;
    if (!record || !line || !hooks.focus || placing) return;
    if (line === focused) return;
    focused = line;
    const kind = line.dataset.need ? 'need' : line.dataset.kind;
    // A perk line shows its range instead (Run M13)
    if (kind === 'perk') {
      if (!(line.dataset.perk && hooks.perkFocus && hooks.perkFocus(line.dataset.perk, record.id))) hooks.focus(null);
      return;
    }
    const home = residents.homeOf(record.id);
    const homeOf = (id) => {
      const other = recordOf(id);
      return other ? other.home : null;
    };
    // A hated line lights what triggers it: source pieces and source residents' homes
    const hated = line.dataset.byModules !== undefined;
    const trait = kind === 'effect' ? null : kind === 'need' ? { id: line.dataset.need } : kind === 'dream' ? record.dream : record[kind === 'want' ? 'wants' : 'hates'][Number(line.dataset.index)];
    const focus = trait && !hated ? traitFocus(kind, trait, { modules: modulesNow(), home, homeOf, analysis: app.analysis || {}, start: record.start }) : { modules: [], residents: [], level: null, rings: [], lines: [], shapes: [], tone: 'hate' };
    if (hated) {
      const ids = (text) => (text ? text.split(',') : []);
      const people = ids(line.dataset.byResidents);
      focus.residents.push(...people);
      focus.modules.push(...ids(line.dataset.byModules).map(Number), ...people.map(homeOf).filter((id) => id !== null && id !== undefined));
    }
    hooks.focus(focus);
    for (const card of list.children) card.classList.toggle('is-focus', focus.residents.includes(card.dataset.id));
  }
  function unfocus() {
    if (!focused) return;
    focused = null;
    if (hooks.focus) hooks.focus(null);
    for (const card of list.children) card.classList.remove('is-focus');
  }
  detail.addEventListener('pointerover', (event) => focusOn(event.target));
  detail.addEventListener('focusin', (event) => focusOn(event.target));
  detail.addEventListener('click', (event) => focusOn(event.target));
  detail.addEventListener('pointerleave', unfocus);
  detail.addEventListener('focusout', unfocus);

  residents.onChange(() => {
    unfocus();
    render();
  });
  render();
  return {
    render,
    nameOf,
    portrait,
    open,
    click,
    cancel,
    press,
    placing: () => (placing ? placing.id : null),
    // Picks up a housed resident, as Move does
    move(id) {
      const record = recordOf(id);
      if (!record || record.home === null || placing || !allowed({ kind: 'move-resident', resident: id })) return false;
      residents.select(id);
      start(record, 'move');
      return true;
    },
    setPressed(id) {
      pressed = id;
      renderBox();
    },
    // A press from outside the drawer: it opens and scrolls to their card
    reveal(record) {
      box.open = true;
      press(record);
      requestAnimationFrame(() => {
        const card = [...list.children].find((element) => element.dataset.id === String(record.id));
        if (card) card.scrollIntoView({ block: 'nearest' });
      });
    },
  };
}
