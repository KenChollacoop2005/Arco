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

// Ken, Run E5: the railing follows the nosings, foot to top landing
// Ken, Run H1: every open side keeps today's edge and a railing; walls widen the flight and drop theirs
const RAIL_MM = 6; // railing top over the nosings, as in recipes.js
const fitted = (list, instance) => buildRecipe(fitAmenity(worldFromModules(list), instance), CONNECTOR_CLEARANCE_MM, { forms: true });
// Local sides whose railing stands its height over every nosing, probed at the usual edges
function railSides({ ops, kit }) {
  const count = 5;
  const tread = (kit.W - kit.clear * 2) / count;
  const rise = kit.H / count;
  const sides = [];
  for (const [side, y] of [[3, kit.clear + 0.8], [1, kit.D - kit.clear - 0.8]]) {
    const along = [...Array(count).keys()].map((step) => [kit.clear + step * tread + 0.05, (step + 1) * rise]);
    if (along.every(([x, z]) => groupAt(ops, [x, y, z + RAIL_MM - 0.2]) && !groupAt(ops, [x, y, z + RAIL_MM + 0.2]))) sides.push(side);
  }
  for (const side of sides) {
    const y = side === 3 ? kit.clear + 0.8 : kit.D - kit.clear - 0.8;
    assert.ok(groupAt(ops, [kit.clear + 0.05, y, 0.5]), 'starts at the foot');
    assert.ok(groupAt(ops, [kit.W - kit.inset - 0.05, y, kit.H + RAIL_MM - 0.2]), 'reaches the top landing');
  }
  return sides;
}
// Group of the first tread at a point across the flight
const treadAt = ({ ops, kit }, y) => groupAt(ops, [kit.clear + 0.3, y, 0.3]);

test('the steps railing runs a constant height over the nosings on each open side', () => {
  const steps = piece('steps', '1x1', 1, 0, 1, 0, 0, 1);
  const free = fitted([steps], steps);
  assert.deepEqual(railSides(free), [3, 1], 'free standing: a railing each side');
  // Today's width, centred: treads to the usual edges and no further
  assert.equal(treadAt(free, free.kit.clear + 0.5), 'concrete');
  assert.equal(treadAt(free, free.kit.clear - 0.5), null);
  assert.equal(treadAt(free, free.kit.D - free.kit.clear + 0.5), null);
  // A wall on local -y widens the flight to it and drops that railing
  const below = piece('housing', '1x1', 1, 0, 0, 0, 0, 2);
  const above = piece('housing', '1x1', 1, 0, 2, 0, 0, 3);
  const walled = fitted([steps, below], steps);
  assert.deepEqual(railSides(walled), [1], 'off the wall');
  assert.equal(treadAt(walled, 0.5), 'concrete');
  // Walls both sides: full width, a drawn metal handrail down the middle
  const between = fitted([steps, below, above], steps);
  assert.deepEqual(railSides(between), [], 'walls both sides');
  assert.equal(treadAt(between, 0.5), 'concrete');
  assert.equal(treadAt(between, between.kit.D - 0.5), 'concrete');
  const middle = between.kit.D / 2;
  assert.equal(groupAt(between.ops, [between.kit.W / 2, middle, between.kit.H / 2 + 5.5]), 'steelStub');
});

test('flights side by side join: railings on the open outer ends, a handrail on each seam', () => {
  const flights = [0, 1, 2].map((y) => piece('steps', '1x1', 1, 0, y, 0, 0, 10 + y));
  const [right, middle, left] = flights.map((instance) => fitted(flights, instance));
  assert.deepEqual(railSides(right), [3]);
  assert.deepEqual(railSides(middle), []);
  assert.deepEqual(railSides(left), [1]);
  // Treads meet across each seam
  assert.equal(treadAt(right, right.kit.D - 0.5), 'concrete');
  assert.equal(treadAt(middle, 0.5), 'concrete');
  assert.equal(treadAt(middle, middle.kit.D - 0.5), 'concrete');
  // Each seam has one handrail, drawn by the flight on its right
  const seamRail = ({ ops, kit }) => groupAt(ops, [kit.W / 2, kit.D, kit.H / 2 + 5.5]) === 'steelStub';
  assert.equal(seamRail(right), true);
  assert.equal(seamRail(middle), true);
  assert.equal(seamRail(left), false);
  // A flight turned the other way beside it is a wall, not a seam
  const turned = piece('steps', '1x1', 1, 0, 1, 0, 2, 20);
  assert.deepEqual(railSides(fitted([flights[0], turned], flights[0])), [3]);
});

test('a flight meeting the foot of another the same way counts as landed, and they run on as one', () => {
  // Lower flight climbs east onto a block that carries the upper flight
  const lower = piece('steps', '1x1', 1, 0, 0, 0, 0, 1);
  const block = piece('housing', '1x1', 1, 1, 0, 0, 0, 2);
  const upper = piece('steps', '1x1', 1, 1, 0, 1, 0, 3);
  const landing = piece('housing', '1x1', 2, 2, 0, 0, 0, 4);
  const world = worldFromModules([lower, block, upper, landing]);
  assert.equal(facingProblem(world, lower), '');
  assert.equal(facingProblem(world, upper), '');
  // Without the upper flight the lower one has nowhere to land
  assert.equal(facingProblem(worldFromModules([lower, block, piece('housing', '1x1', 1, 1, 0, 1, 0, 5)]), lower), CLIMB_REASON);
  // A flight the other way does not count
  const back = { ...upper, rot: 2 };
  assert.equal(facingProblem(worldFromModules([lower, block, back, landing]), lower), CLIMB_REASON);
  // The run's railing keeps climbing past the top step of the lower flight
  const run = fitted([lower, block, upper, landing], lower);
  const alone = fitted([lower, block, piece('patio', '1x1', 1, 1, 0, 1, 0, 6)], lower);
  const y = run.kit.clear + 0.8;
  const x = run.kit.W - 0.3;
  assert.equal(groupAt(run.ops, [x, y, run.kit.H + RAIL_MM + 0.5]), 'concreteStub');
  assert.equal(groupAt(alone.ops, [x, y, alone.kit.H + RAIL_MM + 0.5]), null);
  // No gap: the lower flight's top step reaches its far edge, the upper flight's first step its near edge
  const top = fitted([lower, block, upper, landing], upper);
  const first = fitted([upper, block, landing], upper);
  assert.equal(groupAt(run.ops, [run.kit.W - 0.3, run.kit.D / 2, run.kit.H - 0.3]), 'concrete');
  assert.equal(groupAt(top.ops, [0.3, top.kit.D / 2, 0.3]), 'concrete');
  assert.equal(groupAt(first.ops, [0.3, first.kit.D / 2, 0.3]), null);
});

test('the stair handrail is drawn only, never printed', async () => {
  const solids = await getSolids();
  const below = piece('housing', '1x1', 1, 0, 0, 0, 0, 2);
  const above = piece('housing', '1x1', 1, 0, 2, 0, 0, 3);
  const steps = piece('steps', '1x1', 1, 0, 1, 0, 0, 1);
  const between = fitAmenity(worldFromModules([steps, below, above]), steps);
  const built = solids.buildVariant(between, { connectors: true, render: false, edges: false });
  assert.equal(checkPrintability(built.solid, { pieces: built.parts }).status, 'pass');
  const top = Math.max(...built.solid.positions.filter((value, index) => index % 3 === 2));
  assert.ok(Math.abs(top - STORY_MM) < 0.01, `printed top ${top}`);
});

// Ken, Run H3: up the slope, level across the floor seam, then up the next flight's slope, with no step at the join
test('a run of flights keeps its railing level across each floor seam and meets the next flight with no step', () => {
  const lower = piece('steps', '1x1', 1, 0, 0, 0, 0, 1);
  const block = piece('housing', '1x1', 1, 1, 0, 0, 0, 2);
  const upper = piece('steps', '1x1', 1, 1, 0, 1, 0, 3);
  const landing = piece('housing', '1x1', 2, 2, 0, 0, 0, 4);
  const modules = [lower, block, upper, landing];
  const run = fitted(modules, lower);
  const next = fitted(modules, upper);
  const { W, H, clear } = run.kit;
  const count = 5;
  const tread = (W - 2 * clear) / count;
  const rise = H / count;
  const y = clear + 0.8;
  const topAt = (built, x, z) => [groupAt(built.ops, [x, y, z - 0.05]), groupAt(built.ops, [x, y, z + 0.05])];
  // Level from the last nosing to where the next flight's slope reaches the seam
  const last = clear + (count - 1) * tread;
  const nextFrom = W + clear - tread;
  for (const x of [last + 0.1, (last + nextFrom) / 2, nextFrom - 0.1]) assert.deepEqual(topAt(run, x, H + RAIL_MM), ['concreteStub', null], `level at ${x.toFixed(2)}`);
  // Across the join the lower rail ends at the height the upper one starts
  const join = 0.2;
  const meet = ((W + join - nextFrom) * rise) / tread;
  assert.deepEqual(topAt(run, W + join - 0.02, H + meet + RAIL_MM), ['concreteStub', null], 'lower rail end');
  assert.deepEqual(topAt(next, join + 0.02, meet + RAIL_MM), ['concrete', null], 'upper rail start');
});

// Ken, Run T6B2: only a walled module beside a flight counts as a wall; open pieces leave the railing
test('steps keep their railing beside open pieces and widen only to a walled module', () => {
  const steps = piece('steps', '1x1', 1, 0, 1, 0, 0, 1);
  const at = (variant, id) => ({ ...normalizeVariant({ mask: 15, roof: false, ...variant }), x: 0, y: 0, z: 0, rot: 0, id });
  const open = {
    planter: at({ family: 'farm', fp: '1x1', h: 1, seed: 4103 }, 2),
    market: at({ family: 'market', fp: '1x1', h: 1, seed: 1 }, 3),
    lamppost: at({ family: 'lamppost', fp: '1x1', h: 1, seed: 1 }, 4),
    'scrappy solar panel': at({ family: 'solar', fp: '1x1', h: 1, seed: 4112 }, 5),
    'scrappy water catcher': at({ family: 'raincatcher', fp: '1x1', h: 1, seed: 4113 }, 6),
  };
  for (const [name, beside] of Object.entries(open)) {
    const kit = fitted([steps, beside], steps);
    assert.equal(kit.kit.trim || 0, 0, `${name}: no wall`);
    assert.deepEqual(railSides(kit), [3, 1], `${name}: a railing each side`);
  }
  const walled = { housing: at({ family: 'housing', fp: '1x1', h: 1, seed: 1 }, 7), 'solar array': at({ family: 'solar', fp: '1x1', h: 1, seed: 4133 }, 8) };
  for (const [name, beside] of Object.entries(walled)) assert.deepEqual(railSides(fitted([steps, beside], steps)), [1], `${name}: widens to the wall`);
});
