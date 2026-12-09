import { PLOT_MAX_SLOTS } from '../config.js';

// Garden state in plans: plot ids, slots and pauses; pure, shared with the Worker
const PID_MAX = 1e6; // largest plot id
const CROP_ID = /^[a-z][a-z0-9]{0,23}$/; // crop ids: short lower case words
const TIME_MAX = 8.64e15; // largest time a slot may carry, ms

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
