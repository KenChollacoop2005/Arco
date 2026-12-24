import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { legacyCards, toggleMark } from '../js/ui/skincards.js';
import { LEGACY_STYLES } from '../js/core/homelooks.js';
import { COPY } from '../js/ui/copy.js';

// Ken, Run M7: one Legacy card with a plus; it opens in place into one card per legacy look, each with a minus
test('the Legacy card opens into one card per legacy look and any minus closes the group', () => {
  assert.deepEqual(legacyCards({ count: 0, open: false, chosen: 0 }), [], 'no badge, no Legacy card');
  const closed = legacyCards({ count: LEGACY_STYLES.housing.length, open: false, chosen: 0 });
  assert.equal(closed.length, 1);
  assert.equal(toggleMark(closed[0].toggle), '+');
  assert.equal(closed[0].index, 1, 'shows a legacy look');
  assert.equal(legacyCards({ count: 4, open: false, chosen: 3 })[0].index, 3, 'shows the worn legacy look');
  const open = legacyCards({ count: LEGACY_STYLES.studio.length, open: true, chosen: 2 });
  assert.deepEqual(open.map((card) => card.number), [1, 2, 3, 4]);
  assert.ok(open.every((card) => toggleMark(card.toggle) === '\u2212'), 'a minus on each');
  assert.deepEqual(open.map((card) => card.chosen), [false, true, false, false]);
  assert.equal(COPY.arcologySkinLegacy, 'Legacy');
});

test('the skin drawer sets three cards a row at their own size, Legacy in bold orange', () => {
  const css = readFileSync(new URL('../css/arco.css', import.meta.url), 'utf8');
  assert.match(css, /\.skin-cards \{ --card-min: 74px; grid-template-columns: repeat\(3, var\(--card-min\)\);/);
  assert.match(css, /\.skin-cards \.legacy-mark \{ color: var\(--warn\); font-weight: 700; \}/);
});
