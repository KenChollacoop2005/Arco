import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RARITY_CHIPS, TRAIT_CHECKS, emptyChoice, filterResidents, filtering } from '../js/core/residentfilter.js';

// Four residents covering every trait mix
const people = [
  { id: 'a', name: 'Ada Brook', rarity: 'common', hates: [], home: 'h1' },
  { id: 'b', name: 'Bo Lane', rarity: 'rare', hates: [{ id: 'noise' }], home: null },
  { id: 'c', name: 'Cy Adams', rarity: 'landmark', hates: [{ id: 'dark' }], home: 'h2' },
  { id: 'd', name: 'Di Moss', rarity: 'exotic', hates: [], home: null },
];
const traits = { a: { perk: true, like: false }, b: { perk: false, like: true }, c: { perk: true, like: true }, d: { perk: false, like: false } };
const traitsOf = (record) => traits[record.id];
const ids = (choice) => filterResidents(people, { ...emptyChoice(), ...choice }, traitsOf).map((record) => record.id);

test('chips and boxes are the two layers the tray shows', () => {
  assert.deepEqual(RARITY_CHIPS, ['all', 'common', 'rare', 'landmark', 'exotic']);
  assert.deepEqual(TRAIT_CHECKS, ['perk', 'hates', 'like', 'in', 'out']);
});

test('no choice keeps everyone and is not filtering', () => {
  assert.deepEqual(ids({}), ['a', 'b', 'c', 'd']);
  assert.equal(filtering(emptyChoice()), false);
});

test('search matches any part of the name in any case', () => {
  assert.deepEqual(ids({ search: 'ada' }), ['a', 'c']);
  assert.deepEqual(ids({ search: '  MOSS ' }), ['d']);
  assert.deepEqual(ids({ search: 'zz' }), []);
  assert.equal(filtering({ ...emptyChoice(), search: ' ' }), false);
});

test('each rarity chip keeps only that rarity', () => {
  assert.deepEqual(ids({ rarity: 'common' }), ['a']);
  assert.deepEqual(ids({ rarity: 'rare' }), ['b']);
  assert.deepEqual(ids({ rarity: 'landmark' }), ['c']);
  assert.deepEqual(ids({ rarity: 'exotic' }), ['d']);
  assert.deepEqual(ids({ rarity: 'all' }), ['a', 'b', 'c', 'd']);
});

test('each tick box alone', () => {
  assert.deepEqual(ids({ checks: ['perk'] }), ['a', 'c']);
  assert.deepEqual(ids({ checks: ['hates'] }), ['b', 'c']);
  assert.deepEqual(ids({ checks: ['like'] }), ['b', 'c']);
  assert.deepEqual(ids({ checks: ['in'] }), ['a', 'c']);
  assert.deepEqual(ids({ checks: ['out'] }), ['b', 'd']);
});

test('tick boxes combine, and in with out keeps both', () => {
  assert.deepEqual(ids({ checks: ['perk', 'like'] }), ['c']);
  assert.deepEqual(ids({ checks: ['hates', 'out'] }), ['b']);
  assert.deepEqual(ids({ checks: ['perk', 'out'] }), []);
  assert.deepEqual(ids({ checks: ['in', 'out'] }), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids({ checks: ['like', 'in', 'out'] }), ['b', 'c']);
});

test('search, chip and boxes stack', () => {
  assert.deepEqual(ids({ search: 'a', rarity: 'landmark', checks: ['in', 'perk'] }), ['c']);
  assert.deepEqual(ids({ search: 'a', rarity: 'common', checks: ['out'] }), []);
  assert.equal(filtering({ ...emptyChoice(), rarity: 'rare' }), true);
  assert.equal(filtering({ ...emptyChoice(), checks: ['in'] }), true);
});

test('works on a long list', () => {
  const many = Array.from({ length: 300 }, (_, index) => ({ id: `r${index}`, name: `Resident ${index}`, rarity: ['common', 'rare', 'landmark', 'exotic'][index % 4], hates: [], home: index % 2 ? 'h' : null }));
  const kept = filterResidents(many, { ...emptyChoice(), rarity: 'rare', checks: ['in'] }, () => ({ perk: false, like: false }));
  assert.equal(kept.length, 75);
});

test('Arcology Residents drawer: newest first, by collected time, then later server order first (Ken, Run F3)', async () => {
  const { installFakeDom } = await import('./fakedom.js');
  installFakeDom();
  const { newestFirst } = await import('../js/ui/residentpanel.js');
  const list = [{ id: 'a', collected: 100 }, { id: 'b', collected: 300 }, { id: 'c', collected: 200 }, { id: 'd', collected: 300 }];
  assert.deepEqual(newestFirst(list).map((record) => record.id), ['d', 'b', 'c', 'a']);
});
