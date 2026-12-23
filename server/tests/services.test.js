import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { createD1 } from './d1shim.js';
import { basicById, residentKey, ownedGroups, planServiceRent } from '../../js/core/arcology.js';
import { PIECE_ID_BASE } from '../../js/config.js';

const PEPPER = 'local test pepper'; // never the production secret
const PASSWORD = 'concrete slab 9'; // shared test password
const NOON = Date.parse('2026-12-03T17:00:00Z'); // Dec 3, midday Eastern
const makeEnv = () => ({ DB: createD1(), PASSWORD_PEPPER: PEPPER, TEST_NOW: String(NOON), TEST_RELEASE_UNTIL: '2026-01-01', PUZZLE_BASE: 'http://127.0.0.1:1/' });

let addressCount = 0;
async function call(env, method, path, { body, token } = {}) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': `10.5.0.${++addressCount % 250}` };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await worker.fetch(new Request(`http://worker${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: response.status, body: await response.json() };
}
function addResident(env, userId, name) {
  const record = { v: 1, id: 'r1', name, sex: 'F', looks: 1234, needs: ['water', 'power'], wants: [], hates: [], dream: null, start: null, home: null };
  return env.DB.db.prepare("INSERT INTO owned_residents (user_id, data, seed, rarity, source, perk, temperament, status, acquired, origin, perks) VALUES (?, ?, 1234, 'common', 'daily', NULL, 'threshold', 'collection', ?, ?, NULL) RETURNING id").get(userId, JSON.stringify(record), NOON, `test:${name}`).id;
}
const addPiece = (env, userId, piece) => env.DB.db.prepare('INSERT INTO owned_pieces (user_id, family, fp, rarity, seed, acquired) VALUES (?, ?, ?, ?, ?, ?) RETURNING id').get(userId, piece.family, piece.fp, piece.rarity, piece.seed, NOON).id;
const goodFacts = { asked: 2, met: 2, hates: 0, happy: true, segments: 5, needs: true };

test('filing: service rent from amenities the browser found supplied, counted by the shared rules', async () => {
  const env = makeEnv();
  const { token, user } = (await call(env, 'POST', '/signup', { body: { username: 'servicer', password: PASSWORD } })).body;
  await call(env, 'GET', '/arcology', { token });
  const piece = { family: 'canteen', fp: '1x2', seed: 7, rarity: 'rare' };
  // Run F4: Rare amenities roll one extra requirement by id; five unplaced pieces first give id 6, which rolls one this layout meets
  for (let filler = 0; filler < 5; filler++) addPiece(env, user.id, { family: 'housing', fp: '1x1', seed: filler + 1, rarity: 'common' });
  const id = addPiece(env, user.id, piece);
  assert.deepEqual(ownedGroups([{ id, ...piece }])[0].extra, ['quiet']);
  const [group] = ownedGroups([{ id, ...piece }]);
  const people = [addResident(env, user.id, 'Ada Moss'), addResident(env, user.id, 'Bo Lane')].map(residentKey);
  const homeKey = basicById('home').key;
  const plan = { pieces: [{ key: group.key, cell: [0, 0, 0], rot: 0 }, { key: homeKey, cell: [2, 0, 0], rot: 0 }], residents: { [people[0]]: PIECE_ID_BASE + 1, [people[1]]: PIECE_ID_BASE + 1 }, wires: { connections: [], cuts: [] }, skins: {} };
  const facts = Object.fromEntries(people.map((key) => [key, goodFacts]));
  const file = (working) => call(env, 'POST', '/arcology/file', { token, body: { plan, facts, working } });
  const browser = planServiceRent(plan, [group], people, (pieceId) => pieceId === PIECE_ID_BASE).rent;
  assert.ok(browser > 0);
  const supplied = await file([PIECE_ID_BASE]);
  assert.equal(supplied.status, 200, JSON.stringify(supplied.body));
  assert.equal(supplied.body.capacity.services, browser);
  const dry = await file([]);
  assert.equal(dry.status, 200, JSON.stringify(dry.body));
  assert.equal(dry.body.capacity.services, undefined, 'a canteen without water serves nobody');
});
