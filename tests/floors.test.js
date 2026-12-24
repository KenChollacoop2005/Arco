import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeVariant } from '../js/core/catalog.js';
import { analyze } from '../js/core/analysis.js';
import { walkingNetwork } from '../js/core/walking.js';
import { evaluateResidents, floorOf, topFloorOf, floorsOf, migrateTrait, floorsCovered, floorRule } from '../js/core/residents.js';
import { EXOTIC_DREAM_RULES } from '../js/config.js';
import { parseResident, residentRecord } from '../js/core/roster.js';
import { COPY } from '../js/ui/copy.js';
import { floorText } from '../js/ui/cards.js';
import { pickCounts } from '../js/ui/plural.js';

// Hand-built: a 2-story module on the plinth, a 1-story flat on it, a 1-story house beside
const part = (id, family, fp, h, x, y, z) => ({ ...normalizeVariant({ family, fp, h, seed: 3, mask: 15, roof: false }), id, x, y, z, rot: 0 });
const TWO = part(1, 'housing', '1x1', 2, 0, 0, 0);
const FLAT = part(2, 'housing', '1x1', 1, 0, 0, 2);
const SIDE = part(3, 'housing', '1x1', 1, 1, 0, 0);
const TOWER = [TWO, FLAT, SIDE];
const AWAY = [part(1, 'housing', '1x1', 1, 0, 0, 0), part(2, 'housing', '1x1', 2, 4, 4, 0)];

function judged(modules, traits, home) {
  const resident = { id: 'a', name: 'Test', looks: 1, needs: [], wants: traits.wants || [], hates: traits.hates || [], dream: traits.dream || null, start: null };
  const results = { services: {}, analysis: analyze(modules), walking: walkingNetwork(modules), lights: { sources: [], cells: [] } };
  return evaluateResidents(modules, results, [resident], { a: home })[0];
}
const want = (modules, trait, home) => judged(modules, { wants: [trait] }, home).wants[0].met;
const hate = (modules, trait, home) => judged(modules, { hates: [trait] }, home).hates[0].triggered;
const dream = (modules, trait, home) => judged(modules, { dream: trait }, home).dream.met;

test('a module on the plinth is Floor 1 and its floor is its lowest story', () => {
  assert.deepEqual([floorOf(TWO), topFloorOf(TWO)], [1, 2]);
  assert.deepEqual([floorOf(FLAT), topFloorOf(FLAT)], [3, 3]);
  assert.deepEqual([floorOf(SIDE), topFloorOf(SIDE)], [1, 1]);
  assert.equal(floorsOf(TOWER), 3, 'tallest stack is 2 stories plus 1');
});

// Run M9: a home counts as every floor it covers, in the resident's favour
test('Floor N or higher is met on any floor the home covers', () => {
  assert.equal(want(TOWER, { id: 'high', floor: 3 }, 2), true, 'flat on Floor 3');
  assert.equal(want(TOWER, { id: 'high', floor: 4 }, 2), false);
  assert.equal(want(TOWER, { id: 'high', floor: 2 }, 1), true, 'a 2-story module on the plinth covers Floor 2');
  assert.equal(want(TOWER, { id: 'high', floor: 3 }, 1), false);
  assert.equal(want(TOWER, { id: 'high', floor: 1 }, 1), true);
});

test('Floor N or lower', () => {
  assert.equal(want(TOWER, { id: 'low', floor: 1 }, 1), true, 'a 2-story module still counts as Floor 1');
  assert.equal(want(TOWER, { id: 'low', floor: 2 }, 2), false);
  assert.equal(want(TOWER, { id: 'low', floor: 3 }, 2), true);
});

test('Hates being above floor N', () => {
  assert.equal(hate(TOWER, { id: 'heights', floor: 2 }, 2), true, 'Floor 3 is above floor 2');
  assert.equal(hate(TOWER, { id: 'heights', floor: 3 }, 2), false, 'Floor 3 is not above floor 3');
  assert.equal(hate(TOWER, { id: 'heights', floor: 1 }, 1), false, 'top story on 2 does not count');
});

test('Ground floor triggers only when every floor of the home is Floor 1', () => {
  assert.equal(hate(TOWER, { id: 'ground' }, 1), false, 'a 2-story module on the plinth also covers Floor 2');
  assert.equal(hate(TOWER, { id: 'ground' }, 3), true);
  assert.equal(hate(TOWER, { id: 'ground' }, 2), false);
});

test('A building with at least N floors reads the tallest stack in the connected mass', () => {
  assert.equal(dream(TOWER, { id: 'tall', floors: 3 }, 3), true, 'the side house joins the 3-floor stack');
  assert.equal(dream(TOWER, { id: 'tall', floors: 4 }, 3), false);
  assert.equal(dream(AWAY, { id: 'tall', floors: 2 }, 1), false, 'a separate 2-floor building does not count');
  assert.equal(dream(AWAY, { id: 'tall', floors: 2 }, 2), true, 'a lone 2-story module has 2 floors');
});

test('old story records load as floors with the same meaning', () => {
  assert.deepEqual(migrateTrait({ id: 'high', story: 2 }), { id: 'high', floor: 3 });
  assert.deepEqual(migrateTrait({ id: 'tall', stories: 5 }), { id: 'tall', floors: 5 });
  const record = residentRecord({ id: 'r1', name: 'Ann Lee', looks: 1, needs: ['water'], wants: [{ id: 'low', floor: 2 }], hates: [{ id: 'heights', floor: 4 }], dream: { id: 'tall', floors: 6 } });
  assert.deepEqual(parseResident(record).wants, [{ id: 'low', floor: 2 }]);
  assert.deepEqual(parseResident({ ...record, wants: [{ id: 'low', story: 1 }] }).wants, [{ id: 'low', floor: 2 }]);
});

test('copy uses one term: Floor', () => {
  const traits = Object.entries(COPY.traits).filter(([key]) => ['want:high', 'want:low', 'hate:heights', 'hate:ground', 'dream:tall'].includes(key));
  for (const [key, text] of traits) {
    assert.ok(/floor/i.test(text), key);
    assert.ok(!/level|stor(y|ies)/i.test(text), key);
  }
  assert.equal(COPY.traits['want:high'].replace('{floor}', 3), 'Floor 3 or higher');
  // Run M4: count words fill as the game fills them
  assert.equal(pickCounts(COPY.traits['dream:tall'], () => 6).replace('{floors}', 6), 'A building with at least 6 floors');
  assert.equal(floorText(FLAT), 'Floor 3');
  assert.equal(floorText(part(9, 'housing', '1x1', 2, 0, 0, 2)), 'Floors 3 to 4');
});

// Run M9 layouts: a 3-story home on the plinth, and raised on a stack (Floors 2 to 4, 3 to 5)
const SPAN = (z) => [part(1, 'housing', '1x1', 3, 0, 0, z), ...(z > 0 ? [part(2, 'housing', '1x1', z, 0, 0, 0)] : [])];
const ON_PLINTH = SPAN(0);
const RAISED_2 = SPAN(1);
const RAISED_3 = SPAN(2);
const LOWEST_ONLY = { high: (home, floor) => floorOf(home) >= floor, low: (home, floor) => floorOf(home) <= floor, heights: (home, floor) => floorOf(home) > floor };

test('single-floor homes are judged as before', () => {
  for (const home of [SIDE, FLAT]) {
    for (let floor = 1; floor <= 6; floor++) {
      assert.equal(want(TOWER, { id: 'high', floor }, home.id), LOWEST_ONLY.high(home, floor), `high ${floor} on ${home.id}`);
      assert.equal(want(TOWER, { id: 'low', floor }, home.id), LOWEST_ONLY.low(home, floor), `low ${floor} on ${home.id}`);
      assert.equal(hate(TOWER, { id: 'heights', floor }, home.id), LOWEST_ONLY.heights(home, floor), `heights ${floor} on ${home.id}`);
    }
  }
  assert.equal(hate(TOWER, { id: 'ground' }, SIDE.id), true, 'a 1-story home on the plinth');
  assert.deepEqual(floorsCovered(SIDE), [1]);
});

test('a home on Floors 1 to 3 meets Floor 3 or higher for one resident and Floor 2 or lower for another', () => {
  assert.deepEqual(floorsCovered(ON_PLINTH[0]), [1, 2, 3]);
  const people = [
    { id: 'up', name: 'Up', looks: 1, needs: [], wants: [{ id: 'high', floor: 3 }], hates: [], dream: null, start: null },
    { id: 'down', name: 'Down', looks: 2, needs: [], wants: [{ id: 'low', floor: 2 }], hates: [], dream: null, start: null },
  ];
  const results = { services: {}, analysis: analyze(ON_PLINTH), walking: walkingNetwork(ON_PLINTH), lights: { sources: [], cells: [] } };
  const [up, down] = evaluateResidents(ON_PLINTH, results, people, { up: 1, down: 1 });
  assert.deepEqual([up.wants[0].met, up.wants[0].reason], [true, 'high-enough']);
  assert.deepEqual([down.wants[0].met, down.wants[0].reason], [true, 'low-enough']);
  assert.equal(want(ON_PLINTH, { id: 'high', floor: 4 }, 1), false, 'Floor 3 is the top');
});

test('a floor hate triggers only when every floor the home covers would trigger it', () => {
  assert.equal(hate(ON_PLINTH, { id: 'heights', floor: 1 }, 1), false, 'Floor 1 is not above floor 1');
  assert.equal(hate(ON_PLINTH, { id: 'ground' }, 1), false);
  assert.equal(hate(RAISED_2, { id: 'heights', floor: 1 }, 1), true, 'Floors 2 to 4 are all above floor 1');
  assert.equal(hate(RAISED_2, { id: 'heights', floor: 2 }, 1), false, 'Floor 2 is not above floor 2');
  assert.equal(hate(RAISED_3, { id: 'heights', floor: 2 }, 1), true);
  assert.equal(hate(RAISED_3, { id: 'heights', floor: 3 }, 1), false);
  assert.equal(floorRule(RAISED_3[0], (floor) => floor > 2, true), true);
  assert.equal(floorRule(RAISED_3[0], (floor) => floor > 3, true), false);
});

test('a home raised on a stack: Floors 2 to 4 and 3 to 5', () => {
  assert.deepEqual(floorsCovered(RAISED_2[0]), [2, 3, 4]);
  assert.deepEqual(floorsCovered(RAISED_3[0]), [3, 4, 5]);
  assert.deepEqual([2, 4, 5].map((floor) => want(RAISED_2, { id: 'high', floor }, 1)), [true, true, false]);
  assert.deepEqual([1, 2, 4].map((floor) => want(RAISED_2, { id: 'low', floor }, 1)), [false, true, true]);
  assert.deepEqual([3, 5, 6].map((floor) => want(RAISED_3, { id: 'high', floor }, 1)), [true, true, false]);
  assert.deepEqual([2, 3].map((floor) => want(RAISED_3, { id: 'low', floor }, 1)), [false, true]);
  assert.equal(EXOTIC_DREAM_RULES.cartosummit.floor, 5);
  assert.equal(dream(RAISED_3, { id: 'cartosummit' }, 1), true, 'a penthouse on Floors 3 to 5 reaches floor 5');
  assert.equal(dream(RAISED_2, { id: 'cartosummit' }, 1), false, 'Floors 2 to 4 stop short of floor 5');
});

test('Hermit tower: a floor at 6 or higher the home covers, with no other resident on it', () => {
  // A home on Floors 4 to 6, a shrine beside it on Floor 4, a second home on Floor 6 or on the plinth
  const base = [part(1, 'housing', '1x1', 3, 0, 0, 3), part(2, 'housing', '1x1', 3, 0, 0, 0), part(3, 'housing', '1x1', 3, 1, 0, 0), part(4, 'shrine', '1x1', 1, 1, 0, 3)];
  const layout = (z) => [...base, part(5, 'housing', '1x1', 1, -1, 0, z), ...(z > 0 ? [part(6, 'housing', '1x1', z, -1, 0, 0)] : [])];
  const judge = (modules) => {
    const people = [
      { id: 'h', name: 'Hermit', looks: 1, needs: [], wants: [], hates: [], dream: { id: 'hermittower' }, start: null },
      { id: 'n', name: 'Next', looks: 2, needs: [], wants: [], hates: [], dream: null, start: null },
    ];
    const results = { services: {}, analysis: analyze(modules), walking: walkingNetwork(modules), lights: { sources: [], cells: [] } };
    return evaluateResidents(modules, results, people, { h: 1, n: 5 })[0].dream.met;
  };
  assert.equal(judge(layout(0)), true, 'Floor 6 is the hermit\'s alone');
  assert.equal(judge(layout(5)), false, 'the neighbour lives on Floor 6');
});
