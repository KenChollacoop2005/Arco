import { variantMounts } from './mounts.js';
import { powerRole } from './power.js';
import { rolesOf } from './water.js';
import { specialOf, amenityFunction } from './specials.js';
import { rollFunction, rollModifier, rollExtraNeeds } from './modfunctions.js';
import { quirkOf, pieceRarity } from './owned.js';

const PORT_ORDER = ['water-in', 'water-out', 'power', 'line']; // port types in reading order

// Port counts of a variant by type, in reading order; pass-throughs count too
export function portCounts(variant) {
  const counts = new Map();
  for (const port of variantMounts(variant)) counts.set(port.type, (counts.get(port.type) || 0) + 1);
  return PORT_ORDER.filter((type) => counts.has(type)).map((type) => ({ type, count: counts.get(type) }));
}

// What a variant needs to work: water or power it draws
export function needsOf(variant) {
  const instance = { ...variant, id: 0, x: 0, y: 0, z: 0, rot: 0 };
  const needs = [];
  if (rolesOf(instance, null).some((role) => role.kind === 'consumer')) needs.push('water');
  const role = powerRole(instance);
  if (role && role.kind === 'consumer') needs.push('power');
  return needs;
}

// Specials and quirks of an owned piece: special id, amenity function kind, quirk id
export function pieceExtras(piece) {
  const facts = { family: piece.family, rarity: pieceRarity(piece), seed: piece.seed || 0 };
  const special = specialOf(facts);
  const amenity = amenityFunction(facts);
  return { special, amenity: amenity ? amenity.kind : null, quirk: quirkOf(piece) };
}

// Arcology module function from the piece's own id; a special keeps its special
export function pieceFunction(piece) {
  if (specialOf({ family: piece.family, rarity: pieceRarity(piece), seed: piece.seed || 0 })) return null;
  return rollFunction({ family: piece.family, rarity: pieceRarity(piece), id: piece.id });
}

// An owned amenity's range modifier and extra requirements from its id; a special keeps neither
export function pieceRolls(piece) {
  if (specialOf({ family: piece.family, rarity: pieceRarity(piece), seed: piece.seed || 0 })) return { mod: null, extra: [] };
  const mod = rollModifier({ family: piece.family, rarity: pieceRarity(piece), id: piece.id });
  return { mod, extra: rollExtraNeeds({ family: piece.family, rarity: pieceRarity(piece), id: piece.id, mod }) };
}
