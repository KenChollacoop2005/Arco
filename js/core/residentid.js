import { hashString, makeRng } from './rng.js';
import { smoothPath } from './sketch.js';

export const ID_NUMBER_CHARS = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O, they read as 1 and 0
export const ID_MRZ_LENGTH = 36; // machine line length, like a passport line
export const ID_MRZ_FILL = '<'; // machine line filler
export const ID_HOLO_RARITIES = ['landmark', 'exotic']; // later: holographic shimmer on the band
export const SIGN_CAP = 15; // signature capital height, units
export const SIGN_X_HEIGHT = 6; // signature small letter height, units
export const SIGN_LETTER_W = [3.2, 5.2]; // one scrawled letter's width, units
export const SIGN_LETTERS_MAX = 7; // later letters trail off into a line
export const SIGN_SLANT = 0.32; // forward lean, x per unit of height
export const SIGN_WORD_GAP = 5; // pen lift between words, units
export const SIGN_PAD = 3; // room around the signature in its view box
export const STAMP_TURN_DEG = [-24, 18]; // stamp rotation range
export const STAMP_SHIFT = [-0.12, 0.12]; // stamp offset from its spot, share of its size

const TALL = 'bdfhklt'; // letters that rise to the capline
const LOW = 'gjpqy'; // letters that drop below the line
const round = (value) => Math.round(value * 10) / 10;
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

// ICAO 9303 check digit: weights 7, 3, 1; letters A=10 to Z=35, filler 0
export function checkDigit(text) {
  const weights = [7, 3, 1];
  let sum = 0;
  [...text].forEach((char, index) => {
    const value = /[0-9]/.test(char) ? Number(char) : /[A-Z]/.test(char) ? char.charCodeAt(0) - 55 : 0;
    sum += value * weights[index % 3];
  });
  return String(sum % 10);
}

// Passport style machine line: <<SURNAME<<GIVEN<<<<RES number and check digit, filled to length
export function machineLine(name, number) {
  const words = machineWords(name);
  const surname = words.length > 0 ? words[words.length - 1] : '';
  const given = words.slice(0, -1).join(ID_MRZ_FILL);
  const code = number.replace(/-/g, '');
  const tail = `${ID_MRZ_FILL.repeat(4)}${code}${checkDigit(code)}`;
  const room = ID_MRZ_LENGTH - tail.length - 2;
  const names = `${surname}${given ? ID_MRZ_FILL.repeat(2) + given : ''}`.slice(0, room);
  const line = `${ID_MRZ_FILL.repeat(2)}${names}${tail}`;
  return line.padEnd(ID_MRZ_LENGTH, ID_MRZ_FILL);
}

// Hand scrawled signature from the name and looks seed: {d, box: [x, y, width, height]}
export function signaturePath(name, looks) {
  const rng = rngFor(`signature:${name}|${looks}`);
  const words = String(name).split(/\s+/).filter(Boolean);
  const lean = ([x, y]) => [x - y * SIGN_SLANT, y];
  const strokes = [];
  const all = [];
  let x = 0;
  words.forEach((word, wordIndex) => {
    const points = [];
    const cap = SIGN_CAP * rng.range(0.8, 1.1) * (wordIndex === 0 ? 1 : 0.85);
    // Capital: up from the line, a loop at the top, back down
    points.push([x, rng.range(-0.5, 1)], [x + 2.5, -cap], [x + rng.range(4, 6), -cap * rng.range(0.55, 0.75)], [x + rng.range(1.5, 3), rng.range(0, 1.5)]);
    x += rng.range(5, 7);
    const letters = [...word.toLowerCase().slice(1)].slice(0, SIGN_LETTERS_MAX);
    letters.forEach((letter, index) => {
      const width = rng.range(...SIGN_LETTER_W);
      const fade = 1 - (index / Math.max(1, letters.length)) * 0.45;
      const height = TALL.includes(letter) ? SIGN_CAP * rng.range(0.6, 0.8) : SIGN_X_HEIGHT * rng.range(0.55, 1.1) * fade;
      points.push([x + width * 0.45, -height]);
      points.push([x + width, LOW.includes(letter) ? SIGN_X_HEIGHT * rng.range(0.6, 0.9) : rng.range(-0.6, 0.8)]);
      x += width;
    });
    // A longer word trails off in a flat line
    if (word.length - 1 > SIGN_LETTERS_MAX) {
      x += rng.range(4, 8);
      points.push([x, rng.range(-1.5, 0.5)]);
    }
    const leaned = points.map(lean);
    all.push(...leaned);
    strokes.push(smoothPath(leaned));
    x += SIGN_WORD_GAP + rng.range(0, 2);
  });
  // Underline flourish back under the name
  const end = x - SIGN_WORD_GAP;
  const flourish = [[end - 1, rng.range(-1, 1)], [end * rng.range(0.55, 0.7), rng.range(4.5, 6.5)], [end * rng.range(0.05, 0.2), rng.range(3, 5)]].map(lean);
  all.push(...flourish);
  strokes.push(smoothPath(flourish));
  const xs = all.map((point) => point[0]);
  const ys = all.map((point) => point[1]);
  const box = [Math.min(...xs) - SIGN_PAD, Math.min(...ys) - SIGN_PAD, Math.max(...xs) - Math.min(...xs) + SIGN_PAD * 2, Math.max(...ys) - Math.min(...ys) + SIGN_PAD * 2].map(round);
  return { d: strokes.join(''), box };
}

// Where the office stamp lands: turn in degrees, shift as shares of its size
export function stampSpot(looks) {
  const rng = rngFor(`stamp:${looks}`);
  const share = () => Math.round(rng.range(...STAMP_SHIFT) * 100) / 100;
  return { turn: Math.round(rng.range(...STAMP_TURN_DEG)), dx: share(), dy: share() };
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
