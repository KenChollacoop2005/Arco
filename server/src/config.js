export const SITE_ORIGIN = 'https://kenchollacoop2005.github.io'; // the only public origin allowed
export const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/; // local dev pages
export const MAX_BODY_BYTES = 65536; // largest request body read
export const MAX_LAYOUT_BYTES = 49152; // largest stored layout JSON

export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/; // letters, digits, underscore
export const PASSWORD_MIN = 8; // shortest password
export const PASSWORD_MAX = 200; // longest password hashed

export const PBKDF2_ITERATIONS = 10000; // about 6 ms in workerd, free plan budget
export const PBKDF2_HASH = 'SHA-256'; // PBKDF2 and pepper hash
export const HASH_BITS = 256; // derived key length
export const SALT_BYTES = 16; // random salt per user
export const TOKEN_BYTES = 32; // random session token length
export const SESSION_DAYS = 60; // session lifetime
export const DAY_MS = 86400000; // one day in milliseconds

export const RATE_LIMITS = { signup: { count: 5, windowMs: 3600000 }, signin: { count: 10, windowMs: 600000 } }; // attempts per window per address

export const LEADERBOARD_TOP = 10; // rows shown above your own rank
export const VERIFIED = { unchecked: 0, match: 1, mismatch: -1 }; // results verified flag values
export const PUZZLE_CACHE_S = 3600; // edge cache for fetched daily files
