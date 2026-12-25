import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { unfiledKeys, currentEvaluation, traitResults, homePiece } from '../js/core/unfiled.js';
import { restoreSql } from '../tools/restore-resident.js';

const pieces = [
  { key: 'housing:1x1:1:4101:15:0:s3', cell: [-1, -1, 0], rot: 0 },
  { key: 'housing:1x1:1:4101:15:0:s3', cell: [-3, 2, 1], rot: 0 },
  { key: 'studio:1x1:1:4102:15:0:s3', cell: [0, -4, 2], rot: 0 },
];
const judged = (id, home, wants, { needs = [true, true], hates = [], dream = null } = {}) => ({
  id, home,
  needs: needs.map((met) => ({ met })),
  wants: wants.map((met) => ({ met })),
  hates: hates.map((triggered) => ({ triggered })),
  dream: dream === null ? null : { met: dream },
});
const filed = {
  plan: { pieces, residents: { o1: 1000, o2: 1001, o6: 1001 } },
  evaluations: [judged('o1', 1000, [true]), judged('o2', 1001, [true]), judged('o6', 1001, [false, true, true])],
};
const keys = ['o1', 'o2', 'o6', 'o7', 'o8'];

test('unfiled: an unchanged resident does not count', () => {
  assert.deepEqual(unfiledKeys(keys, filed, filed), []);
});

test('unfiled: a newly housed, a moved and a changed resident each count once', () => {
  const current = {
    plan: { pieces, residents: { o1: 1000, o2: 1002, o6: 1001, o7: 1000 } },
    evaluations: [judged('o1', 1000, [false]), judged('o2', 1002, [true]), judged('o6', 1001, [false, true, true]), judged('o7', 1000, [])],
  };
  assert.deepEqual(unfiledKeys(keys, current, filed), ['o1', 'o2', 'o7']);
});

test('unfiled: a home is the piece, not its id, so a reordered plan is not a move', () => {
  const reordered = [pieces[1], pieces[0], pieces[2]];
  const current = { plan: { pieces: reordered, residents: { o1: 1001, o2: 1000, o6: 1000 } }, evaluations: [judged('o1', 1001, [true]), judged('o2', 1000, [true]), judged('o6', 1000, [false, true, true])] };
  assert.deepEqual(unfiledKeys(keys, current, filed), []);
  assert.equal(homePiece(current.plan, 'o1'), homePiece(filed.plan, 'o1'));
});

test('unfiled: a hate or the dream changing counts; taken out counts; never filed counts every housed one', () => {
  const withHate = { ...filed, evaluations: filed.evaluations.map((entry) => (entry.id === 'o1' ? judged('o1', 1000, [true], { hates: [true] }) : entry)) };
  assert.deepEqual(unfiledKeys(keys, withHate, filed), ['o1']);
  const dreamFiled = { ...filed, evaluations: [judged('o1', 1000, [true], { dream: false }), ...filed.evaluations.slice(1)] };
  const dreamMet = { ...filed, evaluations: [judged('o1', 1000, [true], { dream: true }), ...filed.evaluations.slice(1)] };
  assert.deepEqual(unfiledKeys(keys, dreamMet, dreamFiled), ['o1']);
  const out = { plan: { pieces, residents: { o1: 1000, o2: 1001 } }, evaluations: filed.evaluations.slice(0, 2) };
  assert.deepEqual(unfiledKeys(keys, out, filed), ['o6']);
  assert.deepEqual(unfiledKeys(keys, filed, null), ['o1', 'o2', 'o6']);
});

test('status recalculates: a card never shows a result from a home the resident has left (Abigail Ward, Run T6B)', () => {
  const old = judged('o6', 1007, [true, true, true]);
  assert.equal(currentEvaluation(old, { id: 'o6', home: 1016 }), null);
  assert.equal(currentEvaluation(old, { id: 'o6', home: null }), null);
  const fresh = judged('o6', 1016, [false, true, true]);
  assert.equal(currentEvaluation(fresh, { id: 'o6', home: 1016 }), fresh);
  assert.notEqual(traitResults(old), traitResults(fresh));
});

test('restore: back in the Collection, unhoused, notice cleared, rolls and history kept', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE owned_residents (id INTEGER PRIMARY KEY, user_id INTEGER, data TEXT, seed INTEGER, rarity TEXT, perk TEXT, perks TEXT, temperament TEXT, status TEXT, acquired INTEGER, left_at INTEGER, notice_at INTEGER, leaves_at INTEGER, grace_used INTEGER, warned INTEGER, revealed INTEGER);
    CREATE TABLE arcologies (user_id INTEGER PRIMARY KEY, draft TEXT, filed TEXT, facts TEXT);`);
  db.exec(`INSERT INTO owned_residents VALUES (6, 2, '{"name":"Abigail Ward"}', 3905610652, 'rare', '{"type":"morale","size":1}', '{"v":1,"perks":[],"prefers":"studios"}', 'all-needs', 'former', 1796621890065, 1797310800000, 1797310556451, 1797310800000, 0, 0, 1);
    INSERT INTO arcologies VALUES (2, '{"pieces":[],"residents":{"o1":1009,"o9":1016}}', '{"pieces":[],"residents":{"o1":1009,"o6":1016,"o9":1016}}', '{"o1":{"met":5},"o6":{"met":4}}');`);
  db.exec(restoreSql(6, 2));
  const row = db.prepare('SELECT * FROM owned_residents WHERE id = 6').get();
  assert.equal(row.status, 'collection');
  assert.equal(row.notice_at, null);
  assert.equal(row.leaves_at, null);
  assert.equal(row.left_at, null);
  assert.equal(row.rarity, 'rare');
  assert.equal(row.perks, '{"v":1,"perks":[],"prefers":"studios"}');
  assert.equal(row.acquired, 1796621890065);
  assert.equal(row.revealed, 1);
  const arc = db.prepare('SELECT * FROM arcologies WHERE user_id = 2').get();
  assert.deepEqual(JSON.parse(arc.filed).residents, { o1: 1009, o9: 1016 });
  assert.deepEqual(JSON.parse(arc.draft).residents, { o1: 1009, o9: 1016 });
  assert.deepEqual(Object.keys(JSON.parse(arc.facts)), ['o1']);
});

test('row state: a missing need is red, perfectly happy is green, anything between is yellow', async () => {
  const { residentMood } = await import('../js/core/unfiled.js');
  const met = { met: true };
  assert.equal(residentMood({ home: 3, needs: [met, { met: false }], happy: false }), 'need');
  assert.equal(residentMood({ home: 3, needs: [met], happy: true }), 'happy');
  assert.equal(residentMood({ home: 3, needs: [met], happy: false, hates: [{ id: 'perk', triggered: true }] }), 'mixed');
  assert.equal(residentMood({ home: null, needs: [], happy: false }), null);
});
