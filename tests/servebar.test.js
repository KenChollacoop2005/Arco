import test from 'node:test';
import assert from 'node:assert/strict';
import { SERVICE_CAPACITY, SERVICE_FARM_BONUS } from '../js/config.js';
import { capacityParts, barSegments, serviceCapacity } from '../js/core/modfunctions.js';
import { infoLines, emptyBar } from '../js/ui/functiontext.js';
import { COPY } from '../js/ui/copy.js';

const kinds = (segments) => segments.map((segment) => segment.kind + (segment.filled ? '*' : ''));

test('capacity parts: base by rarity, Community crosses one out, Flagship and a farm add bonus places', () => {
  assert.deepEqual(capacityParts({ rarity: 'common', fn: null, category: 'food' }), { base: SERVICE_CAPACITY.common, bonus: 0, removed: 0 });
  assert.deepEqual(capacityParts({ rarity: 'common', fn: 'community', category: 'care' }), { base: 2, bonus: 0, removed: 1 });
  assert.deepEqual(capacityParts({ rarity: 'rare', fn: 'flagship', category: 'care' }), { base: 3, bonus: 3, removed: 0 });
  assert.deepEqual(capacityParts({ rarity: 'rare', fn: null, category: 'food', farmNear: true }), { base: 3, bonus: SERVICE_FARM_BONUS, removed: 0 });
  // The live places always add up to the capacity the services use
  for (const fn of [null, 'community', 'flagship']) for (const farmNear of [false, true]) for (const rarity of ['common', 'rare', 'landmark', 'exotic']) {
    const options = { rarity, fn, farmNear, category: 'food', cells: 2 };
    const parts = capacityParts(options);
    assert.equal(parts.base - parts.removed + parts.bonus, serviceCapacity(options));
  }
});

test('bar segments: served residents fill base places first, then bonus; crossed-out places come last and never fill', () => {
  assert.deepEqual(kinds(barSegments({ base: 3, bonus: 2, removed: 0 }, 4)), ['base*', 'base*', 'base*', 'bonus*', 'bonus']);
  assert.deepEqual(kinds(barSegments({ base: 2, bonus: 0, removed: 1 }, 1)), ['base*', 'removed']);
  assert.deepEqual(kinds(barSegments({ base: 2, bonus: 0, removed: 0 }, 0)), ['base', 'base']);
});

test('Collection info: category, range and capacity, function, needs and an empty bar for an amenity', () => {
  const lines = infoLines('community', 'canteen', 'common', null, '1x1');
  assert.ok(lines[0].startsWith(COPY.serviceCategoryNames.food), 'category first');
  assert.ok(lines[1].startsWith(COPY.moduleFunctionNames.community), 'then the function');
  assert.ok(lines[2].startsWith(COPY.needsLine.split('{')[0]), 'then what it needs');
  const bar = emptyBar('canteen', 'common', 'community', '1x1');
  assert.deepEqual(bar, { category: 'food', parts: { base: 2, bonus: 0, removed: 1 }, served: null, rent: 0 });
  assert.equal(emptyBar('housing', 'common', null, '1x1'), null, 'no bar on a non-amenity');
});
