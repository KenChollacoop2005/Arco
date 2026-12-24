import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECE_ID_BASE, CROP_STARTERS } from '../js/config.js';
import { basicById } from '../js/core/arcology.js';
import { CROPS, CROP_IDS, CROP_GROWS, knownCrops, growsIn, isStarter } from '../js/core/crops.js';
import { plotFacts, matchAt, recipesFor, nearKey, hasWaterTwin } from '../js/core/breeding.js';
import { seedsFor, cropConditions } from '../js/core/gardenbook.js';
import { gardenCheck, knownOf } from '../server/src/farming.js';
import { createFarm } from '../js/ui/farm.js';
import { COPY } from '../js/ui/copy.js';
import { installFakeDom } from './fakedom.js';
import { journalBody } from '../js/ui/journal.js';
import { recipeText } from '../js/ui/journalbook.js';

// Ken, Run M8: every crop is soil only, water only, or water or soil
const TAGS = {
  wheat: 'soil', bean: 'soil', mint: 'both', duckweed: 'water', waterspinach: 'water',
  barley: 'soil', pea: 'soil', basil: 'both', oat: 'soil', lentil: 'soil', chive: 'both', rye: 'soil', clover: 'soil', watermint: 'water', azolla: 'water',
  corn: 'soil', squash: 'soil', tomato: 'both', lettuce: 'both', carrot: 'soil', sunflower: 'soil', rice: 'both', onion: 'soil', strawberry: 'both', potato: 'soil',
  pakchoi: 'both', arrowhead: 'water', waterchestnut: 'water', watercelery: 'water',
  pepper: 'both', sage: 'soil', ginger: 'soil', mushroom: 'soil', kale: 'both', eggplant: 'soil', melon: 'soil', lavender: 'soil', watercress: 'water', sorghum: 'soil', tea: 'soil',
  mizuna: 'both', lemongrass: 'both', taro: 'water', cattail: 'water',
  saffron: 'soil', wasabi: 'water', truffle: 'soil', vanilla: 'soil', cacao: 'soil', lotus: 'water', apple: 'soil', wildrice: 'water', waterlily: 'water',
  moonflower: 'soil', goldrice: 'soil', dragonfruit: 'soil', starfruit: 'soil', giantlily: 'water',
};
const NEW_CROPS = ['duckweed', 'waterspinach', 'watermint', 'azolla', 'pakchoi', 'arrowhead', 'waterchestnut', 'watercelery', 'mizuna', 'lemongrass', 'taro', 'cattail', 'wildrice', 'waterlily', 'giantlily'];
const TWINS = [[{ mint: 3 }, 'watermint', 'clover'], [{ mint: 2, chive: 1 }, 'pakchoi', 'lettuce'], [{ lettuce: 2, chive: 1 }, 'mizuna', 'kale']];
const NOW = 1_800_000_000_000;
const piece = (id, x, pid) => ({ ...basicById(id).variant, id: PIECE_ID_BASE + pid, x, y: 0, z: 0, rot: 0, pid });

test('every crop has one tag, and the tags are the ones listed for Run M8', () => {
  assert.deepEqual(Object.keys(TAGS).sort(), [...CROP_IDS].sort());
  for (const id of CROP_IDS) {
    assert.ok(CROP_GROWS.includes(CROPS[id].grows), id);
    assert.equal(CROPS[id].grows, TAGS[id], id);
    assert.equal(CROPS[id].wet, TAGS[id] === 'water', `${id} wet means water only`);
  }
});

test('new crops: mostly water only, spread over every tier, each with a cross, a look, a name and a description', () => {
  const fresh = NEW_CROPS.filter((id) => !isStarter(id));
  assert.ok(fresh.filter((id) => CROPS[id].grows === 'water').length > fresh.length / 2, 'mostly water only');
  for (let tier = 1; tier <= 5; tier++) assert.ok(fresh.some((id) => CROPS[id].tier === tier), `tier ${tier}`);
  const looks = new Set(CROP_IDS.filter((id) => !NEW_CROPS.includes(id)).map((id) => `${CROPS[id].form}|${CROPS[id].leaf}|${CROPS[id].accent}`));
  for (const id of NEW_CROPS) {
    const look = `${CROPS[id].form}|${CROPS[id].leaf}|${CROPS[id].accent}`;
    assert.ok(!looks.has(look), `${id} has its own look`);
    looks.add(look);
    assert.ok(COPY.crops[id].name && COPY.crops[id].about, `${id} copy`);
    if (!isStarter(id)) assert.equal(CROPS[id].recipe.plot, 'hydro', `${id} is crossed in a hydroponic`);
  }
});

test('starters: two water only ones and mint for water or soil, for every account old or new', () => {
  assert.deepEqual(CROP_STARTERS, ['wheat', 'bean', 'mint', 'duckweed', 'waterspinach']);
  assert.equal(CROPS.mint.grows, 'both');
  for (const found of [[], ['barley', 'lotus']]) {
    const known = knownCrops(found);
    for (const id of ['duckweed', 'waterspinach']) assert.ok(known.includes(id), `${id} for ${found.length} finds`);
  }
  const rows = [{ crop: 'barley', found_at: 1, tries: 1, last_try: '' }];
  assert.ok(knownOf(rows).has('duckweed') && knownOf(rows).has('waterspinach'), 'the Worker knows them with no new rows');
});

test('planting lists: a hydroponic lists water crops, planters and plots list soil crops', () => {
  const known = knownCrops(['lotus', 'sage', 'pakchoi']);
  for (const type of ['hydro', 'hydrofull']) assert.deepEqual(seedsFor(known, type), ['mint', 'duckweed', 'waterspinach', 'lotus', 'pakchoi'], type);
  for (const type of ['planter', 'farmplot']) assert.deepEqual(seedsFor(known, type), ['wheat', 'bean', 'mint', 'sage', 'pakchoi'], type);
  assert.deepEqual(seedsFor(known, null), known, 'no plot chosen: every seed');
  for (const id of CROP_IDS) {
    assert.equal(growsIn(id, 'hydro'), TAGS[id] !== 'soil', id);
    assert.equal(growsIn(id, 'farmplot'), TAGS[id] !== 'water', id);
  }
});

test('planting refuses a soil crop in a hydroponic and a water crop in a planter; one already planted keeps growing', () => {
  const farm = createFarm();
  farm.setCrops({ found: [], tries: {} });
  const tray = piece('hydro', 0, 1);
  const bed = piece('farm', 2, 2);
  assert.equal(farm.plant(tray, 0, 'wheat'), 'soil');
  assert.equal(farm.plant(tray, 0, 'duckweed'), '');
  assert.equal(farm.plant(tray, 1, 'mint'), '');
  assert.equal(farm.plant(bed, 0, 'waterspinach'), 'wet');
  assert.equal(farm.plant(bed, 0, 'mint'), '');
  assert.ok(COPY.gardenRefused.soil);
  // An old plan with wheat in a tray still files and keeps its plant
  const old = createFarm();
  const plan = { pieces: [{ key: basicById('hydro').key, cell: [0, 0, 0], rot: 0, pid: 1, plot: [{ c: 'wheat', t: NOW }, null, null, null] }] };
  old.load([tray], plan.pieces);
  old.tick([tray], null);
  assert.equal(old.slotAt(1, 0).c, 'wheat');
  const finds = ['barley', 'pea', 'basil', 'oat', 'lentil'].map((crop) => ({ crop, found_at: 1, tries: 1, last_try: '' }));
  assert.deepEqual(gardenCheck(plan, finds), [], 'the Worker files it');
});

test('water crosses: the same parents give one crop in a hydroponic and another in a planter', () => {
  for (const [near, water, soil] of TWINS) {
    assert.deepEqual(recipesFor(nearKey(near)), [water, soil], 'the hydroponic cross is tried first');
    assert.ok(hasWaterTwin(soil) && !hasWaterTwin(water));
    for (const [type, expected] of [['hydrofull', water], ['farm', soil]]) {
      const plot = piece(type, 0, 1);
      const facts = plotFacts([plot]);
      const count = facts[0].units.length;
      const centre = Math.floor(count / 2);
      const parents = Object.entries(near).flatMap(([id, n]) => Array(n).fill(id));
      const slots = Array(count).fill(null);
      let next = 0;
      for (let index = 0; index < count && next < parents.length; index++) if (index !== centre) slots[index] = { c: parents[next++], t: 0 };
      const match = matchAt(facts, facts[0], centre, (pid, index) => slots[index], () => true);
      assert.equal(match && match.crop, expected, `${near ? Object.keys(near).join('+') : ''} in ${type}`);
    }
  }
});

test('a cross never sprouts where its crop cannot grow', () => {
  const plot = piece('farm', 0, 1);
  const facts = plotFacts([plot]);
  const slots = Array(facts[0].units.length).fill(null);
  slots[0] = { c: 'duckweed', t: 0 };
  slots[1] = { c: 'duckweed', t: 0 };
  const centre = facts[0].units.length === 9 ? 4 : 3;
  assert.equal(matchAt(facts, facts[0], centre, (pid, index) => slots[index], () => true), null, 'azolla is water only');
});

test('Field Journal: each crop shows its tag and description; the soil twin says where; the tree stays hidden', () => {
  installFakeDom();
  assert.deepEqual(COPY.cropGrows, { soil: 'Soil only', water: 'Water only', both: 'Water or soil' });
  const body = journalBody({ found: [{ crop: 'azolla', at: 1 }, { crop: 'clover', at: 2 }, { crop: 'pakchoi', at: 3 }], tries: {} });
  const tags = body.querySelectorAll('.journal-grows').map((element) => element.textContent);
  assert.deepEqual(tags, ['Soil only', 'Water only', 'Water or soil']);
  assert.ok(!body.textContent.includes('Watercress'), 'unfound crops stay hidden');
  assert.equal(recipeText('clover'), 'Grown from 3 mint, in a planter or farm plot');
  assert.equal(recipeText('watermint'), 'Grown from 3 mint, in a hydroponic');
  assert.equal(recipeText('barley'), 'Grown from 2 wheat');
  for (const id of CROP_IDS.filter((crop) => CROPS[crop].grows === 'water' && !isStarter(crop))) assert.ok(cropConditions(id).includes('hydro'), id);
});
