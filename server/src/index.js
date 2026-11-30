import {
  SITE_ORIGIN, LOCAL_ORIGIN, MAX_BODY_BYTES, MAX_LAYOUT_BYTES, USERNAME_PATTERN, PASSWORD_MIN, PASSWORD_MAX,
  SESSION_DAYS, DAY_MS, LEADERBOARD_TOP, VERIFIED, PUZZLE_CACHE_S,
} from './config.js';
import { newSalt, newToken, hashPassword, checkPassword, tokenKey } from './auth.js';
import { blockedName } from './blocklist.js';
import { allowAttempt, pruneLimits } from './ratelimit.js';
import { lightProblems, shapeProblems } from './checks.js';
import { formatPlayerId } from '../../js/core/playerid.js';
import { easternDate, dailyId, parsePuzzle, TEST_PREFIX } from '../../js/core/daily.js';

const DUMMY_SALT = '00000000000000000000000000000000'; // hashed for unknown names, keeps timing even
const DUMMY_HASH = 'pbkdf2-sha256$10000$00'; // never matches

class Refusal extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

// CORS headers for an allowed origin, else none
function corsFor(request) {
  const origin = request.headers.get('Origin');
  if (!origin || (origin !== SITE_ORIGIN && !LOCAL_ORIGIN.test(origin))) return {};
  return { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
}

const reply = (body, status, cors) => Response.json(body, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });

async function readBody(request) {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new Refusal(413, 'too-large');
  try {
    const body = JSON.parse(text);
    if (body && typeof body === 'object') return body;
  } catch {
    // falls through to the refusal
  }
  throw new Refusal(400, 'bad-json');
}

const addressOf = (request) => request.headers.get('CF-Connecting-IP') || 'local';
const today = (env) => env.TEST_DATE || easternDate(new Date());
const testMode = (env) => env.DAILY_TEST_MODE === '1';

function pepperOf(env) {
  if (!env.PASSWORD_PEPPER) throw new Refusal(500, 'not-set-up');
  return env.PASSWORD_PEPPER;
}

// Public view of a user row
const userView = (row) => ({ id: row.id, playerId: formatPlayerId(row.id), username: row.username, avatar: row.avatar ? JSON.parse(row.avatar) : null, created: row.created });

// Signed in user from the bearer token, or null
async function sessionUser(request, env) {
  const header = request.headers.get('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return null;
  const row = await env.DB.prepare('SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token = ?1 AND sessions.expires > ?2')
    .bind(await tokenKey(token), Date.now()).first();
  return row || null;
}

async function needUser(request, env) {
  const user = await sessionUser(request, env);
  if (!user) throw new Refusal(401, 'signed-out');
  return user;
}

// New session row; the token goes back once
async function startSession(env, userId) {
  const token = newToken();
  const expires = Date.now() + SESSION_DAYS * DAY_MS;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1 AND expires <= ?2').bind(userId, Date.now()),
    env.DB.prepare('INSERT INTO sessions (token, user_id, expires) VALUES (?1, ?2, ?3)').bind(await tokenKey(token), userId, expires),
  ]);
  return { token, expires };
}

function credentials(body) {
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  return { username, password };
}

async function signUp(request, env) {
  const body = await readBody(request);
  const pepper = pepperOf(env);
  if (!(await allowAttempt(env.DB, 'signup', addressOf(request)))) throw new Refusal(429, 'too-many');
  const { username, password } = credentials(body);
  if (!USERNAME_PATTERN.test(username)) throw new Refusal(400, 'bad-username');
  if (blockedName(username)) throw new Refusal(400, 'blocked-username');
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) throw new Refusal(400, 'bad-password');
  const taken = await env.DB.prepare('SELECT id FROM users WHERE username_key = ?1').bind(username.toLowerCase()).first();
  if (taken) throw new Refusal(409, 'username-taken');
  const salt = newSalt();
  const hash = await hashPassword(password, salt, pepper);
  let row;
  try {
    row = await env.DB.prepare('INSERT INTO users (username, username_key, salt, password_hash, avatar, created) VALUES (?1, ?2, ?3, ?4, NULL, ?5) RETURNING *')
      .bind(username, username.toLowerCase(), salt, hash, Date.now()).first();
  } catch {
    throw new Refusal(409, 'username-taken');
  }
  await pruneLimits(env.DB);
  return { status: 201, body: { ...(await startSession(env, row.id)), user: userView(row) } };
}

async function signIn(request, env) {
  const body = await readBody(request);
  const pepper = pepperOf(env);
  if (!(await allowAttempt(env.DB, 'signin', addressOf(request)))) throw new Refusal(429, 'too-many');
  const { username, password } = credentials(body);
  const row = USERNAME_PATTERN.test(username) ? await env.DB.prepare('SELECT * FROM users WHERE username_key = ?1').bind(username.toLowerCase()).first() : null;
  const ok = await checkPassword(password.slice(0, PASSWORD_MAX), row ? row.salt : DUMMY_SALT, row ? row.password_hash : DUMMY_HASH, pepper);
  if (!row || !ok) throw new Refusal(401, 'wrong-login');
  return { status: 200, body: { ...(await startSession(env, row.id)), user: userView(row) } };
}

async function signOut(request, env) {
  const header = request.headers.get('Authorization') || '';
  if (header.startsWith('Bearer ')) await env.DB.prepare('DELETE FROM sessions WHERE token = ?1').bind(await tokenKey(header.slice(7))).run();
  return { status: 200, body: { ok: true } };
}

async function deleteAccount(request, env) {
  const user = await needUser(request, env);
  const body = await readBody(request);
  if (!(await allowAttempt(env.DB, 'signin', addressOf(request)))) throw new Refusal(429, 'too-many');
  const password = typeof body.password === 'string' ? body.password.slice(0, PASSWORD_MAX) : '';
  if (!(await checkPassword(password, user.salt, user.password_hash, pepperOf(env)))) throw new Refusal(401, 'wrong-password');
  // One batch, so a failure leaves nothing half deleted
  await env.DB.batch(['sessions', 'results', 'collections', 'residents', 'users'].map((table) =>
    env.DB.prepare(`DELETE FROM ${table} WHERE ${table === 'users' ? 'id' : 'user_id'} = ?1`).bind(user.id)));
  return { status: 200, body: { ok: true } };
}

// Today's daily file from the site, cached at the edge
async function loadPuzzle(env, date) {
  const response = await fetch(`${env.PUZZLE_BASE}${date}.json`, { cf: { cacheTtl: PUZZLE_CACHE_S, cacheEverything: true } });
  if (!response.ok) return null;
  return parsePuzzle(await response.text());
}

async function submit(request, env) {
  const user = await needUser(request, env);
  const body = await readBody(request);
  const { puzzleId, layout, points, percent } = body;
  const date = today(env);
  const layoutText = JSON.stringify(layout ?? null);
  if (layoutText.length > MAX_LAYOUT_BYTES) throw new Refusal(413, 'too-large');
  if (!Number.isInteger(points) || !Number.isInteger(percent)) throw new Refusal(400, 'bad-score');
  const testPuzzle = typeof puzzleId === 'string' && puzzleId.startsWith(TEST_PREFIX);
  let problems;
  if (testPuzzle) {
    // Test puzzles are made in the browser: shape only, never ranked
    if (!testMode(env)) throw new Refusal(400, 'unranked-puzzle');
    problems = shapeProblems(layout);
  } else {
    if (puzzleId !== dailyId(date)) throw new Refusal(400, 'not-today');
    const puzzle = await loadPuzzle(env, date);
    if (!puzzle || puzzle.id !== puzzleId) throw new Refusal(404, 'no-puzzle');
    problems = lightProblems(puzzle, layout, { points, percent });
  }
  if (problems.length > 0) throw new Refusal(400, problems[0]);
  const ranked = testPuzzle || testMode(env) ? 0 : 1;
  try {
    const row = await env.DB.prepare('INSERT INTO results (user_id, puzzle_id, puzzle_date, points, percent, layout, submitted, verified, ranked) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9) RETURNING id')
      .bind(user.id, puzzleId, date, points, percent, layoutText, Date.now(), VERIFIED.unchecked, ranked).first();
    return { status: 201, body: { id: row.id, ranked: ranked === 1, verified: false } };
  } catch {
    throw new Refusal(409, 'already-submitted');
  }
}

// Top rows by percent, ties to the earlier submission, plus your own rank
async function leaderboard(request, env) {
  const url = new URL(request.url);
  const puzzleId = url.searchParams.get('puzzle') || dailyId(today(env));
  const user = await sessionUser(request, env);
  const ranked = testMode(env) ? 0 : 1;
  const { results } = await env.DB.prepare(
    `WITH best AS (
       SELECT user_id, points, percent, submitted, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY percent DESC, submitted ASC) AS pick
       FROM results WHERE puzzle_id = ?1 AND ranked = ?2 AND verified >= 0
     ), board AS (
       SELECT user_id, points, percent, submitted, ROW_NUMBER() OVER (ORDER BY percent DESC, submitted ASC, user_id ASC) AS place, COUNT(*) OVER () AS total
       FROM best WHERE pick = 1
     )
     SELECT board.place, board.total, board.points, board.percent, board.user_id, users.username
     FROM board JOIN users ON users.id = board.user_id
     WHERE board.place <= ?3 OR board.user_id = ?4 ORDER BY board.place`,
  ).bind(puzzleId, ranked, LEADERBOARD_TOP, user ? user.id : 0).all();
  const row = (entry) => ({ rank: entry.place, username: entry.username, playerId: formatPlayerId(entry.user_id), points: entry.points, percent: entry.percent, you: !!user && entry.user_id === user.id });
  const total = results.length > 0 ? results[0].total : 0;
  const own = user ? results.find((entry) => entry.user_id === user.id) : null;
  return { status: 200, body: { puzzleId, total, top: results.filter((entry) => entry.place <= LEADERBOARD_TOP).map(row), you: own ? { rank: own.place, total } : null } };
}

const ROUTES = {
  'POST /signup': signUp,
  'POST /signin': signIn,
  'POST /signout': signOut,
  'POST /account/delete': deleteAccount,
  'GET /me': async (request, env) => ({ status: 200, body: { user: userView(await needUser(request, env)) } }),
  'POST /submit': submit,
  'GET /leaderboard': leaderboard,
  'GET /health': async () => ({ status: 200, body: { ok: true } }),
};

export default {
  async fetch(request, env) {
    const cors = corsFor(request);
    if (request.method === 'OPTIONS') return new Response(null, { status: cors['Access-Control-Allow-Origin'] ? 204 : 403, headers: cors });
    const handler = ROUTES[`${request.method} ${new URL(request.url).pathname}`];
    if (!handler) return reply({ error: 'not-found' }, 404, cors);
    try {
      const { status, body } = await handler(request, env);
      return reply(body, status, cors);
    } catch (error) {
      if (error instanceof Refusal) return reply({ error: error.code }, error.status, cors);
      console.error(error);
      return reply({ error: 'server' }, 500, cors);
    }
  },
};
