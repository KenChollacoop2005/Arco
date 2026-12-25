import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECE_ID_BASE, WATER_SOURCES } from '../js/config.js';
import { basicById, withArcologyRules } from '../js/core/arcology.js';
import { structureMounts } from '../js/core/mounts.js';
import { planServices } from '../js/core/services.js';
import { solvePower } from '../js/core/power.js';
import { solveWater } from '../js/core/water.js';
import { oneFeedOn, oneFeedFor } from '../js/core/puzzle.js';

// Arcology pieces at cells; spots found where each line alone reaches the Home
const at = (n, id, [x, y, rot], z = 0) => ({ ...basicById(id).variant, id: PIECE_ID_BASE + n, x, y, z, rot });
const HOME = 9; // the Home's piece number
const homeOf = () => at(HOME, 'home', [0, 0, 0]);
const POWER_SPOTS = { a: [-3, 1, 0], b: [-2, 2, 3], c: [2, -2, 0] }; // a and b reach port 1, c port 0
const WATER_SPOTS = { a: [-3, 1, 0], b: [-2, 2, 3], c: [2, -2, 1] }; // a and b reach inlet 0, c inlet 1, a floor up

function served(type, sources, lines, options = {}) {
  const modules = withArcologyRules([...sources, homeOf()]);
  const ports = structureMounts(modules);
  const outType = type === 'power' ? 'power' : 'water-out';
  const inType = type === 'power' ? 'power' : 'water-in';
  const home = PIECE_ID_BASE + HOME;
  const inlets = ports.filter((port) => port.module === home && port.type === inType);
  const outOf = (n) => ports.find((port) => port.module === PIECE_ID_BASE + n && port.type === outType);
  const connections = lines.map(([n, inlet]) => ({ a: { module: PIECE_ID_BASE + n, index: outOf(n).index }, b: { module: home, index: inlets[inlet].index }, type, pivots: [] }));
  const services = planServices(modules, 'multi', { wiring: { connections, cuts: [] }, auto: false, decor: false, ...options });
  assert.ok(services.manual.every((entry) => entry.ok), `${type}: every line is drawn`);
  return { home: services[type].consumers[home], sources: services[type].sources };
}
const sent = (sources) => Object.values(sources).reduce((sum, entry) => sum + entry.sent, 0);

test('two solar arrays into one power port add up to the Home\'s need', () => {
  const one = served('power', [at(1, 'scrapsolar', POWER_SPOTS.a)], [[1, 1]]);
  assert.deepEqual([one.home.received, one.home.demand, one.home.status], [1, 2, 'partial'], 'one array gives what it has');
  const two = served('power', [at(1, 'scrapsolar', POWER_SPOTS.a), at(2, 'scrapsolar', POWER_SPOTS.b)], [[1, 1], [2, 1]]);
  assert.deepEqual([two.home.received, two.home.status], [2, 'full'], '1 + 1 = 2 of 2');
  assert.deepEqual(Object.values(two.sources).map((entry) => entry.sent), [1, 1], 'both arrays send');
});

test('two arrays into two power ports add up; three sources never give more than the need', () => {
  const two = served('power', [at(1, 'scrapsolar', POWER_SPOTS.a), at(3, 'scrapsolar', POWER_SPOTS.c)], [[1, 1], [3, 0]]);
  assert.deepEqual([two.home.received, two.home.status], [2, 'full']);
  const three = served('power', [at(1, 'scrapsolar', POWER_SPOTS.a), at(2, 'scrapsolar', POWER_SPOTS.b), at(3, 'scrapsolar', POWER_SPOTS.c)], [[1, 1], [2, 1], [3, 0]]);
  assert.deepEqual([three.home.received, three.home.status], [2, 'full']);
  assert.equal(sent(three.sources), 2, 'only the need is sent');
  for (const entry of Object.values(three.sources)) assert.ok(entry.sent <= entry.supply, 'no source over-gives');
});

test('Dailies up to the cutoff keep the old one-wire rule, so their scores never move', () => {
  const old = served('power', [at(1, 'scrapsolar', POWER_SPOTS.a), at(2, 'scrapsolar', POWER_SPOTS.b)], [[1, 1], [2, 1]], { oneFeed: true });
  assert.equal(old.home.received, 1);
  assert.deepEqual([oneFeedOn('2026-12-25'), oneFeedOn('2026-12-26'), oneFeedOn(undefined)], [true, false, false]);
  assert.equal(oneFeedFor({ date: '2026-12-20', effects: {} }), false, 'the Arcology always adds up');
});

test('water from two catchers into one inlet, and into two inlets, adds up', () => {
  const one = served('water', [at(1, 'scrapwater', WATER_SPOTS.a, 1)], [[1, 0]]);
  assert.deepEqual([one.home.received, one.home.demand, one.home.status], [1, 2, 'partial']);
  const port = served('water', [at(1, 'scrapwater', WATER_SPOTS.a, 1), at(2, 'scrapwater', WATER_SPOTS.b, 1)], [[1, 0], [2, 0]]);
  assert.deepEqual([port.home.received, port.home.status], [2, 'full']);
  const ports = served('water', [at(1, 'scrapwater', WATER_SPOTS.a, 1), at(3, 'scrapwater', WATER_SPOTS.c, 1)], [[1, 0], [3, 1]]);
  assert.deepEqual([ports.home.received, ports.home.status], [2, 'full']);
  const three = served('water', [at(1, 'scrapwater', WATER_SPOTS.a, 1), at(2, 'scrapwater', WATER_SPOTS.b, 1), at(3, 'scrapwater', WATER_SPOTS.c, 1)], [[1, 0], [2, 0], [3, 1]]);
  assert.equal(three.home.received, 2);
  for (const entry of Object.values(three.sources)) assert.ok(entry.sent <= entry.supply, 'no source over-gives');
});

test('solvers: partial sources add up through relays and pumps, a split source never over-gives', () => {
  const powerLink = (id, from, to, order) => ({ id, from, to, length: 1, order });
  const grid = solvePower({
    nodes: [{ id: 's1', kind: 'source', supply: 1.5, reach: 10 }, { id: 's2', kind: 'source', supply: 0.5, reach: 10 }, { id: 's3', kind: 'source', supply: 1, reach: 10 }, { id: 'r', kind: 'relay', reach: 4, throughput: 8 }, { id: 'home', kind: 'consumer', demand: 2 }, { id: 'farm', kind: 'consumer', demand: 1 }],
    links: [powerLink(0, 's1', 'home', 0), powerLink(1, 's2', 'r', 1), powerLink(2, 'r', 'home', 2), powerLink(3, 's3', 'farm', 3), powerLink(4, 's3', 'home', 4)],
  });
  assert.equal(grid.nodes.home.taken, 2, '1.5 direct plus 0.5 through a relay');
  assert.equal(grid.nodes.farm.taken, 1, 'the split source fills the line drawn first');
  assert.equal(grid.links[4].units, 0, 'and has nothing left for the Home');
  assert.equal(grid.totals.delivered, 3);
  const waterLink = (id, from, to) => ({ id, from, to, flat: 1, up: 0, length: 1, port: 0 });
  const [row] = Object.keys(WATER_SOURCES).filter((key) => WATER_SOURCES[key][2] >= 2);
  const water = solveWater({
    nodes: [{ id: 's1', kind: 'source', supply: 1.5, head: 9, level: 0 }, { id: 's2', kind: 'source', supply: 1, head: 9, level: 0 }, { id: 'pump', kind: 'pump', supply: 0, head: WATER_SOURCES[row][1], throughput: WATER_SOURCES[row][2], level: 0 }, { id: 'home', kind: 'consumer', supply: 0, demand: 2, head: null, level: 0 }],
    links: [waterLink(0, 's1', 'home'), waterLink(1, 's2', 'pump'), waterLink(2, 'pump', 'home')],
  });
  assert.equal(water.nodes.home.received, 2, '1.5 direct plus 0.5 through a pump');
  assert.ok(water.links[2].units <= 1, 'the pump passes no more than its source had');
});
