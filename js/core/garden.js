import { PLOT_MAX_SLOTS } from '../config.js';
import { isWetType } from './plots.js';

// Garden state in plans: plot ids, slots and pauses; pure, shared with the Worker
const PID_MAX = 1e6; // largest plot id
const CROP_ID = /^[a-z][a-z0-9]{0,23}$/; // crop ids: short lower case words
const TIME_MAX = 8.64e15; // largest time a slot may carry, ms

const LOCK_MAX = 8; // parents a seedling keeps, one per direction
const timeOk = (value) => Number.isInteger(value) && value >= 0 && value <= TIME_MAX;

// A checked slot: null when empty, else crop, planted at, paused time, and the "?" mark
export function cleanSlot(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'object' || typeof raw.c !== 'string' || !CROP_ID.test(raw.c)) return undefined;
  const slot = { c: raw.c };
  if (raw.t !== undefined) {
    if (!timeOk(raw.t)) return undefined;
    slot.t = raw.t;
  }
  if (raw.d !== undefined && raw.d !== 0) {
    if (!timeOk(raw.d)) return undefined;
    slot.d = raw.d;
  }
  if (raw.q === 1) slot.q = 1;
  if (raw.p !== undefined && raw.q === 1) {
    if (!Array.isArray(raw.p) || raw.p.length > LOCK_MAX) return undefined;
    const lockOk = (entry) => Array.isArray(entry) && entry.length === 3 && Number.isInteger(entry[0]) && entry[0] >= 1 && entry[0] <= PID_MAX
      && Number.isInteger(entry[1]) && entry[1] >= 0 && entry[1] < PLOT_MAX_SLOTS && typeof entry[2] === 'string' && CROP_ID.test(entry[2]);
    if (!raw.p.every(lockOk)) return undefined;
    slot.p = raw.p.map((entry) => [...entry]);
  }
  return slot;
}

// A plan piece's garden fields, checked: {pid, plot, pa}, {} for a plain piece, or null when broken
export function cleanPlotFields(piece) {
  if (piece.pid === undefined) return piece.plot === undefined ? {} : null;
  if (!Number.isInteger(piece.pid) || piece.pid < 1 || piece.pid > PID_MAX) return null;
  const fields = { pid: piece.pid };
  if (piece.plot !== undefined) {
    if (!Array.isArray(piece.plot) || piece.plot.length > PLOT_MAX_SLOTS) return null;
    const plot = piece.plot.map(cleanSlot);
    if (plot.includes(undefined)) return null;
    fields.plot = plot;
  }
  if (piece.pa !== undefined) {
    if (!timeOk(piece.pa)) return null;
    fields.pa = piece.pa;
  }
  return fields;
}

// True when no two pieces share a plot id
export const plotIdsUnique = (pieces) => {
  const ids = pieces.filter((piece) => piece.pid !== undefined).map((piece) => piece.pid);
  return new Set(ids).size === ids.length;
};

// Next free plot id after every id in use
export const nextPlotId = (ids) => Math.max(0, ...ids) + 1;

// A plot short of water pauses its plants from now
export function pauseGarden(garden, now) {
  if (garden.pa === null || garden.pa === undefined) garden.pa = now;
}

// Water back: each plant banks the time it waited, from the pause or its planting if later
export function resumeGarden(garden, now) {
  if (garden.pa === null || garden.pa === undefined) return;
  for (const slot of garden.plot) {
    if (!slot || !Number.isFinite(slot.t)) continue;
    const waited = Math.max(0, now - Math.max(garden.pa, slot.t));
    if (waited > 0) slot.d = (slot.d || 0) + waited;
  }
  garden.pa = null;
}

// Times the server keeps: a plant already stored keeps its planted-at, a new one is stamped now; browser times are ignored
// Banked pause may only grow and never passes the time since planting. Returns the stamped plan and the times by plot id
export function stampGardens(plan, stored, now) {
  const before = new Map();
  for (const piece of (stored && stored.pieces) || []) {
    if (piece.pid === undefined) continue;
    (piece.plot || []).forEach((slot, index) => {
      if (slot && Number.isFinite(slot.t)) before.set(`${piece.pid}:${index}:${slot.c}`, slot);
    });
  }
  const times = {};
  const pieces = plan.pieces.map((piece) => {
    if (piece.pid === undefined || !piece.plot) return piece;
    const plot = piece.plot.map((slot, index) => {
      if (!slot) return null;
      const kept = before.get(`${piece.pid}:${index}:${slot.c}`);
      const planted = kept ? kept.t : now;
      const banked = Math.min(Math.max(0, now - planted), Math.max(kept ? kept.d || 0 : 0, kept ? slot.d || 0 : 0));
      return { c: slot.c, t: planted, ...(banked > 0 ? { d: banked } : {}), ...(slot.q === 1 ? { q: 1 } : {}), ...(slot.q === 1 && slot.p ? { p: slot.p } : {}) };
    });
    times[piece.pid] = plot.map((slot) => (slot ? [slot.t, slot.d || 0] : null));
    const pa = piece.pa !== undefined ? Math.min(piece.pa, now) : undefined;
    return { ...piece, plot, ...(pa !== undefined ? { pa } : {}) };
  });
  return { plan: { ...plan, pieces }, times };
}

// "?" seedlings of crops already found become the crop, growth kept; true when any changed
export function settleSeedlings(plot, found) {
  let changed = false;
  for (const slot of plot) {
    if (!slot || slot.q !== 1 || !found.has(slot.c)) continue;
    delete slot.q;
    delete slot.p;
    changed = true;
  }
  return changed;
}

// "?" seedlings with no locked parents (older saves) lock the ones that still make their recipe; true when any changed
// parentsAt(pid, index, crop): parents or null
export function lockSeedlings(gardens, parentsAt) {
  let changed = false;
  for (const [pid, garden] of gardens) {
    garden.plot.forEach((slot, index) => {
      if (!slot || slot.q !== 1 || slot.p) return;
      const parents = parentsAt(pid, index, slot.c);
      if (!parents) return;
      slot.p = parents.map((parent) => [parent.pid, parent.index, parent.slot.c]);
      changed = true;
    });
  }
  return changed;
}

// Garden problems in a plan: a crop not known yet, a wet crop outside a tray, a "?" with no recipe
// known: crop ids the player may plant; typeOf(piece): its plot type or null; recipeOk(id): true when the crop can sprout
export function gardenProblems(plan, known, typeOf, wetOf, recipeOk) {
  const problems = new Set();
  for (const piece of plan.pieces) {
    if (!piece.plot) continue;
    const type = typeOf(piece);
    if (!type) problems.add('not-a-plot');
    for (const slot of piece.plot) {
      if (!slot) continue;
      if (slot.q === 1 ? !recipeOk(slot.c) : !known.has(slot.c)) problems.add('unknown-crop');
      if (wetOf(slot.c) && !isWetType(type)) problems.add('wet-crop');
    }
  }
  return [...problems];
}
