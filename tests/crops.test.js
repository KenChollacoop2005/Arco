import test from 'node:test';
import assert from 'node:assert/strict';
import { CROP_STARTERS, PLOT_TYPES } from '../js/config.js';
import { CROPS, CROP_IDS } from '../js/core/crops.js';
import { nearKey } from '../js/core/breeding.js';
import { COPY } from '../js/ui/copy.js';

const LIGHTS = ['open', 'partial', 'shade'];
const HEIGHTS = ['ground', 'low', 'high'];
const FORMS = ['grass', 'stalk', 'bush', 'vine', 'leafy', 'root', 'reed', 'flower', 'caps', 'tree', 'pad'];
const SLOTS_AROUND = 8;

test('crop tree: about 40 crops over 5 tiers, starters have no recipe, every crop has a name and a known form', () => {
  assert.ok(CROP_IDS.length >= 40, `${CROP_IDS.length} crops`);
  for (let tier = 1; tier <= 5; tier++) assert.ok(CROP_IDS.some((id) => CROPS[id].tier === tier), `tier ${tier}`);
  for (const id of CROP_IDS) {
    const crop = CROPS[id];
    assert.equal(!crop.recipe, CROP_STARTERS.includes(id), id);
    assert.ok(FORMS.includes(crop.form), id);
    assert.ok(COPY.crops[id] && COPY.crops[id].name, `${id} name`);
    assert.ok(crop.growMs > 0, id);
  }
});

test('recipes: parents exist and come from lower tiers, fit around one slot, and conditions are real values', () => {
  for (const id of CROP_IDS) {
    const recipe = CROPS[id].recipe;
    if (!recipe) continue;
    const parents = Object.entries(recipe.near);
    assert.ok(parents.length > 0, id);
    assert.ok(parents.reduce((sum, [, count]) => sum + count, 0) <= SLOTS_AROUND, `${id} fits in 8 neighbours`);
    for (const [parent] of parents) {
      assert.ok(CROPS[parent], `${id} parent ${parent}`);
      assert.ok(CROPS[parent].tier < CROPS[id].tier, `${id} parent ${parent} is a lower tier`);
    }
    if (recipe.light) assert.ok(LIGHTS.includes(recipe.light), id);
    if (recipe.height) assert.ok(HEIGHTS.includes(recipe.height), id);
    if (recipe.plot) assert.ok(PLOT_TYPES[recipe.plot], id);
    // A farm plot is dug into the plinth, so it is never low or high
    if (recipe.plot === 'farmplot') assert.ok(!recipe.height || recipe.height === 'ground', `${id} farm plot height`);
    // Wet crops grow only in a tray, so they are bred in one
    if (CROPS[id].wet) assert.equal(recipe.plot, 'hydro', `${id} wet`);
  }
});

// Ken, Run M8: a cross may give one crop in a hydroponic and another in soil; one slot still sprouts one crop
test('no conflicts: recipes share neighbours only as a hydroponic cross and its soil twin, so one slot sprouts one crop', () => {
  const seen = new Map();
  for (const id of CROP_IDS) {
    const recipe = CROPS[id].recipe;
    if (!recipe) continue;
    const key = nearKey(recipe.near);
    seen.set(key, [...(seen.get(key) || []), id]);
  }
  for (const [key, ids] of seen) {
    if (ids.length === 1) continue;
    assert.equal(ids.length, 2, `${ids.join(' and ')} share ${key}`);
    assert.deepEqual(ids.map((id) => CROPS[id].recipe.plot || null).sort(), ['hydro', null], `${ids.join(' and ')} share ${key}`);
  }
});

test('reachable: every crop can be found from the starters, the hydroponic planter opening once enough are found', () => {
  const found = new Set(CROP_STARTERS);
  const discoveries = () => found.size - CROP_STARTERS.length;
  let grew = true;
  while (grew) {
    grew = false;
    for (const id of CROP_IDS) {
      if (found.has(id)) continue;
      const recipe = CROPS[id].recipe;
      if (recipe.plot && PLOT_TYPES[recipe.plot].unlock > discoveries()) continue;
      if (Object.keys(recipe.near).every((parent) => found.has(parent))) {
        found.add(id);
        grew = true;
      }
    }
  }
  assert.deepEqual(CROP_IDS.filter((id) => !found.has(id)), []);
});
