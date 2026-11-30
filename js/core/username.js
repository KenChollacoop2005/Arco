export const USERNAME_MIN = 2; // shortest username
export const USERNAME_MAX = 20; // longest username
const PRINTABLE = /^[!-~]+$/; // printable ASCII, no space
const FORBIDDEN = /[#@/\\`"]/; // marks kept for ids, mentions and paths
const PLAIN = /[A-Za-z0-9]/; // at least one letter or digit

// Problem code for a typed username, or null when it is allowed
export function usernameProblem(name) {
  if (typeof name !== 'string' || name.length < USERNAME_MIN || name.length > USERNAME_MAX) return 'bad-username';
  if (!PRINTABLE.test(name) || FORBIDDEN.test(name) || !PLAIN.test(name)) return 'bad-username';
  return null;
}

// Case-free key that keeps names unique
export const usernameKey = (name) => name.toLowerCase();
