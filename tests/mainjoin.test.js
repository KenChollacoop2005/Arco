import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCOLOGY_MAIN_LIFT, ARCOLOGY_PUMP_HEAD, HEAD_PER_STORY_UP, CELL_MM } from '../js/config.js';
import { basicById } from '../js/core/arcology.js';
import { joinSpec, settleJoins, mainJoins, joinOf, joinedLift, PUMP_OUTLET_SIDE } from '../js/core/mainjoin.js';
import { createBuild } from '../js/core/build.js';
import { structureMounts, variantMounts } from '../js/core/mounts.js';
import { planWater, solveWater, flowHead } from '../js/core/water.js';
import { waterPaid } from '../js/core/drawn.js';
import { attachFx } from '../js/core/fx.js';
import { computeEffects } from '../js/core/perkeffects.js';
import { buildRecipe } from '../js/core/recipes.js';
import { shapeBounds } from '../js/core/wires.js';
import { meshStats } from '../js/core/meshtools.js';
import { getSolids } from './helpers.js';

const SIDE_AXIS = [0, 1, 0, 1]; // normal axis by side
const SIDE_SIGN = [1, 1, -1, -1]; // outward sign by side
const piece = (id, kind, x, y, rot = 0, extra = {}) => ({ ...basicById(kind).variant, id, x, y, z: 0, rot, ...extra });
const arcologyFx = (given) => attachFx(given.map((instance) => ({ ...instance })), computeEffects({ modules: given, residents: [], info: () => ({ owned: false }), previous: {}, arcology: true }));
const arcologyBuild = (initial = []) => {
  const build = createBuild(initial);
  build.setRules({ arcology: true });
  return build;
};
const stampOf = (build, id) => build.modules.find((instance) => instance.id === id).mj;

test('a pump joins a main face that has an outlet, never one without, nor with its outlet facing the main', () => {
  const main = piece(1, 'water', 0, 0);
  assert.ok(joinSpec(piece(2, 'pump', 1, 0), main), 'east face, outlet there');
  assert.equal(joinSpec(piece(2, 'pump', 0, -1), main), null, 'south face has no outlet');
  assert.equal(joinSpec(piece(2, 'pump', 1, 0, 1), main), null, 'the pump outlet would face the main');
  assert.equal(joinSpec(piece(2, 'pump', 2, 0), main), null, 'not touching');
  assert.equal(joinSpec(piece(2, 'pump', 1, 0, 0, { z: 1 }), main), null, 'another floor');
});

test('joins happen only on placing, moving or turning; old touching pairs stay as they are', () => {
  // An old pair already touching, as saved before this run
  const build = arcologyBuild([piece(1, 'water', 0, 0), piece(2, 'pump', 1, 0)]);
  build.place({ ...basicById('pump').variant, x: 5, y: 5, z: 0, rot: 0 });
  assert.equal(stampOf(build, 2), undefined, 'an old pair does not join when something else changes');
  assert.deepEqual(mainJoins(build.modules), []);
  // Moving the old pump apart and back joins it
  assert.ok(build.move(2, { x: 1, y: 2, z: 0, rot: 0 }).ok);
  assert.ok(build.move(2, { x: 1, y: 0, z: 0, rot: 0 }).ok);
  assert.ok(Array.isArray(stampOf(build, 2)), 'moved back: joined');
  assert.equal(mainJoins(build.modules).length, 1);
  // Moving the main away parts them; moving it back joins again
  assert.ok(build.move(1, { x: 0, y: 3, z: 0, rot: 0 }).ok);
  assert.equal(stampOf(build, 2), undefined, 'the main moved: parted');
  assert.ok(build.move(1, { x: 0, y: 0, z: 0, rot: 0 }).ok);
  assert.ok(Array.isArray(stampOf(build, 2)), 'the main came back: joined');
  // Removing the main parts them
  assert.ok(build.remove([1]).ok);
  assert.equal(stampOf(build, 2), undefined);
  // Outside the Arcology nothing joins
  const sandbox = createBuild([piece(1, 'water', 0, 0)]);
  const placed = sandbox.place({ ...basicById('pump').variant, x: 1, y: 0, z: 0, rot: 0 });
  assert.equal(stampOf(sandbox, placed.id), undefined);
});

test('a join hides the main outlet and the pump inlet; the other outlets and ports stay', () => {
  const modules = settleJoins([piece(1, 'water', 0, 0), piece(2, 'pump', 1, 0)], [2]);
  const ports = structureMounts(modules);
  const mainOuts = ports.filter((port) => port.module === 1 && port.type === 'water-out');
  assert.equal(mainOuts.length, 3);
  assert.deepEqual(mainOuts.filter((port) => !port.active).map((port) => port.side), [0], 'only the outlet facing the pump is hidden');
  const pumpPorts = ports.filter((port) => port.module === 2);
  assert.deepEqual(pumpPorts.map((port) => [port.index, port.type, port.active]), [[0, 'water-in', false], [1, 'water-out', true], [2, 'power', true]], 'indices kept, inlet hidden');
  // The pump keeps its outlet facing as placed, its power on the far side
  assert.equal(pumpPorts[1].side, PUMP_OUTLET_SIDE);
  assert.equal(pumpPorts[2].side, 3, 'main west of the pump, power south, opposite the outlet');
  assert.equal(joinOf({ mj: modules[1].mj }).mj.length, 3, 'the stamp survives a plan');
  assert.deepEqual(joinOf({ mj: [1, 12, 5] }), {}, 'a stamp with the outlet facing the main is refused');
});

test('a joined pump takes the main water straight in and adds the main lift to its own', () => {
  const modules = arcologyFx(settleJoins([piece(1, 'water', 0, 0), piece(2, 'pump', 1, 0)], [2]));
  const planned = planWater(modules, 'join', { powered: new Set([2]) });
  const joined = planned.links.filter((link) => link.joined);
  assert.equal(joined.length, 1);
  assert.deepEqual([joined[0].from, joined[0].to, joined[0].flat, joined[0].up], ['1', '2', 0, 0]);
  assert.equal(planned.solved.links[joined[0].id].runs, true, 'the main can feed the pump');
  // Floors: the main's lift and the pump's own
  const pumpHead = ARCOLOGY_PUMP_HEAD.smallpump;
  const floors = joinedLift(ARCOLOGY_MAIN_LIFT, pumpHead, HEAD_PER_STORY_UP);
  assert.equal(floors, ARCOLOGY_MAIN_LIFT + pumpHead / HEAD_PER_STORY_UP);
  const solve = (up) => solveWater({ nodes: [{ id: 'm', kind: 'source', supply: 4, head: null, still: 5, lift: ARCOLOGY_MAIN_LIFT, level: 0 }, { id: 'p', kind: 'pump', supply: 0, head: pumpHead, throughput: 8, lift: ARCOLOGY_MAIN_LIFT, level: 0 }, { id: 'h', kind: 'consumer', supply: 0, demand: 1, head: null, level: up }], links: [{ id: 0, from: 'm', to: 'p', flat: 0, up: 0, length: 0, port: 0 }, { id: 1, from: 'p', to: 'h', flat: 0, up, length: 10, port: 0 }] });
  assert.equal(solve(floors).nodes.h.taken, 1, `${floors} floors up`);
  assert.equal(solve(floors + 1).nodes.h.taken, 0, 'one more is too high');
  assert.equal(flowHead(pumpHead, false, { flat: 0, up: 1 }).left, pumpHead - HEAD_PER_STORY_UP, 'a plain pump pays every floor');
  assert.equal(waterPaid({ head: pumpHead, gravity: false, lift: ARCOLOGY_MAIN_LIFT }, floors * HEAD_PER_STORY_UP, floors).head, pumpHead, 'a drawn line agrees');
});

test('the joined pump: tank toward the main, the main pipe run into it drawn only, ports on parts, a watertight print', async () => {
  const solids = await getSolids();
  for (const [x, y, rot] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [1, 0, 2], [0, 1, 3]]) {
    const [main, pump] = settleJoins([piece(1, 'water', 0, 0), piece(2, 'pump', x, y, rot)], [2]);
    assert.ok(Array.isArray(pump.mj), `${x},${y} turn ${rot}: joined`);
    const drawn = buildRecipe(pump, undefined, { forms: true }).ops;
    const printed = buildRecipe(pump, undefined, {}).ops;
    const outside = (op) => { const box = shapeBounds(op.shape); return box.min[0] < -1e-6 || box.min[1] < -1e-6 || box.max[0] > CELL_MM + 1e-6 || box.max[1] > CELL_MM + 1e-6; };
    assert.equal(drawn.filter(outside).length, 1, 'one drawn pipe reaches the main');
    assert.equal(printed.filter(outside).length, 0, 'the print stays in its cell');
    assert.equal(printed.filter((op) => op.group === 'soot').length, 1, 'one housing');
    for (const port of variantMounts(pump).filter((entry) => !entry.joined)) {
      const axis = SIDE_AXIS[port.side];
      const inside = port.position.map((value, index) => (index === axis ? value - SIDE_SIGN[port.side] * 0.3 : value));
      assert.ok(printed.some((op) => { const box = shapeBounds(op.shape); return [0, 1, 2].every((index) => box.min[index] <= inside[index] && box.max[index] >= inside[index]); }), `${port.type} sits on a part`);
    }
    assert.ok(main.id === 1);
    const built = solids.buildVariant({ ...pump, lk: 4107, le: 4 }, { connectors: false, render: false, edges: false });
    assert.ok(meshStats(built.solid).watertight, `${x},${y} turn ${rot}: watertight print`);
  }
});
