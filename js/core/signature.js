import { hashString, makeRng } from './rng.js';
import SCRIPT_GLYPHS from '../../vendor/hershey/scripts.js';
import CURSIVE_GLYPHS from '../../vendor/hershey/cursive.js';
import PRINT_GLYPHS from '../../vendor/hershey/futural.js';

export const SIGN_FONTS = { neat: 0.45, quick: 0.35, print: 0.2 }; // neat cursive, quick scrawl, print
export const SIGN_FORMS = { full: 1, initialSurname: 1, firstInitial: 1, initials: 1, first: 1 }; // name form per hand, equal odds
const SIGN_LEGIBILITY = { legible: 0.25, partial: 0.5, scrawl: 0.25 }; // per word, weighted to partial
const SIGN_CAPITALS = { plain: 0.5, big: 0.3, loop: 0.2 }; // first capital style
export const SIGN_ENDINGS = { none: 0.3, underline: 0.28, swing: 0.24, dots: 0.18 }; // flourish after the name
export const SIGN_INKS = { blueBlack: '#1c2647', black: '#161616', fadedBlue: '#5a78b4' }; // pen colours
// Single-stroke script styles on the Hershey script and cursive hands; classic keeps the rolled hand
export const SIGN_STYLES = { classic: 0.7, flowing: 0.08, looped: 0.08, monogram: 0.07, compact: 0.07 };
const STYLE_HANDS = {
  flowing: { font: 'neat', joined: true, angular: false, capital: 'plain', ending: 'swing', legibility: 'legible', slant: [0.25, 0.42] },
  looped: { font: 'quick', joined: true, angular: false, capital: 'loop', ending: 'underline', legibility: 'partial' },
  monogram: { font: 'quick', form: 'initialSurname', joined: true, angular: false, capital: 'big', ending: 'none', legibility: 'scrawl' },
  compact: { font: 'neat', form: 'firstInitial', joined: true, angular: false, capital: 'plain', ending: 'none', legibility: 'legible', spacing: [0.85, 0.95], size: [0.8, 0.95] },
}; // style overrides: fixed values, or [low, high] ranges
const PRINT_CAPITALS = ['plain', 'big']; // a printed capital never takes a cursive loop
const PRINT_ENDINGS = ['none', 'dots']; // a print hand never underlines or swings
const SIGN_JOINED_CHANCE = 0.5; // share of hands with one stroke through both names
const SIGN_ANGULAR_CHANCE = 0.3; // share of hands with sharp scrawl turns
const SIGN_SLANT = [-0.08, 0.42]; // lean, x per unit of height; below 0 leans back
const SIGN_SIZE = [0.8, 1.25]; // hand size, times the base
const SIGN_SPACING = [0.85, 1.2]; // letter advance, times the font's
const SIGN_PEN = [0.75, 1.4]; // pen width, units
const SIGN_WANDER = [0, 2.2]; // baseline wander, font units
const SIGN_WOBBLE = [0.1, 0.7]; // pen wobble, font units
const SIGN_PRESSURE = [0.3, 0.8]; // downstroke extra width, share of the pen
const SIGN_PAD = 3; // room round the signature in its view box
const FONT_SCALE = 0.62; // font units to signature units
const BASELINE = 9; // font row of the baseline
const JOIN_GAP = 1.6; // glyph ends this close join into one stroke
const CAPITAL_BIG = [1.3, 1.6]; // oversized first capital, times
const LOOP_RADIUS = [2.5, 4]; // loop on the first capital, font units
const LOOP_STEPS = 10; // points round the capital's loop
const LEGIBLE_PARTIAL = [1, 3]; // letters written before a word trails off
const SCRAWL_KEEP = [0.5, 0.85]; // share of trailed letters still drawn as humps
const SCRAWL_STEP = [7, 11]; // one hump's width, font units
const SCRAWL_HIGH = [6, 10]; // small letter hump height, font units
const SCRAWL_TALL = [12, 17]; // tall letter loop height, font units
const SCRAWL_LOW = [6, 10]; // descender loop depth, font units
const SCRAWL_FADE = 0.3; // humps shrink this much by the end
const SCRAWL_TAIL = [5, 10]; // rising exit stroke after the humps, font units
const SCRAWL_EXIT_RISE = [4, 8]; // the exit ends this far above the line
const SCRAWL_MIN_HUMPS = 2; // never one lone wave
const SCRAWL_LOOP_CHANCE = 0.4; // small letters drawn as a quick loop
const SCRAWL_MIN_SPAN = 7; // lowest a scrawl's height range may be, font units
const WORD_GAP = [6, 11]; // space between words, font units
const WANDER_WAVE = 0.045; // baseline wander waves per font unit
const WOBBLE_WAVES = [0.31, 0.17]; // pen wobble waves per font unit
const SMOOTH_STEPS = 3; // curve points per segment on round hands
const PRESS_SLOPE = 0.45; // segment counts as a downstroke past this slope
const TALL = 'bdfhklt'; // letters that rise to the capline
const LOW = 'gjpqy'; // letters that drop below the line
const FONTS = { neat: SCRIPT_GLYPHS, quick: CURSIVE_GLYPHS, print: PRINT_GLYPHS }; // glyph table per hand
const JOINS = { neat: true, quick: true, print: false }; // fonts whose letters join

const rngFor = (key) => makeRng(hashString(key));
const two = (value) => Math.round(value * 100) / 100;
const round = (value) => Math.round(value * 10) / 10;
const weighted = (rng, table) => {
  let roll = rng.next() * Object.values(table).reduce((sum, value) => sum + value, 0);
  for (const [key, weight] of Object.entries(table)) if ((roll -= weight) < 0) return key;
  return Object.keys(table)[0];
};

// One glyph: margins and strokes, baseline at 0, up negative
const glyphCache = new Map();
export function glyph(font, char) {
  const key = `${font}:${char}`;
  if (glyphCache.has(key)) return glyphCache.get(key);
  const code = char.charCodeAt(0);
  const text = FONTS[font][code >= 32 && code < 128 ? code - 32 : 0];
  const left = text.charCodeAt(0) - 82;
  const right = text.charCodeAt(1) - 82;
  const strokes = [];
  let stroke = [];
  for (let index = 2; index < text.length; index += 2) {
    if (text[index] === ' ' && text[index + 1] === 'R') {
      if (stroke.length) strokes.push(stroke);
      stroke = [];
      continue;
    }
    stroke.push([text.charCodeAt(index) - 82 - left, text.charCodeAt(index + 1) - 82 - BASELINE]);
  }
  if (stroke.length) strokes.push(stroke);
  const made = { width: right - left, strokes };
  glyphCache.set(key, made);
  return made;
}

// Plain letters only; accents dropped, other marks skipped
const plain = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^ -~]/g, '');

// The words a hand signs for a name form
export function signedWords(name, form) {
  const words = plain(name).split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['X'];
  const first = words[0];
  const last = words[words.length - 1];
  if (words.length === 1) return form === 'initials' ? [`${first[0]}.`] : [first];
  if (form === 'initialSurname') return [`${first[0]}.`, last];
  if (form === 'firstInitial') return [first, `${last[0]}.`];
  if (form === 'initials') return [`${first[0]}.${last[0]}.`];
  if (form === 'first') return [first];
  return words;
}

// One resident's hand, seeded from name and looks
export function signatureHand(name, looks) {
  const rng = rngFor(`hand:${name}|${looks}`);
  const hand = {
    font: weighted(rng, SIGN_FONTS),
    form: weighted(rng, SIGN_FORMS),
    joined: rng.chance(SIGN_JOINED_CHANCE),
    angular: rng.chance(SIGN_ANGULAR_CHANCE),
    capital: weighted(rng, SIGN_CAPITALS),
    ending: weighted(rng, SIGN_ENDINGS),
    ink: weighted(rng, { blueBlack: 1, black: 1, fadedBlue: 1 }),
    slant: two(rng.range(...SIGN_SLANT)),
    size: two(rng.range(...SIGN_SIZE)),
    spacing: two(rng.range(...SIGN_SPACING)),
    pen: two(rng.range(...SIGN_PEN)),
    wander: two(rng.range(...SIGN_WANDER)),
    wobble: two(rng.range(...SIGN_WOBBLE)),
    pressure: two(rng.range(...SIGN_PRESSURE)),
  };
  const style = weighted(rng, SIGN_STYLES);
  if (style !== 'classic') {
    for (const [field, value] of Object.entries(STYLE_HANDS[style])) hand[field] = Array.isArray(value) ? two(rng.range(...value)) : value;
    hand.style = style;
  }
  if (hand.font === 'print' && !PRINT_CAPITALS.includes(hand.capital)) hand.capital = 'plain';
  if (hand.font === 'print' && !PRINT_ENDINGS.includes(hand.ending)) hand.ending = 'none';
  return hand;
}

// Letters written before a word trails off; print never trails into cursive
export function legibleCount(rng, word, font = 'neat', forced = null) {
  if (word.includes('.') || !JOINS[font]) return word.length;
  const style = forced || weighted(rng, SIGN_LEGIBILITY);
  if (style === 'legible') return word.length;
  if (style === 'scrawl') return 1;
  return Math.min(word.length, rng.int(...LEGIBLE_PARTIAL) + 1);
}

// Fast cursive for the trailed letters, from the pen's spot: loops and humps of varying height, a rising exit
export function scrawl(rng, letters, from, angular) {
  const points = [];
  let x = from[0];
  const share = rng.range(...SCRAWL_KEEP);
  const picked = [...letters].filter(() => rng.next() < share);
  const kept = [...picked];
  for (let index = 0; kept.length < SCRAWL_MIN_HUMPS; index++) kept.push(letters[index % letters.length] || 'n');
  kept.forEach((letter, index) => {
    const step = rng.range(...SCRAWL_STEP) * (angular ? 0.8 : 1);
    const fade = 1 - (index / Math.max(1, kept.length)) * SCRAWL_FADE;
    if (LOW.includes(letter)) {
      // Descender: down below the line, loop back up
      const depth = rng.range(...SCRAWL_LOW) * fade;
      points.push([x + step * 0.45, -rng.range(3, 5)], [x + step * 0.5, depth], [x + step * 0.25, depth * 0.55], [x + step, -rng.range(2, 4)]);
    } else if (TALL.includes(letter)) {
      // Ascender: up past the hump height, loop back down
      const high = rng.range(...SCRAWL_TALL) * fade;
      points.push([x + step * 0.55, -high], [x + step * 0.3, -high * 0.6], [x + step * 0.7, 0]);
    } else if (!angular && rng.chance(SCRAWL_LOOP_CHANCE)) {
      // Quick e-like loop
      const high = rng.range(...SCRAWL_HIGH) * fade;
      points.push([x + step * 0.6, -high], [x + step * 0.25, -high * 0.55], [x + step, rng.range(-1, 0.5)]);
    } else {
      const high = rng.range(...SCRAWL_HIGH) * fade * (index % 2 === 0 ? 1 : rng.range(0.6, 0.85));
      points.push([x + step * 0.45, -high], [x + step, rng.range(-1, 0.5)]);
    }
    x += step;
  });
  points.push([x + rng.range(...SCRAWL_TAIL), -rng.range(...SCRAWL_EXIT_RISE)]);
  // Too flat to read as writing: stretch it taller
  const span = scrawlSpan(points);
  return span >= SCRAWL_MIN_SPAN ? points : points.map(([px, py]) => [px, (py * SCRAWL_MIN_SPAN) / Math.max(span, 1)]);
}

// Height range of a scrawl, font units: flat waves read as a tilde
export const scrawlSpan = (points) => Math.max(...points.map((point) => point[1])) - Math.min(...points.map((point) => point[1]));
export { SCRAWL_MIN_SPAN };

// Catmull-Rom points between the given ones
export function smooth(points) {
  if (points.length < 3) return points;
  const out = [points[0]];
  for (let index = 0; index < points.length - 1; index++) {
    const [p0, p1, p2, p3] = [points[Math.max(0, index - 1)], points[index], points[index + 1], points[Math.min(points.length - 1, index + 2)]];
    for (let step = 1; step <= SMOOTH_STEPS; step++) {
      const t = step / SMOOTH_STEPS;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([0, 1].map((axis) => 0.5 * (2 * p1[axis] + (p2[axis] - p0[axis]) * t + (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * t2 + (3 * p1[axis] - p0[axis] - 3 * p2[axis] + p3[axis]) * t3)));
    }
  }
  return out;
}

// Small loop drawn into a stroke's first point
export function loopInto(stroke, radius) {
  const [x, y] = stroke[0];
  const loop = [];
  for (let step = 0; step < LOOP_STEPS; step++) {
    const turn = Math.PI / 2 - (step / LOOP_STEPS) * Math.PI * 2;
    loop.push([x + Math.cos(turn) * radius * 0.8, y - radius + Math.sin(turn) * radius]);
  }
  return [...loop, ...stroke];
}

// Strokes of the whole signature in font units, before the hand's wobble
function layout(rng, hand, words) {
  const strokes = [];
  const join = JOINS[hand.font];
  let x = 0;
  words.forEach((word, wordIndex) => {
    const keep = legibleCount(rng, word, hand.font, hand.legibility || null);
    const before = strokes.length;
    [...word.slice(0, keep)].forEach((char, charIndex) => {
      const shape = glyph(hand.font, char);
      const first = wordIndex === 0 && charIndex === 0;
      const scale = first && hand.capital === 'big' ? rng.range(...CAPITAL_BIG) : 1;
      shape.strokes.forEach((points, strokeIndex) => {
        let placed = points.map(([px, py]) => [x + px * scale, py * scale]);
        if (first && strokeIndex === 0 && hand.capital === 'loop') placed = loopInto(placed, rng.range(...LOOP_RADIUS));
        const last = strokes.length > before ? strokes[strokes.length - 1] : null;
        const end = last && last[last.length - 1];
        if (join && end && Math.hypot(end[0] - placed[0][0], end[1] - placed[0][1]) < JOIN_GAP) last.push(...placed.slice(1));
        else strokes.push(placed);
      });
      x += shape.width * scale * hand.spacing;
    });
    if (keep < word.length) {
      const last = strokes[strokes.length - 1];
      const end = last ? last[last.length - 1] : [x, 0];
      const tail = scrawl(rng, word.slice(keep).toLowerCase(), [Math.max(end[0], x - 4), end[1]], hand.angular);
      if (join && last) last.push(...tail);
      else strokes.push([[x - 2, -rng.range(2, 5)], ...tail]);
      x = tail[tail.length - 1][0];
    }
    // One stroke through both names when the hand joins them
    if (hand.joined && join && wordIndex > 0 && strokes.length > before && before > 0) {
      const joined = strokes[before - 1];
      joined.push(...strokes[before]);
      strokes.splice(before, 1);
    }
    x += rng.range(...WORD_GAP) * hand.spacing;
  });
  const end = x - WORD_GAP[0] * hand.spacing;
  const last = strokes[strokes.length - 1];
  const exit = last[last.length - 1];
  const ending = hand.ending;
  if (ending === 'underline') {
    // An underline is always one smooth curve, even in an angular hand
    const under = [[rng.range(-4, 6), rng.range(4, 7)], [end * rng.range(0.45, 0.6), rng.range(6, 9)], [end + rng.range(4, 12), rng.range(2, 6)]];
    under.soft = true;
    strokes.push(under);
  }
  if (ending === 'swing') last.push([exit[0] + rng.range(4, 8), rng.range(5, 8)], [end * rng.range(0.45, 0.6), rng.range(9, 12)], [rng.range(0, end * 0.2), rng.range(7, 10)]);
  if (ending === 'dots') {
    const dots = rng.chance(0.5) ? 2 : 1;
    for (let dot = 0; dot < dots; dot++) {
      const at = [end + 4 + dot * 4, -rng.range(1, 3)];
      strokes.push([at, [at[0] + 0.7, at[1] + 0.4]]);
    }
  }
  return strokes;
}

// Hand scrawled signature: {d, press, box, hand}; press holds the thicker downstrokes
export function signaturePath(name, looks) {
  const hand = signatureHand(name, looks);
  const rng = rngFor(`signature:${name}|${looks}`);
  const words = signedWords(name, hand.form);
  const phases = [rng.range(0, Math.PI * 2), rng.range(0, Math.PI * 2), rng.range(0, Math.PI * 2)];
  const shaped = layout(rng, hand, words).map((stroke) => {
    const moved = stroke.map(([x, y]) => {
      const wobble = hand.wobble * 0.5 * (Math.sin(x * WOBBLE_WAVES[0] + phases[1]) + Math.sin(y * WOBBLE_WAVES[1] + x * 0.05 + phases[2]));
      const lifted = y + hand.wander * Math.sin(x * WANDER_WAVE + phases[0]) + wobble;
      return [(x - lifted * hand.slant) * FONT_SCALE, lifted * FONT_SCALE];
    });
    return hand.angular && !stroke.soft ? moved : smooth(moved);
  });
  const all = shaped.flat();
  const line = (points) => points.map(([x, y], index) => `${index ? 'L' : 'M'}${round(x)} ${round(y)}`).join('');
  const press = [];
  for (const stroke of shaped) {
    let run = [];
    for (let index = 1; index < stroke.length; index++) {
      const [a, b] = [stroke[index - 1], stroke[index]];
      const down = b[1] - a[1] > PRESS_SLOPE * Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (down) run.push(...(run.length ? [b] : [a, b]));
      else if (run.length) {
        press.push(line(run));
        run = [];
      }
    }
    if (run.length) press.push(line(run));
  }
  const xs = all.map((point) => point[0]);
  const ys = all.map((point) => point[1]);
  const box = [Math.min(...xs) - SIGN_PAD, Math.min(...ys) - SIGN_PAD, Math.max(...xs) - Math.min(...xs) + SIGN_PAD * 2, Math.max(...ys) - Math.min(...ys) + SIGN_PAD * 2].map(round);
  return { d: shaped.map(line).join(''), press: press.join(''), box, hand, words };
}

const LETTER_TOP = -16; // lettering box top, signature units above the baseline
const LETTER_BOTTOM = 8; // lettering box bottom, room for descenders

// Plain lettering in a Hershey hand, every letter kept: {d, box}; for labels, not signatures
export function letteredPath(text, font = 'quick') {
  const strokes = [];
  let x = 0;
  for (const char of plain(text)) {
    const shape = glyph(font, char);
    for (const points of shape.strokes) strokes.push(points.map(([px, py]) => [x + px, py]));
    x += shape.width;
  }
  const shaped = strokes.map((stroke) => smooth(stroke.map(([px, py]) => [px * FONT_SCALE, py * FONT_SCALE])));
  const all = shaped.flat();
  if (all.length === 0) return { d: '', box: [0, 0, 1, 1] };
  const line = (points) => points.map(([px, py], index) => `${index ? 'L' : 'M'}${round(px)} ${round(py)}`).join('');
  const xs = all.map((point) => point[0]);
  const ys = all.map((point) => point[1]);
  // One line height for every word, so names letter at one size
  const box = [Math.min(...xs) - 1, LETTER_TOP, Math.max(...xs) - Math.min(...xs) + 2, LETTER_BOTTOM - LETTER_TOP].map(round);
  return { d: shaped.map(line).join(''), box };
}

const PLAYER_JITTER = 1.2; // a quick hand's first letter, font units off the glyph
const PLAYER_SLANT = [0.15, 0.35]; // the player's lean, x per unit of height
const PLAYER_GAP = [1, 4]; // pen lift between the letter and the scrawl, font units
const PLAYER_SCRAWL = 'nmun'; // humps for a name with nothing else to scrawl

// The player's signature on a form, from their id: the first letter or digit loosely, then a scrawl; one or two strokes
export function playerSignature(username, playerId) {
  const rng = rngFor(`player-sign:${playerId}`);
  const name = plain(username || '');
  const lead = name.match(/[A-Za-z0-9]/);
  const slant = rng.range(...PLAYER_SLANT);
  const strokes = [];
  let x = 0;
  if (lead) {
    // Every pen stroke of the glyph run together, as a fast hand writes it
    const shape = glyph('quick', /[a-z]/.test(lead[0]) ? lead[0].toUpperCase() : lead[0]);
    const points = shape.strokes.flat().map(([px, py]) => [px + rng.range(-PLAYER_JITTER, PLAYER_JITTER), py + rng.range(-PLAYER_JITTER, PLAYER_JITTER)]);
    if (points.length > 1) strokes.push(points);
    x = shape.width + rng.range(...PLAYER_GAP);
  }
  const rest = name.slice(lead ? lead.index + 1 : 0).toLowerCase().replace(/[^a-z]/g, '');
  strokes.push(scrawl(rng, rest.length >= SCRAWL_MIN_HUMPS ? rest : PLAYER_SCRAWL, [x, 0], rng.chance(SIGN_ANGULAR_CHANCE)));
  const shaped = strokes.map((stroke) => smooth(stroke.map(([px, py]) => [(px - py * slant) * FONT_SCALE, py * FONT_SCALE])));
  const all = shaped.flat();
  const xs = all.map((point) => point[0]);
  const ys = all.map((point) => point[1]);
  const box = [Math.min(...xs) - SIGN_PAD, Math.min(...ys) - SIGN_PAD, Math.max(...xs) - Math.min(...xs) + SIGN_PAD * 2, Math.max(...ys) - Math.min(...ys) + SIGN_PAD * 2].map(round);
  const line = (points) => points.map(([px, py], index) => `${index ? 'L' : 'M'}${round(px)} ${round(py)}`).join('');
  return { strokes: shaped.map(line), box, lead: lead ? lead[0] : null, ink: SIGN_INKS.blueBlack };
}
