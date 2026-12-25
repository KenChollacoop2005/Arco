import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';
import { createD1 } from './d1shim.js';
import { rebuildStatsSql, statsPreviewSql } from '../src/stats.js';
import { verifyRow, updateSql } from '../../tools/verify-scores.js';
import { overrideSql } from '../../tools/stats-override.js';
import { formatPlayerId } from '../../js/core/playerid.js';

const PEPPER = 'local test pepper'; // never the production secret
const PASSWORD = 'concrete slab 9'; // shared test password
const PUZZLE_DIR = new URL('../../puzzles/', import.meta.url); // committed daily files
const PLAYED = [['2026-12-11', 110], ['2026-12-13', 167], ['2026-12-14', 223], ['2026-12-15', 133], ['2026-12-16', 204], ['2026-12-17', 179], ['2026-12-18', 119], ['2026-12-19', 134], ['2026-12-20', 170], ['2026-12-21', 154], ['2026-12-22', 115], ['2026-12-23', 175], ['2026-12-24', 210]]; // [date, percent], shaped like #000-003's live results
const LOW = [['2026-12-22', 60], ['2026-12-23', 80], ['2026-12-24', 90]]; // a player who never reached par

const makeEnv = () => ({ DB: createD1(), PASSWORD_PEPPER: PEPPER, TEST_DATE: '2026-12-25', TEST_RELEASE_UNTIL: '2026-01-01', PUZZLE_BASE: 'http://puzzles/', RESCORE_SUBMITS: 'off' });

let addressCount = 0;
async function call(env, method, path, { body, token } = {}) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': `10.7.0.${++addressCount % 250}` };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await worker.fetch(new Request(`http://worker${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: response.status, body: await response.json() };
}

const signUp = async (env, username) => (await call(env, 'POST', '/signup', { body: { username, password: PASSWORD } })).body.user.id;
const statsRow = (env, userId) => ({ ...env.DB.db.prepare('SELECT * FROM user_stats WHERE user_id = ?').get(userId) });
const resultRows = (env) => env.DB.db.prepare('SELECT * FROM results ORDER BY id').all().map((row) => ({ ...row }));
const resultOn = (env, userId, date) => env.DB.db.prepare('SELECT id FROM results WHERE user_id = ? AND puzzle_date = ?').get(userId, date).id;

// Results straight into the table, stats rebuilt
function addResults(env, userId, rows, layout = '{}') {
  const insert = env.DB.db.prepare('INSERT INTO results (user_id, puzzle_id, puzzle_date, points, percent, layout, submitted, verified, ranked) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1)');
  for (const [date, percent, points = percent] of rows) insert.run(userId, `arco-${date}`, date, points, percent, layout, Date.parse(date));
  env.DB.db.exec(rebuildStatsSql([userId]));
}

async function setUp() {
  const env = makeEnv();
  const ken = await signUp(env, 'override_ken');
  const other = await signUp(env, 'override_other');
  const low = await signUp(env, 'override_low');
  addResults(env, ken, PLAYED);
  addResults(env, other, PLAYED);
  addResults(env, low, LOW);
  return { env, ken, other, low };
}

test('an overridden result counts as par in average and best; its stored score is unchanged', async () => {
  const { env, ken, other, low } = await setUp();
  const before = statsRow(env, ken);
  assert.deepEqual([before.played, before.wins, before.percent_sum, before.best, before.streak], [13, 13, 2093, 223, 12]);
  const stored = resultRows(env);
  const dec24 = resultOn(env, ken, '2026-12-24');
  const preview = { ...env.DB.db.prepare(statsPreviewSql(ken, [dec24])).get() };
  env.DB.db.exec(overrideSql(dec24, ken, 1));
  const after = statsRow(env, ken);
  assert.deepEqual([after.played, after.wins, after.percent_sum, after.average, after.best, after.streak, after.best_streak], [13, 13, 1983, 1983 / 13, 223, 12, 12]);
  assert.deepEqual(preview, after, 'the dry run shows the stats the write makes');
  assert.deepEqual(resultRows(env), stored, 'no stored result changed');
  assert.deepEqual(statsRow(env, other), { ...before, user_id: other }, 'other accounts unchanged');
  // A best below par rises to par when its result is overridden
  const lowBefore = statsRow(env, low);
  env.DB.db.exec(overrideSql(resultOn(env, low, '2026-12-24'), low, 1));
  const lowAfter = statsRow(env, low);
  assert.deepEqual([lowBefore.best, lowBefore.wins, lowBefore.percent_sum], [90, 0, 230]);
  assert.deepEqual([lowAfter.best, lowAfter.wins, lowAfter.percent_sum], [100, 1, 240]);
});

test('the profile reads the override; other days and players show their stored percent', async () => {
  const { env, ken, other } = await setUp();
  env.DB.db.exec(overrideSql(resultOn(env, ken, '2026-12-24'), ken, 1));
  const mine = (await call(env, 'GET', `/profile?id=${encodeURIComponent(formatPlayerId(ken))}`)).body;
  const theirs = (await call(env, 'GET', `/profile?id=${encodeURIComponent(formatPlayerId(other))}`)).body;
  assert.equal(mine.stats.average, 152.5);
  assert.equal(mine.stats.best, 223);
  assert.equal(theirs.stats.average, 161);
  const day = (profile, date) => profile.recent.find((entry) => entry.date === date);
  assert.deepEqual(day(mine, '2026-12-24'), { puzzleId: 'arco-2026-12-24', date: '2026-12-24', points: 210, percent: 100 });
  assert.equal(day(mine, '2026-12-23').percent, 175);
  assert.equal(day(theirs, '2026-12-24').percent, 210);
  // A second rebuild gives the same row
  const added = statsRow(env, ken);
  env.DB.db.exec(rebuildStatsSql([ken]));
  assert.deepEqual(statsRow(env, ken), added);
});

test('verify-scores leaves an overridden result alone and its stats rebuild keeps the override', async () => {
  const { env, ken } = await setUp();
  const puzzle = JSON.parse(readFileSync(new URL('2026-12-25.json', PUZZLE_DIR), 'utf8'));
  env.DB.db.prepare('INSERT INTO results (user_id, puzzle_id, puzzle_date, points, percent, layout, submitted, verified, ranked) VALUES (?, ?, ?, ?, 100, ?, 1, 0, 1)')
    .run(ken, puzzle.id, '2026-12-25', puzzle.par.points, JSON.stringify(puzzle.par.layout));
  env.DB.db.exec(rebuildStatsSql([ken]));
  const dec25 = resultOn(env, ken, '2026-12-25');
  const dec24 = resultOn(env, ken, '2026-12-24');
  const loaded = () => JSON.parse(JSON.stringify(puzzle));
  const row = { ...env.DB.db.prepare('SELECT * FROM results WHERE id = ?').get(dec25) };
  const plain = verifyRow(row, loaded);
  env.DB.db.exec(overrideSql(dec25, ken, 1));
  env.DB.db.exec(overrideSql(dec24, ken, 1));
  assert.deepEqual(verifyRow(row, loaded), plain, 'same verdict with the override');
  assert.equal(plain.verified, 1);
  const stored = resultRows(env).find((entry) => entry.id === dec25);
  // Another result of the same player is flagged: the rebuild drops it and keeps both overrides at par
  const sql = updateSql([{ id: dec25, verified: plain.verified }, { id: resultOn(env, ken, '2026-12-11'), verified: -1 }], resultRows(env));
  assert.ok(!sql.includes('stats_overrides ('), 'verify writes no override');
  env.DB.db.exec(sql);
  const after = statsRow(env, ken);
  assert.deepEqual(resultRows(env).find((entry) => entry.id === dec25), { ...stored, verified: 1 });
  assert.deepEqual([after.played, after.percent_sum, after.best], [13, 2093 - 110 - 210 + 100 + 100, 223]);
});
