import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeItems, collectionItems, residentItems, collectionFrom, residentsFrom, createTombstones, residentSyncId } from '../js/core/sync.js';
import { createCollection, makeEntry } from '../js/core/collection.js';
import { createResidentStore, residentRecord, parseResident } from '../js/core/roster.js';
import { rollResident } from '../js/core/residents.js';
import { SYNC_CAPS, SYNC_TOMBSTONE_KEY } from '../js/config.js';

const memory = () => {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key), map };
};
const housing = { family: 'housing', fp: '1x1', h: 2, seed: 11, mask: 0, roof: false };
const tank = { family: 'tank', fp: '1x1', h: 1, seed: 4, mask: 0, roof: false };
const person = (seed, id = `s${seed}`) => residentRecord(rollResident(seed, id, { amenities: [], others: [], names: [], start: null }), null);

test('merge: newest wins per item, the account copy on a tie, deletions carry both ways', () => {
  const device = [{ id: 'a', updated: 5, data: { v: 'device' } }, { id: 'b', updated: 9, deleted: true }, { id: 'c', updated: 3, data: { v: 'only here' } }, { id: 'd', updated: 4, data: { v: 'tie device' } }];
  const account = [{ id: 'a', updated: 7, data: { v: 'account' } }, { id: 'b', updated: 8, data: { v: 'old' } }, { id: 'd', updated: 4, data: { v: 'tie account' } }, { id: 'e', updated: 6, deleted: true }];
  const { merged, push } = mergeItems(device, account, 10);
  const byId = Object.fromEntries(merged.map((item) => [item.id, item]));
  assert.equal(byId.a.data.v, 'account');
  assert.equal(byId.b.deleted, true, 'a deletion here beats an older account copy');
  assert.equal(byId.d.data.v, 'tie account');
  assert.equal(byId.e.deleted, true, 'a deletion on the account reaches this device');
  assert.deepEqual(push.map((item) => item.id).sort(), ['b', 'c']);
});

test('merge: the account gets at most the cap of live items, newest first; the rest stay on the device', () => {
  const device = Array.from({ length: 5 }, (unused, index) => ({ id: `d${index}`, updated: 10 + index, data: {} }));
  const account = Array.from({ length: 3 }, (unused, index) => ({ id: `a${index}`, updated: 20 + index, data: {} }));
  const { merged, push } = mergeItems(device, account, 4);
  assert.equal(merged.length, 8, 'nothing dropped here');
  assert.deepEqual(push.map((item) => item.id), ['d4']);
});

test('device lists become sync items and come back the same, thumbnails kept here only', () => {
  const entries = [makeEntry({ ...housing, updated: 50 }, '', 40), makeEntry(tank, 'data:image/png;base64,AAAA', 30)];
  const items = collectionItems(entries, { 'gone:key': 60, [entries[0].key]: 1 });
  assert.deepEqual(items.map((item) => [item.id, item.updated, !!item.deleted]), [[entries[0].key, 50, false], [entries[1].key, 30, false], ['gone:key', 60, true]], 'a saved item drops its old deletion');
  assert.equal(items[1].data.thumb, undefined, 'no thumbnails go up');
  const back = collectionFrom(items, new Map([[entries[1].key, entries[1].thumb]]));
  assert.deepEqual(back.entries, entries);
  assert.deepEqual(back.deleted, { 'gone:key': 60 });
  const people = [{ ...person(3), updated: 70 }, person(4)];
  const residentBack = residentsFrom(residentItems(people, { '9:Old': 5 }));
  assert.deepEqual(residentBack.records, people.map(parseResident));
  assert.deepEqual(residentBack.deleted, { '9:Old': 5 });
  assert.equal(residentSyncId(people[0]), `${people[0].looks}:${people[0].name}`);
  assert.deepEqual(collectionFrom([{ id: 'wrong:key', updated: 1, data: housing }]).entries, [], 'an id that does not match its record is dropped');
});

test('stores: save times, caps, and hooks for deletions and changes', () => {
  const heard = [];
  const store = createCollection(memory(), { removed: (key) => heard.push(['removed', key]), changed: () => heard.push(['changed']) }, 1);
  const first = store.add(housing, '', 100, 123);
  assert.equal(store.list()[0].updated, 123);
  assert.deepEqual(store.add(tank, '', 100), { ok: true, added: false, full: true, stored: true, key: makeEntry(tank, '').key });
  store.remove(first.key);
  store.remove('not:there');
  assert.deepEqual(heard, [['changed'], ['removed', first.key], ['changed']]);
  store.replaceAll([makeEntry(housing, ''), makeEntry(tank, '')]);
  assert.equal(store.list().length, 2, 'a sync may hold more than the cap here');
  assert.equal(heard.length, 3, 'replaceAll tells nobody');
  assert.equal(SYNC_CAPS.collection, 200);
  assert.equal(SYNC_CAPS.residents, 100);
  const gone = [];
  const residents = createResidentStore(memory(), { removed: (record) => gone.push(residentSyncId(record)) }, 2);
  assert.equal(residents.add(person(1), 77).added, true);
  assert.equal(residents.list()[0].updated, 77);
  residents.add(person(2));
  assert.equal(residents.add(person(5)).full, true);
  residents.remove(residents.list()[0].looks);
  assert.deepEqual(gone, [residentSyncId(person(1))]);
});

test('tombstones last across reloads and drop after their time', () => {
  const storage = memory();
  let now = 1000;
  const first = createTombstones(storage, () => now);
  first.add('collection', 'k1');
  first.add('residents', '3:Ada', 900);
  assert.deepEqual(createTombstones(storage, () => now).list('collection'), { k1: 1000 });
  now += 181 * 86400000;
  const later = createTombstones(storage, () => now);
  later.add('collection', 'k2');
  assert.deepEqual(later.list('collection'), { k2: now });
  assert.deepEqual(later.list('residents'), {});
  storage.setItem(SYNC_TOMBSTONE_KEY, 'not json');
  assert.deepEqual(createTombstones(storage).list('collection'), {});
});
