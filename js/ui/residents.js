import { homeSpot, keepHomes, assignmentsOf, occupantsOf, assignResident, rollSandboxResident } from '../core/roster.js';
import { FAMILIES } from '../core/catalog.js';
import { randomSeedText } from '../core/rng.js';
import { makeResidentFigure, figureKey } from '../core/figure.js';
import { rarityOf } from '../core/rarity.js';
import { RARITY_COLOURS, PIN_RISE_MM } from '../config.js';
import { currentEvaluation } from '../core/unfiled.js';

// Resident state for the main view: records, homes, evaluations and scene marks
// wiring: the build's manual connections and cuts now
// refuse(id, home): true when a move is not allowed here; it says why itself
// fits(instance, occupants): the Arcology's room rule, or null for capacity
// pinsOn: false while the player has hidden the pins
export function setupResidents(app, { marks, scorer, wiring = () => null, refuse = () => false, fits = () => null, pinsOn = () => true }) {
  let records = [];
  let places = {};
  let evaluations = new Map();
  let points = 0;
  let report = null;
  let selected = null;
  let hovered = null;
  // Residents a hovered perk or trait reaches: pins shown and ringed even while pins are off (Run M13)
  let focused = new Set();
  let hidden = null;
  let token = 0;
  let stale = false; // evaluations behind the structure or the homes
  const figures = new Map();
  const listeners = [];

  const modulesNow = () => (app.structure ? app.structure.modules : []);
  const byId = (id) => modulesNow().find((instance) => instance.id === id) || null;
  const figureOf = (record) => {
    if (!figures.has(figureKey(record))) figures.set(figureKey(record), makeResidentFigure(record));
    return figures.get(figureKey(record));
  };
  const physics = document.querySelector('#physicsToggle');
  const pinsAllowed = () => app.mode !== 'drawing' && !physics.checked && app.tool !== 'garden';
  const shown = () => pinsAllowed() && pinsOn();

  function notify() {
    for (const listener of listeners) listener();
  }

  let spots = [];
  // Pins for occupied homes; the selected resident's pin pulses
  function refreshMarks() {
    const pins = [];
    spots = [];
    const homes = [...new Set(records.map((record) => record.home).filter((home) => home !== null))];
    for (const home of homes) {
      const instance = byId(home);
      if (!instance) continue;
      const living = occupantsOf(records, home).filter((record) => record.id !== hidden);
      living.forEach((record, slot) => {
        const spot = homeSpot(instance, app.analysis, slot, living.length);
        // With pins off only the residents in focus show
        if (!pinsOn() && !focused.has(record.id)) return;
        // In the Arcology a hovered, selected or focused resident shows a ring in their rarity colour
        const ringed = (app.mode === 'arcology' && (record.id === selected || record.id === hovered)) || focused.has(record.id);
        const ring = ringed ? { point: [spot.pin[0], spot.pin[1], spot.pin[2] - PIN_RISE_MM], color: RARITY_COLOURS[rarityOf(record)] } : null;
        pins.push({ point: spot.pin, color: figureOf(record).params.accent, selected: record.id === selected, ring });
        spots.push({ id: record.id, point: spot.pin });
      });
    }
    marks.setPins(pins);
    marks.setShown(pinsAllowed() && (pinsOn() || focused.size > 0));
  }

  // Scores every resident on the current structure in the worker
  let failure = null; // last scorer error, kept for the filing message
  async function evaluate() {
    const current = ++token;
    const structure = app.structure;
    stale = true;
    if (!structure || records.length === 0) {
      stale = false;
      evaluations = new Map();
      points = 0;
      report = null;
      notify();
      return;
    }
    try {
      const next = await scorer({ modules: structure.modules, seed: structure.seed, residents: records, assignments: assignmentsOf(records), wiring: wiring() });
      if (current !== token || app.structure !== structure) return;
      stale = false;
      evaluations = new Map(next.evaluations.map((entry) => [entry.id, entry]));
      points = next.points;
      report = next;
      failure = null;
    } catch (error) {
      if (current !== token) return;
      stale = false;
      evaluations = new Map();
      report = null;
      failure = error;
      console.error('Resident check failed', error);
    }
    notify();
  }

  // Modules given when the records belong to a structure about to be shown
  function setRecords(next, modules = null) {
    records = next;
    const find = modules ? (id) => modules.find((instance) => instance.id === id) || null : byId;
    places = Object.fromEntries(records.filter((record) => record.home !== null).map((record) => [record.id, find(record.home)]));
    stale = records.length > 0;
    refreshMarks();
    notify();
    evaluate();
  }

  // Homes keep residents only while they stand where they stood
  app.structureListeners.push((result, phase) => {
    if (phase !== 'start') return;
    const kept = keepHomes(records, result.modules, places);
    records = kept;
    places = Object.fromEntries(records.filter((record) => record.home !== null).map((record) => [record.id, byId(record.home)]));
    evaluations = new Map();
    report = null;
    stale = records.length > 0;
    refreshMarks();
    notify();
  });
  app.analysisListeners.push((analysis) => {
    if (!analysis) return;
    refreshMarks();
    evaluate();
  });
  app.modeListeners.push(refreshMarks);
  physics.addEventListener('change', refreshMarks);

  return {
    list: () => records,
    // Only a result for the home they live in now, never one from before a move
    evaluation: (id) => currentEvaluation(evaluations.get(id) || null, records.find((record) => record.id === id) || null),
    // False while scores are being worked out again
    settled: () => !stale,
    points: () => points,
    // Last full score report from the scorer
    report: () => report,
    figureOf,
    homeOf: (id) => {
      const record = records.find((entry) => entry.id === id);
      return record && record.home !== null ? byId(record.home) : null;
    },
    selected: () => selected,
    // Redraws the pins after a show or hide
    refresh: refreshMarks,
    // Pin points of housed residents, while pins show
    pinSpots: () => (shown() ? spots : []),
    // A home moved by Build keeps its residents
    follow(home, instance) {
      for (const record of records) if (record.home === home) places[record.id] = instance;
    },
    select(id) {
      selected = id;
      refreshMarks();
      notify();
    },
    // Residents a hover reaches; their pins show and ring until it ends (Run M13)
    setFocus(ids) {
      const next = new Set(ids || []);
      if (next.size === focused.size && [...next].every((id) => focused.has(id))) return;
      focused = next;
      refreshMarks();
    },
    // Pin under the pointer, for the Arcology ring
    hover(id) {
      if (id === hovered) return;
      hovered = id;
      refreshMarks();
    },
    setRecords,
    // The scorer's last error, null after a good score
    lastError: () => failure,
    // Scores the current state now and gives the report
    async scoreNow() {
      await evaluate();
      return report;
    },
    // Moves one resident into a home with room, or out with null
    assign(id, home) {
      if (refuse(id, home)) return false;
      const next = assignResident(records, modulesNow(), id, home, fits);
      if (!next) return false;
      setRecords(next);
      return true;
    },
    // Raw points now and per candidate home for one resident
    preview(id, homes) {
      const structure = app.structure;
      if (!structure) return Promise.resolve(null);
      return scorer({ modules: structure.modules, seed: structure.seed, residents: records, assignments: assignmentsOf(records), wiring: wiring(), preview: { resident: id, homes } });
    },
    // A random resident with the puzzle rules; amenity wants name only amenities that stand here
    roll() {
      const amenities = [...new Set(modulesNow().map((instance) => FAMILIES[instance.family].amenity).filter(Boolean))];
      const record = rollSandboxResident(randomSeedText(), records, amenities);
      setRecords([...records, record]);
      return record;
    },
    // Hides one resident's pin while they are carried
    hide(id) {
      hidden = id;
      refreshMarks();
    },
    refreshMarks,
    onChange(listener) {
      listeners.push(listener);
    },
  };
}
