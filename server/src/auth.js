import { PBKDF2_ITERATIONS, PBKDF2_HASH, HASH_BITS, SALT_BYTES, TOKEN_BYTES } from './config.js';
import { recoveryFromBytes, RECOVERY_LENGTH } from '../../js/core/recovery.js';

const HASH_SCHEME = 'pbkdf2-sha256'; // stored hash prefix
const encoder = new TextEncoder();

export const toHex = (bytes) => [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
export const fromHex = (text) => new Uint8Array(text.match(/../g).map((pair) => parseInt(pair, 16)));
export const randomHex = (length) => toHex(crypto.getRandomValues(new Uint8Array(length)));
export const newSalt = () => randomHex(SALT_BYTES);
export const newToken = () => randomHex(TOKEN_BYTES);
export const newRecoveryCode = () => recoveryFromBytes(crypto.getRandomValues(new Uint8Array(RECOVERY_LENGTH)));

// Plain PBKDF2 bits, for the published test vectors
export async function pbkdf2(password, salt, iterations, bits = HASH_BITS) {
  const key = await crypto.subtle.importKey('raw', typeof password === 'string' ? encoder.encode(password) : password, 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: PBKDF2_HASH, salt: typeof salt === 'string' ? encoder.encode(salt) : salt, iterations }, key, bits));
}

// Password keyed by the server pepper before stretching
async function peppered(password, pepper) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(pepper), { name: 'HMAC', hash: PBKDF2_HASH }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(password)));
}

// Stored hash text: scheme, iterations and hex
export async function hashPassword(password, saltHex, pepper, iterations = PBKDF2_ITERATIONS) {
  const bits = await pbkdf2(await peppered(password, pepper), fromHex(saltHex), iterations);
  return `${HASH_SCHEME}$${iterations}$${toHex(bits)}`;
}

// Same length strings compared without an early exit
export function sameText(first, second) {
  if (first.length !== second.length) return false;
  let diff = 0;
  for (let index = 0; index < first.length; index++) diff |= first.charCodeAt(index) ^ second.charCodeAt(index);
  return diff === 0;
}

// True when the password matches the stored hash
export async function checkPassword(password, saltHex, stored, pepper) {
  const [scheme, iterations] = stored.split('$');
  if (scheme !== HASH_SCHEME) return false;
  return sameText(await hashPassword(password, saltHex, pepper, Number(iterations)), stored);
}

// Sessions keep only the token's SHA-256
export async function tokenKey(token) {
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(token)));
}

// HMAC hex of a text under the server pepper
async function signed(text, pepper) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(pepper), { name: 'HMAC', hash: PBKDF2_HASH }, false, ['sign']);
  return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(text)));
}

// Password change ticket: expiry and an HMAC over the user and the current hash, so any change voids it
export async function passwordTicket(user, expires, pepper) {
  return `${expires}.${await signed(`${user.id}:${expires}:${user.password_hash}`, pepper)}`;
}

// A ticket's expiry and mac checked against the text it should sign
async function ticketMatches(ticket, textOf, pepper, now) {
  if (typeof ticket !== 'string') return false;
  const [expiresText, mac] = ticket.split('.');
  const expires = Number(expiresText);
  if (!Number.isInteger(expires) || expires < now || !mac) return false;
  return sameText(await signed(textOf(expires), pepper), mac);
}

export const ticketOk = (user, ticket, pepper, now = Date.now()) => ticketMatches(ticket, (expires) => `${user.id}:${expires}:${user.password_hash}`, pepper, now);

// Recovery ticket: signed over the current code's hash, so using the code voids it
export async function recoverTicket(user, expires, pepper) {
  return `${expires}.${await signed(`recover:${user.id}:${expires}:${user.recovery_hash}`, pepper)}`;
}

export const recoverTicketOk = (user, ticket, pepper, now = Date.now()) => !!user.recovery_hash && ticketMatches(ticket, (expires) => `recover:${user.id}:${expires}:${user.recovery_hash}`, pepper, now);
