import test from 'node:test';
import assert from 'node:assert/strict';
import { facingProblem, CLIMB_REASON, FOOT_REASON, LEAN_REASON } from '../js/core/climbs.js';
import { worldFromModules } from '../js/core/grid.js';
import { BUTT_SIDES, FAMILIES, normalizeVariant } from '../js/core/catalog.js';
import { createBuild } from '../js/core/build.js';
import { generate } from '../js/core/generator.js';
import { generatePuzzle } from '../js/core/puzzle.js';
import { checkPrintability } from '../js/core/printability.js';
import { STORY_MM, CONNECTOR_CLEARANCE_MM } from '../js/config.js';
import { buildRecipe } from '../js/core/recipes.js';
import { groupAt } from '../js/core/kit.js';
import { fitAmenity } from '../js/core/amenityfit.js';
import { getSolids } from './helpers.js';

const piece = (family, fp, h, x, y, z, rot, id) => ({ ...normalizeVariant({ family, fp, h, seed: 1, mask: 15, roof: false }), x, y, z, rot, id });
const SEEDS = ['arco', 'habitat', 'barbican', 'nakagin', 'golden', 'lumen', 'quarry', 'robin', 'trellick', 'beton'];
const SCALES = ['block', 'mega'];

test('steps climb to a walkable roof and start on clear ground', () => {
  const low = piece('housing', '1x1', 1, 1, 0, 0, 0, 1);
  const tall = piece('housing', '1x1', 3, 1, 0, 0, 0, 1);
  // Contact side of steps is local +x, so rot 0 climbs toward x + 1
  const steps = piece('steps', '1x1', 1, 0, 0, 0, 0, 2);
  assert.equal(facingProblem(worldFromModules([low]), steps), '');
  assert.equal(facingProblem(worldFromModules([tall]), steps), CLIMB_REASON, 'into a wall');
  assert.equal(facingProblem(worldFromModules([]), steps), CLIMB_REASON, 'into the air');
  assert.equal(facingProblem(worldFromModules([low]), { ...steps, rot: 2 }), CLIMB_REASON, 'facing away');
  const blocked = piece('planter', '1x1', 1, -1, 0, 0, 0, 3);
  assert.equal(facingProblem(worldFromModules([low, blocked]), steps), FOOT_REASON, 'foot blocked');
  // A terrace one story up is a landing; two stories up it is not
  const base = piece('core', '1x1', 1, 1, 0, 0, 0, 4);
  const terrace = piece('terrace', '1x1', 1, 1, 0, 1, 0, 5);
  assert.equal(facingProblem(worldFromModules([base, terrace]), steps), '');
  const high = piece('core', '1x1', 2, 1, 0, 0, 0, 4);
  assert.equal(facingProblem(worldFromModules([high, { ...terrace, z: 2 }]), steps), CLIMB_REASON, 'terrace a story too high');
  const ramp = piece('ramp', '1x2', 1, -1, 0, 0, 0, 6);
  assert.equal(facingProblem(worldFromModules([low]), ramp), '');
});

test('struts and buttresses lean against the building they hold', () => {
  const wall = piece('housing', '1x1', 3, 0, 0, 0, 0, 1);
  // Contact side of struts and buttresses is local -x, so rot 0 leans toward x - 1
  const buttress = piece('buttress', '1x1', 2, 1, 0, 0, 0, 2);
  assert.equal(facingProblem(worldFromModules([wall]), buttress), '');
  assert.equal(facingProblem(worldFromModules([wall]), { ...buttress, rot: 2 }), LEAN_REASON, 'leaning out');
  assert.equal(facingProblem(worldFromModules([wall]), { ...buttress, h: 4 }), LEAN_REASON, 'taller than its wall');
  const strut = piece('strut', '1x1', 2, 1, 0, 0, 0, 3);
  assert.equal(facingProblem(worldFromModules([wall]), strut), '');
  assert.equal(facingProblem(worldFromModules([]), strut), LEAN_REASON, 'alone');
  // Under an overhang: the head meets the module it props
  const over = piece('housing', '1x1', 1, 0, 0, 2, 0, 4);
  const post = piece('core', '1x1', 2, 0, -1, 0, 0, 5);
  assert.equal(facingProblem(worldFromModules([over, post]), strut), '');
});

test('Build refuses bad facings, turns the ghost to a good one and keeps landings clear', () => {
  const build = createBuild();
  assert.ok(build.place({ family: 'housing', fp: '1x1', h: 1, seed: 1, mask: 15, roof: false, x: 1, y: 0, z: 0, rot: 0 }).ok);
  const steps = { family: 'steps', fp: '1x1', h: 1, seed: 1, mask: 0, roof: false };
  assert.equal(build.place({ ...steps, x: 0, y: 0, z: 0, rot: 2 }).reason, CLIMB_REASON);
  const ghost = build.ghostCell(steps, 0, 0, 2);
  assert.ok(ghost.ok, ghost.reason);
  assert.equal(ghost.instance.rot, 0, 'turned to climb toward the housing');
  const placed = build.place(ghost.instance);
  assert.ok(placed.ok);
  // A cap on the landing roof would leave the steps leading into it
  const cap = build.place({ family: 'vent', fp: '1x1', h: 1, seed: 1, mask: 0, roof: false, x: 1, y: 0, z: 1, rot: 0 });
  assert.equal(cap.ok, false);
  assert.equal(build.rotate(placed.id).ok, false, 'turning away is refused');
  assert.equal(build.place({ family: 'strut', fp: '1x1', h: 1, seed: 1, mask: 0, roof: false, x: -4, y: -4, z: 0, rot: 0 }).ok, false, 'lone strut');
});

// Ken, Run E4: struts and buttresses go with what they lean on
test('removing a building takes its struts and buttresses, as one undo step', () => {
  const wall = { family: 'housing', fp: '1x1', h: 3, seed: 1, mask: 15, roof: false, x: 0, y: 0, z: 0, rot: 0 };
  const lean = (family, x, h) => ({ family, fp: '1x1', h, seed: 1, mask: 0, roof: false, x, y: 0, z: 0, rot: x > 0 ? 0 : 2 });
  const build = createBuild();
  const wallId = build.place(wall).id;
  const strutId = build.place(lean('strut', 1, 2)).id;
  const buttressId = build.place(lean('buttress', -1, 2)).id;
  const other = build.place({ ...wall, x: 4 }).id;
  assert.ok(strutId && buttressId && other, 'all placed');
  assert.deepEqual(build.removalOf([wallId]).sort(), [wallId, strutId, buttressId].sort());
  assert.deepEqual(build.removalOf([other]), [other], 'nothing leans on the other one');
  const result = build.remove([wallId]);
  assert.ok(result.ok);
  assert.deepEqual(result.removed.sort(), [wallId, strutId, buttressId].sort());
  assert.deepEqual(build.modules.map((instance) => instance.id), [other]);
  assert.ok(build.undo());
  assert.deepEqual(build.modules.map((instance) => instance.id).sort(), [wallId, strutId, buttressId, other].sort(), 'one undo brings all three back');
  // Puzzle: a locked strut keeps its building
  build.setRules({ locked: [strutId] });
  assert.equal(build.remove([wallId]).ok, false, 'an anchor strut refuses');
  assert.equal(build.modules.length, 4);
});

test('generated structures and puzzles have no bad steps, ramps, struts or buttresses', () => {
  let checked = 0;
  for (const seed of SEEDS) {
    for (const scale of SCALES) {
      const { modules } = generate({ seed, scale });
      const world = worldFromModules(modules);
      for (const instance of modules) {
        if (BUTT_SIDES[instance.family] === undefined) continue;
        checked++;
        assert.equal(facingProblem(world, instance), '', `${seed} ${scale} ${instance.family} ${instance.id}`);
      }
    }
  }
  assert.ok(checked >= 10, `facing pieces checked: ${checked}`);
  for (const date of ['2027-03-03', '2027-03-04']) {
    const puzzle = generatePuzzle('daily-' + date, { date });
    const world = worldFromModules(puzzle.site);
    for (const instance of puzzle.site.filter((entry) => BUTT_SIDES[entry.family] !== undefined)) assert.equal(facingProblem(world, instance), '', `${date} site ${instance.family}`);
  }
});

test('steps and ramps rise a full story and print', async () => {
  const solids = await getSolids();
  for (const family of ['steps', 'ramp']) {
    for (const fp of FAMILIES[family].footprints) {
      for (const connectors of [false, true]) {
        const built = solids.buildVariant(normalizeVariant({ family, fp, h: 1, seed: 2, mask: 0, roof: false }), { connectors, render: false, edges: false });
        assert.equal(checkPrintability(built.solid, { pieces: built.parts }).status, 'pass', `${family} ${fp} connectors ${connectors}`);
        const top = Math.max(...built.solid.positions.filter((value, index) => index % 3 === 2));
        assert.ok(Math.abs(top - STORY_MM) < 0.01, `${family} ${fp} top ${top}`);
      }
    }
  }
});

// Ken, Run E5: the railing follows the nosings on the open side, foot to top landing
test('the steps railing runs a constant height over the nosings on the open side only', () => {
  const RAIL_MM = 6; // railing top over the nosings, as in recipes.js
  const steps = piece('steps', '1x1', 1, 0, 1, 0, 0, 1);
  const railAt = (instance) => {
    const { ops, kit } = buildRecipe(instance, CONNECTOR_CLEARANCE_MM, { forms: true });
    const count = 5;
    const tread = (kit.W - kit.clear * 2) / count;
    const rise = kit.H / count;
    const sides = [];
    for (const [side, y] of [[3, kit.clear + 0.8], [1, kit.D - kit.clear - 0.8]]) {
      // Over every nosing the rail stands exactly its height, then stops
      const along = [...Array(count).keys()].map((step) => [kit.clear + step * tread + 0.05, (step + 1) * rise]);
      if (along.every(([x, z]) => groupAt(ops, [x, y, z + RAIL_MM - 0.2]) && !groupAt(ops, [x, y, z + RAIL_MM + 0.2]))) sides.push(side);
    }
    // Starts at the foot and reaches the top landing
    for (const side of sides) {
      const y = side === 3 ? kit.clear + 0.8 : kit.D - kit.clear - 0.8;
      assert.ok(groupAt(ops, [kit.clear + 0.05, y, 0.5]), 'starts at the foot');
      assert.ok(groupAt(ops, [kit.W - kit.inset - 0.05, y, kit.H + RAIL_MM - 0.2]), 'reaches the top landing');
    }
    return sides;
  };
  assert.deepEqual(railAt(fitAmenity(worldFromModules([steps]), steps)), [3], 'free standing: one railing');
  // A wall on local -y moves it to +y; walls on both sides leave none
  const below = piece('housing', '1x1', 1, 0, 0, 0, 0, 2);
  const above = piece('housing', '1x1', 1, 0, 2, 0, 0, 3);
  assert.deepEqual(railAt(fitAmenity(worldFromModules([steps, below]), steps)), [1], 'off the wall');
  assert.deepEqual(railAt(fitAmenity(worldFromModules([steps, below, above]), steps)), [], 'walls both sides');
});
