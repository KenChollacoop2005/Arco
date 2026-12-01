import { hashString, makeRng } from './rng.js';
import { signaturePath } from './signature.js';

export { signaturePath, signatureHand, SIGN_INKS } from './signature.js';

export const ID_NUMBER_CHARS = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O, they read as 1 and 0
export const ID_MRZ_LENGTH = 36; // machine line length, like a passport line
export const ID_MRZ_FILL = '<'; // machine line filler
export const ID_HOLO_RARITIES = ['landmark', 'exotic']; // later: holographic shimmer on the band
export const STAMP_TURN_DEG = [-12, 12]; // stamp rotation range
export const STAMP_SPOT_X = [0, 1]; // stamp offset across the corner's slack, share
export const STAMP_SPOT_Y = [0, 1]; // stamp offset up the corner's slack, share

const rngFor = (key) => makeRng(hashString(key));

// Resident number from the looks seed, like RES-2612-04K7
export function residentNumber(looks) {
  const rng = rngFor(`resident-number:${looks}`);
  const pick = (chars) => chars[Math.floor(rng.next() * chars.length)];
  const digits = Array.from({ length: 4 }, () => pick('0123456789')).join('');
  const tail = Array.from({ length: 4 }, () => pick(ID_NUMBER_CHARS)).join('');
  return `RES-${digits}-${tail}`;
}

// Name as machine words: A to Z, a hyphen or apostrophe read as the filler
const machineWords = (name) => String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/\s+/)
  .map((word) => word.replace(/[^A-Z]+/g, ID_MRZ_FILL).replace(/^<+|<+$/g, '')).filter(Boolean);

// Passport style machine line: <<SURNAME<<GIVEN<<<<RES number as on the card head, filled to length
export function machineLine(name, number) {
  const words = machineWords(name);
  const surname = words.length > 0 ? words[words.length - 1] : '';
  const given = words.slice(0, -1).join(ID_MRZ_FILL);
  const code = number.replace(/-/g, '');
  const tail = `${ID_MRZ_FILL.repeat(4)}${code}`;
  const room = ID_MRZ_LENGTH - tail.length - 2;
  const names = `${surname}${given ? ID_MRZ_FILL.repeat(2) + given : ''}`.slice(0, room);
  const line = `${ID_MRZ_FILL.repeat(2)}${names}${tail}`;
  return line.padEnd(ID_MRZ_LENGTH, ID_MRZ_FILL);
}

const two = (value) => Math.round(value * 100) / 100;

// Where the office stamp lands in the card's bottom-right corner: turn and offset shares
export function stampSpot(looks) {
  const rng = rngFor(`stamp:${looks}`);
  const share = (range) => two(rng.range(...range));
  return { turn: Math.round(rng.range(...STAMP_TURN_DEG)), x: share(STAMP_SPOT_X), y: share(STAMP_SPOT_Y) };
}

// Everything the ID card draws for one resident, the same on every load
export function residentId(record, rarity) {
  const number = residentNumber(record.looks);
  return {
    number,
    machine: machineLine(record.name, number),
    signature: signaturePath(record.name, record.looks),
    stamp: stampSpot(record.looks),
    holo: ID_HOLO_RARITIES.includes(rarity),
  };
}
