import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCOLOGY_DECOR_BRICKS, PIECE_ID_BASE } from '../js/config.js';
import { basicPieces, basicById, coreInstance } from '../js/core/arcology.js';
import { normalizeVariant } from '../js/core/catalog.js';
import { variantKey, toBody, worldFromModules } from '../js/core/grid.js';
import { createBuild } from '../js/core/build.js';
import { checkPlacement } from '../js/core/placement.js';
import { checkStability } from '../js/core/stability.js';
import { simulate } from '../js/core/physics.js';
import { getRapier } from './helpers.js';

const BASIC_TAB = ['home', 'studio', 'farm', 'scrapsolar', 'scrapwater', 'pump', 'relay', 'power', 'water'];
const MOVED = { block: ['core', 4104, 1], slab: ['deck', 4105, 1], stair: ['stair', 4106, 2] };

test('the Basic tab holds only the working pieces; the rest are Decor at one Brick', () => {
  const basic = basicPieces().filter((entry) => entry.tab === 'basic').map((entry) => entry.id);
  for (const id of BASIC_TAB) assert.ok(basic.includes(id), id);
  for (const id of Object.keys(MOVED)) assert.equal(basicById(id).tab, 'decor', id);
  const decor = basicPieces().filter((entry) => entry.tab === 'decor');
  assert.ok(decor.length >= 10, `decor pieces: ${decor.length}`);
  for (const entry of decor) assert.equal(entry.bricks, ARCOLOGY_DECOR_BRICKS, entry.id);
});

test('pieces moved to Decor keep the keys saved plans use', () => {
  for (const [id, [family, seed, h]] of Object.entries(MOVED)) {
    const key = variantKey(normalizeVariant({ family, fp: '1x1', h, seed, mask: 15, roof: false }));
    assert.equal(basicById(id).key, key, id);
  }
});

// Two blocks with a gap, a bridge from top to top
function bridged(id) {
  const core = coreInstance([-4, -4]);
  const build = createBuild([core], { cap: Infinity });
  build.setRules({ locked: new Set([core.id]), keepMasks: true, idBase: PIECE_ID_BASE, cutLines: true, arcology: true });
  const bridge = basicById(id).variant;
  const length = Number(bridge.fp.split('x')[1]);
  const block = basicById('block').variant;
  for (const cellX of [0, length - 1]) {
    const ghost = build.ghostCell(block, cellX, 0, 0);
    assert.ok(ghost.ok && build.place(ghost.instance).ok, `${id} block at ${cellX}`);
  }
  const ghost = build.ghostCell(bridge, 0, 0, 0);
  assert.ok(ghost.ok, `${id} ghost: ${ghost.reason}`);
  assert.equal(ghost.instance.z, 1, `${id} sits on the block tops`);
  assert.ok(build.place(ghost.instance).ok, `${id} placed`);
  return build.modules;
}

test('each Decor bridge spans its gap and passes the static check and physics', async () => {
  const RAPIER = await getRapier();
  for (const id of ['bridge1', 'bridge2', 'bridge3']) {
    const modules = bridged(id);
    const world = worldFromModules(modules);
    for (const instance of modules) assert.ok(checkPlacement(world, instance, { ignoreCap: true, freeSides: true }).ok, `${id} ${instance.family}`);
    assert.equal(checkStability(modules.map(toBody)).status, 'pass', id);
    assert.deepEqual(simulate(RAPIER, modules).fallen, [], id);
  }
});
