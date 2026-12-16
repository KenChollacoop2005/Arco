import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECE_ID_BASE, ARCOLOGY_CORE, PLOT_FITTING } from '../js/config.js';
import { basicById, coreInstance, withArcologyRules, arcologySeedText } from '../js/core/arcology.js';
import { variantMounts, structureMounts } from '../js/core/mounts.js';
import { plotPortSpots } from '../js/core/plots.js';
import { createBuild } from '../js/core/build.js';
import { serviceBase } from '../js/core/wiring.js';
import { structureResults } from '../js/core/residents.js';
import { buildRecipe } from '../js/core/recipes.js';
import { generate, openingOptions } from '../js/core/generator.js';
import { waterText, waterNeed, powerText } from '../js/ui/inspector.js';
import { supplyTotals } from '../js/core/services.js';

const piece = (id, at, cell, rot = 0) => ({ ...basicById(id).variant, id: at, x: cell[0], y: cell[1], z: cell[2] || 0, rot });
const portsOf = (modules, id) => structureMounts(modules).filter((port) => port.module === id);
const PLOT_IDS = { farm: 'planter', plot: 'farmplot', hydro: 'hydro', hydrofull: 'hydrofull' }; // basic piece id to plot type

// Ken, Run G1G: plot ports round the base at one height, no raised concrete post; Run G1H: no fitting or backing either
test('every plot has a port spot on all four sides at one height, and no tall concrete post', () => {
  for (const [id, type] of Object.entries(PLOT_IDS)) {
    const ports = variantMounts(basicById(id).variant);
    assert.deepEqual([...new Set(ports.map((port) => port.side))].sort(), [0, 1, 2, 3], id);
    assert.deepEqual([...new Set(ports.map((port) => port.position[2].toFixed(2)))], [PLOT_FITTING[type].z.toFixed(2)], id);
    for (const [kind, side] of plotPortSpots(type)) assert.ok(ports.some((port) => port.type === kind && port.side === side), `${id} ${kind} on side ${side}`);
    assert.equal(ports.length, plotPortSpots(type).length, `${id} every spot placed`);
    const { ops } = buildRecipe(basicById(id).variant);
    const posts = ops.filter((op) => !op.cut && op.group === 'concrete' && op.shape.kind === 'box' && op.shape.max[2] > 3);
    assert.equal(posts.length, 0, `${id} has no raised concrete block`);
  }
});

test('the planter keeps its first two ports where older lines were drawn to them', () => {
  const ports = variantMounts(basicById('farm').variant);
  assert.deepEqual([ports[0].type, ports[0].side, ports[0].position.map((value) => +value.toFixed(1))], ['water-in', 2, [4.5, 16.7, 3.9]]);
  assert.deepEqual([ports[1].type, ports[1].side, ports[1].position.map((value) => +value.toFixed(1))], ['water-out', 3, [11.1, 4.5, 3.9]]);
});

test('a port a neighbour covers is hidden, and comes back when the neighbour goes', () => {
  const core = coreInstance([0, 0]);
  const plot = piece('plot', PIECE_ID_BASE, [3, 0]);
  const alone = portsOf([core, plot], plot.id);
  assert.equal(alone.filter((port) => port.active).length, 1, 'one port shown with nothing beside it');
  const home = piece('home', PIECE_ID_BASE + 1, [2, 0]);
  const covered = portsOf([core, plot, home], plot.id);
  assert.ok(covered.filter((port) => port.side === 2).every((port) => !port.active && port.reason === 'neighbour'), 'the side against the home is covered');
  assert.equal(covered.filter((port) => port.active && port.side !== 2).length, 1, 'the shown port moves to an open side');
  assert.deepEqual(portsOf([core, plot], plot.id).map((port) => port.active), alone.map((port) => port.active), 'back again once the home goes');
});

test('touching plots of one type hide the ports where they join', () => {
  const core = coreInstance([0, 0]);
  const first = piece('plot', PIECE_ID_BASE, [3, 0]);
  const second = piece('plot', PIECE_ID_BASE + 1, [3, 1], 1);
  const ports = structureMounts([core, first, second]);
  assert.ok(ports.filter((port) => port.module === first.id && port.side === 1).every((port) => port.reason === 'joined'));
  assert.ok(ports.filter((port) => port.module === second.id && port.side === 3).every((port) => port.reason === 'joined'));
  assert.equal(ports.filter((port) => port.active && port.module >= PIECE_ID_BASE).length, 2, 'the joined bed shows two ports');
  const apart = structureMounts([core, first, { ...second, y: 2 }]);
  assert.equal(apart.filter((port) => port.active && port.module === first.id).length, 1, 'apart again, each plot shows its own port');
  assert.equal(apart.filter((port) => port.active && port.module === second.id).length, 1);
});

test('the Daily and the Sandbox keep their old port rule', () => {
  const structure = generate(openingOptions('plot-ports-guard'));
  assert.ok(structure.modules.length > 0);
  assert.equal(structure.modules.some((instance) => instance.hub), false);
  assert.deepEqual(structureMounts(structure.modules), structureMounts(structure.modules, undefined, { strict: false }));
});

test('a line whose port gets covered is removed, said once, and comes back with undo', () => {
  const core = coreInstance([0, 0]);
  const plot = piece('plot', PIECE_ID_BASE, [3, 0]);
  const build = createBuild([core, plot, piece('plot', PIECE_ID_BASE + 1, [3, 3])]);
  const said = [];
  build.setRules({ locked: [ARCOLOGY_CORE.id], keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true, arcology: true, covered: (count) => said.push(count) });
  const shownOf = (modules, id) => structureMounts(modules).find((port) => port.module === id && port.active);
  const near = shownOf(build.modules, plot.id);
  const other = shownOf(build.modules, PIECE_ID_BASE + 1);
  assert.equal(near.side, 2, 'the lone plot shows its west port');
  assert.ok(build.setWiring({ connections: [{ a: { module: 1, index: 0 }, b: { module: plot.id, index: near.index }, type: 'water' }, { a: { module: 1, index: 0 }, b: { module: PIECE_ID_BASE + 1, index: other.index }, type: 'water' }], cuts: [] }));
  const placed = build.place({ ...basicById('home').variant, x: 2, y: 0, z: 0, rot: 0 });
  assert.ok(placed.ok, placed.reason);
  assert.deepEqual(build.wiring.connections.map((line) => line.b.module), [PIECE_ID_BASE + 1], 'the line to the covered port is gone');
  assert.deepEqual(said, [1]);
  assert.ok(build.undo());
  assert.equal(build.wiring.connections.length, 2);
});

test('a joined bed is watered through one port, and each plot counts its own use', () => {
  const core = coreInstance([0, 0]);
  const first = piece('hydrofull', PIECE_ID_BASE, [2, 0]);
  const second = piece('hydrofull', PIECE_ID_BASE + 1, [3, 0]);
  const third = piece('hydrofull', PIECE_ID_BASE + 2, [3, 1]);
  const modules = withArcologyRules([core, first, second, third].map((instance) => ({ ...instance })));
  const inlet = variantMounts(first).find((port) => port.side === 2 && port.type === 'water-in');
  const wiring = { connections: [{ a: { module: 1, index: 0 }, b: { module: first.id, index: inlet.index }, type: 'water' }], cuts: [] };
  const water = structureResults(modules, arcologySeedText(1), {}, { wiring, base: serviceBase(modules), auto: false, decor: false }).services.water.consumers;
  for (const plot of [first, second, third]) {
    assert.equal(water[plot.id].status, 'full', `plot ${plot.id}`);
    assert.equal(water[plot.id].demand, 1);
    assert.equal(water[plot.id].received, 1);
  }
  const alone = withArcologyRules([core, first, { ...third, x: 6, y: 3 }].map((instance) => ({ ...instance })));
  const split = structureResults(alone, arcologySeedText(1), {}, { wiring, base: serviceBase(alone), auto: false, decor: false }).services.water.consumers;
  assert.equal(split[first.id].status, 'full');
  assert.equal(split[third.id].status, 'dry', 'a plot apart from the bed gets none');
});

// Ken, Run T6B: a joined bed's need is the sum of its cells', shown whole, and met only as a whole
const bedRow = (id, count, at) => Array.from({ length: count }, (unused, index) => piece(id, PIECE_ID_BASE + index, [at[0] + index, at[1]]));
const servicesOf = (plots, wiring) => {
  const modules = withArcologyRules([coreInstance([0, 0]), ...plots].map((instance) => ({ ...instance })));
  return structureResults(modules, arcologySeedText(1), {}, { wiring, base: serviceBase(modules), auto: false, decor: false }).services;
};
const NO_LINES = { connections: [], cuts: [] };

test('joined planters: each plot reads the whole bed, 3 planters dry read 0 of 1.5', () => {
  const services = servicesOf(bedRow('farm', 3, [2, 0]), NO_LINES);
  for (const index of [0, 1, 2]) {
    const report = services.water.consumers[PIECE_ID_BASE + index];
    assert.equal(report.status, 'dry');
    assert.deepEqual(report.bed, { demand: 1.5, received: 0, plots: 3 });
    assert.equal(report.demand, 0.5, 'its own share still adds up in the totals');
    assert.match(waterText({ services }, PIECE_ID_BASE + index), /^Water: 0 of 1\.5/);
    assert.equal(waterNeed({ services }, PIECE_ID_BASE + index).amount, '0 / 1.5');
  }
  const totals = supplyTotals(services, () => true);
  assert.equal(totals.water.needed, 1.5, 'the bed counts once in the totals');
});

test('a short bed is short in every cell: no cell is watered on its own', () => {
  for (const id of ['farm', 'plot', 'hydrofull']) {
    const plots = bedRow(id, 5, [2, 0]);
    const inlet = variantMounts(plots[0]).find((port) => port.side === 2 && port.type === 'water-in');
    const services = servicesOf(plots, { connections: [{ a: { module: 1, index: 0 }, b: { module: plots[0].id, index: inlet.index }, type: 'water' }], cuts: [] });
    const statuses = plots.map((plot) => services.water.consumers[plot.id].status);
    const bed = services.water.consumers[plots[0].id].bed;
    if (bed.received >= bed.demand) assert.deepEqual([...new Set(statuses)], ['full'], id);
    else assert.ok(!statuses.includes('full'), `${id}: ${statuses.join(', ')} with ${bed.received} of ${bed.demand}`);
  }
  const hydro = bedRow('hydrofull', 5, [2, 0]);
  const inlet = variantMounts(hydro[0]).find((port) => port.side === 2 && port.type === 'water-in');
  const short = servicesOf(hydro, { connections: [{ a: { module: 1, index: 0 }, b: { module: hydro[0].id, index: inlet.index }, type: 'water' }], cuts: [] });
  assert.ok(short.water.consumers[hydro[0].id].bed.received < 5, 'five full trays need more than the Core gives');
});

test('joined hydroponics take power as one bed: one wire powers every tray, a short bed is short in every tray', () => {
  const powerTo = (plots) => {
    const modules = withArcologyRules([coreInstance([0, 0]), ...plots].map((instance) => ({ ...instance })));
    const target = structureMounts(modules).find((port) => port.type === 'power' && port.active && port.module >= PIECE_ID_BASE);
    return servicesOf(plots, { connections: [{ a: { module: 1, index: 1 }, b: { module: target.module, index: target.index }, type: 'power' }], cuts: [] }).power.consumers;
  };
  const three = bedRow('hydrofull', 3, [0, -3]);
  const full = powerTo(three);
  for (const plot of three) {
    assert.equal(full[plot.id].status, 'full', `tray ${plot.id}`);
    assert.deepEqual(full[plot.id].bed, { demand: 3, received: 3, plots: 3 });
  }
  const five = bedRow('hydrofull', 5, [0, -3]);
  const short = powerTo(five);
  assert.ok(five.every((plot) => short[plot.id].status === 'partial'), five.map((plot) => short[plot.id].status).join(', '));
  assert.equal(powerText({ services: { power: { consumers: short, nodes: [] }, water: { pumps: {} } } }, five[0].id).split(',')[0], `Power: ${short[five[0].id].bed.received} of 5`);
});
