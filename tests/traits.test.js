import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeVariant } from '../js/core/catalog.js';
import { analyze } from '../js/core/analysis.js';
import { walkingNetwork } from '../js/core/walking.js';
import { evaluateResidents, residentExtras, rollResident, conflicting, traitsOf, liveTraits, WALKING_TRAITS, cellDistance } from '../js/core/residents.js';
import { WALKING_ENABLED, AMENITY_NEAR_CELLS, CELL_MM, STORY_MM, CABLE_CLUTTER_CELLS, CABLE_CLUTTER_MIN } from '../js/config.js';
import { NAME_EGGS } from '../js/core/names.js';

// Hand-built structures through the real analysis and walking passes; solver and light reports by hand
const part = (id, family, fp, h, x, y, z, rot = 0) => ({ ...normalizeVariant({ family, fp, h, seed: 3, mask: 15, roof: false }), id, x, y, z, rot });
const NO_LIGHTS = { sources: [], cells: [] };

function judge(modules, traits, { home, assignments = {}, services = {}, lights = NO_LIGHTS, start = null, others = [] } = {}) {
  const resident = { id: 'a', name: 'Test', looks: 1, needs: ['water', 'power'], wants: traits.wants || [], hates: traits.hates || [], dream: traits.dream || null, start };
  const extra = others.map((id) => ({ id, name: id, looks: 1, needs: [], wants: [], hates: [], dream: null, start: null }));
  const results = { services, analysis: analyze(modules), walking: walkingNetwork(modules), lights };
  return evaluateResidents(modules, results, [resident, ...extra], { a: home, ...assignments })[0];
}
const want = (modules, trait, options) => judge(modules, { wants: [trait] }, options).wants[0];
const hate = (modules, trait, options) => judge(modules, { hates: [trait] }, options).hates[0];
const dream = (modules, trait, options) => judge(modules, { dream: trait }, options).dream;

// A three story house with a flat on top, a house beside it and a generator on the other side
const STACK = [part(1, 'housing', '1x1', 3, 0, 0, 0), part(2, 'housing', '1x1', 1, 0, 0, 3), part(3, 'housing', '1x1', 2, 1, 0, 0), part(4, 'generator', '1x1', 1, -1, 0, 0)];
// A house walled in on all four sides at its own story
const WALLED = [part(1, 'housing', '1x1', 1, 0, 0, 0), part(2, 'core', '1x1', 1, 1, 0, 0), part(3, 'core', '1x1', 1, -1, 0, 0), part(4, 'core', '1x1', 1, 0, 1, 0), part(5, 'core', '1x1', 1, 0, -1, 0)];
// A lone house, a clinic 3 cells away and a disposal farther off
const LONE = [part(1, 'housing', '1x1', 1, 0, 0, 0), part(2, 'clinic', '1x1', 1, 3, 0, 0), part(3, 'disposal', '1x1', 1, -4, -4, 0)];

test('wants high up, low down and outward wall, met and not', () => {
  // Run M9: the 3-story home on the plinth covers Floor 3, so only Floor 4 is too high a want
  assert.deepEqual([want(STACK, { id: 'high', floor: 3 }, { home: 2 }).met, want(STACK, { id: 'high', floor: 3 }, { home: 1 }).met, want(STACK, { id: 'high', floor: 4 }, { home: 1 }).reason], [true, true, 'too-low']);
  assert.deepEqual([want(STACK, { id: 'low', floor: 2 }, { home: 1 }).met, want(STACK, { id: 'low', floor: 2 }, { home: 2 }).reason], [true, 'too-high']);
  assert.equal(want(LONE, { id: 'outward' }, { home: 1 }).met, true);
  assert.deepEqual(want(WALLED, { id: 'outward' }, { home: 1 }), { id: 'outward', met: false, reason: 'no-outward-wall' });
});

test('wants away from industry, near an amenity and step-free, met and not', () => {
  assert.equal(want(STACK, { id: 'calm', cells: 2 }, { home: 1 }).reason, 'industry-near');
  assert.equal(want(STACK, { id: 'calm', cells: 1 }, { home: 2 }).met, true, 'the top flat is 3 stories above the generator');
  // Walking is off: the clinic is 3 cells away in a straight line
  assert.equal(want(LONE, { id: 'amenity', type: 'clinic', cells: 3 }, { home: 1 }).met, true);
  assert.equal(want(LONE, { id: 'amenity', type: 'clinic', cells: 2 }, { home: 1 }).reason, 'amenity-away');
  assert.equal(want(LONE, { id: 'amenity', type: 'gym', cells: 99 }, { home: 1 }).reason, 'amenity-away');
  assert.equal(want(STACK, { id: 'stepfree' }, { home: 3 }).met, true);
  assert.equal(want(STACK, { id: 'stepfree' }, { home: 2 }).reason, 'stairs-only');
});

test('wants about who lives where: alone, roommate, neighbour, community, next to a friend', () => {
  assert.equal(want(STACK, { id: 'alone' }, { home: 1 }).met, true);
  assert.equal(want(STACK, { id: 'alone' }, { home: 1, assignments: { b: 1 }, others: ['b'] }).reason, 'shares-home');
  assert.equal(want(STACK, { id: 'roommate' }, { home: 1, assignments: { b: 1 }, others: ['b'] }).met, true);
  assert.equal(want(STACK, { id: 'roommate' }, { home: 1 }).reason, 'lives-alone');
  assert.equal(want(STACK, { id: 'neighbour' }, { home: 1, assignments: { b: 3 }, others: ['b'] }).met, true);
  assert.equal(want(STACK, { id: 'neighbour' }, { home: 1 }).reason, 'no-neighbour');
  assert.equal(want(STACK, { id: 'community' }, { home: 1, assignments: { b: 3, c: 2 }, others: ['b', 'c'] }).met, true);
  assert.equal(want(STACK, { id: 'community' }, { home: 1, assignments: { b: 3 }, others: ['b'] }).reason, 'too-few-neighbours');
  assert.equal(want(STACK, { id: 'nextto', resident: 'b' }, { home: 1, assignments: { b: 2 }, others: ['b'] }).met, true);
  assert.equal(want(LONE, { id: 'nextto', resident: 'b' }, { home: 1, assignments: { b: null }, others: ['b'] }).reason, 'friend-away');
  // Next to means the neighbouring home, never the same one; roommate and neighbour stay apart
  assert.deepEqual(want(STACK, { id: 'nextto', resident: 'b' }, { home: 1, assignments: { b: 1 }, others: ['b'] }), { id: 'nextto', resident: 'b', met: false, reason: 'friend-same-home' });
  assert.equal(want(STACK, { id: 'neighbour' }, { home: 1, assignments: { b: 1 }, others: ['b'] }).met, false);
  assert.equal(want(STACK, { id: 'roommate' }, { home: 1, assignments: { b: 3 }, others: ['b'] }).met, false);
});

test('wants extra water, extra power and a lit outdoor area, met and not', () => {
  const served = (water, power) => ({ water: { consumers: { 1: { received: water, demand: water, status: 'full' } } }, power: { consumers: { 1: { received: power, demand: power, status: 'full' } } } });
  // By hand: a house drinks 0.25 water and draws 0.5 power
  assert.equal(want(LONE, { id: 'water' }, { home: 1, services: served(0.75, 0.5) }).met, true);
  assert.equal(want(LONE, { id: 'water' }, { home: 1, services: served(0.5, 0.5) }).reason, 'no-extra-water');
  assert.equal(want(LONE, { id: 'power' }, { home: 1, services: served(0.25, 1) }).met, true);
  assert.equal(want(LONE, { id: 'power' }, { home: 1, services: served(0.25, 0.75) }).reason, 'no-extra-power');
  assert.deepEqual(residentExtras([{ id: 'a', wants: [{ id: 'water' }, { id: 'power' }] }, { id: 'b', wants: [{ id: 'water' }] }], { a: 1, b: null }), { water: { 1: 0.5 }, power: { 1: 0.5 } });
  assert.equal(want(LONE, { id: 'lit' }, { home: 1, lights: { sources: [], cells: [[0, 0, 0]] } }).met, true);
  assert.equal(want(LONE, { id: 'lit' }, { home: 1 }).reason, 'dark-outside');
});

test('preset residents want to stay or to move', () => {
  assert.equal(want(STACK, { id: 'stay' }, { home: 1, start: 1 }).met, true);
  assert.equal(want(STACK, { id: 'stay' }, { home: 3, start: 1 }).reason, 'moved');
  assert.equal(want(STACK, { id: 'move' }, { home: 3, start: 1 }).met, true);
  assert.equal(want(STACK, { id: 'move' }, { home: 1, start: 1 }).reason, 'stayed');
});

test('hates of the surroundings: industry or smoke, noise, disposal, the dark, floodlights, cables', () => {
  assert.equal(hate(STACK, { id: 'industry', cells: 2 }, { home: 1 }).triggered, true);
  assert.equal(hate(LONE, { id: 'industry', cells: 3 }, { home: 1 }).triggered, false);
  assert.equal(hate(STACK, { id: 'noise' }, { home: 1 }).reason, 'noisy-room-adjacent');
  assert.equal(hate(STACK, { id: 'noise' }, { home: 2 }).triggered, false);
  assert.equal(hate(LONE, { id: 'disposal', cells: 4 }, { home: 1 }).triggered, true);
  assert.equal(hate(LONE, { id: 'disposal', cells: 3 }, { home: 1 }).triggered, false);
  assert.equal(hate(LONE, { id: 'dark' }, { home: 1 }).triggered, true);
  assert.equal(hate(LONE, { id: 'dark' }, { home: 1, lights: { sources: [], cells: [[0, 0, 0]] } }).triggered, false);
  // Home voxel centre is at 12.5, 12.5, 12.5 mm; radius 3.5 cells is 87.5 mm
  const flood = (lit, x) => ({ sources: [{ module: 9, kind: 'floodlight', point: [x, 12.5, 12.5], radius: 3.5, lit }], cells: [] });
  assert.equal(hate(LONE, { id: 'glare' }, { home: 1, lights: flood(true, 99) }).triggered, true);
  assert.equal(hate(LONE, { id: 'glare' }, { home: 1, lights: flood(false, 99) }).triggered, false, 'an unlit floodlight');
  assert.equal(hate(LONE, { id: 'glare' }, { home: 1, lights: flood(true, 101) }).triggered, false, 'just past its radius');
  // Ken, Run F2: a solid piece on the straight line screens the glare; the home is still lit
  const SCREENED = [...LONE, part(4, 'housing', '1x1', 1, 1, 0, 0)];
  const litFlood = { ...flood(true, 99), cells: [[0, 0, 0]] };
  assert.equal(hate(SCREENED, { id: 'glare' }, { home: 1, lights: litFlood }).triggered, false, 'a house in between blocks it');
  assert.equal(want(SCREENED, { id: 'lit' }, { home: 1, lights: litFlood }).met, true, 'the same light still lights the home');
  const results = { services: {}, analysis: analyze(SCREENED), walking: walkingNetwork(SCREENED), lights: litFlood };
  const resident = { id: 'a', name: 'Test', looks: 1, needs: [], wants: [], hates: [{ id: 'glare' }], dream: null, start: null };
  assert.equal(evaluateResidents(SCREENED, results, [resident], { a: 1 }, null, { glareSight: false })[0].hates[0].triggered, true, 'Dailies up to the change keep the old rule');
  // Dailies up to Run F3 keep the old rule: any wire on the home
  const wires = (module) => ({ wires: [{ from: { module }, to: { module: 9 } }] });
  const oldRule = (services) => evaluateResidents(LONE, { services, analysis: analyze(LONE), walking: walkingNetwork(LONE), lights: null }, [{ ...resident, hates: [{ id: 'cables' }] }], { a: 1 }, null, { cableClutter: false })[0].hates[0].triggered;
  assert.equal(oldRule(wires(1)), true);
  assert.equal(oldRule(wires(2)), false);
  // Ken, Run F3, Cable clutter: more than one placed wire within CABLE_CLUTTER_CELLS of the home; extra strands of one wire count once
  const run = (link, cellX) => ({ link, from: { module: 2 }, to: { module: 9 }, points: [[(cellX + 0.5) * CELL_MM, -3 * CELL_MM, STORY_MM / 2], [(cellX + 0.5) * CELL_MM, 3 * CELL_MM, STORY_MM / 2]] });
  const clutter = (list) => hate(LONE, { id: 'cables' }, { home: 1, services: { wires: list } });
  assert.equal(clutter([run(1, 1)]).triggered, false, 'one wire nearby is fine');
  assert.equal(clutter([run(1, 1), run(1, 2)]).triggered, false, 'two strands of one wire are one cable');
  assert.equal(clutter([run(1, 1), run(2, CABLE_CLUTTER_CELLS)]).triggered, true, 'two wires nearby');
  assert.equal(clutter([run(1, 1), run(2, CABLE_CLUTTER_CELLS + 1)]).reason, 'few-cables', 'the second wire is out of range');
  assert.equal(clutter([run(1, 1), run(2, -1)]).reason, 'cable-clutter');
  assert.equal(CABLE_CLUTTER_MIN, 2);
});

test('hates of the home: heights, ground floor, stairs only, long walk, crowding, no view, an amenity, a rival', () => {
  assert.equal(hate(STACK, { id: 'heights', floor: 3 }, { home: 2 }).triggered, true);
  assert.equal(hate(STACK, { id: 'heights', floor: 4 }, { home: 2 }).triggered, false);
  assert.equal(hate(STACK, { id: 'ground' }, { home: 1 }).triggered, false, 'Run M9: the 3-story home also covers Floors 2 and 3');
  assert.equal(hate(LONE, { id: 'ground' }, { home: 1 }).triggered, true);
  assert.equal(hate(STACK, { id: 'ground' }, { home: 2 }).triggered, false);
  assert.equal(hate(STACK, { id: 'stairs' }, { home: 2 }).triggered, true);
  assert.equal(hate(STACK, { id: 'stairs' }, { home: 3 }).triggered, false);
  const steps = walkingNetwork(STACK).modules[2].plinthSteps;
  assert.ok(steps > 0 && steps < Infinity);
  assert.equal(hate(STACK, { id: 'walk', steps: steps - 1 }, { home: 2 }).triggered, true);
  assert.equal(hate(STACK, { id: 'walk', steps }, { home: 2 }).triggered, false);
  assert.equal(hate(STACK, { id: 'crowding', homes: 1 }, { home: 1 }).triggered, true, 'two homes touch it');
  assert.equal(hate(STACK, { id: 'crowding', homes: 2 }, { home: 1 }).triggered, false);
  assert.equal(hate(WALLED, { id: 'view' }, { home: 1 }).triggered, true);
  assert.equal(hate(LONE, { id: 'view' }, { home: 1 }).triggered, false);
  assert.equal(hate(LONE, { id: 'amenity', type: 'clinic', cells: 3 }, { home: 1 }).triggered, true);
  assert.equal(hate(LONE, { id: 'amenity', type: 'clinic', cells: 2 }, { home: 1 }).triggered, false);
  assert.equal(hate(STACK, { id: 'feud', resident: 'b' }, { home: 1, assignments: { b: 3 }, others: ['b'] }).triggered, true);
  assert.equal(hate(LONE, { id: 'feud', resident: 'b' }, { home: 1, assignments: { b: null }, others: ['b'] }).triggered, false);
});

test('dreams about the building: tall, bridged, a roof garden, a market', () => {
  assert.equal(dream(STACK, { id: 'tall', floors: 4 }, { home: 3 }).met, true, 'the stack is 4 floors');
  assert.equal(dream(LONE, { id: 'tall', floors: 4 }, { home: 1 }).reason, 'too-short');
  const towers = [part(1, 'housing', '1x1', 3, 0, 0, 0), part(2, 'housing', '1x1', 3, 4, 0, 0), part(3, 'walkway', '1x3', 1, 1, 0, 2)];
  assert.equal(dream(towers, { id: 'bridge' }, { home: 1 }).met, true);
  assert.equal(dream(towers.slice(0, 2), { id: 'bridge' }, { home: 1 }).reason, 'no-bridge');
  const garden = [part(1, 'housing', '1x1', 2, 0, 0, 0), part(2, 'garden', '1x1', 1, 0, 0, 2)];
  assert.equal(dream(garden, { id: 'garden' }, { home: 1 }).met, true);
  assert.equal(dream(LONE, { id: 'garden' }, { home: 1 }).reason, 'no-roof-garden');
  const market = [part(1, 'housing', '1x1', 2, 0, 0, 0), part(2, 'market', '1x1', 1, 1, 0, 0)];
  assert.equal(dream(market, { id: 'market' }, { home: 1 }).met, true);
  assert.equal(dream(LONE, { id: 'market' }, { home: 1 }).reason, 'no-market');
});

test('needs are full water and full power at home; no home meets nothing and triggers nothing', () => {
  const services = { water: { consumers: { 1: { received: 0.25, demand: 0.25, status: 'full' } } }, power: { consumers: { 1: { received: 0.25, demand: 0.5, status: 'partial' } } } };
  const result = judge(LONE, { wants: [{ id: 'outward' }], hates: [{ id: 'dark' }] }, { home: 1, services });
  assert.deepEqual(result.needs, [{ id: 'water', met: true, reason: 'full' }, { id: 'power', met: false, reason: 'partial' }]);
  const homeless = judge(LONE, { wants: [{ id: 'outward' }], hates: [{ id: 'dark' }], dream: { id: 'market' } }, { home: null });
  assert.deepEqual([homeless.needs.map((need) => need.reason), homeless.wants[0].met, homeless.hates[0].triggered, homeless.dream.met, homeless.happy], [['no-home', 'no-home'], false, false, false, false]);
});

test('the conflict table keeps contradictions off one resident', () => {
  const traitOf = (tagText, extra = {}) => ({ kind: tagText.split(':')[0], id: tagText.split(':')[1], ...extra });
  for (const [first, second] of [['want:alone', 'want:roommate'], ['want:high', 'hate:heights'], ['want:stepfree', 'hate:stairs'], ['want:stay', 'want:move'], ['want:lit', 'hate:dark']]) {
    assert.ok(conflicting(traitOf(first), traitOf(second)) && conflicting(traitOf(second), traitOf(first)), `${first} ${second}`);
  }
  assert.ok(conflicting(traitOf('want:amenity', { type: 'gym' }), traitOf('hate:amenity', { type: 'gym' })));
  assert.ok(!conflicting(traitOf('want:amenity', { type: 'gym' }), traitOf('hate:amenity', { type: 'clinic' })));
  assert.ok(conflicting(traitOf('want:nextto', { resident: 'r2' }), traitOf('hate:feud', { resident: 'r2' })));
  assert.ok(!conflicting(traitOf('want:high'), traitOf('hate:dark')));
  // Many rolls: counts in range, no conflicting pair, stay and move only for preset residents
  for (let seed = 1; seed <= 300; seed++) {
    const preset = seed % 3 === 0;
    const resident = rollResident(seed, 'r1', { amenities: ['gym', 'clinic'], others: ['r2', 'r3'], start: preset ? 4 : null });
    const traits = traitsOf(resident);
    assert.ok(resident.wants.length >= 1 && resident.wants.length <= 4 && resident.hates.length <= 2, `${seed} counts`);
    for (const [index, first] of traits.entries()) for (const second of traits.slice(index + 1)) assert.ok(!conflicting(first, second), `${seed} ${first.id} ${second.id}`);
    if (!preset) assert.ok(!resident.wants.some((trait) => trait.id === 'stay' || trait.id === 'move'), `${seed} stay or move without a start`);
    assert.ok(typeof resident.name === 'string' && (resident.name.includes(' ') || NAME_EGGS.includes(resident.name)));
  }
  assert.deepEqual(rollResident(5, 'r1', { amenities: ['gym'] }), rollResident(5, 'r1', { amenities: ['gym'] }));
});

// Pairs that can never both hold, worked out here apart from the conflict table
function neverBoth(first, second) {
  const has = (one, two) => (first.kind + ':' + first.id === one && second.kind + ':' + second.id === two ? [first, second] : second.kind + ':' + second.id === one && first.kind + ':' + first.id === two ? [second, first] : null);
  if (first.kind === second.kind && first.id === second.id) return true;
  const exact = [['want:alone', 'want:roommate'], ['want:stepfree', 'hate:stairs'], ['want:outward', 'hate:view'], ['want:lit', 'hate:dark'], ['want:stay', 'want:move']];
  if (exact.some(([one, two]) => has(one, two))) return true;
  // Home floor f: high wants f >= floor, low f <= floor, heights hates f > floor, ground hates f = 1
  const highLow = has('want:high', 'want:low');
  if (highLow && highLow[0].floor > highLow[1].floor) return true;
  const highHeights = has('want:high', 'hate:heights');
  if (highHeights && highHeights[0].floor > highHeights[1].floor) return true;
  const lowGround = has('want:low', 'hate:ground');
  if (lowGround && lowGround[0].floor < 2) return true;
  // Next to a resident counts their home next door, and so does a feud with them
  const friendFeud = has('want:nextto', 'hate:feud');
  if (friendFeud && friendFeud[0].resident === friendFeud[1].resident) return true;
  // An amenity wanted within s steps but hated within t steps needs s > t
  const amenity = has('want:amenity', 'hate:amenity');
  if (amenity && amenity[0].type === amenity[1].type && amenity[0].steps <= amenity[1].steps) return true;
  return false;
}

test('10,000 rolled residents never carry two traits that cannot both hold', () => {
  for (let seed = 1; seed <= 10000; seed++) {
    const others = seed % 2 === 0 ? ['r2', 'r3'] : ['r2', 'r3', 'r4'];
    const traits = traitsOf(rollResident(seed, 'r1', { amenities: ['gym', 'clinic', 'market'], others, start: seed % 4 === 0 ? 7 : null }));
    for (const [index, first] of traits.entries()) for (const second of traits.slice(index + 1)) assert.ok(!neverBoth(first, second), `${seed} ${first.kind}:${first.id} ${second.kind}:${second.id}`);
  }
  // The table itself covers each listed contradiction
  const traitOf = (tagText, extra = {}) => ({ kind: tagText.split(':')[0], id: tagText.split(':')[1], ...extra });
  for (const [first, second] of [['want:roommate', 'want:nextto'], ['want:high', 'want:low'], ['want:low', 'hate:ground'], ['want:alone', 'want:community']]) assert.ok(conflicting(traitOf(first), traitOf(second)), `${first} ${second}`);
});
test('walking is off: walking traits never roll and amenity wants roll a cell distance', () => {
  assert.equal(WALKING_ENABLED, false);
  for (let seed = 1; seed <= 3000; seed++) {
    const traits = traitsOf(rollResident(seed, 'r1', { amenities: ['gym', 'clinic'], others: ['r2'] }));
    for (const trait of traits) {
      assert.ok(!WALKING_TRAITS.includes(`${trait.kind}:${trait.id}`), `${seed} ${trait.kind}:${trait.id}`);
      if (trait.id === 'amenity') assert.deepEqual([trait.cells, trait.steps], [AMENITY_NEAR_CELLS, undefined]);
    }
  }
});

test('old records drop walking traits and read amenity steps as cells', () => {
  const wants = [{ id: 'stepfree' }, { id: 'high', floor: 3 }, { id: 'amenity', type: 'gym', steps: 9 }];
  assert.deepEqual(liveTraits('want', wants), [{ id: 'high', floor: 3 }, { id: 'amenity', type: 'gym', cells: AMENITY_NEAR_CELLS }]);
  assert.deepEqual(liveTraits('hate', [{ id: 'stairs' }, { id: 'walk', steps: 9 }, { id: 'noise' }]), [{ id: 'noise' }]);
  assert.equal(liveTraits('want', null), null);
});

test('straight-line cells between modules use the nearest voxels', () => {
  assert.equal(cellDistance(LONE[0], LONE[1]), 3);
  assert.equal(cellDistance(STACK[0], STACK[1]), 1);
  assert.ok(Math.abs(cellDistance(part(1, 'housing', '1x1', 1, 0, 0, 0), part(2, 'clinic', '1x1', 1, 3, 4, 0)) - 5) < 1e-9);
});


test('counting wants count people: two roommates next door are two neighbours, three in one home are roommates', () => {
  assert.equal(want(STACK, { id: 'community' }, { home: 1, assignments: { b: 3, c: 3 }, others: ['b', 'c'] }).met, true, 'two people in one home next door');
  assert.equal(want(STACK, { id: 'community', homes: true }, { home: 1, assignments: { b: 3, c: 3 }, others: ['b', 'c'] }).met, false, 'Dailies before the change count homes');
  assert.equal(want(STACK, { id: 'community' }, { home: 1, assignments: { b: 1, c: 3 }, others: ['b', 'c'] }).met, false, 'a roommate is not next door');
  assert.equal(want(STACK, { id: 'roommate' }, { home: 1, assignments: { b: 1, c: 1 }, others: ['b', 'c'] }).met, true);
  assert.equal(want(STACK, { id: 'alone' }, { home: 1, assignments: { b: 3, c: 3 }, others: ['b', 'c'] }).met, true);
  assert.equal(want(STACK, { id: 'neighbour' }, { home: 1, assignments: { b: 3, c: 3 }, others: ['b', 'c'] }).met, true);
  assert.equal(want(STACK, { id: 'nextto', resident: 'c' }, { home: 1, assignments: { b: 3, c: 3 }, others: ['b', 'c'] }).met, true);
});

test('Daily dates: before the people count the community want counts homes, from it on people', async () => {
  const { scoringResidents } = await import('../js/core/puzzle.js');
  const residents = [{ id: 'r1', wants: [{ id: 'community' }, { id: 'roommate' }], hates: [], needs: [] }];
  assert.equal(scoringResidents({ date: '2026-12-06', residents })[0].wants[0].homes, true);
  assert.equal(scoringResidents({ date: '2026-12-06', residents })[0].wants[1].homes, undefined);
  assert.equal(scoringResidents({ date: '2026-12-08', residents }), residents);
  assert.equal(scoringResidents({ residents }), residents, 'Infinite and the Arcology');
});

test('every need, want, hate and dream has a filled description with no status, under 36 words', async () => {
  const { traitDetail } = await import('../js/ui/residentview.js');
  const { WANTS, HATES, DREAMS } = await import('../js/core/residents.js');
  const sample = { cells: 2, floor: 3, floors: 5, homes: 2, steps: 8, type: 'clinic', resident: 'r2' };
  const all = [['need', 'water'], ['need', 'power'], ...Object.keys(WANTS).map((id) => ['want', id]), ...Object.keys(HATES).map((id) => ['hate', id]), ...Object.keys(DREAMS).map((id) => ['dream', id]), ['want', 'amenityCells'], ['hate', 'amenityCells']];
  for (const [kind, id] of all) {
    const trait = id === 'amenityCells' ? { ...sample, id: 'amenity' } : { ...sample, id, ...(id === 'amenity' ? { cells: undefined } : {}) };
    const text = traitDetail(kind, trait, (other) => `Name ${other}`);
    assert.ok(text.length > 0, `${kind}:${id} has a description`);
    assert.ok(!/[{}]|undefined|NaN/.test(text), `${kind}:${id} is filled: ${text}`);
    assert.ok(text.split(/\s+/).length < 36, `${kind}:${id} is short`);
    assert.ok(!/[\u2013\u2014]/.test(text), `${kind}:${id} has no dashes`);
  }
});
