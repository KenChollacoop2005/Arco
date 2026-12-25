import test from 'node:test';
import assert from 'node:assert/strict';
import { aimNextTo, neighbourPool, liveWants, puzzleTarget } from '../js/core/nextto.js';
import { offerRow } from '../server/src/owned.js';
import { aimedRows, aimSql } from '../tools/aim-nextto.js';
import { traitText } from '../js/ui/residentview.js';

// A signed resident whose want names a Daily neighbour
const signed = (looks = 777, wants = [{ id: 'nextto', resident: 'r3' }, { id: 'outward' }]) => ({ v: 1, id: 'r1', name: 'Ava Stone', looks, needs: ['water', 'power'], wants, hates: [], dream: null, start: null, home: null });
const rows = (list) => list.map(([id, status]) => ({ id, status }));
const aimedAt = (record) => record.wants.find((trait) => trait.id === 'nextto' || trait.id === 'neighbour');

test('signing: a puzzle next-to want is aimed at a housed resident first, else anyone in the collection, else the generic want', () => {
  const housed = neighbourPool(rows([[4, 'arcology'], [7, 'collection'], [9, 'arcology'], [2, 'former']]));
  assert.deepEqual(housed.sort(), ['o4', 'o9'], 'housed residents only, never a former one');
  assert.ok(['o4', 'o9'].includes(aimedAt(aimNextTo(signed(), housed)).resident));
  const unhoused = neighbourPool(rows([[7, 'collection'], [8, 'collection'], [2, 'former']]));
  assert.deepEqual(unhoused.sort(), ['o7', 'o8']);
  assert.ok(['o7', 'o8'].includes(aimedAt(aimNextTo(signed(), unhoused)).resident));
  const none = aimNextTo(signed(), neighbourPool(rows([[2, 'former']])));
  assert.deepEqual(aimedAt(none), { id: 'neighbour' }, 'no one else yet: the generic want');
  assert.deepEqual(none.wants[1], { id: 'outward' }, 'other wants stay');
  // Seeded by the resident's ID: the same resident always lands on the same neighbour
  const pool = neighbourPool(rows([[1, 'arcology'], [2, 'arcology'], [3, 'arcology'], [5, 'arcology'], [6, 'arcology']]));
  const picks = new Set(Array.from({ length: 5 }, () => aimedAt(aimNextTo(signed(), [...pool].reverse())).resident));
  assert.equal(picks.size, 1, 'one roll, whatever order the rows come in');
  const spread = new Set(Array.from({ length: 40 }, (unused, index) => aimedAt(aimNextTo(signed(1000 + index), pool)).resident));
  assert.ok(spread.size > 1, 'different residents land on different neighbours');
});

test('signing: the stored target never changes, and the Worker stores the aimed want', () => {
  const pool = neighbourPool(rows([[4, 'arcology'], [9, 'arcology']]));
  const once = aimNextTo(signed(), pool);
  assert.equal(puzzleTarget(aimedAt(once)), false);
  assert.equal(aimNextTo(once, ['o12', 'o13']), once, 'an aimed want is never rolled again');
  // The Worker's offer row carries the same aim the shared code gives
  const rolls = { residents: [{ id: 'r1', rarity: 'common', perk: null, temperament: 'steady' }] };
  const offers = { r1: { ...signed(), homeFamily: 'housing' } };
  const bound = offerRow(7, rolls, offers, 'r1', 1000, 'daily', null, pool);
  const stored = JSON.parse(bound[1]);
  assert.deepEqual(stored.wants, once.wants, 'browser and Worker agree');
  assert.deepEqual(JSON.parse(offerRow(7, rolls, offers, 'r1', 1000, 'daily', null, [])[1]).wants[0], { id: 'neighbour' });
});

test('a gone target falls back to the generic want; cards name the real resident', () => {
  const wants = [{ id: 'nextto', resident: 'o4' }, { id: 'high', floor: 3 }];
  assert.deepEqual(liveWants(wants, new Set(['o4', 'o9'])), wants, 'still here: unchanged');
  assert.deepEqual(liveWants(wants, new Set(['o9'])), [{ id: 'neighbour' }, { id: 'high', floor: 3 }], 'gone: the generic want');
  assert.deepEqual(liveWants([{ id: 'nextto', resident: 'r2' }], new Set()), [{ id: 'nextto', resident: 'r2' }], 'a Daily want is left to the Daily');
  const names = { o4: 'Mia Ionescu' };
  assert.equal(traitText('want', wants[0], (key) => names[key] || key), 'Next to Mia Ionescu');
});

test('the one-off fix: existing residents get a target from the player\'s current residents, other players untouched', () => {
  const data = (wants, looks = 777) => JSON.stringify(signed(looks, wants));
  const live = [
    { id: 1, user_id: 1, status: 'arcology', data: data([{ id: 'outward' }]) },
    { id: 2, user_id: 1, status: 'collection', data: data([{ id: 'nextto', resident: 'r3' }]) },
    { id: 3, user_id: 1, status: 'collection', data: data([{ id: 'nextto', resident: 'o1' }]) },
    { id: 4, user_id: 2, status: 'collection', data: data([{ id: 'nextto', resident: 'r2' }], 888) },
    { id: 5, user_id: 1, status: 'former', data: data([{ id: 'nextto', resident: 'r1' }]) },
  ];
  const aimed = aimedRows(live);
  assert.deepEqual(aimed.map((row) => row.id), [2, 4], 'only live residents still naming a Daily neighbour');
  assert.deepEqual(aimed[0].after, [{ id: 'nextto', resident: 'o1' }], 'the housed resident first');
  assert.deepEqual(aimed[1].after, [{ id: 'neighbour' }], 'a player with no one else gets the generic want');
  assert.match(aimSql(aimed), /WHERE id = 2 AND data = '/);
});
