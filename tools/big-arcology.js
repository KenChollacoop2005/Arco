import { writeFileSync } from 'node:fs';
import { plinthCells } from '../js/core/grid.js';
import { basicById, residentKey, planModules } from '../js/core/arcology.js';
import { residentCapacity } from '../js/core/catalog.js';
import { rollResident } from '../js/core/residents.js';
import { stampLook } from '../js/core/basiclooks.js';
import { serviceBase, drawnRoute, emptyWiring, wiringProblems } from '../js/core/wiring.js';
import { ARCOLOGY_PLAN_PORTS, MODULE_TEST_STREAM, STORY_MM } from '../js/config.js';
import { makeRng } from '../js/core/rng.js';
import { isPvcLook } from '../js/core/hydrolooks.js';
import { LOOK_ERA, LOOK_SPAN } from '../js/config.js';

// A large local Arcology for timing: filled plinth, tall towers, lines, planters, hydroponics, many residents
// Writes tests/fixtures/arcology-big.json; a test driver sets it as window.moduleTestFixture on #debug-modules
const OUT = new URL('../tests/fixtures/arcology-big.json', import.meta.url);
const SEED = 9001; // fixed layout seed
const TOWER_FLOORS = [3, 7]; // fewest and most floors of a housing tower
const LINE_LIFT_STORIES = 0.6; // drawn lines rise this far above the higher port
const RESIDENTS = 72; // residents housed, spread over the homes

const rng = makeRng(SEED);
const stream = new Set(Array.from({ length: MODULE_TEST_STREAM.from - MODULE_TEST_STREAM.to + 1 }, (unused, step) => `${MODULE_TEST_STREAM.line},${MODULE_TEST_STREAM.from - step}`));
const cells = plinthCells().filter(([x, y]) => !(x === 0 && y === 0) && !stream.has(`${x},${y}`) && !(x === 1 && y === 0));

// A PVC look seed near a number
function pvcSeed(from) {
  let seed = from * 7919;
  while (!isPvcLook(seed, LOOK_ERA)) seed++;
  return seed;
}

// What stands on each cell: sources and pumps, beds, or a tower
const pieces = [];
let hydroCount = 0;
const place = (id, x, y, z) => {
  const entry = basicById(id);
  const piece = { key: entry.key, cell: [x, y, z], rot: 0 };
  // Every other hydroponic wears a PVC look, the heaviest to draw
  const pvc = ['hydro', 'hydrofull'].includes(id) && hydroCount++ % 2 === 0;
  pieces.push({ ...piece, ...(pvc ? { look: LOOK_ERA * LOOK_SPAN + pvcSeed(pieces.length) } : stampLook({ ...entry.variant, x, y, z, rot: 0 })) });
  return pieces.length - 1;
};
cells.forEach(([x, y], index) => {
  const pick = (x * 7 + y * 13 + 100) % 11;
  if (index % 17 === 0) return place('power', x, y, 0);
  if (index % 17 === 8) return place('water', x, y, 0);
  if (index % 17 === 4) return place('pump', x, y, 0);
  if (pick < 2) return place(rng.chance(0.5) ? 'hydro' : 'hydrofull', x, y, 0);
  if (pick < 3) return place(rng.chance(0.5) ? 'plot' : 'farm', x, y, 0);
  const floors = rng.int(TOWER_FLOORS[0], TOWER_FLOORS[1]);
  for (let z = 0; z < floors; z++) place(z % 3 === 2 ? 'studio' : 'home', x, y, z);
});

// Placed modules as the game lays them out
const modules = planModules({ pieces, core: [0, 0] }, []);

// Drawn lines: each consumer port to the nearest source port of its type, kept only when the drawing rules pass
const base = serviceBase(modules);
const ports = base.mounts.filter((port) => port.active);
const sources = { power: ports.filter((port) => port.type === 'power' && ['generator', 'core'].includes(familyOf(port.module))), water: ports.filter((port) => port.type === 'water-out') };
function familyOf(id) { return (modules.find((instance) => instance.id === id) || {}).family; }
let wiring = emptyWiring();
const used = new Set();
for (const port of ports) {
  const type = port.type === 'power' ? 'power' : port.type === 'water-in' ? 'water' : null;
  if (!type || used.has(`${port.module}:${port.index}`) || sources[type].some((source) => source === port)) continue;
  const near = sources[type].filter((source) => source.module !== port.module).sort((a, b) => Math.hypot(a.position[0] - port.position[0], a.position[1] - port.position[1]) - Math.hypot(b.position[0] - port.position[0], b.position[1] - port.position[1]));
  for (const source of near.slice(0, 2)) {
    const top = Math.max(source.position[2], port.position[2]) + LINE_LIFT_STORIES * STORY_MM;
    const tries = [[], [[source.position[0], source.position[1], top], [port.position[0], port.position[1], top]]];
    const made = tries.map((pivots) => ({ a: { module: source.module, index: source.index }, b: { module: port.module, index: port.index }, type, pivots })).find((connection) => drawnRoute(base, connection, wiring).ok && wiringProblems(base, { ...wiring, connections: [...wiring.connections, connection] }).length === 0);
    if (!made) continue;
    wiring = { ...wiring, connections: [...wiring.connections, made] };
    used.add(`${port.module}:${port.index}`);
    break;
  }
}

// Residents, one per home slot, rolled like Daily residents
const slots = modules.filter((instance) => residentCapacity(instance) > 0).flatMap((instance) => Array.from({ length: residentCapacity(instance) }, () => instance.id));
const homes = Array.from({ length: Math.min(RESIDENTS, slots.length) }, (unused, index) => slots[Math.floor(index * slots.length / RESIDENTS)]);
const residents = homes.map((home, index) => {
  const id = index + 1;
  const record = { ...rollResident(SEED + id, `r${id}`), id: `r${id}`, start: null, home: null, rarity: 'common', source: 'daily', collected: 0, homeFamily: null };
  return { id, record, rarity: 'common', source: 'daily', perk: null, perks: { v: 1, perks: [], prefers: null }, status: 'arcology', acquired: 0, left: null, legacy: false, notice: null, leaves: null, grace: false, warned: false, likes: null };
});
const draft = { pieces, residents: Object.fromEntries(residents.map((entry, index) => [residentKey(entry.id), homes[index]])), wires: wiring, skins: {}, core: [0, 0], ports: ARCOLOGY_PLAN_PORTS };
writeFileSync(OUT, JSON.stringify({ arcology: { draft }, residents }));
console.log(`${pieces.length} pieces, ${Math.max(...pieces.map((piece) => piece.cell[2])) + 1} floors, ${wiring.connections.length} lines, ${residents.length} residents`);
