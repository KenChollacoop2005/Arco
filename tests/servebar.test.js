import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

test('serving bar: filled places, the served count, a closed Who\'s served list whose names light their home; off greys out', async () => {
  const { installFakeDom } = await import('./fakedom.js');
  installFakeDom();
  const { serveBar } = await import('../js/ui/servebar.js');
  const lit = [];
  const bar = serveBar({ category: 'spirit', parts: { base: 3, bonus: 3, removed: 0 }, served: [{ name: 'Amy', home: 1002 }, { name: 'Ken', home: 1003 }], rent: 2, reason: null }, (id) => lit.push(id));
  assert.equal(bar.dataset.category, 'spirit');
  assert.equal(bar.querySelectorAll('.serve-seg').length, 6);
  assert.equal(bar.querySelectorAll('.serve-seg.is-filled').length, 2);
  assert.equal(bar.querySelectorAll('.serve-seg.is-bonus').length, 3);
  assert.equal(bar.querySelector('.serve-count').textContent, '2 of 6 served');
  const who = bar.querySelector('.serve-who');
  assert.ok(who && !who.open, 'Who\'s served starts closed');
  const names = bar.querySelectorAll('.serve-names li');
  assert.deepEqual(names.map((item) => item.textContent), ['Amy', 'Ken']);
  names[1].dispatch('mouseenter');
  names[1].dispatch('mouseleave');
  assert.deepEqual(lit, [1003, null]);
  const off = serveBar({ category: 'food', parts: { base: 2, bonus: 0, removed: 1 }, served: [], rent: 0, reason: 'water' });
  assert.ok(off.classList.contains('is-off'));
  assert.equal(off.querySelectorAll('.serve-seg.is-filled').length, 0);
  assert.equal(off.querySelectorAll('.serve-seg.is-removed').length, 1);
  assert.equal(off.querySelector('.serve-count').textContent, '0 of 1 served');
  assert.equal(off.querySelector('.serve-who'), null);
});

// Ken, Run F4: Output leads, then Service, then Function with its symbol
test('amenity sections: Output as rent or the missing need, then Service with category, range and bar, then Function with its effect', async () => {
  const { installFakeDom } = await import('./fakedom.js');
  installFakeDom();
  const { amenityInfo } = await import('../js/ui/functiontext.js');
  const { amenityBlock } = await import('../js/ui/servebar.js');
  const placed = amenityInfo('community', 'canteen', 'rare', '1x1', { parts: { base: 3, bonus: 0, removed: 1 }, served: [{ name: 'Amy', home: 4 }], rent: 1, reason: null });
  assert.equal(placed.range, 'Range 4 cells');
  assert.equal(placed.output, '+1 Brick');
  const block = amenityBlock(placed);
  const titles = block.querySelectorAll('.inspector-section-title').map((item) => item.textContent);
  assert.deepEqual(titles, [COPY.amenitySections.output, COPY.amenitySections.service, COPY.amenitySections.fn]);
  assert.equal(block.querySelector('.amenity-fn-name').textContent.endsWith(COPY.moduleFunctionNames.community), true);
  assert.match(block.querySelector('.amenity-fn-name').children[0].getAttribute('class'), /amenity-fn-symbol/, 'the function symbol leads its name');
  assert.equal(block.querySelector('.amenity-output').textContent, '+1 Brick');
  const off = amenityBlock(amenityInfo(null, 'canteen', 'common', '1x1', { parts: { base: 2, bonus: 0, removed: 0 }, served: [], rent: 0, reason: 'water' }));
  assert.equal(off.querySelector('.amenity-output.is-unmet').textContent, COPY.serviceUnmet.water);
  assert.equal(off.querySelectorAll('.inspector-section-title').length, 2, 'no Function section without a function');
  const held = amenityInfo(null, 'canteen', 'common', '1x1');
  assert.ok(held.needs.length > 0, 'before placing it says what it needs');
  assert.equal(amenityInfo(null, 'housing', 'common'), null);
});

// Ken, Run F4: the function is a symbol with its name and effect on hover, never a text chip
test('card facts: a category tag, capacity and a function symbol; the full sentences only in the tooltip', async () => {
  const { cardFacts } = await import('../js/ui/functiontext.js');
  const { installFakeDom } = await import('./fakedom.js');
  installFakeDom();
  const { factsRow } = await import('../js/ui/cards.js');
  const facts = cardFacts('community', 'canteen', 'common', null, '1x1');
  assert.equal(facts.category, 'food');
  assert.equal(facts.capacity, 1, 'Community serves one fewer than a Common 2');
  assert.equal(facts.chip, COPY.moduleFunctionNames.community);
  assert.ok(facts.tip.includes(COPY.moduleFunctionLines.community), 'the whole sentence goes in the tooltip');
  const row = factsRow(facts);
  assert.deepEqual(row.children.map((child) => child.className || child.getAttribute('class')), ['card-cat', 'card-cap', 'fn-symbol card-symbol']);
  assert.ok(row.children[2].getAttribute('aria-label').startsWith(`${COPY.moduleFunctionNames.community}: `), 'name and effect on hover');
  assert.equal(row.querySelector('.card-cat').dataset.category, 'food');
  assert.equal(row.querySelector('.card-cap').textContent, '1');
  const well = cardFacts(null, 'well', 'rare', null, '1x1');
  assert.equal(well.category, null);
  assert.equal(well.capacity, null);
  assert.ok(well.chip.length > 0 && well.chip.length < 24, 'a utility shows its short boost');
  assert.equal(factsRow(cardFacts(null, 'housing', 'common')), null, 'a Plain piece shows nothing');
});

// Ken, Run F4: the house is the only sign, outline until active, solid and ': active' when met
test('housing preference: a yellow house at the end of the card icons, a yellow line in the inspector, ID card and Works Permit', async () => {
  const { installFakeDom } = await import('./fakedom.js');
  installFakeDom();
  const { preferenceIcon, preferenceLine } = await import('../js/ui/residentview.js');
  const icon = preferenceIcon('studios');
  assert.ok(icon.getAttribute('class').includes('trait-prefer'), 'house icon');
  assert.equal(icon.getAttribute('aria-label'), 'Prefers a studio');
  assert.ok(!icon.getAttribute('class').includes('is-solid'), 'outline when not met');
  const active = preferenceIcon('studios', true);
  assert.ok(active.getAttribute('class').includes('is-solid'), 'solid when active');
  assert.equal(active.getAttribute('aria-label'), 'Prefers a studio: active');
  const line = preferenceLine('studios');
  assert.equal(line.className, 'pref-line');
  assert.equal(line.textContent, 'Prefers a studio');
  const source = (file) => readFileSync(new URL(`../js/ui/${file}`, import.meta.url), 'utf8');
  const view = source('residentview.js');
  assert.ok(view.indexOf('row.append(preferenceIcon(prefersOf(record), ') > view.indexOf('row.append(perkIcon(perk));'), 'last on the card icon row');
  assert.ok(view.includes("if (perk.id === PREFERENCE_PERK) return traitIcon('prefer'"), 'a preference perk draws the house, never the perk hexagon');
  assert.ok(view.includes('title.append(preferenceLine(prefersOf(record)))'), 'inspector');
  assert.ok(source('residentcard.js').includes("append(preferenceLine(prefers, 'li'))"), 'ID card wants list');
  assert.ok(source('residentcard.js').includes('main.append(preferenceLine(perks.prefers))'), 'Works Permit');
});

test('resident inspector: the category chips show only with Amenities on, as one row under Water and Power (Run F3)', async () => {
  const { installFakeDom } = await import('./fakedom.js');
  installFakeDom();
  const { renderResidentDetail } = await import('../js/ui/residentview.js');
  const record = { id: 'r1', name: 'Amy', looks: 1, needs: [], wants: [], hates: [], dream: null, home: null, start: null };
  const servedBy = ['care', 'food', 'learning', 'leisure', 'services', 'spirit'].map((category, index) => ({ category, label: category, id: index === 0 ? 7 : null, name: index === 0 ? 'Clinic' : '' }));
  const extra = { servedBy, perks: [], rent: null, supply: null };
  const body = document.createElement('div');
  renderResidentDetail(body, record, null, { portrait: () => '', nameOf: (id) => id, extra });
  assert.equal(body.querySelector('.served-chips'), null, 'off by default');
  renderResidentDetail(body, record, null, { portrait: () => '', nameOf: (id) => id, extra: { ...extra, servedShown: true } });
  const row = body.querySelector('.served-chips');
  assert.equal(row.querySelectorAll('.served-chip').length, 6);
  assert.equal(row.querySelectorAll('.served-chip.is-empty').length, 5);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.indexOf('id="residentAmenities"') > html.indexOf('id="residentBack"'), 'beside Move and Back to tray');
});
