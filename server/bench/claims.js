import { starterPlan, starterSeed, basicById, planModules } from '../../js/core/arcology.js';
import { instanceCells } from '../../js/core/grid.js';
import { stampGardens } from '../../js/core/garden.js';
import { gardenCheck, claimOutcome, storedPlan } from '../src/farming.js';

const PLAYERS = [1, 2, 3, 4, 5]; // starters measured
const RUNS = 5; // timed runs per starter, after one warm-up
const PLOTS = 24; // farm plots added to each starter
const BUDGET_MS = 10; // Worker CPU budget a request must fit
const DAY = 86400000;
const NOW = 1_800_000_000_000;

// A starter with a field of planted farm plots; plot 1 has a grown barley seedling between two wheat
function gardenPlan(player) {
  const plan = starterPlan(starterSeed(player, '2026-12-03'));
  const taken = new Set(planModules(plan).flatMap((instance) => instanceCells(instance).map((cell) => cell.join(','))));
  const key = basicById('plot').key;
  const pieces = [];
  for (let y = -6; y <= 6 && pieces.length < PLOTS; y++) {
    for (let x = -6; x <= 6 && pieces.length < PLOTS; x++) {
      if (taken.has(`${x},${y}`)) continue;
      const pid = pieces.length + 1;
      const plot = Array.from({ length: 9 }, (unused, index) => (index % 3 === 0 ? { c: 'wheat', t: NOW - 10 * DAY } : index % 3 === 1 ? { c: 'mint', t: NOW - 10 * DAY } : null));
      if (pid === 1) plot.splice(0, 9, null, { c: 'wheat', t: NOW - 10 * DAY }, null, { c: 'wheat', t: NOW - 10 * DAY }, { c: 'barley', t: NOW - DAY, q: 1 }, null, null, null, null);
      pieces.push({ key, cell: [x, y, 0], rot: 0, pid, plot });
    }
  }
  return { ...plan, pieces: [...plan.pieces, ...pieces] };
}

// What a claim request runs in the Worker: the garden check, the stamping, then the claim with light, height and neighbours
function claimRequest(plan, stored) {
  if (gardenCheck(plan, []).length > 0) throw new Error('garden check failed');
  const stamped = stampGardens(plan, stored, NOW).plan;
  const outcome = claimOutcome({ plan: stamped, groups: [], rows: [], pid: 1, index: 4, playerId: 7, now: NOW });
  if (outcome.refused) throw new Error(outcome.refused);
  return outcome;
}

const times = [];
for (const player of PLAYERS) {
  const plan = gardenPlan(player);
  const stored = storedPlan(JSON.stringify(plan));
  claimRequest(plan, stored);
  for (let run = 0; run < RUNS; run++) {
    const started = performance.now();
    claimRequest(plan, stored);
    times.push(performance.now() - started);
  }
}
times.sort((first, second) => first - second);
console.log(`claim check on ${PLAYERS.length} starters with ${PLOTS} plots, ${times.length} runs: min ${times[0].toFixed(2)} ms, median ${times[Math.floor(times.length / 2)].toFixed(2)} ms, max ${times[times.length - 1].toFixed(2)} ms (budget ${BUDGET_MS} ms)`);
