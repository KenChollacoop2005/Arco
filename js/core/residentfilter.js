import { RESIDENT_RARITIES } from '../config.js';
import { rarityOf } from './rarity.js';

// Residents tray filters, pure: rarity chips first, then tick boxes that combine
export const RARITY_CHIPS = ['all', ...RESIDENT_RARITIES]; // first filter layer
export const TRAIT_CHECKS = ['perk', 'hates', 'like', 'in', 'out']; // second filter layer
export const emptyChoice = () => ({ search: '', rarity: 'all', checks: [] });

// Records that pass: name search (any case), the rarity chip, and every ticked box
// traitsOf(record): {perk, like} as true or false; in and out together keep both
export function filterResidents(records, choice, traitsOf) {
  const search = (choice.search || '').trim().toLowerCase();
  const checks = new Set(choice.checks || []);
  const place = checks.has('in') === checks.has('out') ? null : checks.has('in') ? 'in' : 'out';
  return records.filter((record) => {
    if (search && !record.name.toLowerCase().includes(search)) return false;
    if (choice.rarity && choice.rarity !== 'all' && rarityOf(record) !== choice.rarity) return false;
    const traits = traitsOf(record);
    if (checks.has('perk') && !traits.perk) return false;
    if (checks.has('like') && !traits.like) return false;
    if (checks.has('hates') && !(record.hates || []).length) return false;
    if (place === 'in' && record.home === null) return false;
    if (place === 'out' && record.home !== null) return false;
    return true;
  });
}

// True when any filter narrows the list
export const filtering = (choice) => !!(choice.search || '').trim() || (choice.rarity && choice.rarity !== 'all') || (choice.checks || []).length > 0;
