import test from 'node:test';
import assert from 'node:assert/strict';
import { CELL_MM } from '../js/config.js';
import { createBuild, restLevels, pickLevel } from '../js/core/build.js';
import { checkPlacement } from '../js/core/placement.js';
import { worldFromModules } from '../js/core/grid.js';
import { generate } from '../js/core/generator.js';
import { supportsUnder, placementOf } from '../js/core/placement.js';

const at = (cellX, cellY) => [(cellX + 0.5) * CELL_MM, (cellY + 0.5) * CELL_MM];
const tower = (seed, x) => ({ family: 'core', fp: '1x1', h: 2, seed, mask: 15, x, y: 0, z: 0, rot: 0 });
const light = { family: 'lamppost', fp: '1x1', h: 1, seed: 7, mask: 15 };

// Two 2-story cores with a walkway across: a 1x1, 2-story gap under the middle cell
function bridged() {
  const build = createBuild();
  build.place(tower(1, 0));
  build.place(tower(2, 2));
  const walkway = build.place({ family: 'walkway', fp: '1x3', h: 1, seed: 3, mask: 15, x: 0, y: 0, z: 2, rot: 0 });
  assert.equal(walkway.ok, true, walkway.reason);
  return build;
}

test('a side face at story 1 puts a 1x1 light into the 2-story gap under a bridge', () => {
  const build = bridged();
  const ghost = build.ghost(light, ...at(1, 0), 0, { level: 1 });
  assert.equal(ghost.instance.z, 0);
  assert.equal(ghost.ok, true, ghost.reason);
  const placed = build.place(ghost.instance);
  assert.equal(placed.ok, true, placed.reason);
  // Without a level the ghost sits on the column top, over the walkway
  assert.equal(build.ghost(light, ...at(1, 0), 0).instance.z, 3);
});

test('Q and E step the ghost through the rest levels of its column', () => {
  const build = bridged();
  const levels = restLevels(worldFromModules(build.modules), '1x1', 0, 1, 0, 1);
  assert.deepEqual(levels, [0, 3]);
  assert.equal(build.ghostCell(light, 1, 0, 0, { level: 3, shift: -1 }).instance.z, 0);
  assert.equal(build.ghostCell(light, 1, 0, 0, { level: 0, shift: 1 }).instance.z, 3);
  assert.equal(build.ghostCell(light, 1, 0, 0, { level: 0, shift: -4 }).instance.z, 0);
  assert.equal(pickLevel([0, 3, 5], 4), 3);
  assert.equal(pickLevel([0, 3, 5], 9, 1), 5);
  // A 2-story piece fits the gap's ground, a 3-story one does not
  assert.deepEqual(restLevels(worldFromModules(build.modules), '1x1', 0, 1, 0, 2), [0, 3]);
  assert.deepEqual(restLevels(worldFromModules(build.modules), '1x1', 0, 1, 0, 3), [3]);
});

test('a roof piece needs a top under every cell', () => {
  const build = createBuild();
  build.place({ family: 'core', fp: '1x1', h: 1, seed: 1, mask: 15, x: 0, y: 0, z: 0, rot: 0 });
  const half = { family: 'solar', fp: '1x2', h: 1, seed: 4, mask: 15, x: 0, y: 0, z: 1, rot: 0 };
  assert.equal(placementOf(half), 'Cap');
  const refused = checkPlacement(worldFromModules(build.modules), { ...half, id: 99 });
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /every cell/);
  build.place({ family: 'core', fp: '1x1', h: 1, seed: 2, mask: 15, x: 1, y: 0, z: 0, rot: 0 });
  assert.equal(checkPlacement(worldFromModules(build.modules), { ...half, id: 99 }).ok, true);
});

test('generated roof pieces sit fully on tops', () => {
  for (const seed of ['arco', 'golden', 'x9', 'beton']) {
    for (const scale of ['block', 'megastructure']) {
      const { modules } = generate({ seed, scale });
      const world = worldFromModules(modules);
      for (const instance of modules) {
        if (placementOf(instance) !== 'Cap' || instance.z === 0) continue;
        assert.equal(supportsUnder(world, instance).every(Boolean), true, `${seed} ${scale} ${instance.family} ${instance.id}`);
      }
    }
  }
});
