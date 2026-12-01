export const RECOVERY_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base 32, no I, L, O or U
export const RECOVERY_GROUPS = 4; // groups in a recovery code
export const RECOVERY_GROUP_SIZE = 5; // characters per group
export const RECOVERY_LENGTH = RECOVERY_GROUPS * RECOVERY_GROUP_SIZE; // characters in a code, 100 bits
const LOOKALIKES = { O: '0', I: '1', L: '1' }; // misread letters typed back

// Code from random bytes, one character per byte (256 is a multiple of 32)
export function recoveryFromBytes(bytes) {
  return [...bytes.slice(0, RECOVERY_LENGTH)].map((byte) => RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length]).join('');
}

// Grouped for reading: XXXXX-XXXXX-XXXXX-XXXXX
export function groupRecovery(code) {
  const groups = [];
  for (let start = 0; start < code.length; start += RECOVERY_GROUP_SIZE) groups.push(code.slice(start, start + RECOVERY_GROUP_SIZE));
  return groups.join('-');
}

// Typed code back to its plain form, or '' when it cannot be one
export function normalizeRecovery(text) {
  if (typeof text !== 'string') return '';
  const plain = text.toUpperCase().replace(/[\s-]/g, '').replace(/[OIL]/g, (letter) => LOOKALIKES[letter]);
  if (plain.length !== RECOVERY_LENGTH) return '';
  return [...plain].every((letter) => RECOVERY_ALPHABET.includes(letter)) ? plain : '';
}
