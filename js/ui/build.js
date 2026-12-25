import { createBuild, nextRot, growBase } from '../core/build.js';
import { COPY } from './copy.js';
import { showNote } from './toast.js';
import { renderBuildCards, CATEGORY_COPY, pieceName } from './cards.js';
import { confirmAt } from './confirm.js';
import { letterOf, historyOf } from './keys.js';
import { FAMILIES } from '../core/catalog.js';
import { variantKey, cellInPlinth, footprintSize, worldFromModules } from '../core/grid.js';
import { spanHolds } from '../core/placement.js';
import { WALL_SPAN_FAMILIES } from '../core/supports.js';
import { CELL_MM, STORY_MM } from '../config.js';
import { STATE_HIDDEN, STATE_NORMAL, STATE_SELECTED, STATE_HIGHLIGHT } from '../render/materials.js';

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));

const TYPING_TAGS = ['INPUT', 'TEXTAREA', 'SELECT']; // keys go to these instead
const ALL = 'all'; // category filter value for every category
const SANDBOX_COUNT = Infinity; // pieces of each saved module in the sandbox
const COPY_PREFIX = 'copy:'; // key of a duplicate, never a saved card
const MOVE_PREFIX = 'move:'; // key of a placed module being moved
const TRAY_SKIP = '.button-grid, .field-row, summary'; // controls in the drawer, not the tray
const SIDE_FACE_MAX_Z = 0.5; // a hit normal flatter than this is a side face
const LEVEL_DOWN_KEY = 'q'; // ghost one rest level down its column
const LEVEL_UP_KEY = 'e'; // ghost one rest level up its column
const RESTING_FLASH_MS = 1600; // how long pieces resting on a refused one glow

// Hooks: show(modules, {only}), grow(modules, zone), targetAt(event), rayAt(event), surfaceAt(event), moved(id, instance),
// confirmRemove(ids, anchor) -> Promise<bool> before pieces leave the plinth; anchorOf(ids) a screen point {x, y}
export function setupBuild(app, canvas, moduleView, collectionPanel, hooks) {
  const query = (selector) => document.querySelector(selector);
  const status = query('#buildStatus');
  const palette = query('#buildPalette');
  const search = query('#buildSearch');
  const category = query('#buildCategory');
  const build = createBuild();
  let picked = null;
  // True while a pick-up has cut the lifted module's lines
  let liftCut = false;
  let turn = 0;
  // Q and E steps within the ghost's column, reset when the column changes
  let levelShift = 0;
  let shiftColumn = '';
  let pointerEvent = null;
  let entries = [];
  let tray = null;
  let growing = false;
  const growListeners = [];
  const copyListeners = [];
  // A guided run may refuse an action; refused ones do nothing here
  const allowed = (action) => !hooks.allow || hooks.allow(action);
  const cellOf = (instance) => [instance.x, instance.y, instance.z];

  // The wiring tool pauses placing, moving and module keys
  const active = () => (app.mode === 'generate' || app.mode === 'puzzle' || app.mode === 'arcology') && !app.tool;
  // Arcology tray tab: Owned or Basic; entries without a tab always show
  const trayTab = () => (document.querySelector('input[name="arcologyTray"]:checked') || { value: '' }).value;
  let emptyText = '';
  const cards = () => tray || entries;

  for (const value of [ALL, ...Object.keys(CATEGORY_COPY)]) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value === ALL ? COPY.catAll : COPY[CATEGORY_COPY[value]];
    category.append(option);
  }

  function refreshButtons() {
    for (const listener of growListeners) listener(growing);
  }

  // Saved modules that pass the search and the category filter; puzzles have neither
  function shown() {
    const filtered = app.mode !== 'puzzle';
    const text = filtered ? search.value.trim().toLowerCase() : '';
    const tab = trayTab();
    return cards().filter((entry) => {
      const family = FAMILIES[entry.variant.family];
      if (entry.tab && entry.tab !== tab) return false;
      if (filtered && category.value !== ALL && family.category !== category.value) return false;
      return !text || family.label.toLowerCase().includes(text) || family.id.includes(text) || family.group.toLowerCase().includes(text) || pieceName(entry.variant).toLowerCase().includes(text) || (entry.rarity || '').includes(text);
    });
  }

  let pickedKey = null; // last pick the picked hook heard of
  function refreshPalette() {
    // Tell the page when the held card changes, for the owned piece preview
    const key = picked && !picked.moving ? picked.key : null;
    if (key !== pickedKey) {
      pickedKey = key;
      if (hooks.picked) hooks.picked(key ? picked : null);
    }
    const list = shown();
    const empty = query('#buildEmpty');
    empty.hidden = (emptyText ? list : cards()).length > 0;
    empty.textContent = emptyText || COPY.buildEmpty;
    renderBuildCards(palette, list, { onPick: (entry) => allowed({ kind: 'pick', key: entry.key }) && pick(entry), onDrag: (entry) => allowed({ kind: 'pick', key: entry.key }) && pick(entry, true), onRefuse: (entry) => refuse(entry.refused), pressedKey: picked ? picked.key : '' });
  }

  // A card that cannot be placed now says why
  function refuse(reason) {
    status.textContent = reason;
    refusedNote(reason);
  }

  const isCopy = () => !!picked && picked.key.startsWith(COPY_PREFIX);
  const moving = () => (picked && picked.moving !== undefined ? picked.moving : null);
  const pickedText = () => (isCopy() ? COPY.duplicatePicked : moving() !== null ? (tray ? COPY.buildMovingPuzzle : COPY.buildMoving) : COPY.buildPicked);
  // The lifted module shows again where it stood, with its lines back unless quiet
  function unlift(quiet = false) {
    const id = moving();
    if (id === null) return;
    build.drop();
    moduleView.setState(id, app.selection.includes(id) ? STATE_SELECTED : STATE_NORMAL);
    if (liftCut && !quiet && hooks.rewire) hooks.rewire();
    liftCut = false;
  }

  // Ghost beside a side face, else on ray
  function baseGhost(event) {
    const surface = hooks.surfaceAt ? hooks.surfaceAt(event) : null;
    if (surface && surface.module && Math.abs(surface.normal[2]) < SIDE_FACE_MAX_Z) {
      const [sizeX, sizeY] = footprintSize(picked.variant.fp, turn);
      const across = Math.abs(surface.normal[0]) > Math.abs(surface.normal[1]) ? [Math.sign(surface.normal[0]) * sizeX, 0] : [0, Math.sign(surface.normal[1]) * sizeY];
      const level = Math.max(0, Math.floor(surface.point[2] / STORY_MM));
      return build.ghost(picked.variant, surface.point[0] + (across[0] * CELL_MM) / 2, surface.point[1] + (across[1] * CELL_MM) / 2, turn, { level });
    }
    // Searches along the pointer ray, so raised spans over gaps can be reached
    if (hooks.rayAt) {
      const ray = hooks.rayAt(event);
      const found = build.ghostOnRay(picked.variant, ray, turn, ray.floor);
      if (found) return found;
    }
    const target = hooks.targetAt(event);
    return target ? build.ghost(picked.variant, target.x, target.y, turn) : null;
  }

  // Base ghost, then Q and E steps within its column
  function ghostAt(event) {
    if (!event) return null;
    const found = baseGhost(event);
    if (!found) return null;
    const column = `${found.instance.x},${found.instance.y},${turn},${picked.key}`;
    if (column !== shiftColumn) {
      shiftColumn = column;
      levelShift = 0;
    }
    return levelShift === 0 ? found : build.ghostCell(picked.variant, found.instance.x, found.instance.y, turn, { level: found.instance.z, shift: levelShift });
  }

  // A held Arcology gantry: light what each end rests on or hangs from, and say it
  let holdLit = [];
  function showHolds(ghost) {
    const gantry = !!ghost && ghost.ok && app.mode === 'arcology' && WALL_SPAN_FAMILIES.includes(ghost.instance.family) && !!app.structure;
    const rest = gantry ? app.structure.modules.filter((instance) => instance.id !== ghost.instance.id) : [];
    const holds = gantry ? spanHolds(worldFromModules(rest), ghost.instance) : null;
    const ids = holds ? holds.map((hold) => hold.id).filter((id) => id !== null) : [];
    for (const id of holdLit) if (!ids.includes(id)) moduleView.setState(id, app.selection.includes(id) ? STATE_SELECTED : STATE_NORMAL);
    for (const id of ids) moduleView.setState(id, STATE_HIGHLIGHT);
    holdLit = ids;
    if (!holds) return '';
    const nameOf = (hold) => (hold.id === null ? COPY.gantryPlinth : FAMILIES[rest.find((instance) => instance.id === hold.id).family].label);
    const [first, second] = holds.map((hold) => fill(COPY.gantryHold[hold.kind], { name: nameOf(hold) }));
    return fill(COPY.gantryHolds, { first, second });
  }

  function refreshGhost() {
    const ghost = active() && picked ? ghostAt(pointerEvent) : null;
    moduleView.setGhost(ghost ? ghost.instance : null, ghost ? !ghost.ok : false);
    const holdText = showHolds(ghost);
    // A spot can change the variant (its roof), so its own mesh may not be built yet
    if (ghost && moduleView.hasPart && !moduleView.hasPart(ghost.instance)) {
      const held = picked;
      moduleView.prepare([ghost.instance]).then(() => picked === held && refreshGhost(), () => {});
    }
    if (picked && active()) status.textContent = ghost && !ghost.ok ? ghost.reason : holdText || pickedText();
  }

  // Picking the pressed card again puts it down, unless keep is set
  function pick(entry, keep = false) {
    unlift();
    picked = entry && (keep || !picked || picked.key !== entry.key) ? entry : null;
    turn = 0;
    status.textContent = picked ? pickedText() : '';
    for (const listener of copyListeners) listener(isCopy());
    refreshPalette();
    refreshGhost();
    if (picked) moduleView.prepare([picked.variant]).then(refreshGhost, () => {});
  }

  function apply(only) {
    refreshButtons();
    shownModules = build.modules;
    hooks.show(build.modules, { only });
    refreshGhost();
  }

  function report(result) {
    if (!result.ok) status.textContent = result.reason;
    else apply();
    return result.ok;
  }

  // Names what rests on a refused piece and lights it up for a moment
  let restingTimer = null;
  function restingNote(ids) {
    const names = [...new Set(build.modules.filter((instance) => ids.includes(instance.id)).map((instance) => FAMILIES[instance.family].label.toLowerCase()))];
    const text = COPY.restsOnNote.replace('{names}', names.join(', '));
    clearTimeout(restingTimer);
    for (const id of ids) moduleView.setState(id, STATE_HIGHLIGHT);
    restingTimer = setTimeout(() => {
      for (const id of ids) if (build.modules.some((instance) => instance.id === id) && moving() !== id) moduleView.setState(id, app.selection.includes(id) ? STATE_SELECTED : STATE_NORMAL);
    }, RESTING_FLASH_MS);
    showNote(text);
    return text;
  }

  function rotate() {
    if (picked) {
      if (!allowed(moving() !== null ? { kind: 'turn', key: picked.key, id: moving() } : { kind: 'turn', key: picked.key })) return;
      turn = nextRot(turn);
      refreshGhost();
    } else if (app.selection.length === 0) {
      status.textContent = COPY.buildSelectFirst;
    } else {
      const id = app.selection[app.selection.length - 1];
      if (!allowed({ kind: 'rotate', id })) return;
      status.textContent = '';
      report(build.rotate(id));
    }
  }

  // Asks first when a removal would demolish a site piece
  // Why a locked piece stays: the Arcology Core says so, a puzzle anchor its own
  const lockNote = (id) => (build.modules.some((instance) => instance.id === id && instance.hub) ? COPY.arcologyCoreRefused : COPY.anchorNote);
  const removeOk = (chosen, anchor) => {
    // Struts and buttresses leaning on it go too
    const ids = build.removalOf(chosen);
    return hooks.confirmRemove && !ids.some((id) => build.isLocked(id)) ? hooks.confirmRemove(ids, anchor) : Promise.resolve(true);
  };

  async function remove(event) {
    if (app.selection.length === 0) {
      status.textContent = COPY.buildSelectFirst;
      return;
    }
    const ids = app.selection.slice();
    if (!allowed({ kind: 'return', ids })) return;
    // A button asks at the button; the Delete key at the selected piece
    const anchor = event && event.currentTarget instanceof Element ? event.currentTarget : (hooks.anchorOf && hooks.anchorOf(ids)) || palette;
    if (!(await removeOk(ids, anchor))) return;
    status.textContent = '';
    report(build.remove(ids));
  }

  // An undo or redo that only changed the wiring re-routes strings without a rebuild
  let shownModules = null;
  function step(moved) {
    if (!moved) return;
    status.textContent = '';
    if (build.modules === shownModules && hooks.rewire) hooks.rewire();
    else apply();
  }

  // Grow everything, or only inside a zone; replace clears roof clutter there first
  async function grow(line, zone = null, { replace = false } = {}) {
    if (growing) return;
    growing = true;
    refreshButtons();
    line.textContent = COPY.growWorking;
    try {
      const { base, removed } = growBase(build.modules, zone, replace);
      // One adopt of the result, so clearing and growing undo together
      const result = await hooks.grow(base, zone, removed);
      const cleared = removed.length > 0 ? `. ${removed.length} ${COPY.growCleared}` : '';
      if (result && result.skipped) line.textContent = COPY.growNothingHere;
      else if (result) line.textContent = (result.added > 0 ? `${result.added} ${COPY.growAdded} ${result.seed}` : `${zone ? COPY.growNoneHere : COPY.growNone} ${result.seed}`) + cleared;
    } catch {
      line.textContent = COPY.loadFailed;
    } finally {
      growing = false;
      refreshButtons();
    }
  }

  // Clear asks first, beside the pointer (at the button from the keyboard); one undo step brings everything back
  const clearButton = query('#buildClear');
  clearButton.addEventListener('click', async (event) => {
    const at = event.detail > 0 ? { x: event.clientX, y: event.clientY } : clearButton;
    const text = document.body.dataset.mode === 'arcology' ? COPY.confirmClearArcology : COPY.confirmClear;
    if (build.modules.length === 0 || !allowed({ kind: 'clear' }) || !(await confirmAt(at, text, COPY.clear))) return;
    if (build.clear()) step(true);
  });
  // Back to the last generated or grown structure, as one undo step
  let generated = null;
  const generatedButton = query('#buildGenerated');
  generatedButton.addEventListener('click', () => {
    if (!generated || tray) return;
    build.setStream(generated.stream);
    build.replace(generated.modules);
    step(true);
  });
  query('#buildRotate').addEventListener('click', rotate);
  query('#buildDelete').addEventListener('click', remove);
  query('#buildReturn').addEventListener('click', remove);
  search.addEventListener('input', refreshPalette);
  for (const input of document.querySelectorAll('input[name="arcologyTray"]')) input.addEventListener('change', refreshPalette);
  category.addEventListener('change', refreshPalette);

  canvas.addEventListener('pointermove', (event) => {
    pointerEvent = event;
    if (active() && picked) refreshGhost();
  });
  // Leaving hides the ghost but keeps the last reason, which a tap would otherwise lose
  canvas.addEventListener('pointerleave', () => {
    pointerEvent = null;
    if (active() && picked) moduleView.setGhost(null, false);
    showHolds(null);
  });
  // A card dragged onto the plinth places where it is dropped
  canvas.addEventListener('dragover', (event) => {
    if (!active() || !picked) return;
    event.preventDefault();
    pointerEvent = event;
    refreshGhost();
  });
  canvas.addEventListener('dragleave', () => {
    pointerEvent = null;
    moduleView.setGhost(null, false);
    showHolds(null);
  });
  canvas.addEventListener('drop', (event) => {
    event.preventDefault();
    place(event);
  });

  window.addEventListener('keydown', (event) => {
    const key = letterOf(event);
    const command = event.ctrlKey || event.metaKey;
    const history = historyOf(event);
    if (!active() || TYPING_TAGS.includes(event.target.tagName)) return;
    if (history && moving() === null && !allowed({ kind: 'undo' })) {
      event.preventDefault();
      return;
    }
    // Undo while moving only puts the module back
    if (history && moving() !== null) pick(null);
    else if (history === 'undo') step(build.undo());
    else if (history === 'redo') step(build.redo());
    else if (command) return;
    else if (key === 'r') rotate();
    else if ((key === LEVEL_DOWN_KEY || key === LEVEL_UP_KEY) && picked) {
      levelShift += key === LEVEL_UP_KEY ? 1 : -1;
      refreshGhost();
    }
    else if (key === 'delete' || key === 'backspace') remove();
    else if (key === 'escape' && picked) pick(null);
    else return;
    event.preventDefault();
  });

  // Right-click puts a picked module back in its tray
  window.addEventListener('contextmenu', (event) => {
    if (!active() || !picked) return;
    event.preventDefault();
    pick(null);
  });

  // A moved module goes to its new spot, keeping its id and residents
  function placeMoved(ghost) {
    const id = moving();
    if (ghost.ok && !allowed({ kind: 'move', id, cell: cellOf(ghost.instance), rot: ghost.instance.rot & 3 })) return;
    const result = ghost.ok ? build.move(id, ghost.instance) : ghost;
    if (!result.ok) {
      status.textContent = result.reason;
      return;
    }
    const instance = build.modules.find((candidate) => candidate.id === id);
    picked = null;
    liftCut = false;
    status.textContent = '';
    refreshPalette();
    if (hooks.moved) hooks.moved(id, instance);
    apply(new Set([id]));
  }

  // Pointer over no module and past the plinth edge
  function offScene(event) {
    if (hooks.idAt && hooks.idAt(event)) return false;
    const target = hooks.targetAt(event);
    return !target || !cellInPlinth(Math.floor(target.x / CELL_MM), Math.floor(target.y / CELL_MM));
  }

  // Places the picked module at the pointer; true when it tried
  function place(event) {
    if (!active() || !picked) return false;
    pointerEvent = event;
    const ghost = ghostAt(event);
    // Dropping a moved module on empty space puts it back
    if (moving() !== null && (!ghost || offScene(event))) {
      pick(null);
      return true;
    }
    if (!ghost) {
      refusedNote(COPY.placeNothingUnder);
      return true;
    }
    if (moving() !== null) {
      placeMoved(ghost);
      return true;
    }
    if (picked.count <= 0) {
      pick(null);
      return true;
    }
    if (picked.refused) {
      refuse(picked.refused);
      return true;
    }
    if (ghost.ok && !allowed({ kind: 'place', key: picked.key, cell: cellOf(ghost.instance), rot: ghost.instance.rot & 3 })) return true;
    const result = ghost.ok ? build.place(ghost.instance) : ghost;
    if (result.ok) apply(new Set([result.id]));
    else {
      status.textContent = result.reason;
      refusedNote(result.reason);
    }
    return true;
  }

  // Why a placement was refused, at the bottom of the screen
  function refusedNote(reason) {
    if (!reason) return;
    showNote(COPY.placeRefusedWhy.replace('{reason}', reason.charAt(0).toLowerCase() + reason.slice(1)));
  }

  // Dropping a moved module on the tray returns it in a puzzle, else puts it back
  query('#buildDrawer').addEventListener('click', async (event) => {
    const id = moving();
    if (id === null || event.target.closest(TRAY_SKIP)) return;
    event.preventDefault();
    event.stopPropagation();
    if (!tray) {
      pick(null);
      return;
    }
    if (!allowed({ kind: 'return', ids: [id] })) {
      pick(null);
      return;
    }
    if (!(await removeOk([id], { x: event.clientX, y: event.clientY }))) {
      pick(null);
      return;
    }
    unlift(true);
    picked = null;
    status.textContent = '';
    if (report(build.remove([id]))) refreshPalette();
  }, true);

  app.modeListeners.push(() => {
    if (!active() && moving() !== null) pick(null);
    refreshGhost();
    refreshPalette();
  });
  collectionPanel.onChange((list) => {
    // Switched off families stay out of the palette
    entries = list.filter((entry) => !FAMILIES[entry.variant.family].disabled).map((entry) => ({ ...entry, count: SANDBOX_COUNT }));
    // A carried placed module is never a card, so it stays carried
    if (!tray && picked && !isCopy() && moving() === null && !entries.some((entry) => entry.key === picked.key)) picked = null;
    refreshPalette();
    refreshGhost();
  });

  // Puzzle tray in place of the saved modules, or null for the sandbox; empty: text for an empty tab
  function setTray(next, { empty = '' } = {}) {
    tray = next;
    emptyText = next ? empty : '';
    // A carried placed module keeps its pick-up; dropping it here would leave it hidden
    if (picked && !isCopy() && moving() === null) {
      const same = cards().find((entry) => entry.key === picked.key);
      picked = same && same.count > 0 ? same : null;
      if (!picked) status.textContent = '';
    }
    refreshPalette();
    refreshGhost();
  }
  refreshButtons();

  return {
    grow,
    // Listener gets true while a grow runs
    onGrowing(listener) {
      growListeners.push(listener);
      listener(growing);
    },
    // True while a module is carried
    carrying() {
      return active() && !!picked;
    },
    // Picks up a saved module by key, ready to place
    pickKey(key) {
      const entry = entries.find((candidate) => candidate.key === key);
      if (entry) pick(entry, true);
      return !!entry;
    },
    // Places a module as a press would, for the module test page timings
    placeAt(instance) {
      const result = build.place(instance);
      if (result.ok) apply(new Set([result.id]));
      return result;
    },
    // Most modules Build may place, from the budget
    setCap(cap) {
      build.setCap(cap);
    },
    // A structure made elsewhere becomes the build
    adopt(modules, stream = null) {
      // A carried module is put down first, so it never stays hidden
      if (moving() !== null) pick(null);
      build.setStream(stream);
      build.replace(modules);
      shownModules = build.modules;
      generated = { modules: modules.map((instance) => ({ ...instance })), stream };
      generatedButton.disabled = false;
      refreshButtons();
    },
    // Picks up a copy of a placed module, not saved to the Collection
    duplicate(instance) {
      const { id, x, y, z, rot, ...variant } = instance;
      // In a puzzle a copy comes out of the tray, while any are left
      if (tray) {
        const entry = tray.find((candidate) => candidate.key === variantKey(variant));
        if (!entry || entry.count <= 0) {
          status.textContent = COPY.puzzleNoneLeft;
          return;
        }
        pick(entry, true);
        turn = rot & 3;
        refreshGhost();
        return;
      }
      pick({ key: COPY_PREFIX + variantKey(variant), variant, count: SANDBOX_COUNT }, true);
      turn = rot & 3;
      refreshGhost();
    },
    // True while a copy is held as the placement tool
    duplicating: () => isCopy(),
    // Listener gets true while a copy is held
    onDuplicate(listener) {
      copyListeners.push(listener);
    },
    // Ends a duplicate, kept for cards picked from the palette
    endDuplicate() {
      if (isCopy()) pick(null);
    },
    click: place,
    // Shift right-click: back to the tray in a puzzle, deleted in the sandbox; false when refused
    async takeAway(id, point = null) {
      if (!active() || picked) return false;
      if (!allowed({ kind: 'return', ids: [id] })) return false;
      if (build.isLocked(id) && tray) {
        status.textContent = lockNote(id);
        return false;
      }
      if (!(await removeOk([id], point || (hooks.anchorOf && hooks.anchorOf([id])) || palette))) return false;
      status.textContent = '';
      const result = build.remove([id]);
      const resting = result.ok ? [] : build.restingOn([id]);
      if (resting.length > 0) {
        status.textContent = restingNote(resting);
        return false;
      }
      if (!report(result)) return false;
      refreshPalette();
      return true;
    },
    // Right-click on a placed module picks it up to move; false when refused
    lift(id) {
      if (!active() || picked) return false;
      if (!allowed({ kind: 'lift', id })) return false;
      const result = build.lift(id);
      if (!result.ok) {
        const resting = build.isLocked(id) ? [] : build.restingOn([id]);
        status.textContent = build.isLocked(id) && tray ? lockNote(id) : resting.length > 0 ? restingNote(resting) : result.reason;
        return false;
      }
      const { id: unused, x, y, z, rot, ...variant } = result.instance;
      picked = { key: MOVE_PREFIX + id, variant, count: 1, moving: id };
      liftCut = !!result.cut;
      if (liftCut && hooks.rewire) hooks.rewire();
      turn = rot & 3;
      moduleView.setState(id, STATE_HIDDEN);
      status.textContent = pickedText();
      refreshPalette();
      refreshGhost();
      return true;
    },
    // True while a module or card is held
    holding: () => !!picked,
    // Puts down whatever is held
    cancel() {
      if (picked) pick(null);
    },
    wiring: () => build.wiring,
    // New wiring as one undo step; false when nothing changed
    setWiring: (next) => build.setWiring(next),
    // A picked up line end: the line is out until it lands or is put back
    holdWiring: (next) => build.holdWiring(next),
    releaseWiring: () => build.releaseWiring(),
    // Takes back the last step, for a connection a planner refused
    undo() {
      build.undo();
    },
    setTray,
    // Same modules with new variants, as one undo step, for a skin change
    swap(list) {
      build.replace(list);
      step(true);
    },
    // Parks and brings back one whole build, history included
    snapshot: () => build.snapshot(),
    restore(state) {
      pick(null);
      build.restore(state);
      refreshButtons();
    },
    setRules: (rules) => build.setRules(rules),
    isLocked: (id) => build.isLocked(id),
  };
}
