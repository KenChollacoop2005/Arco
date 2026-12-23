import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { createD1 } from './d1shim.js';
import { basicById, starterSeed, residentKey, capacityOf, ownedBrickCost, rentOf, ownedGroups } from '../../js/core/arcology.js';
import { functionBricks } from '../../js/core/modfunctions.js';
import { easternMidnightAfter } from '../../js/core/daily.js';
import { variantKey } from '../../js/core/grid.js';
import { pieceVariant, designOf } from '../../js/core/owned.js';
import { normalizeVariant } from '../../js/core/catalog.js';
import { ARCOLOGY_BASE_BRICKS, ARCOLOGY_RENT, PIECE_ID_BASE, PERKS } from '../../js/config.js';
import * as WORKER_CONFIG from '../src/config.js';
import * as SITE_CONFIG from '../../js/config.js';

const PEPPER = 'local test pepper'; // never the production secret
const PASSWORD = 'concrete slab 9'; // shared test password
const NOON = Date.parse('2026-12-03T17:00:00Z'); // Dec 3, midday Eastern
const HOUR_MS = 3600000; // one hour

const makeEnv = () => ({ DB: createD1(), PASSWORD_PEPPER: PEPPER, TEST_NOW: String(NOON), TEST_RELEASE_UNTIL: '2026-01-01', PUZZLE_BASE: 'http://127.0.0.1:1/' });

let addressCount = 0;
async function call(env, method, path, { body, token } = {}) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': `10.4.0.${++addressCount % 250}` };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await worker.fetch(new Request(`http://worker${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: response.status, body: await response.json() };
}
const signUp = async (env, username) => (await call(env, 'POST', '/signup', { body: { username, password: PASSWORD } })).body;

// An owned resident row straight in the table, as a Daily pick would make it
function addResident(env, userId, { rarity = 'common', temperament = 'threshold', status = 'collection', name = 'Ada Moss', perks = null } = {}) {
  const record = { v: 1, id: 'r1', name, sex: 'F', looks: 1234, needs: ['water', 'power'], wants: [], hates: [], dream: null, start: null, home: null };
  return env.DB.db.prepare("INSERT INTO owned_residents (user_id, data, seed, rarity, source, perk, temperament, status, acquired, origin, perks) VALUES (?, ?, 1234, ?, 'daily', NULL, ?, ?, ?, ?, ?) RETURNING id")
    .get(userId, JSON.stringify(record), rarity, temperament, status, NOON, `test:${name}`, perks ? JSON.stringify(perks) : null).id;
}
// Stored perks holding one perk at its lowest values
const onePerk = (id) => ({ v: 1, perks: [{ id, values: Object.fromEntries(Object.entries(PERKS[id].up).map(([stat, [low]]) => [stat, low])) }], prefers: null });
const addPiece = (env, userId, piece) => env.DB.db.prepare('INSERT INTO owned_pieces (user_id, family, fp, rarity, seed, acquired) VALUES (?, ?, ?, ?, ?, ?) RETURNING id').get(userId, piece.family, piece.fp, piece.rarity || 'common', piece.seed, NOON).id;

const at = (entry, index) => ({ key: entry.key, cell: [index, 0, 0], rot: 0 });
const goodFacts = { asked: 2, met: 2, hates: 0, happy: true, segments: 5 };
const badFacts = { asked: 2, met: 0, hates: 0, happy: false, segments: 0 };

test('the Worker mirror reads the same Arcology draft numbers as the site', () => {
  const names = ['ARCOLOGY_RENT', 'RENT_FULL_PERCENT', 'RENT_DROP_PER_POINT', 'RENT_FLOOR_PERCENT', 'RENT_BONUS_PERCENT', 'RENT_LEAST', 'ARCOLOGY_RENT_PERK_STEP', 'ARCOLOGY_RENT_PERK_LIMIT', 'ARCOLOGY_BRICKS_PER_CELL', 'ARCOLOGY_UTILITY_FAMILIES', 'ARCOLOGY_UTILITY_PER_CELL', 'ARCOLOGY_OWNED_PRICE', 'ARCOLOGY_BASE_BRICKS', 'ARCOLOGY_BASIC', 'ARCOLOGY_HALF_SHARE', 'COMMON_DEPART_SHARE', 'COMMON_DEPART_MIN', 'ARCOLOGY_WIRE_BUDGET', 'ARCOLOGY_PUMP_HEAD', 'PERKS', 'PERK_DRAW', 'PERK_SCALE', 'PERK_LUCK_REPEAT', 'AMENITY_FUNCTIONS', 'SPECIAL_MODULES', 'SPECIAL_CHANCE', 'ARCOLOGY_SLOT_DEMAND', 'ARCOLOGY_WATER_SUPPLY', 'ARCOLOGY_POWER_SUPPLY', 'ARCOLOGY_CORE', 'ARCOLOGY_CORE_SUPPLY', 'ARCOLOGY_SOURCE_BRICKS'];
  for (const name of names) assert.deepEqual(WORKER_CONFIG[name], SITE_CONFIG[name], name);
});

test('arcology: made once on the first visit with a seed from the player and the date; the draft survives a reload', async () => {
  const env = makeEnv();
  const { token, user } = await signUp(env, 'builder');
  assert.equal((await call(env, 'GET', '/arcology')).status, 401);
  const first = await call(env, 'GET', '/arcology', { token });
  assert.equal(first.status, 200);
  assert.equal(first.body.arcology.seed, starterSeed(user.id, '2026-12-03'));
  assert.equal(first.body.arcology.draft, null);
  assert.equal(first.body.rules.base, ARCOLOGY_BASE_BRICKS);
  assert.equal(first.body.rules.rent.exotic, ARCOLOGY_RENT.exotic);
  // A day later the seed is the stored one
  env.TEST_NOW = String(NOON + 24 * HOUR_MS);
  assert.equal((await call(env, 'GET', '/arcology', { token })).body.arcology.seed, first.body.arcology.seed);
  const plan = { pieces: [at(basicById('home'), 0)], residents: {}, wires: { connections: [], cuts: [] }, skins: {} };
  assert.equal((await call(env, 'POST', '/arcology/draft', { token, body: { plan } })).status, 200);
  assert.deepEqual((await call(env, 'GET', '/arcology', { token })).body.arcology.draft.pieces, plan.pieces);
  assert.equal((await call(env, 'POST', '/arcology/draft', { token, body: { plan: { pieces: 'no' } } })).body.error, 'bad-plan');
  assert.equal((await call(env, 'POST', '/arcology/seen', { token })).status, 200);
  assert.equal((await call(env, 'GET', '/arcology', { token })).body.arcology.helpSeen, true);
});

test('the Core stays where it was first stored: a draft or filing that moves or drops it is refused; an older Arcology may gain one', async () => {
  const env = makeEnv();
  const { token, user } = await signUp(env, 'corekeeper');
  await call(env, 'GET', '/arcology', { token });
  const plan = (core) => ({ pieces: [at(basicById('home'), 2)], residents: {}, wires: { connections: [], cuts: [] }, skins: {}, ...(core ? { core } : {}) });
  // An Arcology from before the Core: its first plan with a Core is kept wherever the Core went
  env.DB.db.prepare('UPDATE arcologies SET draft = ? WHERE user_id = ?').run(JSON.stringify(plan(null)), user.id);
  assert.equal((await call(env, 'POST', '/arcology/draft', { token, body: { plan: plan([1, -2]) } })).status, 200);
  assert.deepEqual((await call(env, 'GET', '/arcology', { token })).body.arcology.draft.core, [1, -2]);
  assert.equal((await call(env, 'POST', '/arcology/draft', { token, body: { plan: plan([0, 0]) } })).body.error, 'core-moved');
  assert.equal((await call(env, 'POST', '/arcology/draft', { token, body: { plan: plan(null) } })).body.error, 'core-moved');
  assert.equal((await call(env, 'POST', '/arcology/file', { token, body: { plan: plan([0, 0]), facts: {} } })).body.error, 'core-moved');
  assert.equal((await call(env, 'POST', '/arcology/file', { token, body: { plan: plan([1, -2]), facts: {} } })).status, 200);
  assert.equal((await call(env, 'POST', '/arcology/draft', { token, body: { plan: plan([9, 9]) } })).body.error, 'bad-plan', 'off the plinth');
});

test('filing: copies owned, Bricks within capacity (owned pieces included), residents owned and not former, all checked on the server', async () => {
  const env = makeEnv();
  const { token, user } = await signUp(env, 'checker');
  await call(env, 'GET', '/arcology', { token });
  const piece = { family: 'clinic', fp: '1x1', seed: 9 };
  const pieceId = addPiece(env, user.id, piece);
  const owned = { key: variantKey(pieceVariant(piece)) };
  const resident = addResident(env, user.id);
  const gone = addResident(env, user.id, { status: 'former', name: 'Old Hand' });
  const other = (await signUp(env, 'other')).user;
  const theirs = addResident(env, other.id, { name: 'Not Yours' });
  const file = (plan, facts = {}) => call(env, 'POST', '/arcology/file', { token, body: { plan: { wires: { connections: [], cuts: [] }, skins: {}, residents: {}, ...plan }, facts } });
  assert.equal((await file({ pieces: [at(owned, 0), at(owned, 1)] })).body.error, 'over-copies');
  const blocks = Array.from({ length: ARCOLOGY_BASE_BRICKS + 1 }, (unused, index) => at(basicById('block'), index));
  assert.equal((await file({ pieces: blocks })).body.error, 'over-bricks');
  const home = [at(basicById('home'), 0)];
  assert.equal((await file({ pieces: home, residents: { [residentKey(gone)]: PIECE_ID_BASE } })).body.error, 'not-owned');
  assert.equal((await file({ pieces: home, residents: { [residentKey(theirs)]: PIECE_ID_BASE } })).body.error, 'not-owned');
  assert.equal((await file({ pieces: home, residents: { [residentKey(resident)]: PIECE_ID_BASE } })).body.error, 'bad-facts', 'happiness is claimed per deployed resident');
  // Rent from a deployed resident makes room for more pieces; the owned piece uses Bricks by its rarity, moved by its rolled function (Run M1)
  const [ownedGroup] = ownedGroups([{ id: pieceId, ...piece, rarity: 'common' }]);
  assert.equal(ownedGroup.bricks, ownedBrickCost(pieceVariant(piece), 'common'));
  const ownedCost = functionBricks(ownedGroup.fn, ownedGroup.bricks);
  const roomy = Array.from({ length: ARCOLOGY_BASE_BRICKS + ARCOLOGY_RENT.common - basicById('home').bricks - ownedCost }, (unused, index) => at(basicById('block'), index + 1));
  const over = await file({ pieces: [...home, at(owned, 9), ...roomy, at(basicById('block'), 99)], residents: { [residentKey(resident)]: PIECE_ID_BASE } }, { [residentKey(resident)]: goodFacts });
  assert.equal(over.body.error, 'over-bricks', 'the owned piece counts');
  const ok = await file({ pieces: [...home, at(owned, 9), ...roomy], residents: { [residentKey(resident)]: PIECE_ID_BASE } }, { [residentKey(resident)]: goodFacts });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.used, capacityOf(['common']).total);
  assert.deepEqual(ok.body.notices, []);
  const row = env.DB.db.prepare('SELECT status FROM owned_residents WHERE id = ?').get(resident);
  assert.equal(row.status, 'arcology');
  const stored = env.DB.db.prepare('SELECT filed, facts, verified FROM arcologies WHERE user_id = ?').get(user.id);
  assert.equal(stored.verified, 0, 'stored unverified');
  assert.deepEqual(JSON.parse(stored.facts), { [residentKey(resident)]: goodFacts });
  // Ken, Run M6 (restated from half rent): a filing's score sets rent from the next filing on
  const full = { pieces: [...home, at(owned, 9), ...roomy], residents: { [residentKey(resident)]: PIECE_ID_BASE } };
  const meh = { ...goodFacts, happy: false, score: 3 };
  assert.equal((await file(full, { [residentKey(resident)]: meh })).status, 200, 'rent was full at this filing');
  const view = (await call(env, 'GET', '/arcology', { token })).body.arcology;
  assert.deepEqual(view.scores, { [residentKey(resident)]: 3 });
  assert.equal((await file(full, { [residentKey(resident)]: goodFacts })).body.error, 'over-bricks', '70% rent now');
  const cut = ARCOLOGY_RENT.common - rentOf('common', { score: 3 });
  assert.equal(cut, 2, '8 at 70% is 5.6, paid as 6');
  const smaller = { ...full, pieces: full.pieces.slice(0, full.pieces.length - cut) };
  assert.equal((await file(smaller, { [residentKey(resident)]: goodFacts })).status, 200);
  assert.deepEqual((await call(env, 'GET', '/arcology', { token })).body.arcology.scores, { [residentKey(resident)]: 5 }, 'an older filing without a score: worked out from its counts');
  assert.equal((await file(full, { [residentKey(resident)]: goodFacts })).status, 200, 'score 5, full rent again');
  // An unmet dream alone no longer lowers rent: happy is false, the score is still 5
  assert.equal((await file(full, { [residentKey(resident)]: { ...goodFacts, happy: false, dream: false } })).status, 200);
  assert.equal((await file(full, { [residentKey(resident)]: goodFacts })).status, 200, 'still full rent');
  // Taken out on the next filing, back in the Collection
  assert.equal((await file({ pieces: home })).status, 200);
  assert.equal(env.DB.db.prepare('SELECT status FROM owned_residents WHERE id = ?').get(resident).status, 'collection');
});

// Ken, Dec 16: Bricks may go below 0; the draft still saves, filing waits for 0 or more
test('overdraft: a plan 2 Bricks below 0 saves and reloads as it was; filing it is refused until Bricks are back at 0', async () => {
  const env = makeEnv();
  const { token } = await signUp(env, 'overdraft');
  await call(env, 'GET', '/arcology', { token });
  const blocks = Array.from({ length: ARCOLOGY_BASE_BRICKS + 2 }, (unused, index) => ({ key: basicById('block').key, cell: [index % 6 - 3, Math.floor(index / 6) - 2, 0], rot: 0 }));
  const plan = { pieces: blocks, residents: {}, wires: { connections: [], cuts: [] }, skins: {} };
  assert.equal((await call(env, 'POST', '/arcology/draft', { token, body: { plan } })).status, 200, 'saved at -2');
  assert.deepEqual((await call(env, 'GET', '/arcology', { token })).body.arcology.draft.pieces, blocks, 'kept on reload');
  const refused = await call(env, 'POST', '/arcology/file', { token, body: { plan, facts: {} } });
  assert.equal(refused.status, 400);
  assert.equal(refused.body.error, 'over-bricks');
  const level = { ...plan, pieces: blocks.slice(0, ARCOLOGY_BASE_BRICKS) };
  assert.equal((await call(env, 'POST', '/arcology/file', { token, body: { plan: level, facts: {} } })).status, 200, 'files at 0');
});

test('skins: only a saved design of the same family and footprint, from the player\'s own Collection', async () => {
  const env = makeEnv();
  const { token, user } = await signUp(env, 'skinner');
  await call(env, 'GET', '/arcology', { token });
  const piece = { family: 'housing', fp: '1x1', seed: 3 };
  addPiece(env, user.id, piece);
  const design = normalizeVariant({ family: 'housing', fp: '1x1', h: 1, seed: 55, mask: 3, roof: false });
  const id = variantKey(design);
  env.DB.db.prepare("INSERT INTO sync_items (user_id, kind, item_id, updated, deleted, data) VALUES (?, 'collection', ?, 1, 0, ?)").run(user.id, id, JSON.stringify({ ...design, rarity: 'common', saved: 1 }));
  const plain = variantKey(pieceVariant(piece));
  const { skinVariant } = await import('../../js/core/arcology.js');
  const worn = variantKey(skinVariant(pieceVariant(piece), designOf(design)));
  const file = (skins, key) => call(env, 'POST', '/arcology/file', { token, body: { plan: { pieces: [{ key, cell: [0, 0, 0], rot: 0 }], residents: {}, skins }, facts: {} } });
  assert.equal((await file({ [plain]: id }, worn)).status, 200);
  assert.equal((await file({ [plain]: 'housing:1x1:1:999:3:0' }, worn)).body.error, 'bad-skin');
  assert.equal((await file({}, worn)).body.error, 'unknown-piece', 'the worn key needs its skin');
});

test('notices: given on filing, permanent, and the resident leaves at the next midnight Eastern into Former residents', async () => {
  const env = makeEnv();
  const { token, user } = await signUp(env, 'landlord');
  await call(env, 'GET', '/arcology', { token });
  const unhappy = addResident(env, user.id, { name: 'Bo Grey' });
  const fussy = addResident(env, user.id, { rarity: 'rare', temperament: 'perfectly-happy', name: 'Cy Fenn' });
  const plan = { pieces: [at(basicById('home'), 0)], residents: { [residentKey(unhappy)]: PIECE_ID_BASE, [residentKey(fussy)]: PIECE_ID_BASE }, skins: {} };
  const file = (facts, body = plan) => call(env, 'POST', '/arcology/file', { token, body: { plan: body, facts } });
  const first = await file({ [residentKey(unhappy)]: badFacts, [residentKey(fussy)]: { ...goodFacts, happy: false } });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  const midnight = easternMidnightAfter(new Date(NOON));
  assert.deepEqual(first.body.notices, [{ key: residentKey(unhappy), leaves: midnight }, { key: residentKey(fussy), leaves: midnight }]);
  // Better plans later never take a notice back, nor does taking the resident out
  const second = await file({ [residentKey(fussy)]: goodFacts }, { ...plan, residents: { [residentKey(fussy)]: PIECE_ID_BASE } });
  assert.deepEqual(second.body.notices, []);
  const owned = await call(env, 'GET', '/owned', { token });
  assert.ok(owned.body.residents.every((entry) => entry.notice === NOON && entry.leaves === midnight));
  // Just before midnight they are still here; just after, both are former
  env.TEST_NOW = String(midnight - 1);
  assert.equal((await call(env, 'GET', '/arcology', { token })).body.residents.length, 2);
  env.TEST_NOW = String(midnight);
  const after = await call(env, 'GET', '/arcology', { token });
  assert.equal(after.body.residents.length, 0);
  assert.deepEqual(after.body.arcology.filed.residents, {}, 'gone from the filed plans');
  const former = (await call(env, 'GET', '/owned', { token })).body.former;
  assert.deepEqual(former.map((entry) => [entry.record.name, entry.left, entry.notice]), [['Bo Grey', midnight, NOON], ['Cy Fenn', midnight, NOON]]);
  // Former residents can never be deployed again
  assert.equal((await file({ [residentKey(fussy)]: goodFacts }, { ...plan, residents: { [residentKey(fussy)]: PIECE_ID_BASE } })).body.error, 'not-owned');
});

test('a Superintendent turns one notice a filing into a warning, never twice in a row; the columns from 0012 hold it', async () => {
  const env = makeEnv();
  const { token, user } = await signUp(env, 'super');
  await call(env, 'GET', '/arcology', { token });
  const boss = addResident(env, user.id, { rarity: 'landmark', temperament: 'no-hates', name: 'Al Boss', perks: onePerk('superintendent') });
  const first = addResident(env, user.id, { name: 'Bo Grey' });
  const second = addResident(env, user.id, { name: 'Cy Fenn' });
  const plan = { pieces: [at(basicById('home'), 0), at(basicById('home'), 1)], residents: { [residentKey(boss)]: PIECE_ID_BASE + 1, [residentKey(first)]: PIECE_ID_BASE, [residentKey(second)]: PIECE_ID_BASE }, wires: { connections: [], cuts: [] }, skins: {} };
  const facts = { [residentKey(boss)]: goodFacts, [residentKey(first)]: badFacts, [residentKey(second)]: badFacts };
  const filed = await call(env, 'POST', '/arcology/file', { token, body: { plan, facts } });
  assert.equal(filed.status, 200, JSON.stringify(filed.body));
  assert.deepEqual(filed.body.warned, [residentKey(first)]);
  assert.deepEqual(filed.body.notices.map((entry) => entry.key), [residentKey(second)], 'one save per filing');
  assert.equal(env.DB.db.prepare('SELECT warned FROM owned_residents WHERE id = ?').get(first).warned, 1);
  const again = await call(env, 'POST', '/arcology/file', { token, body: { plan: { ...plan, residents: { [residentKey(boss)]: PIECE_ID_BASE + 1, [residentKey(first)]: PIECE_ID_BASE } }, facts: { [residentKey(boss)]: goodFacts, [residentKey(first)]: badFacts } } });
  assert.deepEqual(again.body.notices.map((entry) => entry.key), [residentKey(first)], 'never twice in a row');
  const owned = (await call(env, 'GET', '/owned', { token })).body.residents;
  assert.deepEqual(owned.find((entry) => entry.record.name === 'Al Boss').perks, onePerk('superintendent'));
  assert.equal(owned.find((entry) => entry.record.name === 'Al Boss').temperament, 'no-hates', 'shown for Rare and up');
});

test('deleting the account removes its Arcology', async () => {
  const env = makeEnv();
  const { token, user } = await signUp(env, 'leaver');
  await call(env, 'GET', '/arcology', { token });
  assert.equal((await call(env, 'POST', '/account/delete', { token, body: { password: PASSWORD } })).status, 200);
  assert.equal(env.DB.db.prepare('SELECT COUNT(*) AS count FROM arcologies WHERE user_id = ?').get(user.id).count, 0);
});

test('a draft or filing with the ports from before Run F4E is refused; the same plan with the new ports is kept', async () => {
  const env = makeEnv();
  const { token } = await signUp(env, 'portkeeper');
  await call(env, 'GET', '/arcology', { token });
  const { ps, ...oldHome } = basicById('home').variant;
  const plan = (key, ports) => ({ pieces: [{ key, cell: [0, 2, 0], rot: 0 }], residents: {}, wires: { connections: [], cuts: [] }, skins: {}, ...(ports ? { ports } : {}) });
  assert.equal((await call(env, 'POST', '/arcology/draft', { token, body: { plan: plan(variantKey(oldHome)) } })).body.error, 'old-ports');
  assert.equal((await call(env, 'POST', '/arcology/file', { token, body: { plan: plan(variantKey(oldHome)), facts: {} } })).body.error, 'old-ports');
  const coreLine = { connections: [{ a: { module: 1, index: 5 }, b: { module: PIECE_ID_BASE, index: 0 }, type: 'power' }], cuts: [] };
  assert.equal((await call(env, 'POST', '/arcology/draft', { token, body: { plan: { ...plan(basicById('home').key), wires: coreLine } } })).body.error, 'old-ports', 'a Core line in an unmarked plan');
  assert.equal((await call(env, 'POST', '/arcology/draft', { token, body: { plan: plan(basicById('home').key, SITE_CONFIG.ARCOLOGY_PLAN_PORTS) } })).status, 200);
  assert.equal((await call(env, 'GET', '/arcology', { token })).body.arcology.draft.ports, SITE_CONFIG.ARCOLOGY_PLAN_PORTS);
});
