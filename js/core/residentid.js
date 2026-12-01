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
export const SIGN_WORD_GAP = 5; // pen lift between words, units
export const SIGN_PAD = 3; // room around the signature in its view box
export const SIGN_SLANT = [-0.1, 0.5]; // lean per hand, x per unit of height; below 0 leans back
export const SIGN_SIZE = [0.75, 1.3]; // hand size, times the base
export const SIGN_SPACING = [0.7, 1.55]; // letter width per hand, times the base
export const SIGN_PEN = [0.75, 1.6]; // pen width per hand, units
export const SIGN_LIFT = [1.2, 2.6]; // gap between separate letters, units
export const SIGN_JOINED_CHANCE = 0.55; // share of hands that join their letters
export const SIGN_ANGULAR_CHANCE = 0.3; // share of hands with sharp turns
export const SIGN_FORMS = { full: 0.45, short: 0.3, initials: 0.25 }; // full name, first initial and surname, initials only
export const SIGN_ENDINGS = { underline: 0.35, flourish: 0.35, none: 0.3 }; // stroke under the name
export const SIGN_INKS = { blueBlack: '#1c2647', black: '#161616', fadedBlue: '#5a78b4' }; // pen colours
export const STAMP_TURN_DEG = [-24, 18]; // stamp rotation range
export const STAMP_SPOT_X = [0.3, 1.0]; // stamp centre across the photo, share of its width
export const STAMP_SPOT_Y = [1.08, 1.28]; // stamp centre down the photo, share of its height; never above its bottom edge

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

const weighted = (rng, table) => {
  let roll = rng.next() * Object.values(table).reduce((sum, value) => sum + value, 0);
  for (const [key, weight] of Object.entries(table)) if ((roll -= weight) < 0) return key;
  return Object.keys(table)[0];
};
const two = (value) => Math.round(value * 100) / 100;
const sharpPath = (points) => points.map(([x, y], index) => `${index ? 'L' : 'M'}${round(x)} ${round(y)}`).join('');

// One resident's hand, seeded from name and looks: lean, size, spacing, joins, form, ending, ink, pen
export function signatureHand(name, looks) {
  const rng = rngFor(`hand:${name}|${looks}`);
  return {
    slant: two(rng.range(...SIGN_SLANT)),
    size: two(rng.range(...SIGN_SIZE)),
    spacing: two(rng.range(...SIGN_SPACING)),
    pen: two(rng.range(...SIGN_PEN)),
    joined: rng.chance(SIGN_JOINED_CHANCE),
    angular: rng.chance(SIGN_ANGULAR_CHANCE),
    form: weighted(rng, SIGN_FORMS),
    ending: weighted(rng, SIGN_ENDINGS),
    ink: weighted(rng, { blueBlack: 1, black: 1, fadedBlue: 1 }),
  };
}

// Words the hand writes: the full name, first initial and surname, or initials
function signedWords(name, form) {
  const words = String(name).split(/\s+/).filter(Boolean);
  if (words.length < 2 || form === 'full') return words.map((word) => ({ word, initial: false }));
  if (form === 'initials') return words.map((word) => ({ word: word[0], initial: true }));
  return [{ word: words[0][0], initial: true }, { word: words[words.length - 1], initial: false }];
}

// Hand scrawled signature from the name and looks seed: {d, box: [x, y, width, height], hand}
export function signaturePath(name, looks) {
  const hand = signatureHand(name, looks);
  const rng = rngFor(`signature:${name}|${looks}`);
  const lean = ([x, y]) => [x - y * hand.slant, y];
  const draw = hand.angular ? sharpPath : smoothPath;
  const strokes = [];
  const all = [];
  const put = (points) => {
    const leaned = points.map(lean);
    all.push(...leaned);
    strokes.push(draw(leaned));
  };
  let x = 0;
  signedWords(name, hand.form).forEach(({ word, initial }, wordIndex) => {
    let points = [];
    const cap = SIGN_CAP * rng.range(0.8, 1.1) * (wordIndex === 0 ? 1 : 0.85);
    // Capital: up from the line, a loop at the top, back down
    points.push([x, rng.range(-0.5, 1)], [x + 2.5, -cap], [x + rng.range(4, 6), -cap * rng.range(0.55, 0.75)], [x + rng.range(1.5, 3), rng.range(0, 1.5)]);
    x += rng.range(5, 7) * hand.spacing;
    if (initial) {
      // An initial ends in a full stop
      put(points);
      put([[x, 0], [x + 0.6, 0.4]]);
      x += SIGN_WORD_GAP * hand.spacing + rng.range(0, 2);
      return;
    }
    if (!hand.joined) {
      put(points);
      points = [];
      x += rng.range(...SIGN_LIFT);
    }
    const letters = [...word.toLowerCase().slice(1)].slice(0, SIGN_LETTERS_MAX);
    letters.forEach((letter, index) => {
      const width = rng.range(...SIGN_LETTER_W) * hand.spacing;
      const fade = 1 - (index / Math.max(1, letters.length)) * 0.45;
      const height = TALL.includes(letter) ? SIGN_CAP * rng.range(0.6, 0.8) : SIGN_X_HEIGHT * rng.range(0.55, 1.1) * fade;
      const foot = LOW.includes(letter) ? SIGN_X_HEIGHT * rng.range(0.6, 0.9) : rng.range(-0.6, 0.8);
      if (hand.joined) {
        points.push([x + width * 0.45, -height], [x + width, foot]);
      } else {
        put([[x, rng.range(-0.4, 0.6)], [x + width * 0.45, -height], [x + width * 0.8, foot]]);
        x += rng.range(...SIGN_LIFT) * 0.5;
      }
      x += width;
    });
    // A longer word trails off in a flat line
    if (word.length - 1 > SIGN_LETTERS_MAX) {
      const from = hand.joined ? [] : [[x, 0]];
      x += rng.range(4, 8);
      if (hand.joined) points.push([x, rng.range(-1.5, 0.5)]);
      else put([...from, [x, rng.range(-1.5, 0.5)]]);
    }
    if (points.length > 1) put(points);
    x += SIGN_WORD_GAP * hand.spacing + rng.range(0, 2);
  });
  const end = x - SIGN_WORD_GAP * hand.spacing;
  if (hand.ending === 'flourish') put([[end - 1, rng.range(-1, 1)], [end * rng.range(0.55, 0.7), rng.range(4.5, 6.5)], [end * rng.range(0.05, 0.2), rng.range(3, 5)]]);
  if (hand.ending === 'underline') put([[rng.range(-2, 2), rng.range(4, 5.5)], [end * rng.range(0.5, 0.6), rng.range(4.5, 6.5)], [end + rng.range(0, 5), rng.range(3, 5.5)]]);
  const xs = all.map((point) => point[0]);
  const ys = all.map((point) => point[1]);
  const box = [Math.min(...xs) - SIGN_PAD, Math.min(...ys) - SIGN_PAD, Math.max(...xs) - Math.min(...xs) + SIGN_PAD * 2, Math.max(...ys) - Math.min(...ys) + SIGN_PAD * 2].map(round);
  return { d: strokes.join(''), box, hand };
}

// Where the office stamp lands: turn in degrees, centre as shares of the photo, below or beside the face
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
