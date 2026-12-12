import { POINTS, WIRE_BUDGET_CELLS, PIPE_LENGTH_CELLS } from '../config.js';

export const TUTORIAL_CARDS = [
  { id: 'goal', loopMs: 4200, stillMs: 3600 },
  { id: 'place', loopMs: 4000, stillMs: 2600 },
  { id: 'move', loopMs: 4800, stillMs: 3400 },
  { id: 'residents', loopMs: 4600, stillMs: 3600 },
  { id: 'ports', loopMs: 4000, stillMs: 3800 },
  { id: 'power', loopMs: 4400, stillMs: 3600 },
  { id: 'water', loopMs: 4600, stillMs: 3800 },
  { id: 'scoring', loopMs: 4800, stillMs: 4000 },
  { id: 'arcology', loopMs: 3600, stillMs: 3000 },
  { id: 'daily', loopMs: 4000, stillMs: 3000 },
]; // card order, loop length and the still frame for reduced motion
export const TUTORIAL_LOOP_RANGE = [3000, 5000]; // every loop lasts this long, ms
export const TUTORIAL_CURSOR_START = [0.02, 1.08]; // cursor enters from here, share of the stage
export const TUTORIAL_PORTS = ['power-source', 'power-relay', 'power', 'water-source', 'water-out', 'water-in']; // port models on the Ports card, in order
export const TUTORIAL_SEEN_KEY = 'arco.tutorial.seen'; // set once finished or skipped on this device

const pointsWord = (value) => `${Math.abs(value)} ${Math.abs(value) === 1 ? 'point' : 'points'}`;

// Every number the copy names, read from config
export function tutorialNumbers(points = POINTS) {
  return {
    needMet: pointsWord(points.needMet),
    wantMet: pointsWord(points.wantMet),
    needMissed: pointsWord(points.needMissed),
    hate: pointsWord(points.hateTriggered),
    happy: pointsWord(points.happy),
    unused: pointsWord(points.unusedPiece),
    unusedCap: pointsWord(points.unusedCap),
    siteMove: pointsWord(points.siteMove),
    demolition: pointsWord(points.demolition),
    wireCells: String(WIRE_BUDGET_CELLS),
    pipeCells: String(PIPE_LENGTH_CELLS),
  };
}

// Fills {name} slots; an unknown name throws
export function fillTutorial(template, numbers = tutorialNumbers()) {
  return template.replace(/\{(\w+)\}/g, (match, name) => {
    if (!(name in numbers)) throw new Error(`no tutorial number ${name}`);
    return numbers[name];
  });
}

// Screen point between two, by share
export const screenBetween = (from, to, share) => from.map((value, axis) => value + (to[axis] - value) * share);

// Loop time, or the still frame under reduced motion
export function loopTime(card, elapsedMs, reduced) {
  if (reduced) return card.stillMs;
  return ((elapsedMs % card.loopMs) + card.loopMs) % card.loopMs;
}

// Share 0 to 1 of a time span
export function span(t, from, to, ease = true) {
  const share = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return ease ? share * share * (3 - 2 * share) : share;
}

// Point along a polyline at a share of its length
export function alongPath(points, share) {
  const lengths = points.slice(1).map((point, index) => Math.hypot(...point.map((value, axis) => value - points[index][axis])));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let left = Math.min(1, Math.max(0, share)) * total;
  for (let index = 0; index < lengths.length; index++) {
    if (left <= lengths[index] || index === lengths.length - 1) {
      const part = lengths[index] === 0 ? 0 : Math.min(1, left / lengths[index]);
      return points[index].map((value, axis) => value + (points[index + 1][axis] - value) * part);
    }
    left -= lengths[index];
  }
  return points[0].slice();
}

// The part of a polyline drawn by a share of its length
export function pathUpTo(points, share) {
  if (share <= 0) return [points[0].slice()];
  const lengths = points.slice(1).map((point, index) => Math.hypot(...point.map((value, axis) => value - points[index][axis])));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let left = Math.min(1, share) * total;
  const drawn = [points[0].slice()];
  for (let index = 0; index < lengths.length; index++) {
    if (left >= lengths[index]) {
      drawn.push(points[index + 1].slice());
      left -= lengths[index];
      continue;
    }
    const part = lengths[index] === 0 ? 0 : left / lengths[index];
    drawn.push(points[index].map((value, axis) => value + (points[index + 1][axis] - value) * part));
    break;
  }
  return drawn;
}

// Opens by itself on a Daily nobody here has seen
export const tutorialDue = ({ daily, deviceSeen, accountSeen }) => !!daily && !deviceSeen && !accountSeen;

// Next card index for a key, or null when the key does nothing
export function stepFor(key, index, count) {
  if (key === 'ArrowRight') return Math.min(count - 1, index + 1);
  if (key === 'ArrowLeft') return Math.max(0, index - 1);
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}
