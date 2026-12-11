import test from 'node:test';
import assert from 'node:assert/strict';
import { CELL_MM, STORY_MM } from '../js/config.js';
import { basicById } from '../js/core/arcology.js';
import { buildRecipe } from '../js/core/recipes.js';
import { gardenPieceOf } from '../js/core/gardendecor.js';
import { meshStats } from '../js/core/meshtools.js';
import { gardenCheck } from '../server/src/farming.js';
import { milestones, journalCount, journalBody } from '../js/ui/journal.js';
import { installFakeDom } from './fakedom.js';
import { getSolids } from './helpers.js';

const rows = (count) => ['barley', 'pea', 'basil', 'oat', 'lentil', 'chive', 'rye', 'clover', 'corn', 'squash', 'tomato', 'lettuce', 'carrot', 'sunflower', 'rice', 'onion', 'strawberry', 'potato', 'pepper', 'sage', 'ginger', 'mushroom', 'kale', 'eggplant', 'melon', 'lavender', 'watercress', 'sorghum', 'tea', 'saffron'].slice(0, count).map((crop) => ({ crop, found_at: 1, tries: 1, last_try: '' }));
const planWith = (id) => ({ core: [-4, -4], residents: {}, pieces: [{ key: basicById(id).key, cell: [2, 2, 0], rot: 0 }] });

test('milestones: 5 opens the Scrappy hydroponic, 15 the Hydroponic; 10, 20 and 30 the pergola, trellis fin and garden stairs', () => {
  assert.deepEqual(milestones(), [{ id: 'hydro', count: 5 }, { id: 'pergola', count: 10 }, { id: 'hydrofull', count: 15 }, { id: 'trellis', count: 20 }, { id: 'gardenstairs', count: 30 }]);
  for (const { id, count } of milestones()) {
    if (!id.startsWith('hydro')) assert.equal(basicById(id).tab, 'decor');
    assert.deepEqual(gardenCheck(planWith(id), rows(count - 1)), ['plot-locked'], `${id} locked`);
    assert.deepEqual(gardenCheck(planWith(id), rows(count)), [], `${id} open`);
  }
});

test('journal pieces draw their own looked bodies inside one cell; their plain bodies stay the family\'s', async () => {
  const solids = await getSolids();
  for (const id of ['pergola', 'trellis', 'gardenstairs']) {
    const variant = basicById(id).variant;
    assert.ok(gardenPieceOf(variant), id);
    const looked = buildRecipe({ ...variant, lk: variant.seed + 3 }, 0.2);
    const plain = buildRecipe(variant, 0.2);
    assert.notDeepEqual(looked.ops.map((op) => op.group), plain.ops.map((op) => op.group), id);
    const stats = meshStats(solids.buildVariant({ ...variant, lk: variant.seed + 3 }, { render: false, edges: false }).solid);
    assert.ok(stats.volume > 0, id);
    assert.ok(stats.max[0] - stats.min[0] <= CELL_MM && stats.max[2] <= STORY_MM + 1e-6, `${id} fits its cell`);
  }
});

test('journal body: counts finds, shows unknown crops as "?" with tries, starters always known', () => {
  installFakeDom();
  const crops = { found: [{ crop: 'barley', at: Date.UTC(2026, 11, 8) }], tries: { saffron: { tries: 2, last: 'k' } } };
  assert.deepEqual(journalCount(crops), { found: 1, total: 40 });
  const body = journalBody(crops);
  assert.ok(body.textContent.includes('1 of 40 crops found'));
  const cards = body.querySelectorAll('.journal-crop');
  assert.equal(cards.length, 43);
  assert.equal(body.querySelectorAll('.is-unknown').length, 39);
  assert.ok(body.textContent.includes('Tried 2 times'));
  assert.ok(body.textContent.includes('Barley'));
  assert.ok(!body.textContent.includes('Saffron'));
  assert.equal(body.querySelectorAll('.is-reached').length, 0);
});

test('journal book: contents, discoveries two to a page by tier, progress and milestones on one spread', async () => {
  installFakeDom();
  const { bookPages, recipeText, nextMilestone, tierLine } = await import('../js/ui/journalbook.js');
  const empty = bookPages({ found: [] });
  assert.deepEqual(empty.map((page) => page.kind), ['contents', 'crops', 'progress', 'milestones']);
  assert.deepEqual(empty[1].entries, [], 'no discoveries: one page with the note');
  const found = ['saffron', 'barley', 'pea', 'sunflower', 'wheat'].map((crop, index) => ({ crop, at: index + 1 }));
  const pages = bookPages({ found });
  assert.deepEqual(pages.map((page) => page.kind), ['contents', 'crops', 'crops', 'blank', 'progress', 'milestones']);
  assert.deepEqual(pages.slice(1, 3).map((page) => page.entries.map((entry) => entry.id)), [['barley', 'pea'], ['sunflower', 'saffron']], 'starters left out, sorted by tier');
  assert.deepEqual(pages[2].entries.map((entry) => entry.tierHead), [true, true], 'a tier heading where the tier changes');
  assert.deepEqual(pages[1].entries.map((entry) => entry.tierHead), [true, false]);
  assert.equal(pages.findIndex((page) => page.kind === 'progress') % 2, 0, 'progress opens on a left page');
  assert.equal(recipeText('barley'), 'Grown from 2 wheat');
  assert.equal(recipeText('sunflower'), 'Grown from barley and clover');
  assert.equal(recipeText('moonflower'), 'Grown from saffron and lotus, in shade, high up');
  assert.equal(recipeText('wheat'), '');
  assert.deepEqual(nextMilestone(3), { id: 'hydro', count: 5, left: 2 });
  assert.equal(nextMilestone(30), null);
  assert.equal(tierLine(2), 'Tier 2 · Kitchen garden');
});
