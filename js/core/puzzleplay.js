import { joinOf } from './mainjoin.js';
import { PIECE_ID_BASE } from '../config.js';
import { variantKey } from './grid.js';
import { residentRecord, happiness } from './roster.js';
import { scorePuzzleLayout, scoreArcologyLoose, layoutModules, unusedTrayPieces, demolishedCount, movedSiteCount, layoutKey, structureKey, autoFor, scoringResidents, sharesNeeds, glareSightOn, cableClutterOn, oldPowerFor, oneFeedFor, floorRuleOf } from './puzzle.js';
import { mapWiring, wiringEmpty, baseFrom, emptyWiring } from './wiring.js';
import { residentExtras, structureResults, evaluateResidents } from './residents.js';
import { scoreLayout } from './scoring.js';

export const DAILY_FIRST_DATE = '2026-11-19'; // daily number 1
const DAY_MS = 86400000; // one day in milliseconds
export const SHARE_MARKS = { met: '🟩', missed: '⬜', hate: '🟥', dream: '🟨', dreamMissed: '⬛' }; // share grid squares
export const SHARE_WORDS = { ofPar: 'of par', points: 'pts', par: 'par' }; // share text words, draft copy

// Daily number counted from the first daily
export const dailyNumber = (date) => Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(DAILY_FIRST_DATE + 'T00:00:00Z')) / DAY_MS) + 1;

// Start of a puzzle: the locked site and residents in their start homes
export function puzzleStart(puzzle) {
  return {
    modules: puzzle.site.map((instance) => ({ ...instance })),
    records: puzzle.residents.map((resident) => residentRecord(resident, resident.start === undefined ? null : resident.start)),
  };
}

// Placed tray pieces of a build, in placement order
const piecesOf = (modules) => modules.filter((instance) => instance.id >= PIECE_ID_BASE).sort((first, second) => first.id - second.id);

// Site pieces no longer in the build, by key
function returnedOf(puzzle, modules) {
  const present = new Set(modules.map((instance) => instance.id));
  return puzzle.site.filter((instance) => !present.has(instance.id));
}

// Tray entries with what is left after the pieces placed; returned site pieces join their key
export function trayLeft(puzzle, modules) {
  const used = new Map();
  for (const instance of piecesOf(modules)) used.set(variantKey(instance), (used.get(variantKey(instance)) || 0) + 1);
  const entries = puzzle.tray.map((entry) => ({ key: entry.key, variant: entry.variant, total: entry.count }));
  for (const instance of returnedOf(puzzle, modules)) {
    const key = variantKey(instance);
    const entry = entries.find((item) => item.key === key);
    if (entry) entry.total += 1;
    else {
      const { id, x, y, z, rot, ...variant } = instance;
      entries.push({ key, variant, total: 1 });
    }
  }
  // Returned site pieces still off the plinth, which cost their demolition
  const returned = new Map();
  for (const instance of returnedOf(puzzle, modules)) returned.set(variantKey(instance), (returned.get(variantKey(instance)) || 0) + 1);
  return entries.map((entry) => ({ ...entry, count: entry.total - (used.get(entry.key) || 0), site: Math.max(0, (returned.get(entry.key) || 0) - (used.get(entry.key) || 0)) }));
}

// Layout of a build, pieces renumbered from 1000
export function layoutOf(modules, assignments, site = [], wiring = null) {
  const toLayout = new Map();
  const pieces = piecesOf(modules).map((instance, index) => {
    toLayout.set(instance.id, PIECE_ID_BASE + index);
    return { key: variantKey(instance), cell: [instance.x, instance.y, instance.z], rot: instance.rot & 3, ...(instance.pe !== undefined ? { pe: instance.pe } : {}), ...joinOf(instance) };
  });
  const fromLayout = new Map([...toLayout].map(([buildId, layoutId]) => [layoutId, buildId]));
  const byId = new Map(modules.map((instance) => [instance.id, instance]));
  const moves = {};
  for (const instance of site) {
    const now = byId.get(instance.id);
    if (!now) moves[instance.id] = null;
    // Once moved, a site piece stays moved even back on its spot
    else if (now.siteMoved || now.x !== instance.x || now.y !== instance.y || now.z !== instance.z || (now.rot & 3) !== (instance.rot & 3)) moves[instance.id] = { cell: [now.x, now.y, now.z], rot: now.rot & 3 };
  }
  // Home ids: site ids kept, removed pieces none
  const mapHome = (home) => (home === null || home === undefined ? null : home >= PIECE_ID_BASE ? toLayout.get(home) || null : moves[home] === null ? null : home);
  const residents = Object.fromEntries(Object.entries(assignments).map(([id, home]) => [id, mapHome(home)]));
  const layout = { pieces, residents };
  if (Object.keys(moves).length > 0) layout.site = moves;
  if (!wiringEmpty(wiring)) {
    const mapModule = (id) => (!byId.has(id) ? null : id >= PIECE_ID_BASE ? toLayout.get(id) : id);
    const wires = mapWiring(wiring, mapModule);
    if (!wiringEmpty(wires)) layout.wires = wires;
  }
  return { layout, toLayout, fromLayout };
}

// What the scorer saw of a piece: looks, skins and plot slots never change a score
const scoredPiece = (piece) => ({ key: piece.key, cell: piece.cell, rot: piece.rot, ...(piece.pe !== undefined ? { pe: piece.pe } : {}), ...joinOf(piece) });
const housedOf = (map) => Object.fromEntries(Object.entries(map || {}).filter(([, home]) => home !== null && home !== undefined));
const sameJson = (first, second) => JSON.stringify(first) === JSON.stringify(second);

// The first part of a plan a scored layout does not match: pieces, residents or wires; null when it matches
export function layoutDiff(layout, plan) {
  if (!layout) return 'missing';
  if (!sameJson(layout.pieces.map(scoredPiece), plan.pieces.map(scoredPiece))) return 'pieces';
  if (!sameJson(housedOf(layout.residents), housedOf(plan.residents))) return 'residents';
  if (!sameJson(layout.wires || emptyWiring(), plan.wires || emptyWiring())) return 'wires';
  return null;
}

// Contribution key, so the same item before and after lines up
const itemKey = (item) => `${item.resident}|${item.kind}|${item.id}`;

// Changes between two scores: total and the biggest single cause
export function scoreChange(before, after) {
  const total = (after ? after.points : 0) - (before ? before.points : 0);
  const old = new Map((before ? before.contributions : []).map((item) => [itemKey(item), item.points]));
  const fresh = new Map((after ? after.contributions : []).map((item) => [itemKey(item), item]));
  const changes = [];
  for (const [key, item] of fresh) if ((old.get(key) || 0) !== item.points) changes.push({ ...item, delta: item.points - (old.get(key) || 0) });
  for (const [key, points] of old) if (!fresh.has(key)) {
    const [resident, kind, id] = key.split('|');
    changes.push({ resident: resident === 'null' ? null : resident, kind, id, delta: -points });
  }
  changes.sort((first, second) => Math.abs(second.delta) - Math.abs(first.delta));
  return { total, cause: changes[0] || null, changes };
}

// Share text: rows per resident and the link
export function shareText({ title, residents, evaluations, score, par, link = '' }) {
  const byId = new Map(evaluations.map((result) => [result.id, result]));
  const rows = residents.map((resident) => {
    const result = byId.get(resident.id);
    const placed = !!result && result.home !== null;
    const marks = resident.wants.map((want, index) => (placed && result.wants[index].met ? SHARE_MARKS.met : SHARE_MARKS.missed));
    if (placed) for (const hate of result.hates) if (hate.triggered) marks.push(SHARE_MARKS.hate);
    if (resident.dream) marks.push(placed && result.dream.met ? SHARE_MARKS.dream : SHARE_MARKS.dreamMissed);
    return marks.join('');
  });
  return [`${title} · ${score.percent}% ${SHARE_WORDS.ofPar}`, ...rows, `${score.points} ${SHARE_WORDS.points} · ${SHARE_WORDS.par} ${par}`, ...(link ? [link] : [])].join('\n');
}

// Short share: squares for needs and wants met
export function shortShareText({ title, percent, residents, evaluations, link = '' }) {
  const byId = new Map(evaluations.map((result) => [result.id, result]));
  const squares = residents.flatMap((resident) => {
    const result = byId.get(resident.id);
    const placed = !!result && result.home !== null;
    const needs = resident.needs.map((need, index) => (placed && result.needs[index] && result.needs[index].met ? SHARE_MARKS.met : SHARE_MARKS.missed));
    const wants = resident.wants.map((want, index) => (placed && result.wants[index] && result.wants[index].met ? SHARE_MARKS.met : SHARE_MARKS.missed));
    return [...needs, ...wants];
  });
  return [`${title}: ${percent}%`, squares.join(''), ...(link ? [link] : [])].join('\n');
}

const BLOCKING = ['bad-layout', 'unknown-piece']; // problems that leave nothing to score

// Score without the validity rules, so the counter moves while a layout is not valid yet
function looseScore(puzzle, layout, cache) {
  const modules = layoutModules(puzzle, layout);
  const assignments = Object.fromEntries(puzzle.residents.map((resident) => [resident.id, layout.residents[resident.id] === undefined ? null : layout.residents[resident.id]]));
  const extra = residentExtras(puzzle.residents, assignments);
  const key = layoutKey(layout, extra);
  let results = cache.get(key);
  if (!results) {
    results = structureResults(modules, puzzle.seed, extra, { wiring: layout.wires || null, base: layout.wires ? baseFrom(cache, structureKey(layout), modules) : null, auto: autoFor(puzzle), decor: false, oldPower: oldPowerFor(puzzle), oneFeed: oneFeedFor(puzzle) });
    cache.set(key, results);
  }
  const evaluations = evaluateResidents(modules, results, scoringResidents(puzzle), assignments, null, { needShare: sharesNeeds(puzzle), glareSight: glareSightOn(puzzle), cableClutter: cableClutterOn(puzzle), floorRule: floorRuleOf(puzzle) });
  return { score: scoreLayout(evaluations, { unused: unusedTrayPieces(puzzle, layout), par: puzzle.par ? puzzle.par.points : 0, demolished: demolishedCount(puzzle, layout), moved: movedSiteCount(puzzle, layout) }), evaluations };
}

// Live score for play: validity, score, evaluations, and raw points per candidate home
export function playScore(puzzle, layout, { preview = null, cache = new Map() } = {}) {
  const checked = scorePuzzleLayout(puzzle, layout, { cache });
  let { score, evaluations } = checked;
  // The Arcology never leaves its rules; blocked lines carry nothing
  const arcology = !!(puzzle.effects && puzzle.effects.arcology);
  let blocked = [];
  if (!checked.valid && !checked.problems.some((problem) => BLOCKING.includes(problem))) ({ score, evaluations, blocked = [] } = arcology ? scoreArcologyLoose(puzzle, layout, { cache }) : looseScore(puzzle, layout, cache));
  const previews = {};
  if (preview && score) {
    for (const home of preview.homes) {
      const moved = { ...layout, residents: { ...layout.residents, [preview.resident]: home } };
      previews[home] = (arcology ? scoreArcologyLoose(puzzle, moved, { cache, blocked }) : looseScore(puzzle, moved, cache)).score.raw;
    }
  }
  const lines = blocked.map((line) => ({ index: line.index, type: line.type, reason: line.reason, points: line.points }));
  return { valid: checked.valid, problems: checked.problems, details: checked.details || {}, score, evaluations, previews, ...(arcology ? { blocked: lines } : {}) };
}

// What a Daily sends: score and meters from one fresh scoring of the layout itself
export function submissionOf(puzzle, layout, { cache = new Map() } = {}) {
  const scored = playScore(puzzle, layout, { cache });
  if (!scored.valid || !scored.score) return null;
  const meters = Object.fromEntries(scored.evaluations.map((evaluation) => [evaluation.id, happiness(evaluation).segments]));
  return { puzzleId: puzzle.id, layout, points: scored.score.points, percent: scored.score.percent, happiness: meters };
}

// Problems in the order a player should fix them
export const PROBLEM_ORDER = ['bad-layout', 'unknown-piece', 'anchor-moved', 'over-count', 'placement', 'site-broken', 'unstable', 'not-a-home', 'home-full', 'unknown-resident', 'bad-wire'];

// Submit state from a live report: ready, or the one problem to show
export function submitStatus(report) {
  if (!report) return { ready: false, problem: null };
  if (report.valid) return { ready: true, problem: null };
  const ranked = [...report.problems].sort((first, second) => PROBLEM_ORDER.indexOf(first) - PROBLEM_ORDER.indexOf(second));
  return { ready: false, problem: ranked[0] || null, detail: (report.details || {})[ranked[0]] || null };
}
