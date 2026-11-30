import { RATE_LIMITS } from './config.js';

// Fixed window counter per action and address; true when allowed
export async function allowAttempt(db, action, address, now = Date.now(), limits = RATE_LIMITS) {
  const { count, windowMs } = limits[action];
  const row = await db.prepare(
    `INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN window_start <= ?2 - ?3 THEN 1 ELSE count + 1 END,
       window_start = CASE WHEN window_start <= ?2 - ?3 THEN ?2 ELSE window_start END
     RETURNING count`,
  ).bind(`${action}:${address}`, now, windowMs).first();
  return row.count <= count;
}

// Old windows dropped now and then
export const pruneLimits = (db, now = Date.now()) => db.prepare('DELETE FROM rate_limits WHERE window_start < ?1').bind(now - Math.max(...Object.values(RATE_LIMITS).map((limit) => limit.windowMs))).run();
