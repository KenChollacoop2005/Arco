import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unstable_dev } from 'wrangler';
import { verifyRow, updateSql } from '../../tools/verify-scores.js';
import { badgeSql } from '../../tools/grant-badge.js';
import { signatureChoices } from '../../js/core/playersign.js';
const RELEASE_SHUT = '2026-01-01'; // release window closed, so badge tests start empty

const SERVER = fileURLToPath(new URL('..', import.meta.url)); // wrangler project
const PUZZLES = fileURLToPath(new URL('../../puzzles/', import.meta.url)); // committed daily files
const TEST_DATE = '2026-12-25'; // pinned Eastern date with a committed file, the first under the floor rule (Run M9); earlier pars are exempt
const PEPPER = 'local test pepper'; // never the production secret
const PASSWORD = 'concrete slab 9'; // shared test password
const OLD_FLOOR_PLAYER = '#000-001'; // first account on the re-scoring Worker, kept on the old floor rule

let puzzleServer;
let persistDir;
const workers = {};
let puzzle;
let addressCount = 0;
const nextAddress = () => `10.0.${Math.floor(++addressCount / 250)}.${addressCount % 250}`; // fresh address per sign up

// Local worker on its own D1, with test vars
async function startWorker(name, vars) {
  const dir = join(persistDir, name);
  execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['wrangler', 'd1', 'migrations', 'apply', 'arco', '--local', '--persist-to', dir], { cwd: SERVER, shell: process.platform === 'win32', stdio: 'ignore', env: { ...process.env, CI: '1' } });
  workers[name] = await unstable_dev(join(SERVER, 'src/index.js'), {
    config: join(SERVER, 'wrangler.toml'),
    persistTo: dir,
    vars: { PASSWORD_PEPPER: PEPPER, TEST_DATE, TEST_RELEASE_UNTIL: RELEASE_SHUT, PUZZLE_BASE: `http://127.0.0.1:${puzzleServer.address().port}/`, ...vars },
    logLevel: 'none',
    experimental: { disableExperimentalWarning: true },
  });
}

before(async () => {
  puzzleServer = createServer(async (request, response) => {
    try {
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(await readFile(join(PUZZLES, request.url.replace(/^\/+/, ''))));
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => puzzleServer.listen(0, '127.0.0.1', resolve));
  persistDir = await mkdtemp(join(tmpdir(), 'arco-api-'));
  puzzle = JSON.parse(await readFile(join(PUZZLES, `${TEST_DATE}.json`), 'utf8'));
  await startWorker('ranked', { RESCORE_SUBMITS: 'off' });
});

after(async () => {
  for (const worker of Object.values(workers)) await worker.stop();
  puzzleServer.close();
  await rm(persistDir, { recursive: true, force: true });
});

// JSON request with an optional token and address
async function call(name, method, path, { body, token, address = '10.9.9.9', origin } = {}) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': address };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (origin) headers.Origin = origin;
  const response = await workers[name].fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null, headers: response.headers };
}

const signUp = (name, username, password = PASSWORD) => call(name, 'POST', '/signup', { body: { username, password }, address: nextAddress() });
const percentOf = (points) => Math.round((points / puzzle.par.points) * 100);
const submitPar = (name, token, points = puzzle.par.points, layout = puzzle.par.layout) => call(name, 'POST', '/submit', { token, body: { puzzleId: puzzle.id, layout, points, percent: percentOf(points) } });

test('sign up, sign in, me and sign out', async () => {
  const made = await signUp('ranked', 'Brutalist_Ana');
  assert.equal(made.status, 201);
  assert.match(made.body.user.playerId, /^#\d{3}-\d{3}$/);
  assert.equal(made.body.user.avatar, null, 'default avatar is the grey peg');
  assert.ok(made.body.expires - Date.now() > 59 * 86400000);
  assert.equal((await call('ranked', 'GET', '/me', { token: made.body.token })).body.user.username, 'Brutalist_Ana');
  assert.equal((await signUp('ranked', 'brutalist_ana')).body.error, 'username-taken', 'unique ignoring case');
  assert.equal((await signUp('ranked', 'a')).body.error, 'bad-username');
  assert.equal((await signUp('ranked', 'a b')).body.error, 'bad-username');
  assert.equal((await signUp('ranked', 'Sh1t_Lord')).body.error, 'blocked-username');
  assert.equal((await signUp('ranked', 'short_pass', 'seven77')).body.error, 'bad-password');
  const wrong = await call('ranked', 'POST', '/signin', { body: { username: 'BRUTALIST_ANA', password: 'not it at all' }, address: nextAddress() });
  assert.equal(wrong.status, 401);
  const again = await call('ranked', 'POST', '/signin', { body: { username: 'BRUTALIST_ANA', password: PASSWORD }, address: nextAddress() });
  assert.equal(again.status, 200);
  assert.notEqual(again.body.token, made.body.token);
  assert.equal((await call('ranked', 'POST', '/signout', { token: again.body.token })).status, 200);
  assert.equal((await call('ranked', 'GET', '/me', { token: again.body.token })).status, 401);
  assert.equal((await call('ranked', 'GET', '/me', { token: made.body.token })).status, 200, 'other sessions stay');
});

test('CORS allows only the site and localhost', async () => {
  const site = await call('ranked', 'OPTIONS', '/signin', { origin: 'https://kenchollacoop2005.github.io' });
  assert.equal(site.status, 204);
  assert.equal(site.headers.get('Access-Control-Allow-Origin'), 'https://kenchollacoop2005.github.io');
  assert.equal((await call('ranked', 'OPTIONS', '/signin', { origin: 'http://localhost:8080' })).headers.get('Access-Control-Allow-Origin'), 'http://localhost:8080');
  const other = await call('ranked', 'OPTIONS', '/signin', { origin: 'https://example.com' });
  assert.equal(other.status, 403);
  assert.equal(other.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal((await call('ranked', 'GET', '/health', { origin: 'https://kenchollacoop2005.github.io.evil.com' })).headers.get('Access-Control-Allow-Origin'), null);
});

test('player ids count up and are never reused after a delete', async () => {
  const first = await signUp('ranked', 'id_first');
  const second = await signUp('ranked', 'id_second');
  assert.equal(second.body.user.id, first.body.user.id + 1);
  assert.equal((await submitPar('ranked', second.body.token)).status, 201);
  const refused = await call('ranked', 'POST', '/account/delete', { token: second.body.token, body: { password: 'wrong password' } });
  assert.equal(refused.body.error, 'wrong-password');
  const deleted = await call('ranked', 'POST', '/account/delete', { token: second.body.token, body: { password: PASSWORD } });
  assert.equal(deleted.status, 200);
  assert.equal((await call('ranked', 'GET', '/me', { token: second.body.token })).status, 401, 'sessions gone');
  const board = await call('ranked', 'GET', `/leaderboard?puzzle=${puzzle.id}`);
  assert.ok(!board.body.top.some((row) => row.username === 'id_second'), 'results gone');
  const third = await signUp('ranked', 'id_third');
  assert.equal(third.body.user.id, second.body.user.id + 1, 'the deleted id is skipped');
  const reused = await signUp('ranked', 'id_second');
  assert.equal(reused.status, 201, 'the name is free again');
  assert.equal(reused.body.user.id, third.body.user.id + 1);
});

test('submitting runs the light checks and stores an unverified ranked result', async () => {
  const { body } = await signUp('ranked', 'checker');
  const token = body.token;
  const layout = puzzle.par.layout;
  assert.equal((await call('ranked', 'POST', '/submit', { body: { puzzleId: puzzle.id, layout, points: 94, percent: 100 } })).status, 401);
  assert.equal((await submitPar('ranked', token, puzzle.par.points, { ...layout, pieces: [...layout.pieces, layout.pieces[0]] })).body.error, 'over-count');
  const anchor = puzzle.site.find((instance) => instance.z === 0);
  assert.equal((await submitPar('ranked', token, puzzle.par.points, { ...layout, site: { [anchor.id]: { cell: [5, 5, 0], rot: 0 } } })).body.error, 'anchor-moved');
  assert.equal((await submitPar('ranked', token, puzzle.par.points, { ...layout, pieces: [{ key: 'castle:9x9', cell: [0, 0, 0], rot: 0 }] })).body.error, 'unknown-piece');
  assert.equal((await call('ranked', 'POST', '/submit', { token, body: { puzzleId: puzzle.id, layout, points: 94, percent: 90 } })).body.error, 'bad-score');
  assert.equal((await call('ranked', 'POST', '/submit', { token, body: { puzzleId: 'arco-2026-11-23', layout, points: 94, percent: 100 } })).body.error, 'not-today');
  assert.equal((await call('ranked', 'POST', '/submit', { token, body: { puzzleId: 'arco-test-abc', layout, points: 94, percent: 100 } })).body.error, 'not-today', 'old test mode ids are refused');
  const stored = await submitPar('ranked', token);
  assert.equal(stored.status, 201);
  assert.deepEqual({ ranked: stored.body.ranked, verified: stored.body.verified }, { ranked: true, verified: false });
  assert.equal((await submitPar('ranked', token)).body.error, 'already-submitted', 'one ranked result per player per day');
});

test('a Daily result is filed only on the account that owns the session', async () => {
  const owner = (await signUp('ranked', 'owner_m3')).body;
  const other = (await signUp('ranked', 'other_m3')).body;
  const sent = await call('ranked', 'POST', '/submit', { token: other.token, body: { puzzleId: puzzle.id, layout: puzzle.par.layout, points: 40, percent: percentOf(40), userId: owner.user.id, playerId: owner.user.playerId } });
  assert.equal(sent.status, 201);
  const ownerBoard = await call('ranked', 'GET', `/leaderboard?puzzle=${puzzle.id}`, { token: owner.token });
  assert.equal(ownerBoard.body.mine, null, 'nothing was filed for the account named in the body');
  const otherBoard = await call('ranked', 'GET', `/leaderboard?puzzle=${puzzle.id}`, { token: other.token });
  assert.equal(otherBoard.body.mine.username, 'other_m3');
  assert.equal(otherBoard.body.mine.percent, percentOf(40));
  assert.equal((await submitPar('ranked', owner.token)).status, 201, 'the owner can still file their own');
});

test('a signature is picked once; every account but #000-002 is asked until it picks', async () => {
  await startWorker('signing', { RESCORE_SUBMITS: 'off' });
  const first = (await signUp('signing', 'Sign_One')).body;
  const keeper = (await signUp('signing', 'KenSign')).body;
  assert.equal(keeper.user.playerId, '#000-002');
  assert.equal(first.user.signPrompt, true, 'a new account picks right away');
  assert.equal(keeper.user.signPrompt, false, '#000-002 keeps the first signature');
  assert.equal((await call('signing', 'GET', '/me', { token: first.token })).body.user.signPrompt, true, 'asked again at the next sign in');
  const [choice] = signatureChoices('Sign_One', 3);
  assert.equal((await call('signing', 'POST', '/account/signature', { token: first.token, body: { signature: { ...choice, n: 'Someone Else' } } })).body.error, 'bad-signature');
  assert.equal((await call('signing', 'POST', '/account/signature', { token: keeper.token, body: { signature: signatureChoices('KenSign', 1)[0] } })).body.error, 'signature-kept');
  const saved = await call('signing', 'POST', '/account/signature', { token: first.token, body: { signature: choice } });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.user.signature, choice);
  assert.equal(saved.body.user.signPrompt, false);
  const again = await call('signing', 'POST', '/account/signature', { token: first.token, body: { signature: signatureChoices('Sign_One', 4)[1] } });
  assert.equal(again.body.error, 'signature-kept', 'kept for good');
  assert.deepEqual((await call('signing', 'GET', '/me', { token: first.token })).body.user.signature, choice);
});

test('the leaderboard ranks by percent, ties to the earlier result, and shows your own rank', async () => {
  const before = (await call('ranked', 'GET', `/leaderboard?puzzle=${puzzle.id}`)).body.total;
  const points = [40, 90, 60, 90, 20, 75, 10, 30, 50, 85, 5, 2];
  const players = [];
  for (const [index, score] of points.entries()) {
    const { body } = await signUp('ranked', `board_${index}`);
    assert.equal((await submitPar('ranked', body.token, score)).status, 201);
    players.push({ token: body.token, name: `board_${index}`, percent: percentOf(score) });
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  const last = players[points.indexOf(2)];
  const board = await call('ranked', 'GET', `/leaderboard?puzzle=${puzzle.id}`, { token: last.token });
  assert.equal(board.body.total, before + points.length);
  assert.equal(board.body.top.length, 10);
  const percents = board.body.top.map((row) => row.percent);
  assert.deepEqual(percents, [...percents].sort((first, second) => second - first));
  assert.ok(board.body.top.every((row, index) => row.rank === index + 1 && /^#\d{3}-\d{3}$/.test(row.playerId)));
  // Two players on 96%: board_1 sent first
  const tied = board.body.top.filter((row) => row.username === 'board_1' || row.username === 'board_3').map((row) => row.username);
  assert.deepEqual(tied, ['board_1', 'board_3']);
  assert.deepEqual(board.body.you, { rank: board.body.total, total: board.body.total }, 'the 2% player is last');
  assert.ok(!board.body.top.some((row) => row.you));
  const signedOut = await call('ranked', 'GET', `/leaderboard?puzzle=${puzzle.id}`);
  assert.equal(signedOut.body.you, null);
});

test('sign up and sign in are rate limited per address', async () => {
  const address = '10.200.0.1';
  const codes = [];
  for (let index = 0; index < 6; index++) codes.push((await call('ranked', 'POST', '/signup', { body: { username: `flood_${index}`, password: PASSWORD }, address })).status);
  assert.deepEqual(codes, [201, 201, 201, 201, 201, 429]);
  const signIns = [];
  for (let index = 0; index < 11; index++) signIns.push((await call('ranked', 'POST', '/signin', { body: { username: 'flood_0', password: 'guess guess' }, address: '10.200.0.2' })).status);
  assert.deepEqual(signIns, [...Array(10).fill(401), 429]);
  assert.equal((await call('ranked', 'POST', '/signin', { body: { username: 'flood_0', password: PASSWORD }, address: '10.200.0.3' })).status, 200, 'other addresses unaffected');
});

test('the verify script re-scores a layout and flags a wrong score', () => {
  const row = { id: 7, puzzle_id: puzzle.id, puzzle_date: TEST_DATE, points: puzzle.par.points, percent: 100, layout: JSON.stringify(puzzle.par.layout) };
  const parsed = () => JSON.parse(JSON.stringify(puzzle));
  assert.deepEqual(verifyRow(row, parsed), { id: 7, verified: 1, points: puzzle.par.points, percent: 100, reason: null });
  const inflated = verifyRow({ ...row, points: puzzle.par.points + 20, percent: percentOf(puzzle.par.points + 20) }, parsed);
  assert.equal(inflated.verified, -1);
  assert.equal(inflated.reason, 'score-differs');
  const broken = verifyRow({ ...row, layout: JSON.stringify({ ...puzzle.par.layout, pieces: [...puzzle.par.layout.pieces, puzzle.par.layout.pieces[0]] }) }, parsed);
  assert.equal(broken.verified, -1);
  assert.equal(broken.reason, 'over-count');
  assert.equal(verifyRow({ ...row, puzzle_id: 'arco-2030-01-01', puzzle_date: '2030-01-01' }).reason, 'no-puzzle');
  assert.equal(updateSql([{ id: 7, verified: 1 }, { id: '8; DROP', verified: -1 }]), 'UPDATE results SET verified = 1 WHERE id = 7;\nUPDATE results SET verified = -1 WHERE id = NaN;');
});

test('names like <img> come back as plain text; rename, sync, profile and boards run on local D1', async () => {
  const made = await signUp('ranked', '<img>');
  assert.equal(made.status, 201);
  const token = made.body.token;
  assert.equal(made.body.user.username, '<img>');
  assert.equal((await submitPar('ranked', token)).status, 201);
  const renamed = await call('ranked', 'POST', '/account/username', { token, body: { username: ':D' } });
  assert.equal(renamed.body.user.username, ':D');
  assert.equal((await call('ranked', 'POST', '/account/username', { token, body: { username: '<3' } })).body.error, 'rename-too-soon');
  const board = await call('ranked', 'GET', `/leaderboard?puzzle=${puzzle.id}`, { token });
  assert.ok(board.body.top.some((row) => row.username === ':D'), 'the board shows the new name');
  const id = made.body.user.playerId.slice(1);
  const profile = await call('ranked', 'GET', `/profile?id=${id.replace('-', '')}`);
  assert.equal(profile.status, 200);
  assert.deepEqual([profile.body.username, profile.body.stats.played, profile.body.stats.streak, profile.body.stats.wins, profile.body.recent.length], [':D', 1, 1, 1, 1]);
  for (const kind of ['streak', 'wins', 'average']) assert.equal((await call('ranked', 'GET', `/boards?kind=${kind}`, { token })).status, 200, kind);
  assert.equal((await call('ranked', 'GET', '/boards?kind=streak', { token })).body.you.value, 1);
  const now = Date.now();
  assert.equal((await call('ranked', 'POST', '/sync', { token, body: { collection: [{ id: 'k1', updated: now, data: { family: 'tower' } }], residents: [{ id: '5:Bo', updated: now, data: { name: 'Bo', source: 'infinite', rarity: 'rare' } }] } })).status, 200);
  const synced = (await call('ranked', 'GET', '/sync', { token })).body;
  assert.deepEqual([synced.collection.length, synced.residents[0].data.rarity], [1, 'common']);
  // The badge tool's SQL on the real local engine
  const grant = join(persistDir, 'grant.sql');
  await writeFile(grant, `INSERT INTO badges (id, name, description, art, colour, created) VALUES ('tester', 'Tester', 'd', 'tester', '#000000', 0);
${badgeSql({ player: id, badge: 'tester', note: 'test' })}`);
  execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['wrangler', 'd1', 'execute', 'arco', '--local', '--persist-to', join(persistDir, 'ranked'), '--file', grant], { cwd: SERVER, shell: process.platform === 'win32', stdio: 'ignore', env: { ...process.env, CI: '1' } });
  const badges = (await call('ranked', 'GET', `/profile?id=${id}`)).body.badges;
  assert.deepEqual(badges.map((badge) => [badge.id, badge.showcase]), [['tester', true]]);
});

// Run M10 (Ken): the Worker scores a Daily submission itself under the rules of its date
const myRow = async (name, token) => (await call(name, 'GET', `/leaderboard?puzzle=${puzzle.id}`, { token })).body.mine;

test('the Worker re-scores a Daily: an old-floor account is scored with the old floor rule until Dec 28', async () => {
  await startWorker('rescore', { OLD_FLOOR_ACCOUNTS: OLD_FLOOR_PLAYER });
  const old = (await signUp('rescore', 'rescore_old')).body;
  assert.equal(old.user.playerId, OLD_FLOOR_PLAYER);
  const sent = await submitPar('rescore', old.token);
  assert.equal(sent.status, 201);
  assert.deepEqual({ points: sent.body.points, percent: sent.body.percent, verified: sent.body.verified }, { points: 78, percent: 80, verified: true }, 'the 12-25 par scores 78 on the old rule with a strict Floor N or lower (Run M10A)');
  assert.deepEqual(await myRow('rescore', old.token).then((row) => [row.points, row.percent]), [78, 80]);
});

test('the Worker re-scores a Daily: a tampered score is corrected', async () => {
  const player = (await signUp('rescore', 'rescore_tamper')).body;
  const sent = await submitPar('rescore', player.token, puzzle.par.points + 30);
  assert.equal(sent.status, 201);
  assert.deepEqual({ points: sent.body.points, percent: sent.body.percent, verified: sent.body.verified }, { points: puzzle.par.points, percent: 100, verified: true });
  assert.deepEqual(await myRow('rescore', player.token).then((row) => [row.points, row.percent]), [puzzle.par.points, 100], 'the board shows the Worker score');
});

test('the Worker re-scores a Daily: a true score is stored unchanged', async () => {
  const player = (await signUp('rescore', 'rescore_true')).body;
  const sent = await submitPar('rescore', player.token);
  assert.equal(sent.status, 201);
  assert.deepEqual({ points: sent.body.points, percent: sent.body.percent, verified: sent.body.verified }, { points: puzzle.par.points, percent: 100, verified: true });
  assert.deepEqual(await myRow('rescore', player.token).then((row) => [row.points, row.percent]), [puzzle.par.points, 100]);
});
