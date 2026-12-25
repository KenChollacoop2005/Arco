import { analyze } from '../core/analysis.js';
import { planServices } from '../core/services.js';
import { pourPaths } from '../core/falls.js';
import { walkingNetwork, walkingLines, plinthRoutes } from '../core/walking.js';
import { lightPlan } from '../core/lights.js';
import { particleEmitters } from '../core/emitters.js';
import { residentExtras, structureResults, evaluateResidents } from '../core/residents.js';
import { scoreLayout } from '../core/scoring.js';
import { playScore, submissionOf } from '../core/puzzleplay.js';
import { floorRuleOf } from '../core/puzzle.js';
import { attachFx } from '../core/fx.js';
import { mergeExtra } from '../core/perkeffects.js';
import { serviceBase } from '../core/wiring.js';
import { structureHash, setPlinth } from '../core/grid.js';

// Ports, string context and route graphs of the last structure, reused while only the wiring changes
let lastBase = { hash: null, base: null };
function baseOf(modules) {
  const hash = structureHash(modules);
  if (lastBase.hash !== hash) lastBase = { hash, base: serviceBase(modules) };
  return lastBase.base;
}

const PLAY_CACHE_MAX = 400; // structure results kept for one puzzle
let playCache = { id: null, entries: new Map() };

// Puzzle play scores share one cache per puzzle
function puzzleReport({ puzzle, layout, preview }) {
  const cacheId = `${puzzle.id}:${floorRuleOf(puzzle)}`;
  if (playCache.id !== cacheId || playCache.entries.size > PLAY_CACHE_MAX) playCache = { id: cacheId, entries: new Map() };
  return playScore(puzzle, layout, { preview, cache: playCache.entries });
}

// Active string ports, only what the renderer and inspector need
const portView = (port) => ({ module: port.module, index: port.index, type: port.type, capacity: port.capacity, position: port.position, normal: port.normal, ...(port.relay ? { relay: true } : {}), ...(port.pass ? { pass: true } : {}), ...(port.roof ? { roof: true } : {}), ...(port.extra ? { extra: true } : {}), ...(port.grouped ? { grouped: true } : {}) });

// Residents scored on a structure; previews give raw points per candidate home for one resident
function residentReport({ modules, seed, residents, assignments, preview, wiring = null, floorRule }) {
  const structure = baseOf(modules);
  const score = (given, cached) => {
    const results = cached || structureResults(modules, seed, residentExtras(residents, given), { wiring, base: structure });
    const evaluations = evaluateResidents(modules, results, residents, given, null, { floorRule });
    const layout = scoreLayout(evaluations, { unused: 0 });
    return { evaluations, points: layout.points, raw: layout.raw, results };
  };
  const base = score(assignments);
  const previews = {};
  if (preview) {
    const mover = residents.find((resident) => resident.id === preview.resident);
    // Extra water or power changes the services, so those rerun
    const extraWant = !!mover && mover.wants.some((trait) => trait.id === 'water' || trait.id === 'power');
    for (const home of preview.homes) previews[home] = score({ ...assignments, [preview.resident]: home }, extraWant ? null : base.results).raw;
  }
  return { evaluations: base.evaluations, points: base.points, raw: base.raw, previews };
}

// Added demand shown: residents' extra wants, then the Arcology's perks
const shownExtra = (want, effects) => mergeExtra(want || {}, effects);

// Water, power and lines again after a wiring change, with the lights they feed
// effects: the Arcology's perk effects by module id, or none; want: residents' extra wants by home
function flowsReport({ modules, seed, wiring, auto = true, decor = true, effects = null, oldPower = false, oneFeed = false, want = null }) {
  const started = performance.now();
  const reused = lastBase.hash === structureHash(modules);
  const base = baseOf(modules);
  if (effects) {
    attachFx(modules, effects);
    attachFx(base.modules, effects);
  }
  const services = planServices(modules, seed, { base, wiring, auto, decor, oldPower, oneFeed, extra: shownExtra(want, effects) });
  return { services, lights: lightPlan(modules, services), solveMs: Math.round(performance.now() - started), reused };
}

self.onmessage = (event) => {
  setPlinth(event.data.plinth);
  const { id, modules, seed } = event.data;
  if (event.data.kind === 'flows') {
    try {
      self.postMessage({ id, done: true, result: flowsReport(event.data) });
    } catch (error) {
      self.postMessage({ id, error: String(error && error.message ? error.message : error) });
    }
    return;
  }
  // A Daily's submission scored again from the layout it sends
  if (event.data.kind === 'submission') {
    try {
      self.postMessage({ id, done: true, result: submissionOf(event.data.puzzle, event.data.layout) });
    } catch (error) {
      self.postMessage({ id, error: String(error && error.message ? error.message : error) });
    }
    return;
  }
  if (event.data.kind === 'residents' || event.data.kind === 'puzzle') {
    try {
      self.postMessage({ id, done: true, result: event.data.kind === 'puzzle' ? puzzleReport(event.data) : residentReport(event.data) });
    } catch (error) {
      self.postMessage({ id, error: String(error && error.message ? error.message : error) });
    }
    return;
  }
  try {
    // Flow networks ride along with the analysis
    const base = baseOf(modules);
    const { mounts, context } = base;
    const ports = mounts.filter((port) => port.active).map(portView);
    // The Arcology's rules and perks on the modules; none clears what an earlier call set
    const effects = event.data.effects || null;
    attachFx(modules, effects);
    attachFx(base.modules, effects);
    // Water, power and lines as strings on the physical ports, manual ones pinned
    const services = planServices(modules, seed, { base, wiring: event.data.wiring || null, auto: event.data.auto !== false, decor: event.data.decor !== false, oldPower: event.data.oldPower === true, oneFeed: event.data.oneFeed === true, extra: shownExtra(event.data.want, effects) });
    // Pours from runoff and disposal stubs
    const flows = { ports, services, pours: pourPaths(modules, context) };
    // Walking: per module reach and nearest amenities, and the drawing lines
    const network = walkingNetwork(modules);
    const walking = { modules: network.modules, lines: walkingLines(network, modules), routes: plinthRoutes(network) };
    // Lit windows, outdoor lights and the cells they light
    const lights = lightPlan(modules, services);
    self.postMessage({ id, done: true, result: { ...analyze(modules), flows, walking, lights, emitters: particleEmitters(modules) } });
  } catch (error) {
    self.postMessage({ id, error: String(error && error.message ? error.message : error) });
  }
};
