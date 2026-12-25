import {
  SITE_ORIGIN, LOCAL_ORIGIN, MAX_BODY_BYTES, MAX_LAYOUT_BYTES, PASSWORD_MIN, PASSWORD_MAX,
  SESSION_DAYS, DAY_MS, LEADERBOARD_TOP, VERIFIED, RESCORE_SETTING, RESCORE_MODES, PUZZLE_CACHE_S, RENAME_WAIT_MS,
  SYNC_KINDS, SYNC_BODY_BYTES, SYNC_TOMBSTONE_DAYS, SHOWCASE_MAX, ALL_TIME_BOARDS, PASSWORD_TICKET_MS, AVATAR_NAME_MAX, AVATAR_LOOKS_MAX, FRAMED_RARITIES,
  FRIENDS_MAX, BOARD_OFFSET_MAX, RELEASE_BADGE, RELEASE_BADGE_UNTIL, MAKEOVER_BADGE, MAKEOVER_CLOSED, RECOVER_TICKET_MS,
  FEEDBACK_MAX, FEEDBACK_KINDS, FEEDBACK_TAB, FEEDBACK_VERSION, ERROR_KIND, OWNED_CAPS, ARCOLOGY_PLAN_BYTES, ARCOLOGY_OWNED_PRICE,
} from './config.js';
import { rollRewards, rewardView, cleanHappiness, DELIVERY_CHOICE } from '../../js/core/rewards.js';
import { NEIGHBOUR_POOL_SQL, OWNED_RESIDENTS_SQL, OWNED_PIECES_SQL, OPEN_DELIVERIES_SQL, OWNED_COUNTS_SQL, INSERT_RESIDENT_SQL, GRANT_DELIVERY_SQL, DELIVERY_OF_SQL, INSERT_PIECE_SQL, ownedResidentView, pieceView, deliveryView, offerRecords, offerRow, rewardOrigin } from './owned.js';
import { layoutHomeFamily } from '../../js/core/puzzlehome.js';
import { neighbourPool } from '../../js/core/nextto.js';
import { newSalt, newToken, hashPassword, checkPassword, tokenKey, passwordTicket, ticketOk, newRecoveryCode, recoverTicket, recoverTicketOk } from './auth.js';
import { normalizeRecovery, groupRecovery } from '../../js/core/recovery.js';
import { cleanPlan, cleanFacts, planProblems, filingOutcome, capacityOf, basicPieces, skinsOk, pieceSkinsOk, planSkinIds, ownedGroups, makeoverPlaced, withoutLegacy, newLooksKept } from '../../js/core/arcology.js';
import { oldPorts } from '../../js/core/portmigrate.js';
import { ARCOLOGY_SQL, NEW_ARCOLOGY_SQL, LEAVING_SQL, LIVE_RESIDENTS_SQL, DESIGNS_SQL, newArcology, arcologyView, designsOf, filingContext, idsOf, arcologyLuck, skinIdsOf, coreKept } from './arcology.js';
import { blockedName } from './blocklist.js';
import { DISCOVERIES_SQL, FOUND_SQL, MISSED_SQL, cropsView, gardenCheck, storedPlan, claimOutcome, lockSeedlings } from './farming.js';
import { stampGardens } from '../../js/core/garden.js';
import { allowAttempt, pruneLimits } from './ratelimit.js';
import { lightProblems, rescoreDaily } from './checks.js';
import { planSync, itemView, SYNCED_ROW_SQL } from './sync.js';
import { ADD_RESULT_SQL, rebuildStatsSql, STATS_SQL, RECENT_SQL, BADGES_SQL, badgesJsonSql, boardStatements, BOARD_TOP, statsView, orderBadges, firstBadge, showcaseBadges, avatarOf, badgeStyle, boardView, releaseOpen, GRANT_BADGE_SQL, badgeAllowed } from './stats.js';
import { formatPlayerId, parsePlayerId } from '../../js/core/playerid.js';
import { PUZZLE_BASE_HEADER, OLD_FLOOR_SETTING } from '../../js/config.js';
import { floorRuleOn } from '../../js/core/residents.js';
import { usernameProblem, usernameKey } from '../../js/core/username.js';
import { cleanChoice, needsSignature } from '../../js/core/playersign.js';
import { easternDate, dailyId, parsePuzzle, rankedDailyDate, easternMidnightAfter } from '../../js/core/daily.js';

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
  return { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': `Content-Type, Authorization, ${PUZZLE_BASE_HEADER}`, 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
}

const reply = (body, status, cors) => Response.json(body, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });

async function readBody(request, limit = MAX_BODY_BYTES) {
  const text = await request.text();
  if (text.length > limit) throw new Refusal(413, 'too-large');
  try {
    const body = JSON.parse(text);
    if (body && typeof body === 'object') return body;
  } catch {
    // falls through to the refusal
  }
  throw new Refusal(400, 'bad-json');
}

const addressOf = (request) => request.headers.get('CF-Connecting-IP') || 'local';
const TEST_NOON_UTC = 'T17:00:00Z'; // pinned test date reads as midday Eastern
const nowOf = (env) => new Date(env.TEST_NOW ? Number(env.TEST_NOW) : env.TEST_DATE ? Date.parse(env.TEST_DATE + TEST_NOON_UTC) : Date.now());
const today = (env) => easternDate(nowOf(env));
const dayBefore = (date) => new Date(Date.parse(date + 'T00:00:00Z') - DAY_MS).toISOString().slice(0, 10);

function pepperOf(env) {
  if (!env.PASSWORD_PEPPER) throw new Refusal(500, 'not-set-up');
  return env.PASSWORD_PEPPER;
}

// Public view of a user row
// Accounts on the old floor rule: Worker setting of player ids; floorRuleOn ends it at OLD_FLOOR_UNTIL
export const oldFloorIds = (env) => new Set(String(env[OLD_FLOOR_SETTING] ?? '').split(/[\s,]+/).map(parsePlayerId).filter(Number.isInteger));
export const oldFloorListed = (env, userId) => oldFloorIds(env).has(userId);
// Floor rule for an account's Arcology today
export const arcologyFloorRule = (env, userId) => floorRuleOn(oldFloorListed(env, userId), today(env));

const userView = (row, env = {}) => ({ id: row.id, playerId: formatPlayerId(row.id), username: row.username, avatar: row.avatar ? JSON.parse(row.avatar) : null, created: row.created, renameAfter: row.username_changed ? row.username_changed + RENAME_WAIT_MS : 0, hasRecovery: !!row.recovery_hash, tutorialSeen: !!row.tutorial_seen, settings: settingsOf(row.settings), signature: row.signature ? JSON.parse(row.signature) : null, signPrompt: needsSignature(row), oldFloor: oldFloorListed(env, row.id) });

// Ticket to make a first recovery code
const recoveryOffer = async (row, pepper) => (row.recovery_hash ? {} : { recoveryTicket: await passwordTicket(row, Date.now() + PASSWORD_TICKET_MS, pepper) });

function bearer(request) {
  const header = request.headers.get('Authorization') || '';
  return header.startsWith('Bearer ') ? header.slice(7) : '';
}

// Signed in user from the bearer token, or null
async function sessionUser(request, env) {
  const token = bearer(request);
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

function checkUsername(username) {
  const problem = usernameProblem(username);
  if (problem) throw new Refusal(400, problem);
  if (blockedName(username)) throw new Refusal(400, 'blocked-username');
}

function checkNewPassword(password) {
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) throw new Refusal(400, 'bad-password');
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
  checkUsername(username);
  checkNewPassword(password);
  const taken = await env.DB.prepare('SELECT id FROM users WHERE username_key = ?1').bind(usernameKey(username)).first();
  if (taken) throw new Refusal(409, 'username-taken');
  const salt = newSalt();
  const hash = await hashPassword(password, salt, pepper);
  let row;
  try {
    row = await env.DB.prepare('INSERT INTO users (username, username_key, salt, password_hash, avatar, created) VALUES (?1, ?2, ?3, ?4, NULL, ?5) RETURNING *')
      .bind(username, usernameKey(username), salt, hash, nowOf(env).getTime()).first();
  } catch {
    throw new Refusal(409, 'username-taken');
  }
  // Players who join in the release window get the Groundbreaker badge
  if (releaseOpen(env.TEST_RELEASE_UNTIL ?? RELEASE_BADGE_UNTIL, today(env)) && badgeAllowed(RELEASE_BADGE, row.id)) await env.DB.prepare(GRANT_BADGE_SQL).bind(row.id, nowOf(env).getTime(), RELEASE_BADGE).run();
  await pruneLimits(env.DB);
  return { status: 201, body: { ...(await startSession(env, row.id)), user: userView(row, env), ...(await recoveryOffer(row, pepper)) } };
}

async function signIn(request, env) {
  const body = await readBody(request);
  const pepper = pepperOf(env);
  if (!(await allowAttempt(env.DB, 'signin', addressOf(request)))) throw new Refusal(429, 'too-many');
  const { username, password } = credentials(body);
  const row = usernameProblem(username) ? null : await env.DB.prepare('SELECT * FROM users WHERE username_key = ?1').bind(usernameKey(username)).first();
  const ok = await checkPassword(password.slice(0, PASSWORD_MAX), row ? row.salt : DUMMY_SALT, row ? row.password_hash : DUMMY_HASH, pepper);
  if (!row || !ok) throw new Refusal(401, 'wrong-login');
  return { status: 200, body: { ...(await startSession(env, row.id)), user: userView(row, env), ...(await recoveryOffer(row, pepper)) } };
}

// New recovery code for a password ticket, stored hashed
async function newRecovery(request, env) {
  const user = await needUser(request, env);
  const body = await readBody(request);
  const pepper = pepperOf(env);
  if (!(await ticketOk(user, body.ticket, pepper))) throw new Refusal(401, 'bad-ticket');
  const code = newRecoveryCode();
  const salt = newSalt();
  const hash = await hashPassword(code, salt, pepper);
  await env.DB.prepare('UPDATE users SET recovery_salt = ?1, recovery_hash = ?2 WHERE id = ?3').bind(salt, hash, user.id).run();
  return { status: 200, body: { code: groupRecovery(code) } };
}

// Forgot password, step one: the code buys a ticket
async function checkRecovery(request, env) {
  const body = await readBody(request);
  const pepper = pepperOf(env);
  if (!(await allowAttempt(env.DB, 'recover', addressOf(request)))) throw new Refusal(429, 'too-many');
  const { username } = credentials(body);
  const code = normalizeRecovery(body.code);
  const row = usernameProblem(username) ? null : await env.DB.prepare('SELECT * FROM users WHERE username_key = ?1').bind(usernameKey(username)).first();
  const known = row && row.recovery_hash;
  const ok = await checkPassword(code, known ? row.recovery_salt : DUMMY_SALT, known ? row.recovery_hash : DUMMY_HASH, pepper);
  if (!known || !code || !ok) throw new Refusal(401, 'wrong-recovery');
  return { status: 200, body: { ticket: await recoverTicket(row, Date.now() + RECOVER_TICKET_MS, pepper) } };
}

// Step two: new password, code burned, sessions ended
async function recoverAccount(request, env) {
  const body = await readBody(request);
  const pepper = pepperOf(env);
  const { username } = credentials(body);
  const next = typeof body.password === 'string' ? body.password : '';
  const row = usernameProblem(username) ? null : await env.DB.prepare('SELECT * FROM users WHERE username_key = ?1').bind(usernameKey(username)).first();
  if (!row || !(await recoverTicketOk(row, body.ticket, pepper))) throw new Refusal(401, 'bad-ticket');
  checkNewPassword(next);
  const salt = newSalt();
  const hash = await hashPassword(next, salt, pepper);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET salt = ?1, password_hash = ?2, recovery_salt = NULL, recovery_hash = NULL WHERE id = ?3').bind(salt, hash, row.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(row.id),
  ]);
  const fresh = { ...row, salt, password_hash: hash, recovery_salt: null, recovery_hash: null };
  return { status: 200, body: { ...(await startSession(env, row.id)), user: userView(fresh, env), ...(await recoveryOffer(fresh, pepper)) } };
}

async function signOut(request, env) {
  const token = bearer(request);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token = ?1').bind(await tokenKey(token)).run();
  return { status: 200, body: { ok: true } };
}

// New username at most once a day; the old one is free at once
async function changeUsername(request, env) {
  const user = await needUser(request, env);
  const { username } = credentials(await readBody(request));
  const now = Date.now();
  if (user.username_changed && now < user.username_changed + RENAME_WAIT_MS) throw new Refusal(429, 'rename-too-soon');
  checkUsername(username);
  const taken = await env.DB.prepare('SELECT id FROM users WHERE username_key = ?1 AND id <> ?2').bind(usernameKey(username), user.id).first();
  if (taken) throw new Refusal(409, 'username-taken');
  let row;
  try {
    row = await env.DB.prepare('UPDATE users SET username = ?1, username_key = ?2, username_changed = ?3 WHERE id = ?4 RETURNING *').bind(username, usernameKey(username), now, user.id).first();
  } catch {
    throw new Refusal(409, 'username-taken');
  }
  return { status: 200, body: { user: userView(row, env) } };
}

// Password change step one: buys a ticket
async function checkCurrentPassword(request, env) {
  const user = await needUser(request, env);
  const body = await readBody(request);
  const pepper = pepperOf(env);
  if (!(await allowAttempt(env.DB, 'signin', addressOf(request)))) throw new Refusal(429, 'too-many');
  const current = typeof body.password === 'string' ? body.password.slice(0, PASSWORD_MAX) : '';
  if (!(await checkPassword(current, user.salt, user.password_hash, pepper))) throw new Refusal(401, 'wrong-password');
  return { status: 200, body: { ticket: await passwordTicket(user, Date.now() + PASSWORD_TICKET_MS, pepper) } };
}

// Step two: a live ticket and the new password; every other session ends
async function changePassword(request, env) {
  const user = await needUser(request, env);
  const body = await readBody(request);
  const pepper = pepperOf(env);
  const next = typeof body.next === 'string' ? body.next : '';
  if (!(await ticketOk(user, body.ticket, pepper))) throw new Refusal(401, 'bad-ticket');
  checkNewPassword(next);
  const salt = newSalt();
  const hash = await hashPassword(next, salt, pepper);
  const keep = await tokenKey(bearer(request));
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET salt = ?1, password_hash = ?2 WHERE id = ?3').bind(salt, hash, user.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1 AND token <> ?2').bind(user.id, keep),
  ]);
  return { status: 200, body: { ok: true } };
}

async function deleteAccount(request, env) {
  const user = await needUser(request, env);
  const body = await readBody(request);
  if (!(await allowAttempt(env.DB, 'signin', addressOf(request)))) throw new Refusal(429, 'too-many');
  const password = typeof body.password === 'string' ? body.password.slice(0, PASSWORD_MAX) : '';
  if (!(await checkPassword(password, user.salt, user.password_hash, pepperOf(env)))) throw new Refusal(401, 'wrong-password');
  // One batch, so a failure leaves nothing half deleted
  await env.DB.batch([
    env.DB.prepare('DELETE FROM stats_overrides WHERE result_id IN (SELECT id FROM results WHERE user_id = ?1)').bind(user.id),
    ...['sessions', 'results', 'user_stats', 'sync_items', 'user_badges', 'owned_residents', 'owned_pieces', 'deliveries', 'daily_rewards', 'reward_picks', 'arcologies', 'crop_discoveries', 'users'].map((table) =>
      env.DB.prepare(`DELETE FROM ${table} WHERE ${table === 'users' ? 'id' : 'user_id'} = ?1`).bind(user.id)),
    env.DB.prepare('DELETE FROM friends WHERE user_id = ?1 OR friend_id = ?1').bind(user.id),
    env.DB.prepare('UPDATE feedback SET user_id = NULL WHERE user_id = ?1').bind(user.id),
  ]);
  return { status: 200, body: { ok: true } };
}

// How to play seen on the account
// Game settings on the account: known names only, each true or false
const ACCOUNT_SETTINGS = ['onscreenControls', 'firstDailySeen']; // settings the account keeps
function settingsOf(text) {
  try {
    const stored = text ? JSON.parse(text) : {};
    return Object.fromEntries(ACCOUNT_SETTINGS.filter((name) => typeof stored[name] === 'boolean').map((name) => [name, stored[name]]));
  } catch {
    return {};
  }
}
async function saveSettings(request, env) {
  const user = await needUser(request, env);
  const { settings } = await readBody(request);
  if (!settings || typeof settings !== 'object' || Object.entries(settings).some(([name, value]) => !ACCOUNT_SETTINGS.includes(name) || typeof value !== 'boolean')) return { status: 400, body: { error: 'bad-settings' } };
  const current = await env.DB.prepare('SELECT settings FROM users WHERE id = ?1').bind(user.id).first();
  const next = { ...settingsOf(current && current.settings), ...settings };
  const row = await env.DB.prepare('UPDATE users SET settings = ?1 WHERE id = ?2 RETURNING *').bind(JSON.stringify(next), user.id).first();
  return { status: 200, body: { user: userView(row, env) } };
}

// The player's signature, picked once and kept for good
async function saveSignature(request, env) {
  const user = await needUser(request, env);
  const { signature } = await readBody(request);
  const choice = cleanChoice(signature, user.username);
  if (!choice) return { status: 400, body: { error: 'bad-signature' } };
  if (!needsSignature(user)) return { status: 409, body: { error: 'signature-kept' } };
  const row = await env.DB.prepare('UPDATE users SET signature = ?1 WHERE id = ?2 AND signature IS NULL RETURNING *').bind(JSON.stringify(choice), user.id).first();
  if (!row) return { status: 409, body: { error: 'signature-kept' } };
  return { status: 200, body: { user: userView(row, env) } };
}

async function tutorialSeen(request, env) {
  const user = await needUser(request, env);
  const row = await env.DB.prepare('UPDATE users SET tutorial_seen = 1 WHERE id = ?1 RETURNING *').bind(user.id).first();
  return { status: 200, body: { user: userView(row, env) } };
}

// A bug report, idea or error report; signed in or not, rate limited per address
async function sendFeedback(request, env) {
  const body = await readBody(request);
  const automatic = body.kind === ERROR_KIND;
  // Error reports count apart, so they never use up a player's reports
  if (!(await allowAttempt(env.DB, automatic ? ERROR_KIND : 'feedback', addressOf(request)))) throw new Refusal(429, 'too-many');
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text || text.length > FEEDBACK_MAX) throw new Refusal(400, 'bad-feedback');
  if (!FEEDBACK_KINDS.includes(body.kind)) throw new Refusal(400, 'bad-feedback');
  const tab = typeof body.tab === 'string' && FEEDBACK_TAB.test(body.tab) ? body.tab : 'unknown';
  const version = typeof body.version === 'string' && FEEDBACK_VERSION.test(body.version) ? body.version : 'unknown';
  const user = automatic ? null : await sessionUser(request, env);
  await env.DB.prepare('INSERT INTO feedback (user_id, kind, body, tab, version, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
    .bind(user ? user.id : null, body.kind, text, tab, version, Date.now()).run();
  return { status: 201, body: { ok: true } };
}

// Dev only: a local page's own daily folder, so any local server and port works
export function localPuzzleBase(request, env) {
  if (env.LOCAL_PUZZLES !== '1') return null;
  try {
    const url = new URL(request.headers.get(PUZZLE_BASE_HEADER) || '');
    return LOCAL_ORIGIN.test(url.origin) && url.pathname.endsWith('/puzzles/') && !url.search && !url.hash ? url.href : null;
  } catch {
    return null;
  }
}

// Today's daily file from the site, cached at the edge
async function loadPuzzle(env, date, request) {
  const base = localPuzzleBase(request, env) || env.PUZZLE_BASE;
  const response = await fetch(`${base}${date}.json`, { cf: { cacheTtl: PUZZLE_CACHE_S, cacheEverything: true } });
  if (!response.ok) return null;
  return parsePuzzle(await response.text());
}

// The score a Daily submit stores: the Worker's own unless RESCORE_SUBMITS says log or off; a difference is logged
function rescoredSubmit(env, user, puzzle, layout, date, claimed) {
  const mode = Object.values(RESCORE_MODES).includes(env[RESCORE_SETTING]) ? env[RESCORE_SETTING] : RESCORE_MODES.store;
  const sent = { ...claimed, verified: VERIFIED.unchecked, claimed: false };
  if (mode === RESCORE_MODES.off) return sent;
  const own = rescoreDaily(puzzle, layout, date, oldFloorListed(env, user.id), claimed);
  if (!own.scored) return sent;
  if (!own.valid || own.differs) console.log(JSON.stringify({ event: 'daily-rescore', user: user.id, puzzle: puzzle.id, claimed, own: own.valid ? { points: own.points, percent: own.percent } : null, reason: own.valid ? 'score-differs' : own.reason, floorRule: own.floorRule, mode }));
  if (mode === RESCORE_MODES.log) return sent;
  if (!own.valid) throw new Refusal(400, own.reason);
  return { points: own.points, percent: own.percent, verified: VERIFIED.match, claimed: true };
}

async function submit(request, env) {
  const user = await needUser(request, env);
  const body = await readBody(request);
  const { puzzleId, layout, points, percent, happiness } = body;
  const layoutText = JSON.stringify(layout ?? null);
  if (layoutText.length > MAX_LAYOUT_BYTES) throw new Refusal(413, 'too-large');
  if (!Number.isInteger(points) || !Number.isInteger(percent)) throw new Refusal(400, 'bad-score');
  // Today's Daily, or yesterday's just after midnight
  const date = rankedDailyDate(puzzleId, nowOf(env));
  if (!date) throw new Refusal(400, 'not-today');
  const puzzle = await loadPuzzle(env, date, request);
  if (!puzzle || puzzle.id !== puzzleId) throw new Refusal(404, 'no-puzzle');
  const problems = lightProblems(puzzle, layout, { points, percent });
  if (problems.length > 0) throw new Refusal(400, problems[0]);
  const kept = rescoredSubmit(env, user, puzzle, layout, date, { points, percent });
  // Rewards roll here, once, from a stored seed; the browser only reports happiness
  const now = nowOf(env);
  const seed = env.TEST_REWARD_SEED ? Number(env.TEST_REWARD_SEED) : crypto.getRandomValues(new Uint32Array(1))[0];
  const cleanHappy = cleanHappiness(happiness, puzzle, layout);
  // Arcology luck perks join the offer maths; the Daily's score is untouched
  const [arcologyRow, arcologyResidents, arcologyPieces] = await env.DB.batch([
    env.DB.prepare(ARCOLOGY_SQL).bind(user.id),
    env.DB.prepare(LIVE_RESIDENTS_SQL).bind(user.id),
    env.DB.prepare(OWNED_PIECES_SQL).bind(user.id),
  ]);
  const skinIds = skinIdsOf(arcologyRow.results[0]);
  const designRows = skinIds.length > 0 ? (await env.DB.prepare(DESIGNS_SQL).bind(user.id, JSON.stringify(skinIds)).all()).results : [];
  const luck = arcologyLuck(arcologyRow.results[0], arcologyResidents.results, arcologyPieces.results, designsOf(designRows), now.getTime(), arcologyFloorRule(env, user.id));
  const rolls = rollRewards({ residents: puzzle.residents, happiness: cleanHappy, percent: kept.percent, seed, luck });
  const expires = easternMidnightAfter(now);
  // Result, stats row and reward in one batch, so all land or none
  try {
    const [stored] = await env.DB.batch([
      env.DB.prepare('INSERT INTO results (user_id, puzzle_id, puzzle_date, points, percent, layout, submitted, verified, ranked, claimed_points, claimed_percent) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 1, ?9, ?10) RETURNING id')
        .bind(user.id, puzzleId, date, kept.points, kept.percent, layoutText, Date.now(), kept.verified, kept.claimed ? points : null, kept.claimed ? percent : null),
      // A late result for yesterday rebuilds the row, so the streak stays in date order
      ...(date === today(env) ? [env.DB.prepare(ADD_RESULT_SQL).bind(user.id, date, kept.percent, dayBefore(date))] : rebuildStatsSql([user.id]).split(';\n').map((sql) => env.DB.prepare(sql))),
      env.DB.prepare('INSERT INTO daily_rewards (user_id, puzzle_date, puzzle_id, seed, percent, happiness, rolls, offers, granted, expires) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)')
        .bind(user.id, date, puzzleId, seed, kept.percent, JSON.stringify(cleanHappy), JSON.stringify(rolls), JSON.stringify(offerRecords(puzzle, rolls, layout)), now.getTime(), expires),
    ]);
    const granted = await grantDelivery(env, user.id, date, rolls, now.getTime());
    return { status: 201, body: { id: stored.results[0].id, ranked: true, verified: kept.verified === VERIFIED.match, points: kept.points, percent: kept.percent, reward: rewardView(rolls, { date, expires, now: now.getTime(), granted }) } };
  } catch {
    throw new Refusal(409, 'already-submitted');
  }
}

// Board page start from ?offset, a whole number from 0
function offsetOf(url) {
  const value = Number(url.searchParams.get('offset') || 0);
  return Number.isInteger(value) && value >= 0 ? Math.min(value, BOARD_OFFSET_MAX) : 0;
}

// One page of today's board plus your row
async function leaderboard(request, env) {
  const url = new URL(request.url);
  const puzzleId = url.searchParams.get('puzzle') || dailyId(today(env));
  const friendsOnly = url.searchParams.get('scope') === 'friends';
  const offset = offsetOf(url);
  const user = await sessionUser(request, env);
  if (friendsOnly && !user) throw new Refusal(401, 'signed-out');
  const circle = friendsOnly ? 'AND (user_id = ?3 OR user_id IN (SELECT friend_id FROM friends WHERE user_id = ?3))' : '';
  const { results } = await env.DB.prepare(
    `WITH best AS (
       SELECT user_id, points, percent, submitted, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY percent DESC, submitted ASC) AS pick
       FROM results WHERE puzzle_id = ?1 AND ranked = 1 AND verified >= 0 ${circle}
     ), board AS (
       SELECT user_id, points, percent, submitted, ROW_NUMBER() OVER (ORDER BY percent DESC, submitted ASC, user_id ASC) AS place, COUNT(*) OVER () AS total
       FROM best WHERE pick = 1
     )
     SELECT board.place, board.total, board.points, board.percent, board.user_id, users.username, users.avatar, users.showcase, ${badgesJsonSql('board.user_id')}
     FROM board JOIN users ON users.id = board.user_id
     WHERE (board.place > ?2 AND board.place <= ?2 + ?4) OR board.user_id = ?3 ORDER BY board.place`,
  ).bind(puzzleId, offset, user ? user.id : 0, LEADERBOARD_TOP).all();
  const row = (entry) => ({
    rank: entry.place, username: entry.username, playerId: formatPlayerId(entry.user_id), avatar: avatarOf(entry.avatar),
    badge: firstBadge(entry.badges_json, entry.showcase), badges: showcaseBadges(entry.badges_json, entry.showcase),
    points: entry.points, percent: entry.percent, you: !!user && entry.user_id === user.id,
  });
  const total = results.length > 0 ? results[0].total : 0;
  const own = user ? results.find((entry) => entry.user_id === user.id) : null;
  const page = results.filter((entry) => entry.place > offset && entry.place <= offset + LEADERBOARD_TOP);
  return { status: 200, body: { puzzleId, scope: friendsOnly ? 'friends' : 'all', total, offset, top: page.map(row), you: own ? { rank: own.place, total } : null, mine: own ? row(own) : null } };
}

// Player id from a request body, or a refusal
function friendIdOf(body, user) {
  const id = parsePlayerId(String(body && body.id !== undefined ? body.id : ''));
  if (!id) throw new Refusal(400, 'bad-player-id');
  if (id === user.id) throw new Refusal(400, 'friend-self');
  return id;
}

// Adds a player to your list at once, no request to accept; at most FRIENDS_MAX
async function addFriend(request, env) {
  const user = await needUser(request, env);
  const id = friendIdOf(await readBody(request), user);
  const [found, count, already] = await env.DB.batch([
    env.DB.prepare('SELECT id FROM users WHERE id = ?1').bind(id),
    env.DB.prepare('SELECT COUNT(*) AS count FROM friends WHERE user_id = ?1').bind(user.id),
    env.DB.prepare('SELECT 1 AS yes FROM friends WHERE user_id = ?1 AND friend_id = ?2').bind(user.id, id),
  ]);
  if (!found.results[0]) throw new Refusal(404, 'no-player');
  const listed = count.results[0].count;
  if (already.results[0]) return { status: 200, body: { ok: true, count: listed } };
  if (listed >= FRIENDS_MAX) throw new Refusal(409, 'friends-full');
  await env.DB.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id, added) VALUES (?1, ?2, ?3)').bind(user.id, id, Date.now()).run();
  return { status: 200, body: { ok: true, count: listed + 1 } };
}

async function removeFriend(request, env) {
  const user = await needUser(request, env);
  const id = friendIdOf(await readBody(request), user);
  await env.DB.prepare('DELETE FROM friends WHERE user_id = ?1 AND friend_id = ?2').bind(user.id, id).run();
  return { status: 200, body: { ok: true } };
}

// Your friends with today's best Daily percent, by name
async function friendsList(request, env) {
  const user = await needUser(request, env);
  const puzzleId = dailyId(today(env));
  const { results } = await env.DB.prepare(
    `SELECT users.id, users.username, users.avatar, users.showcase, friends.added, ${badgesJsonSql('users.id')},
       (SELECT MAX(percent) FROM results WHERE results.user_id = users.id AND puzzle_id = ?2 AND ranked = 1 AND verified >= 0) AS today
     FROM friends JOIN users ON users.id = friends.friend_id WHERE friends.user_id = ?1 ORDER BY users.username COLLATE NOCASE, users.id`,
  ).bind(user.id, puzzleId).all();
  return {
    status: 200,
    body: {
      puzzleId, max: FRIENDS_MAX,
      friends: results.map((row) => ({ playerId: formatPlayerId(row.id), username: row.username, avatar: avatarOf(row.avatar), badges: showcaseBadges(row.badges_json, row.showcase), added: row.added, today: row.today })),
    },
  };
}

// Account copy of both synced lists, deletions included
async function syncRead(request, env) {
  const user = await needUser(request, env);
  const { results } = await env.DB.prepare(`SELECT kind, item_id, updated, deleted, data FROM sync_items WHERE user_id = ?1 AND ${SYNCED_ROW_SQL}`).bind(user.id).all();
  const body = Object.fromEntries(Object.keys(SYNC_KINDS).map((kind) => [kind, []]));
  for (const row of results) if (body[row.kind]) body[row.kind].push(itemView(row));
  return { status: 200, body };
}

// Items newer than the account copy are stored; caps and sizes are checked first
async function syncWrite(request, env) {
  const user = await needUser(request, env);
  const body = await readBody(request, SYNC_BODY_BYTES);
  const now = Date.now();
  const kinds = Object.keys(SYNC_KINDS).filter((kind) => body[kind] !== undefined);
  const { results } = await env.DB.prepare(`SELECT kind, item_id, updated, deleted, NOT ${SYNCED_ROW_SQL} AS owned FROM sync_items WHERE user_id = ?1`).bind(user.id).all();
  const plans = kinds.map((kind) => [kind, planSync(kind, results.filter((row) => row.kind === kind), body[kind], now)]);
  const refused = plans.find(([, plan]) => plan.problem);
  if (refused) throw new Refusal(refused[1].problem === 'over-cap' ? 409 : 400, refused[1].problem);
  const statements = plans.flatMap(([kind, plan]) => plan.writes.map((item) => env.DB.prepare(
    `INSERT INTO sync_items (user_id, kind, item_id, updated, deleted, data) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT (user_id, kind, item_id) DO UPDATE SET updated = excluded.updated, deleted = excluded.deleted, data = excluded.data WHERE excluded.updated > sync_items.updated`,
  ).bind(user.id, kind, item.id, item.updated, item.deleted, item.text)));
  statements.push(env.DB.prepare('DELETE FROM sync_items WHERE user_id = ?1 AND deleted = 1 AND updated < ?2').bind(user.id, now - SYNC_TOMBSTONE_DAYS * DAY_MS));
  await env.DB.batch(statements);
  return { status: 200, body: { ok: true, ...Object.fromEntries(plans.map(([kind, plan]) => [kind, { written: plan.writes.length, live: plan.live }])) } };
}

// Pins up to three owned badges; an empty list goes back to the newest three
async function setShowcase(request, env) {
  const user = await needUser(request, env);
  const { badges } = await readBody(request);
  if (!Array.isArray(badges) || badges.length > SHOWCASE_MAX || !badges.every((id) => typeof id === 'string') || new Set(badges).size !== badges.length) throw new Refusal(400, 'bad-showcase');
  const { results } = await env.DB.prepare('SELECT badge_id FROM user_badges WHERE user_id = ?1').bind(user.id).all();
  const owned = new Set(results.map((row) => row.badge_id).filter((id) => badgeAllowed(id, user.id)));
  if (!badges.every((id) => owned.has(id))) throw new Refusal(400, 'not-owned');
  await env.DB.prepare('UPDATE users SET showcase = ?1 WHERE id = ?2').bind(badges.length > 0 ? JSON.stringify(badges) : null, user.id).run();
  return { status: 200, body: { ok: true } };
}

// Avatar: a saved resident's looks and name
async function setAvatar(request, env) {
  const user = await needUser(request, env);
  const { avatar } = await readBody(request);
  if (avatar === null) {
    await env.DB.prepare('UPDATE users SET avatar = NULL WHERE id = ?1').bind(user.id).run();
    return { status: 200, body: { avatar: null } };
  }
  const name = avatar && typeof avatar.name === 'string' ? avatar.name.trim() : '';
  if (!avatar || !Number.isInteger(avatar.looks) || avatar.looks < 0 || avatar.looks > AVATAR_LOOKS_MAX || !name || name.length > AVATAR_NAME_MAX) throw new Refusal(400, 'bad-avatar');
  // Rarity, Exotic and event for the frame and the full look come from the player's own owned resident row, never from the request
  let rarity = null;
  const look = {};
  if (Number.isInteger(avatar.owned)) {
    const row = await env.DB.prepare("SELECT rarity, data FROM owned_residents WHERE id = ?1 AND user_id = ?2 AND status <> 'former'").bind(avatar.owned, user.id).first();
    const data = row ? JSON.parse(row.data) : null;
    if (data && data.looks === avatar.looks) {
      if (FRAMED_RARITIES.includes(row.rarity)) rarity = row.rarity;
      if (rarity === 'exotic' && typeof data.exotic === 'string') look.exotic = data.exotic;
      if (typeof data.event === 'string' && data.event) look.event = data.event;
    }
  }
  const stored = { looks: avatar.looks, name, ...(rarity ? { rarity } : {}), ...look };
  await env.DB.prepare('UPDATE users SET avatar = ?1 WHERE id = ?2').bind(JSON.stringify(stored), user.id).run();
  return { status: 200, body: { avatar: stored } };
}

// Public profile by player id, with or without the dash
async function profile(request, env) {
  const id = parsePlayerId(new URL(request.url).searchParams.get('id') || '');
  if (!id) throw new Refusal(400, 'bad-player-id');
  const viewer = await sessionUser(request, env);
  const [users, stats, badges, recent, following] = await env.DB.batch([
    env.DB.prepare('SELECT id, username, avatar, created, showcase FROM users WHERE id = ?1').bind(id),
    env.DB.prepare(STATS_SQL).bind(id),
    env.DB.prepare(BADGES_SQL).bind(id),
    env.DB.prepare(RECENT_SQL).bind(id),
    env.DB.prepare('SELECT 1 AS yes FROM friends WHERE user_id = ?1 AND friend_id = ?2').bind(viewer ? viewer.id : 0, id),
  ]);
  const row = users.results[0];
  if (!row) throw new Refusal(404, 'no-player');
  return {
    status: 200,
    body: {
      username: row.username, playerId: formatPlayerId(row.id), joined: easternDate(new Date(row.created)),
      avatar: row.avatar ? JSON.parse(row.avatar) : null,
      badges: orderBadges(badges.results.map((badge) => ({ ...badge, style: badgeStyle(badge.style) })), row.showcase ? JSON.parse(row.showcase) : null),
      following: !!following.results[0],
      stats: statsView(stats.results[0], dayBefore(today(env))),
      lastDaily: stats.results[0] ? stats.results[0].last_date : null,
      recent: recent.results.map((entry) => ({ puzzleId: entry.puzzle_id, date: entry.puzzle_date, points: entry.points, percent: entry.percent })),
    },
  };
}

// All-time boards: best streak, wins, average share of par
async function allTimeBoard(request, env) {
  const url = new URL(request.url);
  const kind = url.searchParams.get('kind');
  if (!ALL_TIME_BOARDS.includes(kind)) throw new Refusal(400, 'bad-board');
  const offset = offsetOf(url);
  const user = await sessionUser(request, env);
  const sql = boardStatements(kind);
  const [top, mine, count] = await env.DB.batch([
    env.DB.prepare(sql.top).bind(BOARD_TOP, offset),
    env.DB.prepare(sql.you).bind(user ? user.id : 0),
    env.DB.prepare(sql.total),
  ]);
  return { status: 200, body: boardView(kind, top.results, mine.results[0] || null, count.results[0].total, user ? user.id : 0, offset) };
}

// A won Permit Delivery goes to the Collection unopened and never expires; the row, or null
async function grantDelivery(env, userId, date, rolls, now) {
  if (!rolls.delivery.won) return null;
  const origin = rewardOrigin(date);
  const [, found] = await env.DB.batch([
    env.DB.prepare(GRANT_DELIVERY_SQL).bind(userId, JSON.stringify(rolls.delivery.contents), now, origin, OWNED_CAPS.deliveries),
    env.DB.prepare(DELIVERY_OF_SQL).bind(userId, origin),
  ]);
  return found.results[0] || null;
}

// Newest reward with its pick, or null; a date asks for that day
async function readReward(request, env) {
  const user = await needUser(request, env);
  const date = new URL(request.url).searchParams.get('date');
  const row = await env.DB.prepare(`SELECT daily_rewards.*, reward_picks.choice FROM daily_rewards LEFT JOIN reward_picks USING (user_id, puzzle_date)
    WHERE daily_rewards.user_id = ?1 ${date ? 'AND daily_rewards.puzzle_date = ?2' : ''} ORDER BY daily_rewards.puzzle_date DESC LIMIT 1`).bind(...(date ? [user.id, date] : [user.id])).first();
  if (!row) return { status: 200, body: { reward: null } };
  const rolls = JSON.parse(row.rolls);
  // Rewards rolled before the bonus rule get their Delivery here
  const granted = await grantDelivery(env, user.id, row.puzzle_date, rolls, nowOf(env).getTime());
  return { status: 200, body: { reward: rewardView(rolls, { date: row.puzzle_date, expires: row.expires, picked: row.choice || null, now: nowOf(env).getTime(), granted }) } };
}

// Puzzle home for an offer stored before it was kept: the filed layout and the Daily file
async function livedIn(env, request, userId, date, residentId) {
  try {
    const result = await env.DB.prepare('SELECT layout FROM results WHERE user_id = ?1 AND puzzle_date = ?2 ORDER BY id LIMIT 1').bind(userId, date).first();
    const puzzle = result ? await loadPuzzle(env, date, request) : null;
    return puzzle ? layoutHomeFamily(puzzle, JSON.parse(result.layout), residentId) : null;
  } catch {
    return null;
  }
}

// The one resident a Daily may give; the Permit Delivery is granted on its own
async function pickReward(request, env) {
  const user = await needUser(request, env);
  const body = await readBody(request);
  const date = typeof body.date === 'string' ? body.date : '';
  const choice = typeof body.choice === 'string' ? body.choice : '';
  const now = nowOf(env).getTime();
  const [rewards, picks, counts, mine] = await env.DB.batch([
    env.DB.prepare('SELECT * FROM daily_rewards WHERE user_id = ?1 AND puzzle_date = ?2').bind(user.id, date),
    env.DB.prepare('SELECT choice FROM reward_picks WHERE user_id = ?1 AND puzzle_date = ?2').bind(user.id, date),
    env.DB.prepare(OWNED_COUNTS_SQL).bind(user.id),
    env.DB.prepare(NEIGHBOUR_POOL_SQL).bind(user.id),
  ]);
  const row = rewards.results[0];
  if (!row) throw new Refusal(404, 'no-reward');
  if (picks.results[0]) throw new Refusal(409, 'already-picked');
  if (now >= row.expires) throw new Refusal(410, 'reward-expired');
  const rolls = JSON.parse(row.rolls);
  if (choice === DELIVERY_CHOICE || !rolls.choices.includes(choice)) throw new Refusal(400, 'bad-choice');
  if (counts.results[0].residents >= OWNED_CAPS.residents) throw new Refusal(409, 'collection-full');
  const offers = JSON.parse(row.offers);
  const lived = 'homeFamily' in (offers[choice] || {}) ? null : await livedIn(env, request, user.id, date, choice);
  const grant = env.DB.prepare(INSERT_RESIDENT_SQL).bind(...offerRow(user.id, rolls, offers, choice, now, rewardOrigin(date), lived, neighbourPool(mine.results)));
  try {
    const [, granted] = await env.DB.batch([
      env.DB.prepare('INSERT INTO reward_picks (user_id, puzzle_date, choice, picked) VALUES (?1, ?2, ?3, ?4)').bind(user.id, date, choice, now),
      grant,
    ]);
    return { status: 201, body: { resident: ownedResidentView(granted.results[0]) } };
  } catch {
    throw new Refusal(409, 'already-picked');
  }
}

// Everything the player owns, with the caps; never temperaments or Delivery contents
async function ownedList(request, env) {
  const user = await needUser(request, env);
  const [, residents, pieces, deliveries] = await env.DB.batch([
    env.DB.prepare(LEAVING_SQL).bind(user.id, nowOf(env).getTime()),
    env.DB.prepare(OWNED_RESIDENTS_SQL).bind(user.id),
    env.DB.prepare(OWNED_PIECES_SQL).bind(user.id),
    env.DB.prepare(OPEN_DELIVERIES_SQL).bind(user.id),
  ]);
  const all = residents.results.map(ownedResidentView);
  return {
    status: 200,
    body: { residents: all.filter((entry) => entry.status !== 'former'), former: all.filter((entry) => entry.status === 'former'), pieces: pieces.results.map(pieceView), deliveries: deliveries.results.map(deliveryView), caps: OWNED_CAPS },
  };
}

// Opens a Delivery: the contents rolled at grant become an owned piece
async function openDelivery(request, env) {
  const user = await needUser(request, env);
  const body = await readBody(request);
  if (!Number.isInteger(body.id)) throw new Refusal(400, 'bad-delivery');
  const [found, counts] = await env.DB.batch([
    env.DB.prepare('SELECT * FROM deliveries WHERE id = ?1 AND user_id = ?2').bind(body.id, user.id),
    env.DB.prepare(OWNED_COUNTS_SQL).bind(user.id),
  ]);
  const row = found.results[0];
  if (!row) throw new Refusal(404, 'no-delivery');
  if (row.opened) throw new Refusal(409, 'already-opened');
  if (counts.results[0].pieces >= OWNED_CAPS.pieces) throw new Refusal(409, 'collection-full');
  const contents = JSON.parse(row.contents);
  const now = nowOf(env).getTime();
  try {
    const [made] = await env.DB.batch([
      env.DB.prepare(INSERT_PIECE_SQL).bind(user.id, contents.family, contents.fp, contents.rarity, contents.seed, contents.quirk || null, now, row.id),
      env.DB.prepare('UPDATE deliveries SET opened = ?1 WHERE id = ?2 AND opened IS NULL').bind(now, row.id),
    ]);
    return { status: 200, body: { piece: pieceView(made.results[0]) } };
  } catch {
    throw new Refusal(409, 'already-opened');
  }
}

// Rules the Arcology screen shows: base allowance, rent by rarity, Bricks per basic piece, owned piece prices
const arcologyRules = () => ({ base: capacityOf([]).base, rent: Object.fromEntries(['common', 'rare', 'landmark', 'exotic'].map((rarity) => [rarity, capacityOf([rarity]).rent])), bricks: Object.fromEntries(basicPieces().map((entry) => [entry.id, entry.bricks])), owned: ARCOLOGY_OWNED_PRICE });

// The player's Arcology, made on the first visit; residents whose notice ran out leave first
async function readArcology(request, env) {
  const user = await needUser(request, env);
  const now = nowOf(env);
  const [, , found, residents, pieces, crops, held] = await env.DB.batch([
    env.DB.prepare(LEAVING_SQL).bind(user.id, now.getTime()),
    env.DB.prepare(NEW_ARCOLOGY_SQL).bind(...newArcology(user.id, today(env), now.getTime())),
    env.DB.prepare(ARCOLOGY_SQL).bind(user.id),
    env.DB.prepare(LIVE_RESIDENTS_SQL).bind(user.id),
    env.DB.prepare(OWNED_PIECES_SQL).bind(user.id),
    env.DB.prepare(DISCOVERIES_SQL).bind(user.id),
    env.DB.prepare(MAKEOVER_HELD_SQL).bind(user.id, MAKEOVER_BADGE),
  ]);
  return { status: 200, body: { arcology: arcologyView(found.results[0], residents.results), residents: residents.results.map(ownedResidentView), pieces: pieces.results.map(pieceView), rules: arcologyRules(), crops: cropsView(crops.results), now: now.getTime(), legacy: held.results.length > 0 } };
}

// Home Makeover (Run M7): held, or earned now by a placed made-over Studio or Home while grants are open
const MAKEOVER_HELD_SQL = 'SELECT 1 AS held FROM user_badges WHERE user_id = ?1 AND badge_id = ?2';
const BADGE_ROW_SQL = 'SELECT id, name, description, art, colour, style FROM badges WHERE id = ?1';
export const makeoverOpen = (env) => String(env.MAKEOVER_BADGE ?? '').trim().toLowerCase() !== MAKEOVER_CLOSED;
async function makeoverFor(env, userId, plan, now) {
  const held = await env.DB.prepare(MAKEOVER_HELD_SQL).bind(userId, MAKEOVER_BADGE).first();
  if (held) return { legacy: true, earned: null };
  if (!makeoverOpen(env) || !makeoverPlaced(plan)) return { legacy: false, earned: null };
  const [, row] = await env.DB.batch([env.DB.prepare(GRANT_BADGE_SQL).bind(userId, now, MAKEOVER_BADGE), env.DB.prepare(BADGE_ROW_SQL).bind(MAKEOVER_BADGE)]);
  return { legacy: true, earned: row.results[0] || null };
}
// Legacy looks only for badge holders; everyone else's Studios and Homes wear the new look
const legacyKept = (plan, makeover) => (makeover.earned ? newLooksKept(plan) : makeover.legacy ? plan : withoutLegacy(plan));

// A plan from a body, or a refusal
function planOf(body) {
  if (JSON.stringify(body.plan ?? null).length > ARCOLOGY_PLAN_BYTES) throw new Refusal(413, 'too-large');
  const plan = cleanPlan(body.plan);
  if (!plan) throw new Refusal(400, 'bad-plan');
  return plan;
}

// Plants stamped with server time, then new seedlings checked once and locked to their crop
function seedlingsLocked(plan, stored, cropRows, pieceRows, designRows, now) {
  const before = storedPlan(stored.draft);
  const { plan: stamped, times } = stampGardens(plan, before, now);
  const groups = ownedGroups(pieceRows.results, stamped.skins, designsOf(designRows.results));
  return lockSeedlings({ plan: stamped, stored: before, times, groups, rows: cropRows.results, now });
}

// Draft plans, kept so a reload finds them; nothing is checked against capacity until filing
// Plants are stamped with server time here; only known crops may be planted
async function saveDraft(request, env) {
  const user = await needUser(request, env);
  const plan = planOf(await readBody(request));
  const now = nowOf(env).getTime();
  const [storedRows, cropRows, pieceRows, designRows] = await env.DB.batch([
    env.DB.prepare('SELECT draft, filed FROM arcologies WHERE user_id = ?1').bind(user.id),
    env.DB.prepare(DISCOVERIES_SQL).bind(user.id),
    env.DB.prepare(OWNED_PIECES_SQL).bind(user.id),
    env.DB.prepare(DESIGNS_SQL).bind(user.id, JSON.stringify(planSkinIds(plan))),
  ]);
  const stored = storedRows.results[0];
  if (!stored) throw new Refusal(404, 'no-arcology');
  if (!coreKept(plan, stored)) throw new Refusal(400, 'core-moved');
  if (oldPorts(plan)) throw new Refusal(400, 'old-ports');
  const garden = gardenCheck(plan, cropRows.results);
  if (garden.length > 0) throw new Refusal(400, garden[0]);
  const { plan: stamped, times } = seedlingsLocked(plan, stored, cropRows, pieceRows, designRows, now);
  const makeover = await makeoverFor(env, user.id, stamped, now);
  const row = await env.DB.prepare('UPDATE arcologies SET draft = ?1, draft_saved = ?2 WHERE user_id = ?3 RETURNING user_id').bind(JSON.stringify(legacyKept(stamped, makeover)), now, user.id).first();
  if (!row) throw new Refusal(404, 'no-arcology');
  return { status: 200, body: { ok: true, now, times, legacy: makeover.legacy, ...(makeover.earned ? { badge: makeover.earned } : {}) } };
}

// A grown "?" seedling recorded: the draft is saved and stamped first, then the claim is checked against it
async function claimCrop(request, env) {
  const user = await needUser(request, env);
  const body = await readBody(request);
  const plan = planOf(body);
  const [pid, index] = [Number(body.pid), Number(body.index)];
  if (!Number.isInteger(pid) || !Number.isInteger(index)) throw new Refusal(400, 'bad-claim');
  const now = nowOf(env).getTime();
  const [storedRows, cropRows, pieceRows, designRows] = await env.DB.batch([
    env.DB.prepare('SELECT draft, filed FROM arcologies WHERE user_id = ?1').bind(user.id),
    env.DB.prepare(DISCOVERIES_SQL).bind(user.id),
    env.DB.prepare(OWNED_PIECES_SQL).bind(user.id),
    env.DB.prepare(DESIGNS_SQL).bind(user.id, JSON.stringify(planSkinIds(plan))),
  ]);
  const stored = storedRows.results[0];
  if (!stored) throw new Refusal(404, 'no-arcology');
  if (!coreKept(plan, stored)) throw new Refusal(400, 'core-moved');
  if (oldPorts(plan)) throw new Refusal(400, 'old-ports');
  const garden = gardenCheck(plan, cropRows.results);
  if (garden.length > 0) throw new Refusal(400, garden[0]);
  const { plan: stamped, times } = seedlingsLocked(plan, stored, cropRows, pieceRows, designRows, now);
  const outcome = claimOutcome({ plan: stamped, rows: cropRows.results, pid, index, playerId: user.id, now });
  if (outcome.refused) throw new Refusal(400, outcome.refused);
  const makeover = await makeoverFor(env, user.id, outcome.plan, now);
  const statements = [env.DB.prepare('UPDATE arcologies SET draft = ?1, draft_saved = ?2 WHERE user_id = ?3').bind(JSON.stringify(legacyKept(outcome.plan, makeover)), now, user.id)];
  if (!outcome.already) statements.push(outcome.found ? env.DB.prepare(FOUND_SQL).bind(user.id, outcome.crop, now, outcome.key) : env.DB.prepare(MISSED_SQL).bind(user.id, outcome.crop, outcome.key));
  statements.push(env.DB.prepare(DISCOVERIES_SQL).bind(user.id));
  const results = await env.DB.batch(statements);
  return { status: 200, body: { ok: true, now, times, crop: outcome.crop, found: outcome.found, slot: outcome.slot, crops: cropsView(results.at(-1).results), legacy: makeover.legacy, ...(makeover.earned ? { badge: makeover.earned } : {}) } };
}

// Filing: copies, Bricks and residents checked here; happiness is the browser's claim, stored unverified
// Plants keep their server times through a filing
async function filePlans(request, env) {
  const user = await needUser(request, env);
  const body = await readBody(request);
  const sent = planOf(body);
  const now = nowOf(env).getTime();
  const [, found, residentRows, pieceRows, designRows, cropRows] = await env.DB.batch([
    env.DB.prepare(LEAVING_SQL).bind(user.id, now),
    env.DB.prepare(ARCOLOGY_SQL).bind(user.id),
    env.DB.prepare(LIVE_RESIDENTS_SQL).bind(user.id),
    env.DB.prepare(OWNED_PIECES_SQL).bind(user.id),
    env.DB.prepare(DESIGNS_SQL).bind(user.id, JSON.stringify(planSkinIds(sent))),
    env.DB.prepare(DISCOVERIES_SQL).bind(user.id),
  ]);
  if (!found.results[0]) throw new Refusal(404, 'no-arcology');
  if (!coreKept(sent, found.results[0])) throw new Refusal(400, 'core-moved');
  if (oldPorts(sent)) throw new Refusal(400, 'old-ports');
  const garden = gardenCheck(sent, cropRows.results);
  if (garden.length > 0) throw new Refusal(400, garden[0]);
  const makeover = await makeoverFor(env, user.id, sent, now);
  const plan = legacyKept(seedlingsLocked(sent, found.results[0], cropRows, pieceRows, designRows, now).plan, makeover);
  const designs = designsOf(designRows.results);
  const context = filingContext(plan, pieceRows.results, residentRows.results, designs, found.results[0].facts);
  if (!skinsOk(plan.skins, context.groups, designs) || !pieceSkinsOk(plan.pieces, context.groups, designs)) throw new Refusal(400, 'bad-skin');
  const claims = body.facts && typeof body.facts === 'object' ? body.facts : {};
  // Rent only from residents whose water and power are met; older clients leave the fact out
  const served = new Set(Object.entries(claims).filter(([, fact]) => fact && fact.needs !== false).map(([key]) => key));
  // Dream rent only for residents whose dream the browser found met
  const dreamed = new Set(Object.entries(claims).filter(([, fact]) => fact && fact.dream === true).map(([key]) => key));
  // Service rent only from amenities the browser found supplied through their ports; the rest is checked here
  const working = new Set((Array.isArray(body.working) ? body.working : []).filter(Number.isInteger));
  const checked = planProblems(plan, { ...context, served, dreamed, working, floorRule: arcologyFloorRule(env, user.id) });
  if (checked.problems.length > 0) throw new Refusal(400, checked.problems[0]);
  const facts = Object.fromEntries(checked.deployed.map((key) => [key, cleanFacts(claims[key])]));
  if (Object.values(facts).some((entry) => !entry)) throw new Refusal(400, 'bad-facts');
  const deployed = checked.deployed.map((key) => ({ key, ...context.residents[key] }));
  // A clinic's grace or a Superintendent's warning may stand in for a notice
  const outcome = filingOutcome(deployed, facts, checked.effects);
  const noticed = outcome.notices;
  const leaves = easternMidnightAfter(new Date(now));
  const deployedIds = idsOf(checked.deployed);
  const inList = (keys) => idsOf(keys).join(',') || 'NULL';
  const statements = [
    env.DB.prepare('UPDATE arcologies SET filed = ?1, facts = ?2, filed_at = ?3, verified = 0, draft = ?1, draft_saved = ?3 WHERE user_id = ?4').bind(JSON.stringify(plan), JSON.stringify(facts), now, user.id),
    env.DB.prepare(`UPDATE owned_residents SET status = CASE WHEN id IN (${deployedIds.join(',') || 'NULL'}) THEN 'arcology' ELSE 'collection' END WHERE user_id = ?1 AND status <> 'former'`).bind(user.id),
  ];
  if (deployedIds.length > 0) {
    statements.push(env.DB.prepare(`UPDATE owned_residents SET
      grace_used = CASE WHEN id IN (${inList(outcome.graced)}) THEN 1 WHEN id IN (${inList(outcome.recovered)}) THEN 0 ELSE grace_used END,
      warned = CASE WHEN id IN (${inList(outcome.warned)}) THEN 1 ELSE 0 END,
      revealed = CASE WHEN id IN (${inList(outcome.revealed)}) THEN 1 ELSE revealed END
      WHERE user_id = ?1 AND id IN (${deployedIds.join(',')})`).bind(user.id));
  }
  if (noticed.length > 0) statements.push(env.DB.prepare(`UPDATE owned_residents SET notice_at = ?2, leaves_at = ?3 WHERE user_id = ?1 AND notice_at IS NULL AND id IN (${idsOf(noticed).join(',')})`).bind(user.id, now, leaves));
  await env.DB.batch(statements);
  return { status: 200, body: { filedAt: now, used: checked.used, capacity: checked.capacity, bricks: checked.bricks, notices: noticed.map((key) => ({ key, leaves })), graced: outcome.graced, warned: outcome.warned, legacy: makeover.legacy, ...(makeover.earned ? { badge: makeover.earned } : {}) } };
}

// How the Arcology works was shown on this account
async function arcologySeen(request, env) {
  const user = await needUser(request, env);
  await env.DB.prepare('UPDATE arcologies SET help_seen = 1 WHERE user_id = ?1').bind(user.id).run();
  return { status: 200, body: { ok: true } };
}

const ROUTES = {
  'POST /signup': signUp,
  'POST /signin': signIn,
  'POST /signout': signOut,
  'POST /account/delete': deleteAccount,
  'POST /account/username': changeUsername,
  'POST /account/password/check': checkCurrentPassword,
  'POST /account/password': changePassword,
  'POST /account/recovery': newRecovery,
  'POST /recover/check': checkRecovery,
  'POST /recover': recoverAccount,
  'POST /feedback': sendFeedback,
  'POST /account/tutorial': tutorialSeen,
  'POST /account/settings': saveSettings,
  'POST /account/signature': saveSignature,
  'POST /account/showcase': setShowcase,
  'POST /account/avatar': setAvatar,
  'GET /sync': syncRead,
  'GET /owned': ownedList,
  'GET /rewards': readReward,
  'POST /rewards/pick': pickReward,
  'POST /deliveries/open': openDelivery,
  'GET /arcology': readArcology,
  'POST /arcology/draft': saveDraft,
  'POST /arcology/claim': claimCrop,
  'POST /arcology/file': filePlans,
  'POST /arcology/seen': arcologySeen,
  'POST /sync': syncWrite,
  'GET /profile': profile,
  'GET /boards': allTimeBoard,
  'GET /friends': friendsList,
  'POST /friends/add': addFriend,
  'POST /friends/remove': removeFriend,
  'GET /me': async (request, env) => ({ status: 200, body: { user: userView(await needUser(request, env), env) } }),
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
