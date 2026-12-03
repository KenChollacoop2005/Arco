import { starterPlan, starterSeed, arcologyPuzzle, planLayout, residentKey } from '../../js/core/arcology.js';
import { layoutModules } from '../../js/core/puzzle.js';
import { rollResident, evaluateResidents, structureResults, residentExtras } from '../../js/core/residents.js';
import { residentRecord } from '../../js/core/roster.js';
import { residentCapacity } from '../../js/core/catalog.js';
import { serviceBase } from '../../js/core/wiring.js';

const PLAYERS = [1, 2, 3, 4, 5]; // starters measured
const RUNS = 3; // timed runs per starter, after one warm-up
const BUDGET_MS = 10; // Worker CPU budget a filing check must fit

// Happiness only: services on the drawn lines, then the resident evaluation; no placement or stability checks
function happinessCheck(puzzle, layout) {
  const modules = layoutModules(puzzle, layout);
  const results = structureResults(modules, puzzle.seed, residentExtras(puzzle.residents, layout.residents), { wiring: layout.wires || null, base: serviceBase(modules), auto: false, decor: false });
  return evaluateResidents(modules, results, puzzle.residents, layout.residents);
}

const times = [];
for (const player of PLAYERS) {
  const seed = starterSeed(player, '2026-12-03');
  const plan = starterPlan(seed);
  const residents = [1, 2].map((id) => residentRecord(rollResident(seed + id, residentKey(id), { amenities: ['shop'], others: [], names: [] }), null));
  const puzzle = arcologyPuzzle({ seed, groups: [], residents });
  const homes = layoutModules(puzzle, planLayout(plan)).filter((instance) => residentCapacity(instance) > 0).flatMap((instance) => Array(residentCapacity(instance)).fill(instance.id));
  const layout = planLayout({ ...plan, residents: { [residentKey(1)]: homes[0], [residentKey(2)]: homes[1] } });
  happinessCheck(puzzle, layout);
  for (let run = 0; run < RUNS; run++) {
    const started = performance.now();
    happinessCheck(puzzle, layout);
    times.push(performance.now() - started);
  }
}
times.sort((first, second) => first - second);
console.log(`happiness check on ${PLAYERS.length} starters, ${times.length} runs: min ${times[0].toFixed(1)} ms, median ${times[Math.floor(times.length / 2)].toFixed(1)} ms, max ${times[times.length - 1].toFixed(1)} ms (budget ${BUDGET_MS} ms)`);
