import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECE_ID_BASE, ARCOLOGY_CORE, PLOT_FITTING } from '../js/config.js';
import { basicById, coreInstance, withArcologyRules, arcologySeedText } from '../js/core/arcology.js';
import { variantMounts, structureMounts } from '../js/core/mounts.js';
import { createBuild } from '../js/core/build.js';
import { serviceBase } from '../js/core/wiring.js';
import { structureResults } from '../js/core/residents.js';
import { buildRecipe } from '../js/core/recipes.js';
import { generate, openingOptions } from '../js/core/generator.js';

const piece = (id, at, cell, rot = 0) => ({ ...basicById(id).variant, id: at, x: cell[0], y: cell[1], z: cell[2] || 0, rot });
const portsOf = (modules, id) => structureMounts(modules).filter((port) => port.module === id);
const PLOT_IDS = { farm: 'planter', plot: 'farmplot', hydro: 'hydro', hydrofull: 'hydrofull' }; // basic piece id to plot type

// Ken, Run G1G: plot ports on small fittings round the base, one height, no raised concrete post
test('every plot has its ports on all four sides at one height, and no tall concrete post', () => {
  for (const [id, type] of Object.entries(PLOT_IDS)) {
    const ports = variantMounts(basicById(id).variant);
    assert.deepEqual([...new Set(ports.map((port) => port.side))].sort(), [0, 1, 2, 3], id);
    assert.deepEqual([...new Set(ports.map((port) => port.position[2].toFixed(2)))], [PLOT_FITTING[type].z.toFixed(2)], id);
    for (const kind of id.startsWith('hydro') ? ['water-in', 'water-out', 'power'] : ['water-in', 'water-out']) {
      for (const side of [0, 1, 2, 3]) assert.ok(ports.some((port) => port.type === kind && port.side === side), `${id} ${kind} on side ${side}`);
    }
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
  assert.ok(alone.every((port) => port.active), 'all open with nothing beside it');
  const home = piece('home', PIECE_ID_BASE + 1, [4, 0]);
  const covered = portsOf([core, plot, home], plot.id);
  assert.ok(covered.filter((port) => port.side === 0).every((port) => !port.active && port.reason === 'neighbour'), 'the side against the home is covered');
  assert.ok(covered.filter((port) => port.side !== 0).every((port) => port.active), 'the other sides stay open');
  assert.ok(portsOf([core, plot], plot.id).every((port) => port.active), 'back again once the home goes');
});

test('touching plots of one type hide the ports where they join', () => {
  const core = coreInstance([0, 0]);
  const first = piece('plot', PIECE_ID_BASE, [3, 0]);
  const second = piece('plot', PIECE_ID_BASE + 1, [3, 1], 1);
  const ports = structureMounts([core, first, second]);
  assert.ok(ports.filter((port) => port.module === first.id && port.side === 1).every((port) => port.reason === 'joined'));
  assert.ok(ports.filter((port) => port.module === second.id && port.side === 3).every((port) => port.reason === 'joined'));
  assert.ok(ports.filter((port) => port.module === first.id && port.side !== 1).every((port) => port.active));
  const apart = structureMounts([core, first, { ...second, y: 2 }]);
  assert.ok(apart.filter((port) => port.module === first.id).every((port) => port.active), 'apart again, every port opens');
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
  const build = createBuild([core, plot]);
  const said = [];
  build.setRules({ locked: [ARCOLOGY_CORE.id], keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true, arcology: true, covered: (count) => said.push(count) });
  const east = variantMounts(plot).find((port) => port.side === 0 && port.type === 'water-in');
  const other = variantMounts(plot).find((port) => port.side === 2 && port.type === 'water-in');
  assert.ok(build.setWiring({ connections: [{ a: { module: 1, index: 0 }, b: { module: plot.id, index: east.index }, type: 'water' }, { a: { module: 1, index: 0 }, b: { module: plot.id, index: other.index }, type: 'water' }], cuts: [] }));
  const placed = build.place({ ...basicById('home').variant, x: 4, y: 0, z: 0, rot: 0 });
  assert.ok(placed.ok, placed.reason);
  assert.deepEqual(build.wiring.connections.map((line) => line.b.index), [other.index]);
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
