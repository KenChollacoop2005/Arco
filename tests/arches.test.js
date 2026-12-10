import test from 'node:test';
import assert from 'node:assert/strict';
import { FAMILIES, normalizeVariant, archForm, ARCH_IN_AIR, ARCH_ON_PLINTH, ARCH_OVER_WATER } from '../js/core/catalog.js';
import { toBody, worldFromModules, instanceCells, variantKey, moduleAt } from '../js/core/grid.js';
import { checkStability } from '../js/core/stability.js';
import { validateStructure, checkPlacement } from '../js/core/placement.js';
import { jointGroups, moduleItems, archEnds } from '../js/core/supports.js';
import { simulate } from '../js/core/physics.js';
import { checkPrintability } from '../js/core/printability.js';
import { RECIPE_IDS, buildRecipe } from '../js/core/recipes.js';
import { generate } from '../js/core/generator.js';
import { createBuild } from '../js/core/build.js';
import { assemblySteps } from '../js/core/assembly.js';
import { fitModules, meshKey } from '../js/core/amenityfit.js';
import { pourPaths } from '../js/core/falls.js';
import { stringContext } from '../js/core/strings.js';
import { streamFrom } from '../js/core/stream.js';
import { basicById } from '../js/core/arcology.js';
import { ARCOLOGY_BASIC } from '../js/config.js';
import { generatePuzzle, layoutModules } from '../js/core/puzzle.js';
import { getRapier, getSolids } from './helpers.js';

const part = (id, family, x, y, z, h = 1, fp = '1x1', rot = 0) => ({ ...normalizeVariant({ family, fp, h, seed: 3, mask: 0, roof: false }), id, x, y, z, rot });
const arch = (id, x, y, z, fp = '1x1', rot = 0) => part(id, 'archway', x, y, z, 1, fp, rot);
const problemsOf = (modules) => validateStructure(worldFromModules(modules), { freeSides: true });
const statusOf = (modules) => checkStability(modules.map(toBody));

// Hand cases: on the plinth, in the air with modules on top, turned, and on a stepped wall
const STANDING = {
  plinth1: [part(1, 'housing', 0, 0, 0, 2), part(2, 'housing', 2, 0, 0, 2), arch(3, 1, 0, 0)],
  plinth2: [part(1, 'housing', 0, 0, 0, 2), part(2, 'housing', 3, 0, 0, 2), arch(3, 1, 0, 0, '1x2')],
  plinth3: [part(1, 'housing', 0, 0, 0, 2), part(2, 'housing', 4, 0, 0, 2), arch(3, 1, 0, 0, '1x3')],
  airTopped: [part(1, 'housing', 0, 0, 0, 3), part(2, 'housing', 3, 0, 0, 3), arch(3, 1, 0, 1, '1x2'), part(4, 'housing', 1, 0, 2, 1, '1x2'), part(5, 'housing', 0, 0, 3, 1, '1x2')],
  airTurned: [part(1, 'housing', 0, 0, 0, 3), part(2, 'housing', 0, 4, 0, 3), arch(3, 0, 1, 1, '1x3', 1), part(4, 'housing', 0, 2, 2)],
  stepped: [part(1, 'housing', 0, 0, 0, 1), part(5, 'housing', 0, 0, 1, 1), part(2, 'housing', 2, 0, 0, 3), arch(3, 1, 0, 1), part(4, 'housing', 1, 0, 2, 1)],
};

test('arch family: three sizes, a recipe, flat top with pegs, no pegs under it', () => {
  assert.ok(FAMILIES.archway && RECIPE_IDS.includes('archway'));
  assert.deepEqual(FAMILIES.archway.footprints, ['1x1', '1x2', '1x3']);
  assert.ok(FAMILIES.archway.stack && FAMILIES.archway.rails && !FAMILIES.archway.ground && !FAMILIES.archway.spanning && !FAMILIES.archway.docks);
  // The look comes from where it stands
  assert.equal(archForm({ z: 0 }), ARCH_ON_PLINTH);
  assert.equal(archForm({ z: 0, wet: 1 }), ARCH_OVER_WATER);
  assert.equal(archForm({ z: 2, wet: 1 }), ARCH_IN_AIR);
  const [fitted] = fitModules([arch(1, 0, 0, 2)]);
  assert.equal(fitted.av, ARCH_IN_AIR);
  assert.notEqual(meshKey(fitted), meshKey(arch(1, 0, 0, 0)));
});

test('every arch size and look prints as one watertight piece, upside down, keyed by rails at its ends', async () => {
  const solids = await getSolids();
  for (const fp of FAMILIES.archway.footprints) {
    for (const av of [ARCH_ON_PLINTH, ARCH_OVER_WATER, ARCH_IN_AIR]) {
      for (const mask of [0, 15]) {
        for (const seed of [2, 9, 31]) {
          const variant = { ...normalizeVariant({ family: 'archway', fp, h: 1, seed, mask, roof: false, wet: av === ARCH_OVER_WATER }), av };
          for (const connectors of [false, true]) {
            const built = solids.buildVariant(variant, { connectors, render: true, edges: false });
            const name = `${fp} look ${av} mask ${mask} seed ${seed} connectors ${connectors}`;
            assert.equal(built.parts, 1, `${name} one piece`);
            const result = checkPrintability(built.solid, { pieces: built.parts });
            assert.equal(result.status, 'pass', `${name} ${JSON.stringify(result.rules)}`);
            if (connectors) {
              assert.equal(built.sockets.top.length, Number(fp[2]), `${name} a peg socket in every top cell`);
              assert.equal(built.sockets.bottom.length, 0, `${name} nothing under it`);
            }
          }
          // Runoff pipes only over the stream: one to three, pouring outward from the faces
          const outlets = buildRecipe(variant).anchors.outlet;
          if (av === ARCH_OVER_WATER) {
            assert.ok(outlets.length >= 1 && outlets.length <= 3, `${fp} seed ${seed} pipes ${outlets.length}`);
            for (const outlet of outlets) assert.ok(outlet.dir[0] === 0 && Math.abs(outlet.dir[1]) === 1, 'pipes face out of the faces, never into a wall');
          } else assert.equal(outlets.length, 0);
          // Moss and stains are drawn, never printed
          const groups = new Set(buildRecipe(variant).ops.map((op) => op.group));
          if (av === ARCH_OVER_WATER) assert.ok(groups.has('moss'));
          else assert.ok(!groups.has('moss') && !groups.has('stain'));
        }
      }
    }
  }
});

test('an arch needs a wall at both ends on its own floor; Generate keeps the gap under it open, by hand anything may stand there', () => {
  for (const [name, modules] of Object.entries(STANDING)) assert.deepEqual(problemsOf(modules), [], name);
  // One wall missing, either end
  assert.equal(checkPlacement(worldFromModules([part(1, 'housing', 0, 0, 0, 2)]), arch(3, 1, 0, 0)).reason, 'An arch needs a wall at both ends, on its own floor');
  assert.equal(checkPlacement(worldFromModules([part(2, 'housing', 2, 0, 0, 2)]), arch(3, 1, 0, 0)).reason, 'An arch needs a wall at both ends, on its own floor');
  // Walls a floor too low
  assert.equal(checkPlacement(worldFromModules([part(1, 'housing', 0, 0, 0, 1), part(2, 'housing', 2, 0, 0, 1)]), arch(3, 1, 0, 1)).ok, false);
  // Turned along the gap it meets no walls
  assert.equal(checkPlacement(worldFromModules(STANDING.plinth1.slice(0, 2)), arch(3, 1, 0, 0, '1x1', 1)).ok, false);
  // Something under an arch in the air, and something placed under one: Generate refuses, Build allows
  const walls = [part(1, 'housing', 0, 0, 0, 3), part(2, 'housing', 2, 0, 0, 3)];
  assert.equal(checkPlacement(worldFromModules([...walls, part(4, 'housing', 1, 0, 0)]), arch(3, 1, 0, 1)).reason, 'An arch needs an open gap under it');
  assert.equal(checkPlacement(worldFromModules([...walls, arch(3, 1, 0, 1)]), part(4, 'housing', 1, 0, 0)).reason, 'That would close the gap under an arch');
  assert.equal(checkPlacement(worldFromModules([...walls, part(4, 'housing', 1, 0, 0)]), arch(3, 1, 0, 1), { freeSides: true }).ok, true);
  assert.equal(checkPlacement(worldFromModules([...walls, arch(3, 1, 0, 1)]), part(4, 'housing', 1, 0, 0), { freeSides: true }).ok, true);
  assert.equal(checkPlacement(worldFromModules([...walls, part(4, 'planter', 1, 0, 0)]), arch(3, 1, 0, 1), { freeSides: true }).ok, true);
  // A module beside an arch never hangs from it
  assert.equal(checkPlacement(worldFromModules([part(1, 'housing', 0, 0, 0, 3), arch(3, 1, 0, 1)]), part(2, 'housing', 2, 0, 1), { freeSides: true }).reason, 'No support below');
});

// Placed by hand: any module on that floor holds an end, facades included
test('a placed arch spans a 1 to 3 cell gap to any module on its floor, never to another arch', () => {
  for (const [gap, fp] of [[1, '1x1'], [2, '1x2'], [3, '1x3']]) {
    for (const family of ['tank', 'buttress', 'lamppost', 'housing']) {
      const modules = [part(1, 'housing', 0, 0, 0, 2), part(2, family, gap + 1, 0, 0)];
      assert.equal(checkPlacement(worldFromModules(modules), arch(3, 1, 0, 0, fp), { freeSides: true }).ok, true, `${family} ${gap}`);
      assert.deepEqual(problemsOf([...modules, arch(3, 1, 0, 0, fp)]), [], `${family} ${gap}`);
    }
  }
  const first = [part(1, 'housing', 0, 0, 0, 2), part(2, 'housing', 2, 0, 0, 2), arch(3, 1, 0, 0)];
  assert.equal(checkPlacement(worldFromModules(first), arch(4, 3, 0, 0), { freeSides: true }).reason, 'An arch needs a wall at both ends, on its own floor');
});

test('the static check carries an arch on both walls and fails it when either is missing', () => {
  for (const [name, modules] of Object.entries(STANDING)) {
    const result = statusOf(modules);
    assert.equal(result.status, 'pass', name);
    const lone = modules.find((instance) => instance.family === 'archway');
    const group = jointGroups(moduleItems(modules, instanceCells)).find((entry) => entry.members.includes(lone.id));
    assert.ok(group && group.members.length >= 3, `${name} arch joined to both walls`);
  }
  for (const [name, modules] of Object.entries(STANDING)) {
    const lone = modules.find((instance) => instance.family === 'archway');
    const archId = lone.id;
    const world = worldFromModules(modules);
    const walls = archEnds(instanceCells(lone), lone.rot).map(([x, y]) => moduleAt(world, x, y, lone.z).id);
    for (const wallId of walls) {
      const left = modules.filter((instance) => instance.id !== wallId);
      const result = statusOf(left);
      assert.equal(result.modules.get(archId).status, 'fail', `${name} without wall ${wallId}`);
      assert.equal(result.modules.get(archId).reason, 'No load path to the plinth');
    }
  }
});

test('physics: an arch the static check calls stable never falls, hand cases and generated builds', async () => {
  const RAPIER = await getRapier();
  const cases = Object.entries(STANDING);
  // A lopsided case: an arch beside a cantilevered wall fails both checks
  cases.push(['cantilever', [part(1, 'housing', 0, 0, 0, 2), part(2, 'housing', 2, 0, 1, 1), arch(3, 1, 0, 1)]]);
  cases.push(['airMissing', [part(1, 'housing', 0, 0, 0, 3), arch(3, 1, 0, 1, '1x2')]]);
  let seen = 0;
  for (const seed of ['arco', 'habitat', 'barbican', 'nakagin', 'x9', 'blacksburg', 'trellick', 'lumen']) {
    for (const scale of ['block', 'mega']) {
      for (const density of [1, 2]) {
        const { modules } = generate({ seed, scale, density, height: 1, daring: 1, theme: 2 });
        if (modules.some((instance) => instance.family === 'archway')) cases.push([`${seed} ${scale} ${density}`, modules]);
      }
    }
  }
  for (const [name, modules] of cases) {
    const result = statusOf(modules);
    const fallen = new Set(simulate(RAPIER, modules).fallen);
    for (const instance of modules) {
      if (result.modules.get(instance.id).status !== 'pass') continue;
      seen++;
      assert.ok(!fallen.has(instance.id), `${name}: ${instance.family} ${instance.id} passes the static check and falls`);
    }
  }
  assert.ok(seen > 100);
  assert.ok(cases.length > 12, 'generated builds carry arches');
});

test('an arch over the stream runs across the flow, is marked wet, and its pipes pour', () => {
  const record = { alongX: true, flow: 1, line: 0, cells: [[-3, 0], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [3, 0]], path: [] };
  const stream = streamFrom(record);
  const build = createBuild();
  build.setStream(stream);
  for (const [x, y] of [[0, -1], [0, 1]]) assert.ok(build.place({ ...part(0, 'housing', x, y, 0, 2) }).ok, `wall at ${x}, ${y}`);
  // Along the flow it is refused; across it stands
  assert.equal(build.ghostCell(normalizeVariant({ family: 'archway', fp: '1x1', h: 1, seed: 5, mask: 0 }), 0, 0, 0, { level: 0 }).ok, false);
  // Both walls are two floors tall: the highest shared floor is in the air, the plinth one over the water
  const high = build.ghostCell(normalizeVariant({ family: 'archway', fp: '1x1', h: 1, seed: 5, mask: 0 }), 0, 0, 1);
  assert.ok(high.ok && high.instance.z === 1 && !high.instance.wet, high.reason);
  const ghost = build.ghostCell(normalizeVariant({ family: 'archway', fp: '1x1', h: 1, seed: 5, mask: 0 }), 0, 0, 1, { level: 0 });
  assert.ok(ghost.ok, ghost.reason);
  assert.equal(ghost.instance.wet, 1);
  assert.ok(build.place(ghost.instance).ok);
  const modules = build.modules;
  const placed = modules.find((instance) => instance.family === 'archway');
  assert.equal(placed.wet, 1);
  assert.equal(statusOf(modules).status, 'pass');
  const pours = pourPaths(modules, stringContext(modules));
  assert.ok(pours.length >= 1 && pours.every((pour) => pour.family === 'archway' && pour.drop > 0));
  // Pours start past the arch's faces, out over the water
  const out = placed.rot & 1 ? 0 : 1;
  for (const pour of pours) assert.ok(pour.points[0][out] < 0 || pour.points[0][out] > 25);
  // The mark comes from where it stands, never from its key
  const key = variantKey(placed);
  assert.equal(variantKey({ ...placed, wet: undefined }), key);
  const { id, x, y, z, rot, wet, ...variant } = placed;
  const held = { site: [], tray: [{ key, variant, count: 1 }], stream: record };
  const [over] = layoutModules(held, { pieces: [{ key, cell: [0, 0, 0], rot }], residents: {} });
  assert.equal(over.wet, 1);
  const [dry] = layoutModules(held, { pieces: [{ key, cell: [0, 4, 0], rot }], residents: {} });
  assert.equal(dry.wet, undefined);
});

test('Build finds an arch level in the air from both walls, and the arch assembles after them', () => {
  const build = createBuild();
  for (const x of [0, 3]) assert.ok(build.place({ ...part(0, 'housing', x, 0, 0, 3) }).ok);
  const ghost = build.ghostCell(normalizeVariant({ family: 'archway', fp: '1x2', h: 1, seed: 5, mask: 0 }), 1, 0, 0);
  assert.ok(ghost.ok, ghost.reason);
  assert.equal(ghost.instance.z, 2, 'the highest floor both walls share');
  const lower = build.ghostCell(normalizeVariant({ family: 'archway', fp: '1x2', h: 1, seed: 5, mask: 0 }), 1, 0, 0, { level: 1 });
  assert.equal(lower.instance.z, 1);
  assert.ok(build.place(lower.instance).ok);
  const steps = assemblySteps(build.modules);
  assert.ok(steps.ok);
  const order = steps.steps.map((step) => step.id);
  const archId = build.modules.find((instance) => instance.family === 'archway').id;
  for (const instance of build.modules.filter((other) => other.family === 'housing')) assert.ok(order.indexOf(instance.id) < order.indexOf(archId));
  // A wall cannot go while the arch leans on it
  assert.equal(build.remove([build.modules[0].id]).ok, false);
});

test('generated Sandbox builds use arches in gaps, on the plinth, over the stream and in the air, and stay sound', () => {
  const looks = new Set();
  const sizes = new Set();
  for (const seed of ['arco', 'habitat', 'barbican', 'nakagin', 'x9', 'blacksburg', 'trellick', 'lumen', 'p1', 'p2', 'p3', 'p4']) {
    for (const scale of ['block', 'mega']) {
      for (const density of [0, 1, 2]) {
        const { modules } = generate({ seed, scale, density, height: 1, daring: 1, theme: 2 });
        const arches = modules.filter((instance) => instance.family === 'archway');
        if (arches.length === 0) continue;
        const name = `${seed} ${scale} ${density}`;
        assert.deepEqual(validateStructure(worldFromModules(modules)), [], `${name} rules`);
        assert.equal(statusOf(modules).status, 'pass', `${name} stability`);
        assert.ok(assemblySteps(modules).ok, `${name} assembly`);
        for (const instance of arches) {
          looks.add(archForm(instance));
          sizes.add(instance.fp);
        }
      }
    }
  }
  assert.deepEqual([...looks].sort(), [ARCH_ON_PLINTH, ARCH_OVER_WATER, ARCH_IN_AIR]);
  assert.deepEqual([...sizes].sort(), ['1x1', '1x2', '1x3']);
  // A one piece unit never makes an arch
  for (const seed of ['arco', 'x9']) assert.ok(!generate({ seed, scale: 'unit' }).modules.some((instance) => instance.family === 'archway'));
});

test('Arcology Decor tab: 1 and 2 cell arches open, the 3 cell arch unlocks later', () => {
  const entries = Object.fromEntries(ARCOLOGY_BASIC.filter((entry) => entry.family === 'archway').map((entry) => [entry.id, entry]));
  assert.deepEqual(Object.keys(entries).sort(), ['arch1', 'arch2', 'arch3']);
  for (const id of ['arch1', 'arch2', 'arch3']) assert.equal(basicById(id).tab, 'decor');
  assert.equal(basicById('arch1').variant.fp, '1x1');
  assert.equal(basicById('arch2').variant.fp, '1x2');
  assert.equal(basicById('arch3').variant.fp, '1x3');
  assert.ok(!entries.arch1.later && !entries.arch2.later);
  assert.equal(entries.arch3.later, true);
});

test('puzzles never place arches, in the site or the tray (Ken, Run H2)', () => {
  // A seed whose answer kept an arch in Run H1
  const puzzle = generatePuzzle('arch-51');
  assert.ok(!puzzle.site.some((instance) => instance.family === 'archway'), 'no arch in the site');
  assert.ok(!puzzle.tray.some((entry) => entry.variant.family === 'archway'), 'no arch in the tray');
});

// Raised arches over what stands under them, 1 to 3 cells
const overCase = (gap, family, h = 1) => {
  const fp = '1x' + gap;
  const under = Array.from({ length: gap }, (unused, step) => part(10 + step, family, 1 + step, 0, 0, h));
  return [part(1, 'housing', 0, 0, 0, h + 1), part(2, 'housing', gap + 1, 0, 0, h + 1), ...under, arch(3, 1, 0, h, fp)];
};

test('a raised arch over full modules takes the plinth look, over anything else the air look, and both hold up', async () => {
  const RAPIER = await getRapier();
  for (const gap of [1, 2, 3]) {
    for (const [family, look] of [['housing', ARCH_ON_PLINTH], ['core', ARCH_ON_PLINTH], ['planter', ARCH_IN_AIR], ['garden', ARCH_IN_AIR]]) {
      const modules = overCase(gap, family);
      const name = `${gap} over ${family}`;
      assert.deepEqual(problemsOf(modules), [], name);
      const shown = fitModules(modules).find((instance) => instance.family === 'archway');
      assert.equal(shown.av || 0, look, name);
      const result = statusOf(modules);
      assert.equal(result.status, 'pass', name);
      const fallen = new Set(simulate(RAPIER, modules).fallen);
      for (const instance of modules) if (result.modules.get(instance.id).status === 'pass') assert.ok(!fallen.has(instance.id), `${name}: ${instance.family} falls`);
    }
    // One cell short of full is air
    const mixed = overCase(gap, 'housing');
    mixed[2] = part(10, 'planter', 1, 0, 0);
    assert.equal(fitModules(mixed).find((instance) => instance.family === 'archway').av, ARCH_IN_AIR, `${gap} with a planter`);
    // A roofed module is not full
    const roofed = overCase(gap, 'housing').map((instance) => (instance.id === 10 ? { ...instance, roof: true } : instance));
    assert.equal(fitModules(roofed).find((instance) => instance.family === 'archway').av, ARCH_IN_AIR, `${gap} with a roofed module`);
  }
});

test('under a plinth-look arch: a seeded door in a reveal on one pier, never at a port, and clutter along both piers with the middle clear', () => {
  let doors = 0;
  for (const fp of FAMILIES.archway.footprints) {
    for (let seed = 1; seed <= 30; seed++) {
      const variant = normalizeVariant({ family: 'archway', fp, h: 1, seed: seed * 131, mask: 0, roof: false });
      const { ops, kit } = buildRecipe(variant, undefined, { forms: true });
      const drawnBoxes = ops.filter((op) => ['woodStub', 'timberStub', 'darkStub', 'steelStub', 'rustStub', 'concreteStub'].includes(op.group));
      const leaf = ops.filter((op) => op.group === 'woodStub' && op.shape.kind === 'box' && op.shape.max[2] - op.shape.min[2] > 3.9);
      const reveal = ops.filter((op) => op.group === 'concreteStub');
      if (reveal.length) {
        doors++;
        assert.equal(reveal.length, 3, `${fp} seed ${seed} jambs and head`);
        assert.ok(ops.filter((op) => op.group === 'darkStub' && op.shape.kind === 'box' && op.shape.max[1] - op.shape.min[1] > 2).length >= 2, `${fp} seed ${seed} two strap hinges`);
      }
      // The middle third of the opening stays clear for its whole depth
      const span = kit.W - 2 * (kit.inset + 4.5);
      const mid = [kit.W / 2 - span / 6, kit.W / 2 + span / 6];
      for (const op of drawnBoxes) {
        const [low, high] = op.shape.kind === 'box' ? [op.shape.min[0], op.shape.max[0]] : [op.shape.center[0] - op.shape.radiusLow, op.shape.center[0] + op.shape.radiusLow];
        assert.ok(high <= mid[0] || low >= mid[1], `${fp} seed ${seed} ${op.group} in the walkway`);
      }
      assert.ok(drawnBoxes.length > 6, `${fp} seed ${seed} has clutter`);
      // Nothing drawn under it in the air or over water
      for (const av of [ARCH_OVER_WATER, ARCH_IN_AIR]) {
        const other = buildRecipe({ ...variant, av, wet: av === ARCH_OVER_WATER ? 1 : undefined }, undefined, { forms: true }).ops;
        assert.ok(!other.some((op) => op.group === 'concreteStub' || op.group === 'woodStub'), `${fp} look ${av} no door`);
      }
      // A port on the door's face moves the door
      if (reveal.length) {
        const head = reveal.find((op) => op.shape.max[1] - op.shape.min[1] < 5 && op.shape.max[2] - op.shape.min[2] < 1);
        const at = [(head.shape.min[0] + head.shape.max[0]) / 2, (head.shape.min[1] + head.shape.max[1]) / 2, 2];
        const moved = buildRecipe(variant, undefined, { forms: true, ports: [{ position: at }] }).ops.filter((op) => op.group === 'concreteStub');
        for (const op of moved) assert.ok(op.shape.max[1] < at[1] - 1.5 || op.shape.min[1] > at[1] + 1.5 || Math.abs((op.shape.min[0] + op.shape.max[0]) / 2 - at[0]) > 2.5, `${fp} seed ${seed} door at a port`);
      }
    }
  }
  assert.ok(doors > 60, `doors ${doors}`);
});
