import { hashString, mixSeed, makeRng } from './rng.js';
import { residentKey, ownedIdOf } from './arcology.js';
import { residentNumber } from './residentid.js';

const NEXT_TO_SALT = 0x6e7874; // keeps the neighbour roll apart from other rolls
const HOUSED = 'arcology'; // owned status of a resident living in the Arcology
const GONE = 'former'; // owned status of a resident who has left

// A player's own resident key, as plans and wants name them
const ownKey = (resident) => typeof resident === 'string' && Number.isInteger(ownedIdOf(resident));

// A next-to want that still names a resident from its Daily puzzle
export const puzzleTarget = (trait) => !!trait && trait.id === 'nextto' && !ownKey(trait.resident);

// Owned rows {id, status} as the neighbour pool: housed first, else anyone still in the collection
export function neighbourPool(rows, selfId = null) {
  const live = rows.filter((row) => row.status !== GONE && row.id !== selfId);
  const housed = live.filter((row) => row.status === HOUSED);
  return (housed.length > 0 ? housed : live).map((row) => residentKey(row.id));
}

// The record with each puzzle next-to want aimed once at one of the player's residents, seeded by the resident's ID
// pool: plan keys from neighbourPool; empty gives the generic neighbour want
export function aimNextTo(record, pool) {
  if (!Array.isArray(record.wants) || !record.wants.some(puzzleTarget)) return record;
  const rng = makeRng(mixSeed(hashString(residentNumber(record.looks)), NEXT_TO_SALT));
  const wants = record.wants.map((trait) => {
    if (!puzzleTarget(trait)) return trait;
    return pool.length > 0 ? { ...trait, resident: rng.pick([...pool].sort()) } : { id: 'neighbour' };
  });
  return { ...record, wants };
}

// Wants as judged: a next-to whose resident has gone reads as the generic neighbour want
// liveKeys: plan keys of the player's residents still here
export function liveWants(wants, liveKeys) {
  if (!Array.isArray(wants)) return wants;
  return wants.map((trait) => (trait && trait.id === 'nextto' && ownKey(trait.resident) && !liveKeys.has(trait.resident) ? { id: 'neighbour' } : trait));
}
