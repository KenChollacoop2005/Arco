import { CROP_STARTERS, MODULE_TEST_INSTANT_MS } from '../config.js';
import { isPlot, plotTypeOf, slotCount, slotLayout, isWetType, plotJoins } from '../core/plots.js';
import { bridgeBeds, withBridgeFields } from '../core/archbridge.js';
import { nextPlotId, pauseGarden, resumeGarden, settleSeedlings } from '../core/garden.js';
import { cropById, growthOf, stageOf, timeLeft, knownCrops, isStarter } from '../core/crops.js';
import { plotFacts, matchAt, tryKey } from '../core/breeding.js';
import { cleanConditions, withActive } from '../core/gardenbook.js';

// Garden state in the browser: slots by plot id, planting, growth ticks, water pauses and "?" seedlings
const RECENT_MAX = 6; // seeds kept in the recent row
const SERVED = 'full'; // water status of a fully served plot

// hooks.instant(): true when plants grow at once (module test page only)
export function createFarm(hooks = {}) {
  const gardens = new Map();
  let offset = 0;
  let crops = { found: [], tries: {} };
  const recent = [];
  const listeners = [];
  let conditions = [];

  const now = () => Date.now() + offset;
  // Planted time: long ago when plants grow at once
  const plantedAt = () => (hooks.instant && hooks.instant() ? now() - MODULE_TEST_INSTANT_MS : now());
  const changed = () => {
    for (const listener of listeners) listener();
  };

  // A plot's garden, sized to its slots; null for other pieces
  function gardenOf(instance) {
    if (!instance || instance.pid === undefined) return null;
    if (!gardens.has(instance.pid)) gardens.set(instance.pid, { plot: [], pa: null });
    const garden = gardens.get(instance.pid);
    const count = slotCount(instance);
    if (garden.plot.length !== count) garden.plot = Array.from({ length: count }, (unused, index) => garden.plot[index] ?? null);
    return garden;
  }
  const newPlotId = (modules) => nextPlotId([...gardens.keys(), ...modules.map((instance) => instance.pid || 0)]);

  // Plot slots from a plan; plots from before farming get an id and empty slots. True when any id was new or a seedling settled
  function load(modules, pieces, seen = []) {
    gardens.clear();
    conditions = cleanConditions(seen);
    for (const piece of pieces) if (piece.pid !== undefined) gardens.set(piece.pid, { plot: (piece.plot || []).map((slot) => (slot ? { ...slot } : null)), pa: piece.pa ?? null });
    let added = false;
    for (const instance of modules) {
      if (!isPlot(instance)) continue;
      if (instance.pid === undefined) {
        instance.pid = nextPlotId([...gardens.keys()]);
        added = true;
      }
      gardenOf(instance);
    }
    const settled = settle();
    const mended = mendSeedlings();
    changed();
    return added || settled || mended;
  }

  // A plan piece's garden fields
  function pieceFields(instance) {
    const garden = gardenOf(instance);
    if (!garden) return {};
    return { pid: instance.pid, plot: garden.plot.map((slot) => (slot ? { ...slot } : null)), ...(garden.pa !== null ? { pa: garden.pa } : {}) };
  }

  // Server times for the plan that was sent; slots changed since keep their own until the next save
  function applyTimes(sent, times, serverNow) {
    if (Number.isFinite(serverNow)) offset = serverNow - Date.now();
    for (const piece of sent.pieces) {
      const stamped = times && times[piece.pid];
      const garden = gardens.get(piece.pid);
      if (!stamped || !garden) continue;
      stamped.forEach((entry, index) => {
        const local = garden.plot[index];
        const was = piece.plot[index];
        if (!local || !was || local.c !== was.c || (local.q || 0) !== (was.q || 0)) return;
        // A new seedling the server did not accept is cleared
        if (!entry) {
          if (was.q === 1) garden.plot[index] = null;
          return;
        }
        local.t = entry[0];
        if (entry[1] > 0) local.d = entry[1];
        else delete local.d;
      });
    }
    changed();
  }

  const knownSet = () => new Set(knownCrops(crops.found.map((entry) => entry.crop)));
  const foundSet = () => new Set(crops.found.map((entry) => entry.crop));
  // Seedlings of found crops show as the crop; true when any changed
  const settle = () => {
    const found = foundSet();
    let settled = false;
    for (const garden of gardens.values()) if (settleSeedlings(garden.plot, found)) settled = true;
    return settled;
  };

  // Seedlings from older saves: each stays locked to its crop; one whose crop is unknown is cleared and logged
  function mendSeedlings() {
    let mended = false;
    for (const [pid, garden] of gardens) {
      garden.plot.forEach((slot, index) => {
        if (!slot || slot.q !== 1) return;
        if (slot.p) {
          delete slot.p;
          mended = true;
        }
        if (cropById(slot.c) && !isStarter(slot.c)) return;
        console.warn(`Cleared a seedling with no crop to grow into: plot ${pid}, slot ${index}, ${slot.c}`);
        garden.plot[index] = null;
        mended = true;
      });
    }
    return mended;
  }

  // Plants a known crop in an empty slot where it grows: water crops in a tray, soil crops outside one. Returns a reason, or '' when planted
  function plant(instance, index, cropId) {
    const garden = gardenOf(instance);
    const crop = cropById(cropId);
    if (!garden || !crop || index < 0 || index >= garden.plot.length) return 'none';
    if (garden.plot[index]) return 'taken';
    if (!knownSet().has(cropId)) return 'unknown';
    if (crop.wet && !isWetType(plotTypeOf(instance))) return 'wet';
    if (crop.grows === 'soil' && isWetType(plotTypeOf(instance))) return 'soil';
    garden.plot[index] = { c: cropId, t: plantedAt() };
    recent.splice(0, recent.length, cropId, ...recent.filter((id) => id !== cropId).slice(0, RECENT_MAX - 1));
    changed();
    return '';
  }

  // Fills every empty slot of a plot; count planted
  function fill(instance, cropId) {
    const garden = gardenOf(instance);
    if (!garden) return 0;
    let planted = 0;
    garden.plot.forEach((slot, index) => {
      if (!slot && plant(instance, index, cropId) === '') planted += 1;
    });
    return planted;
  }

  // Takes a plant or seedling out
  function clear(instance, index) {
    const garden = gardenOf(instance);
    if (!garden || !garden.plot[index]) return false;
    garden.plot[index] = null;
    changed();
    return true;
  }

  const watered = (flows, id) => {
    const report = flows && flows.services && flows.services.water && flows.services.water.consumers ? flows.services.water.consumers[id] : null;
    return !report || report.status === SERVED;
  };

  // One growth tick: pauses follow water, empty slots whose grown neighbours match a recipe sprout a "?"; true when the plan changed
  function tick(modules, flows) {
    const time = now();
    let dirty = settle();
    const plots = modules.filter((instance) => isPlot(instance) && instance.pid !== undefined);
    // Every plot gets its garden first, a new one included
    for (const instance of plots) gardenOf(instance);
    if (flows && flows.services) {
      for (const instance of plots) {
        const garden = gardenOf(instance);
        const wet = watered(flows, instance.id);
        if (!wet && garden.pa === null) {
          pauseGarden(garden, time);
          dirty = true;
        } else if (wet && garden.pa !== null) {
          resumeGarden(garden, time);
          dirty = true;
        }
      }
    }
    const facts = plotFacts(plots);
    const found = foundSet();
    const slotAt = (pid, index) => (gardens.get(pid) || { plot: [] }).plot[index] || null;
    const grownBy = (slot, pid) => growthOf(slot, time, (gardens.get(pid) || {}).pa ?? null) >= 1;
    for (const plot of facts) {
      const garden = gardens.get(plot.pid);
      garden.plot.forEach((slot, index) => {
        if (slot) return;
        const match = matchAt(facts, plot, index, slotAt, grownBy);
        if (!match || found.has(match.crop) || CROP_STARTERS.includes(match.crop)) return;
        const last = (crops.tries[match.crop] || {}).last;
        if (last && last === tryKey(plot.pid, index, match.parents)) return;
        if (cropById(match.crop).wet && !isWetType(plot.type)) return;
        garden.plot[index] = { c: match.crop, t: time, q: 1 };
        dirty = true;
      });
    }
    if (dirty) changed();
    return dirty;
  }

  // What a plot holds at a glance: crops with counts, stages, empty slots, seedlings, pause
  function summary(instance) {
    const garden = gardenOf(instance);
    if (!garden) return null;
    const time = now();
    const byCrop = new Map();
    let empty = 0;
    let seedlings = 0;
    let seedlingsGrown = 0;
    for (const slot of garden.plot) {
      if (!slot) {
        empty += 1;
        continue;
      }
      const share = growthOf(slot, time, garden.pa);
      if (slot.q === 1) {
        seedlings += 1;
        if (share >= 1) seedlingsGrown += 1;
        continue;
      }
      if (!byCrop.has(slot.c)) byCrop.set(slot.c, { crop: slot.c, count: 0, grown: 0, left: Infinity, share: 1 });
      const entry = byCrop.get(slot.c);
      entry.count += 1;
      if (share >= 1) entry.grown += 1;
      else {
        entry.left = Math.min(entry.left, timeLeft(slot, time, garden.pa));
        entry.share = Math.min(entry.share, share);
      }
    }
    const list = [...byCrop.values()].map((entry) => ({ ...entry, stage: entry.grown === entry.count ? 'grown' : stageOf(entry.share) }));
    return { crops: list, empty, seedlings, seedlingsGrown, paused: garden.pa !== null, type: plotTypeOf(instance) };
  }

  // Every plant to draw: spot, crop, growth, its seed for variation; seedlings marked
  function plantsOf(modules) {
    const time = now();
    const list = [];
    const beds = bridgeBeds(modules);
    const joins = plotJoins(modules);
    for (const instance of modules) {
      const garden = isPlot(instance) ? gardenOf(instance) : null;
      if (!garden) continue;
      const slots = slotLayout({ ...withBridgeFields(instance, beds.get(instance.id)), bm: joins.get(instance.id) || 0 });
      garden.plot.forEach((slot, index) => {
        if (!slot || !slots[index]) return;
        list.push({ ...slots[index], pid: instance.pid, module: instance.id, crop: slot.c, share: growthOf(slot, time, garden.pa), sprout: slot.q === 1, seed: instance.pid * 97 + index * 13 + 7 });
      });
    }
    return list;
  }

  return {
    gardens,
    gardenOf,
    newPlotId,
    load,
    pieceFields,
    applyTimes,
    plant,
    fill,
    clear,
    tick,
    summary,
    plantsOf,
    now,
    recent: () => [...recent],
    conditions: () => [...conditions],
    // A condition is discovered once it is active on any plot; true when one is new
    noteConditions(modules) {
      const seen = withActive(conditions, plotFacts(modules.filter((instance) => isPlot(instance) && instance.pid !== undefined)));
      if (seen === conditions) return false;
      conditions = seen;
      changed();
      return true;
    },
    planFields: () => (conditions.length > 0 ? { cd: [...conditions] } : {}),
    known: () => [...knownSet()],
    found: () => crops.found,
    setCrops(next, serverNow) {
      crops = { found: (next && next.found) || [], tries: (next && next.tries) || {} };
      if (Number.isFinite(serverNow)) offset = serverNow - Date.now();
      settle();
      changed();
    },
    crops: () => crops,
    // A claim's answer: the slot as the server keeps it
    setSlot(pid, index, slot) {
      const garden = gardens.get(pid);
      if (!garden || index < 0 || index >= garden.plot.length) return;
      garden.plot[index] = slot ? { ...slot } : null;
      changed();
    },
    // Every plant grown at once (module test page)
    ripen() {
      for (const garden of gardens.values()) for (const slot of garden.plot) if (slot) slot.t = now() - MODULE_TEST_INSTANT_MS;
      changed();
    },
    onChange: (listener) => listeners.push(listener),
    slotAt: (pid, index) => (gardens.get(pid) || { plot: [] }).plot[index] || null,
    hooks,
  };
}
