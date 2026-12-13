// Writes js/tutorial/basicspuzzle.js: the tutorial site, tray, residents, par and its drawn lines
// Run: node tools/make-tutorial.js (add --check to verify without writing)
import { writeFileSync } from 'node:fs';
import { PAR_SHARE, PUZZLE_FORMAT_VERSION, PUZZLE_GENERATOR_VERSION, PIECE_ID_BASE } from '../js/config.js';
import { variantKey } from '../js/core/grid.js';
import { serviceBase, emptyWiring } from '../js/core/wiring.js';
import { routeLine as routeBetween } from '../js/tutorial/route.js';
import { structureResults } from '../js/core/residents.js';
import { scorePuzzleLayout, layoutModules } from '../js/core/puzzle.js';
import { checkStability } from '../js/core/stability.js';
import { toBody } from '../js/core/grid.js';

const OUT = new URL('../js/tutorial/basicspuzzle.js', import.meta.url); // the data file
const SEED = 'tutorial-basics'; // services seed of the tutorial site
const PAR_DAY = 0; // par share of the easiest weekday

const piece = (family, fp, h, seed, roof = false) => ({ family, fp, h, seed, mask: 15, roof });
const at = (variant, x, y, z, rot, id) => ({ ...variant, x, y, z, rot, id });

// Site pieces by name, with ids
const SITE = {
  home: at(piece('housing', '1x1', 1, 12), 0, 0, 0, 0, 1),
  podium: at(piece('podium', '2x2', 1, 21), 1, 0, 0, 0, 2),
  relay: at(piece('powerroom', '1x1', 1, 71), 1, 0, 1, 0, 3),
  catcher: at(piece('raincatcher', '1x1', 1, 33, true), -2, 0, 0, 0, 4),
  pump: at(piece('smallpump', '1x1', 1, 28, true), -1, 1, 0, 0, 5),
  tower: at(piece('podium', '1x1', 1, 51), -1, -1, 0, 0, 6),
  turbine: at(piece('turbine', '1x1', 1, 62, true), -1, -1, 1, 1, 7),
};
// Tray pieces by name
const TRAY = {
  topHome: piece('housing', '1x1', 1, 81),
  deck: piece('deck', '1x2', 1, 101),
  market: piece('market', '1x1', 1, 91, true),
  garden: piece('garden', '1x1', 1, 4, true),
};
// Where the reference answer puts each tray piece
const SPOTS = {
  topHome: { cell: [0, 0, 1], rot: 0 },
  deck: { cell: [1, 0, 1], rot: 0 },
  market: { cell: [-1, 2, 0], rot: 0 },
  garden: { cell: [0, 0, 2], rot: 0 },
};
const RELAY_MOVE = { cell: [2, 1, 1], rot: 0 }; // where the noisy relay goes
const DECK_HANGING = { cell: [1, 1, 1], rot: 1 }; // the deck half over the podium edge
const RESIDENTS = [
  { id: 'r1', name: 'Mira Okafor', looks: 2718281828, needs: ['water', 'power'], wants: [{ id: 'low', floor: 1 }], hates: [{ id: 'heights', floor: 3 }], dream: { id: 'garden' }, start: null },
  { id: 'r2', name: 'Ivy Lind', looks: 1414213562, needs: ['water', 'power'], wants: [{ id: 'neighbour' }, { id: 'amenity', type: 'market', cells: 4 }], hates: [{ id: 'noise' }], dream: null, start: null },
];
// Lines in the order the tutorial draws them: name, from module, from type, to module, to type, line type
const LINES = [
  ['catcherHome', 'catcher', 'water-out', 'home', 'water-in', 'water'],
  ['catcherPump', 'catcher', 'water-out', 'pump', 'water-in', 'water'],
  ['turbineHome', 'turbine', 'power', 'home', 'power', 'power'],
  ['turbinePump', 'turbine', 'power', 'pump', 'power', 'power'],
  ['pumpTop', 'pump', 'water-out', 'topHome', 'water-in', 'water'],
  ['turbineTop', 'turbine', 'power', 'topHome', 'power', 'power'],
];
const TOP_HOME_ID = PIECE_ID_BASE; // the first tray piece placed

const idOf = (name) => (SITE[name] ? SITE[name].id : TOP_HOME_ID);
// A named line on a structure, by the shared routing search
const routeLine = (base, wiring, [, fromName, fromType, toName, toType, type]) => routeBetween(base, wiring, { module: idOf(fromName), type: fromType }, { module: idOf(toName), type: toType }, type);

const rounded = (connection) => ({ ...connection, pivots: connection.pivots.map((point) => point.map((value) => Math.round(value * 1000) / 1000)) });
const trayEntries = Object.values(TRAY).map((variant) => ({ key: variantKey(variant), variant, count: 1 }));
const site = Object.values(SITE);
const fail = (message) => {
  console.error('FAIL', message);
  process.exitCode = 1;
};

// Structure at the point the tutorial draws lines: top home placed, relay not moved yet
const drawn = [...site, at(TRAY.topHome, ...SPOTS.topHome.cell, SPOTS.topHome.rot, TOP_HOME_ID)];
const base = serviceBase(drawn);
let wiring = emptyWiring();
const lines = {};
for (const line of LINES) {
  const connection = routeLine(base, wiring, line);
  if (!connection) {
    fail(`no route for ${line[0]}`);
    continue;
  }
  lines[line[0]] = rounded(connection);
  wiring = { connections: [...wiring.connections, lines[line[0]]], cuts: [] };
}

// The catcher's line to the ground home works by gravity alone
const gravity = structureResults(drawn, SEED, {}, { wiring: { connections: [lines.catcherHome], cuts: [] }, auto: false, decor: false });
if ((gravity.services.water.consumers[SITE.home.id] || {}).status !== 'full') fail('the catcher alone does not fill the ground home');

// Lesson 3: the top home gets no water until the turbine powers the pump
const waterOf = (names) => structureResults(drawn, SEED, {}, { wiring: { connections: names.map((name) => lines[name]), cuts: [] }, auto: false, decor: false }).services.water.consumers[TOP_HOME_ID] || {};
if ((waterOf(['catcherHome', 'catcherPump', 'pumpTop']).received || 0) > 0) fail('the top home has water before the pump has power');
if (waterOf(['catcherHome', 'catcherPump', 'pumpTop', 'turbinePump']).status !== 'full') fail('the powered pump does not fill the top home');

// The top home can be wired whichever way the player turned it
for (const rot of [1, 2, 3]) {
  const turned = serviceBase([...site, at(TRAY.topHome, ...SPOTS.topHome.cell, rot, TOP_HOME_ID)]);
  let partial = { connections: LINES.slice(0, 4).map(([name]) => lines[name]).filter(Boolean), cuts: [] };
  for (const line of LINES.slice(4)) {
    const connection = routeLine(turned, partial, line);
    if (!connection) fail(`top home turned ${rot}: no route for ${line[0]}`);
    else partial = { connections: [...partial.connections, connection], cuts: [] };
  }
}

// The reference answer: every piece placed but the deck, the relay moved, every line drawn
const keyOf = (name) => variantKey(TRAY[name]);
const placed = (names) => names.map((name) => ({ key: keyOf(name), cell: SPOTS[name].cell, rot: SPOTS[name].rot }));
const answerWires = { connections: LINES.map(([name]) => lines[name]).filter(Boolean), cuts: [] };
const best = { pieces: placed(['topHome', 'market', 'garden']), residents: { r1: SITE.home.id, r2: TOP_HOME_ID }, site: { [SITE.relay.id]: RELAY_MOVE }, wires: answerWires };
const draft = { format: PUZZLE_FORMAT_VERSION, generator: PUZZLE_GENERATOR_VERSION, seed: SEED, id: 'tutorial-basics', site, stream: null, tray: trayEntries, residents: RESIDENTS };
const bestScore = scorePuzzleLayout(draft, best, { par: 0 });
if (!bestScore.valid) fail(`best answer invalid: ${bestScore.problems.join(', ')}`);
const parPoints = Math.round(bestScore.score.points * PAR_SHARE[PAR_DAY]);
const puzzle = { ...draft, par: { layout: best, points: parPoints }, start: { points: 0 } };

// The answer the tutorial walks to: the deck also placed, the garden last
const walked = { ...best, pieces: placed(['topHome', 'market', 'deck', 'garden']) };
const walkedScore = scorePuzzleLayout(puzzle, walked);
const beforeGarden = scorePuzzleLayout(puzzle, { ...walked, pieces: placed(['topHome', 'market', 'deck']) });
if (!walkedScore.valid || walkedScore.score.points <= parPoints) fail(`walked answer does not beat par: ${walkedScore.valid ? walkedScore.score.points : walkedScore.problems}`);
if (!beforeGarden.valid || beforeGarden.score.points >= parPoints) fail('par is already beaten before the garden');

// The hanging deck fails the stability check; on the podium it stands
const deckAt = (spot) => checkStability(layoutModules(puzzle, { ...walked, pieces: [...placed(['topHome', 'market']), { key: keyOf('deck'), ...spot }] }).map(toBody)).status;
if (deckAt(DECK_HANGING) === 'pass') fail('the hanging deck stands');
if (deckAt(SPOTS.deck) !== 'pass') fail('the deck on the podium does not stand');
const hanging = scorePuzzleLayout(puzzle, { ...walked, pieces: [...placed(['topHome', 'market']), { key: keyOf('deck'), ...DECK_HANGING }] });
if (hanging.valid || hanging.problems.join() !== 'unstable') fail(`the hanging deck reads ${hanging.problems.join(', ') || 'valid'}, not unstable`);

// Every line the player draws joins its ports without a bend
for (const [name, connection] of Object.entries(lines)) if (connection.pivots.length > 0) fail(`the ${name} line needs ${connection.pivots.length} bends`);

console.log(`best ${bestScore.score.points}, par ${parPoints}, walked ${walkedScore.score.points}, before the garden ${beforeGarden.score.points}`);
console.log(Object.entries(lines).map(([name, connection]) => `${name} ${connection.a.module}.${connection.a.index}-${connection.b.module}.${connection.b.index} bends ${connection.pivots.length}`).join('\n'));

const names = { site: Object.fromEntries(Object.entries(SITE).map(([name, instance]) => [name, instance.id])), tray: Object.fromEntries(Object.keys(TRAY).map((name) => [name, keyOf(name)])) };
const text = `// Tutorial puzzle, written by tools/make-tutorial.js; edit the tool, not this file
export const BASICS_PUZZLE = ${JSON.stringify(puzzle)};
export const BASICS_NAMES = ${JSON.stringify(names)};
export const BASICS_SPOTS = ${JSON.stringify({ ...SPOTS, relayMove: RELAY_MOVE, deckHanging: DECK_HANGING })};
export const BASICS_LINES = ${JSON.stringify(lines)};
export const BASICS_ANSWER = ${JSON.stringify(walked)};
`;
if (!process.argv.includes('--check') && !process.exitCode) writeFileSync(OUT, text);
