import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeVariant } from '../js/core/catalog.js';
import { analyze } from '../js/core/analysis.js';
import { walkingNetwork } from '../js/core/walking.js';
import { evaluateResidents, floorOf, topFloorOf, floorsOf, migrateTrait } from '../js/core/residents.js';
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

test('Floor N or higher counts the lowest story of the home', () => {
  assert.equal(want(TOWER, { id: 'high', floor: 3 }, 2), true, 'flat on Floor 3');
  assert.equal(want(TOWER, { id: 'high', floor: 4 }, 2), false);
  assert.equal(want(TOWER, { id: 'high', floor: 2 }, 1), false, 'a 2-story module on the plinth is on Floor 1, not 2');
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

test('Ground floor', () => {
  assert.equal(hate(TOWER, { id: 'ground' }, 1), true, '2-story module on the plinth');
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
