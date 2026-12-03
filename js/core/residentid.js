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
export const NOTICE_OVERLAP = 0.2; // share of the office stamp's width the notice lies over
export const NOTICE_SIZE = [1.9, 0.62]; // notice width and height, in office stamp sizes
export const NOTICE_TURN_DEG = [-15, -8]; // notice slam angle range
export const NOTICE_RISE = [-0.12, 0.12]; // notice shift up or down, in office stamp sizes
export const NOTICE_SPLATS = [6, 11]; // ink drops thrown off the notice
export const NOTICE_BLOTS = 2; // heavy ink pools on the notice edge
export const NOTICE_VIEW = [190, 62]; // notice view box, units, same shape as NOTICE_SIZE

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

// Notice to vacate: slam angle, rise, ink drops and pools, the same on every load
export function noticeSpot(looks) {
  const rng = rngFor(`notice:${looks}`);
  const [width, height] = NOTICE_VIEW;
  const turn = Math.round(rng.range(...NOTICE_TURN_DEG));
  const rise = two(rng.range(...NOTICE_RISE));
  // Drops land just outside the frame, thrown along the slam
  const splats = Array.from({ length: rng.int(...NOTICE_SPLATS) }, () => {
    const side = rng.int(0, 3);
    const along = rng.next();
    const out = rng.range(2, 12);
    const x = side === 1 ? width + out : side === 3 ? -out : along * width;
    const y = side === 0 ? -out : side === 2 ? height + out : along * height;
    return { x: two(x), y: two(y), r: two(rng.range(0.6, 2.4)) };
  });
  const blots = Array.from({ length: NOTICE_BLOTS }, () => ({ x: two(rng.range(4, width - 4)), y: rng.chance(0.5) ? 5 : height - 5, rx: two(rng.range(5, 14)), ry: two(rng.range(1.5, 3.5)) }));
  return { turn, rise, splats, blots };
}

// Share of the office stamp's square the notice can cover, worst case over its slam angle
export function noticeCover(turnDeg = Math.max(...NOTICE_TURN_DEG.map(Math.abs)), rise = 0) {
  const [width, height] = NOTICE_SIZE;
  const angle = (Math.abs(turnDeg) * Math.PI) / 180;
  const boxWidth = width * Math.cos(angle) + height * Math.sin(angle);
  const boxHeight = width * Math.sin(angle) + height * Math.cos(angle);
  const across = Math.min(1, NOTICE_OVERLAP + (boxWidth - width) / 2);
  const top = rise + (1 + boxHeight) / 2;
  const bottom = rise + (1 - boxHeight) / 2;
  const up = Math.max(0, Math.min(1, top) - Math.max(0, bottom));
  return across * up;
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
