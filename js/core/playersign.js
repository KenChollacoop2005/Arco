import { hashString, makeRng } from './rng.js';
import { glyph, smooth, loopInto, scrawl, playerSignature, SIGN_INKS } from './signature.js';

// Player signatures from username letters: six templates, one stroke of script each, pure, shared with the Worker
export const SIGN_TEMPLATES = ['full', 'initialTail', 'initialSquiggle', 'flourish', 'monogram', 'short']; // template ids, stored on the account
export const SIGN_VERSION = 1; // stored choice format
export const SIGN_SEED_MAX = 0x7fffffff; // largest stored seed
export const SIGN_CHOICES = 3; // cards per roll, each a different template
export const SIGN_KEEP_IDS = [2]; // accounts that keep their first signature and are never asked
const SIGN_LETTERS_MAX = 40; // longest stored letter run
const SHORT_NAME = 4; // letters at or under this lean to big flourishes
const LONG_NAME = 9; // letters at or over this lean to short form and initial and tail
const SHORT_FORM_MIN = 7; // fewest letters for a short form
const SHORT_PART = [3, 5]; // letters kept from a one-word name in the short form
const TEMPLATE_WEIGHTS = {
  short: { full: 2, initialTail: 1, initialSquiggle: 1, flourish: 3, monogram: 3, short: 0 },
  middle: { full: 2, initialTail: 2, initialSquiggle: 2, flourish: 2, monogram: 2, short: 1 },
  long: { full: 0.5, initialTail: 3, initialSquiggle: 2, flourish: 1, monogram: 1, short: 3 },
}; // template odds by name length
const SLANT = [0.12, 0.42]; // lean, x per unit of height
const CAPITAL = { full: [1, 1.35], initialTail: [1.45, 1.95], initialSquiggle: [1.35, 1.75], flourish: [1.9, 2.5], monogram: [1.3, 1.6], short: [1, 1.25] }; // capital size, times the tail
const TAIL = [2, 6]; // squiggle humps after an initial
const SQUIGGLE = [2, 3]; // humps in a short squiggle
const UNDERLINES = { none: 0.4, straight: 0.3, swoosh: 0.3 }; // underline kinds
const FONT = 'neat'; // joined script glyphs
const FONT_SCALE = 0.62; // font units to signature units
const PAD = 3; // room round the signature in its view box
const DOT_SIZE = 0.7; // a full stop's length, font units
const TINY = 2.5; // a glyph part this small is an i or j dot
const JOIN_LIFT = 2; // humps start this far above the line
const LETTER_GAP = 1.5; // extra room before a second capital, font units
const FLOURISH_LOOP = [5, 8]; // entry loop radius of a big flourish, font units
const FLOURISH_SWEEP = [0.55, 0.8]; // the swash under a big flourish, share of the capital's width
const MONOGRAM_OVERLAP = [0.45, 0.6]; // second letter starts this share into the first
const MONOGRAM_TURN = [1.08, 1.22]; // turns of the loose loop round a monogram
const MONOGRAM_ROOM = [3, 5]; // loop clearance round the letters, font units
const MONOGRAM_STEPS = 28; // points round the loop
const UNDER_DROP = [4, 7]; // underline depth below the line, font units

const round = (value) => Math.round(value * 10) / 10;
const weighted = (rng, table) => {
  let roll = rng.next() * Object.values(table).reduce((sum, value) => sum + value, 0);
  for (const [key, weight] of Object.entries(table)) if ((roll -= weight) < 0) return key;
  return Object.keys(table).find((key) => table[key] > 0);
};

// Words of a username, letters only: digits, underscores and marks split words; capitals inside start one
export function signatureWords(username) {
  const text = String(username || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const words = text.split(/[^A-Za-z]+/).flatMap((part) => part.split(/(?<=[a-z])(?=[A-Z])/)).filter(Boolean);
  return words.length > 0 ? words : ['X'];
}

// Letters stored with a choice, so a later rename never changes it
export const signatureLetters = (username) => signatureWords(username).join(' ').slice(0, SIGN_LETTERS_MAX);

const upper = (char) => char.toUpperCase();

// Second capital: the second word's, a capital inside the name, or the middle letter
function secondCapital(words) {
  if (words.length > 1) return { char: upper(words[1][0]), word: 1, at: 0 };
  const word = words[0];
  const inside = [...word].findIndex((char, index) => index > 0 && /[A-Z]/.test(char));
  const at = inside > 0 ? inside : Math.max(1, Math.floor(word.length / 2));
  return { char: upper(word[at] || word[0]), word: 0, at };
}

// One letter as a single pen line, the rest run together; an i or j dot and a t or F bar kept as marks for after
function letterLine(char, scale, x, y = 0) {
  const shape = glyph(FONT, char);
  const place = (points) => points.map(([px, py]) => [x + px * scale, y + py * scale]);
  const kindOf = (points) => {
    const xs = points.map((point) => point[0]);
    const ys = points.map((point) => point[1]);
    if (Math.max(...xs) - Math.min(...xs) < TINY && Math.max(...ys) - Math.min(...ys) < TINY) return 'dot';
    return points.length <= 2 && shape.strokes.length > 1 ? 'cross' : 'pen';
  };
  const pen = shape.strokes.filter((points) => kindOf(points) === 'pen');
  const marks = shape.strokes.filter((points) => kindOf(points) !== 'pen').map((points) => {
    const kind = kindOf(points);
    const [at] = place([points[0]]);
    return { kind, points: kind === 'dot' ? [at, [at[0] + DOT_SIZE, at[1] + 0.4]] : place(points) };
  });
  return { points: place((pen.length > 0 ? pen : shape.strokes).flat()), width: shape.width * scale, marks: pen.length > 0 ? marks : [] };
}

// Letters written joined from x: one line, and the pen's x after
function wordLine(text, x, firstScale = 1) {
  const points = [];
  const marks = [];
  let at = x;
  [...text].forEach((char, index) => {
    const letter = letterLine(char, index === 0 ? firstScale : 1, at);
    points.push(...letter.points);
    marks.push(...letter.marks);
    at += letter.width;
  });
  return { points, x: at, marks };
}

// Humps after a letter: a short scrawl of the given letters from the pen's spot
function squiggle(rng, letters, from, humps) {
  const source = (letters.toLowerCase().replace(/[^a-z]/g, '') || 'nmun').padEnd(humps, 'n');
  return scrawl(rng, source.slice(0, humps), [from[0], Math.min(from[1], -JOIN_LIFT)], false);
}

const endOf = (points) => points[points.length - 1];

// The six templates: each returns the pen line (one stroke) and the written width
const TEMPLATES = {
  full(rng, words, hand) {
    const text = upper(words.join('')[0]) + words.join('').slice(1);
    const line = wordLine(text, 0, hand.capital);
    return { pen: line.points, marks: line.marks };
  },
  initialTail(rng, words, hand) {
    const first = letterLine(upper(words[0][0]), hand.capital, 0);
    const rest = words.join('').slice(1);
    return { pen: [...first.points, ...squiggle(rng, rest, endOf(first.points), hand.tail)], marks: first.marks };
  },
  initialSquiggle(rng, words, hand) {
    const second = secondCapital(words);
    const first = letterLine(upper(words[0][0]), hand.capital, 0);
    const between = squiggle(rng, words[0].slice(1, second.word === 0 ? second.at : undefined), endOf(first.points), rng.int(...SQUIGGLE));
    const next = letterLine(second.char, hand.capital * 0.85, endOf(between)[0] + LETTER_GAP);
    const after = words[second.word].slice(second.at + 1);
    return { pen: [...first.points, ...between, ...next.points, ...squiggle(rng, after, endOf(next.points), rng.int(...SQUIGGLE))], marks: [...first.marks, ...next.marks] };
  },
  flourish(rng, words, hand) {
    const first = letterLine(upper(words[0][0]), hand.capital, 0);
    const looped = loopInto(first.points, rng.range(...FLOURISH_LOOP));
    const end = endOf(looped);
    const sweep = first.width * rng.range(...FLOURISH_SWEEP);
    const swash = [[end[0] + 2, end[1] + 4], [end[0] - sweep * 0.4, 5], [end[0] - sweep, 3], [end[0] - sweep * 0.6, -1], [end[0] + 3, -2]];
    return { pen: [...looped, ...swash, ...squiggle(rng, words.join('').slice(1), endOf(swash), 2)], marks: first.marks };
  },
  monogram(rng, words, hand) {
    const second = secondCapital(words);
    const first = letterLine(upper(words[0][0]), hand.capital, 0);
    const next = letterLine(second.char, hand.capital, first.width * rng.range(...MONOGRAM_OVERLAP));
    const letters = [...first.points, ...next.points];
    const xs = letters.map((point) => point[0]);
    const ys = letters.map((point) => point[1]);
    const room = rng.range(...MONOGRAM_ROOM);
    const middle = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    const radius = [(Math.max(...xs) - Math.min(...xs)) / 2 + room, (Math.max(...ys) - Math.min(...ys)) / 2 + room];
    const end = endOf(letters);
    const start = Math.atan2((end[1] - middle[1]) / radius[1], (end[0] - middle[0]) / radius[0]);
    const turns = rng.range(...MONOGRAM_TURN);
    const loop = [];
    for (let step = 1; step <= MONOGRAM_STEPS * turns; step++) {
      const angle = start + (step / MONOGRAM_STEPS) * Math.PI * 2;
      const grow = 1 + (step / MONOGRAM_STEPS) * 0.08;
      loop.push([middle[0] + Math.cos(angle) * radius[0] * grow, middle[1] + Math.sin(angle) * radius[1] * grow]);
    }
    return { pen: [...letters, ...loop], marks: [...first.marks, ...next.marks] };
  },
  short(rng, words, hand) {
    const letters = words.join('');
    const part = words.length > 1 ? words[0] : letters.slice(0, rng.int(...SHORT_PART));
    const initial = upper(words.length > 1 ? words[1][0] : letters[part.length] || letters[0]);
    const line = wordLine(upper(part[0]) + part.slice(1).toLowerCase(), 0, hand.capital);
    const mark = letterLine(initial, hand.capital, line.x + LETTER_GAP * 3);
    const dot = [Math.max(...mark.points.map(([px, py]) => px - py * hand.slant)) + 2, -0.6];
    return { pen: line.points, more: [mark.points], marks: [...line.marks, ...mark.marks, { kind: 'dot', points: [dot, [dot[0] + DOT_SIZE, dot[1] + 0.4]] }] };
  },
};

// The hand of a choice: slant, capital size, tail, underline; from its seed
function handOf(spec) {
  const rng = makeRng(hashString(`player-hand:${spec.t}:${spec.s}`));
  return { slant: rng.range(...SLANT), capital: rng.range(...CAPITAL[spec.t]), tail: rng.int(...TAIL), underline: weighted(rng, UNDERLINES) };
}

// One choice drawn: {strokes, parts, box, ink, template}; parts name each stroke pen, initial, dot, cross or underline
export function signatureFromChoice(spec) {
  const words = String(spec.n || '').split(' ').filter(Boolean);
  const hand = handOf(spec);
  const rng = makeRng(hashString(`player-sign:${spec.t}:${spec.s}:${spec.n}`));
  const made = TEMPLATES[spec.t](rng, words.length > 0 ? words : ['X'], hand);
  const parts = [{ kind: 'pen', points: made.pen }];
  for (const points of made.more || []) parts.push({ kind: 'initial', points });
  parts.push(...(made.marks || []));
  // Underline under the written run: straight, or a swoosh that curls back from the end
  const all = parts.flatMap((part) => part.points);
  const low = Math.min(...all.map((point) => point[0]));
  const high = Math.max(...all.map((point) => point[0]));
  const drop = rng.range(...UNDER_DROP);
  if (hand.underline === 'straight') parts.push({ kind: 'underline', points: [[low + rng.range(0, 4), drop], [high - rng.range(0, 6), drop + rng.range(-1.5, 0.5)]] });
  if (hand.underline === 'swoosh') parts.push({ kind: 'underline', points: [[high - (high - low) * 0.15, -2], [high + 3, drop * 0.5], [high - (high - low) * 0.5, drop + 2], [low + rng.range(0, 4), drop]] });
  const shaped = parts.map((part) => ({ kind: part.kind, points: (part.kind === 'pen' || part.kind === 'initial' || part.kind === 'underline' ? smooth : (points) => points)(part.points.map(([x, y]) => [(x - y * hand.slant) * FONT_SCALE, y * FONT_SCALE])) }));
  const line = (points) => points.map(([x, y], index) => `${index ? 'L' : 'M'}${round(x)} ${round(y)}`).join('');
  const points = shaped.flatMap((part) => part.points);
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const box = [Math.min(...xs) - PAD, Math.min(...ys) - PAD, Math.max(...xs) - Math.min(...xs) + PAD * 2, Math.max(...ys) - Math.min(...ys) + PAD * 2].map(round);
  return { strokes: shaped.map((part) => line(part.points)), parts: shaped.map((part) => ({ kind: part.kind, d: line(part.points), points: part.points })), box, ink: SIGN_INKS.blueBlack, template: spec.t };
}

// Templates a name may roll, with odds by its length
export function templateOdds(username) {
  const words = signatureWords(username);
  const count = words.join('').length;
  const table = { ...TEMPLATE_WEIGHTS[count <= SHORT_NAME ? 'short' : count >= LONG_NAME ? 'long' : 'middle'] };
  if (count < SHORT_FORM_MIN) table.short = 0;
  if (count < 2) table.monogram = table.initialSquiggle = 0;
  return table;
}

// Three choices from three different templates, seeded by the roll
export function signatureChoices(username, roll) {
  const rng = makeRng(hashString(`player-choices:${signatureLetters(username)}:${roll >>> 0}`));
  const table = templateOdds(username);
  const picked = [];
  while (picked.length < SIGN_CHOICES && Object.values(table).some((weight) => weight > 0)) {
    const template = weighted(rng, table);
    table[template] = 0;
    picked.push({ v: SIGN_VERSION, t: template, s: rng.int(1, SIGN_SEED_MAX), n: signatureLetters(username) });
  }
  return picked;
}

// A stored choice checked against the username: the choice, or null
export function cleanChoice(spec, username) {
  if (!spec || typeof spec !== 'object' || spec.v !== SIGN_VERSION || !SIGN_TEMPLATES.includes(spec.t)) return null;
  if (!Number.isInteger(spec.s) || spec.s < 1 || spec.s > SIGN_SEED_MAX) return null;
  if (spec.n !== signatureLetters(username)) return null;
  return { v: SIGN_VERSION, t: spec.t, s: spec.s, n: spec.n };
}

// The signature a player signs with: their chosen one, else the first one from their id
export function playerMark(player) {
  if (player && player.signature) return signatureFromChoice(player.signature);
  return playerSignature(player ? player.name : '', player ? player.playerId : 0);
}

// True when an account should pick a signature: none chosen yet and not kept
export const needsSignature = (row) => !!row && !row.signature && !SIGN_KEEP_IDS.includes(row.id);
