import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './fakedom.js';

installFakeDom();
const { filterOwned, collectionFilterBar } = await import('../js/ui/collectionfilter.js');
const { perkName } = await import('../js/ui/perktext.js');
const { COPY } = await import('../js/ui/copy.js');

const entry = (id, rarity, status, perks, acquired) => ({ id, rarity, status, acquired, perks: { perks: perks.map((perk) => ({ id: perk })) }, record: { looks: id, name: `R${id}` } });
const owned = [
  entry(1, 'common', 'collection', [], 10),
  entry(2, 'rare', 'arcology', ['plumber'], 20),
  entry(3, 'exotic', 'collection', ['steady', 'lucky'], 30),
  entry(4, 'landmark', 'arcology', ['lucky'], 40),
];
const ids = (list) => list.map((item) => item.id);

// Ken, Run F4C: Collection filters and sort by rarity, perk, deployed or not, and search by perk name
test('filters by rarity, perk and where the resident is; open filters keep everyone, newest first', () => {
  assert.deepEqual(ids(filterOwned(owned, {})), [4, 3, 2, 1]);
  assert.deepEqual(ids(filterOwned(owned, { rarity: 'rare' })), [2]);
  assert.deepEqual(ids(filterOwned(owned, { perk: 'lucky' })), [4, 3]);
  assert.deepEqual(ids(filterOwned(owned, { place: 'arcology' })), [4, 2]);
  assert.deepEqual(ids(filterOwned(owned, { place: 'collection', perk: 'lucky' })), [3]);
});

test('search finds perks by name in any case; sorts by rarity, perk, place and age', () => {
  assert.deepEqual(ids(filterOwned(owned, { search: perkName('plumber').toUpperCase().slice(0, 4) })), [2]);
  assert.deepEqual(ids(filterOwned(owned, { search: 'zzzz' })), []);
  assert.deepEqual(ids(filterOwned(owned, { sort: 'rarity' })), [3, 4, 2, 1]);
  assert.deepEqual(ids(filterOwned(owned, { sort: 'oldest' })), [1, 2, 3, 4]);
  assert.deepEqual(ids(filterOwned(owned, { sort: 'place' })), [4, 2, 3, 1]);
  assert.equal(filterOwned(owned, { sort: 'perk' }).at(-1).id, 1, 'no perk sorts last');
});

test('the bar offers only perks the residents have, and reports each change', () => {
  const seen = [];
  const bar = collectionFilterBar((choice) => seen.push(choice));
  bar.setPerks(owned);
  const perkField = bar.bar.querySelectorAll('select')[1];
  // Run T6C: All, Has a perk and No perk always come first, then the owned perks
  assert.deepEqual(perkField.children.slice(0, 3).map((option) => option.textContent), [COPY.filterAll, COPY.filterHasPerk, COPY.filterNoPerk]);
  assert.equal(perkField.value, '', 'All is the default');
  assert.deepEqual(perkField.children.map((option) => option.value).slice(3).sort(), ['lucky', 'plumber', 'steady']);
  const has = perkField.children[1].value;
  const none = perkField.children[2].value;
  assert.deepEqual(ids(filterOwned(owned, { perk: has })), [4, 3, 2]);
  assert.deepEqual(ids(filterOwned(owned, { perk: none })), [1]);
});
