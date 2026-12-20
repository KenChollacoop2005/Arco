import { EXOTIC_DREAM_RULES, AMENITY_NEAR_CELLS } from '../config.js';

const LOWEST_PENTHOUSE_FLOOR = 2; // a penthouse sits on something, so floor 2 at the lowest
const hateCells = (trait) => (trait.cells === undefined ? AMENITY_NEAR_CELLS : trait.cells);
// An amenity hate that reaches as far as a dream needs that amenity
const hatesWithin = (type, cells) => (hate) => hate.type === type && cells <= hateCells(hate);

// Trait pairs no layout can meet together (want or dream met, hate clear); a test narrows a pair by its numbers
export const IMPOSSIBLE_PAIRS = [
  ['want:power', 'hate:cables'], // power reaches a home only through a wire on it
  ['want:roommate', 'dream:hermitretreat'],
  ['want:neighbour', 'dream:hermitretreat'],
  ['want:community', 'dream:hermitretreat'],
  ['want:nextto', 'dream:hermitretreat'],
  ['want:low', 'dream:hermitretreat', (low) => low.floor < LOWEST_PENTHOUSE_FLOOR],
  ['want:roommate', 'dream:hermittower'],
  ['want:low', 'dream:hermittower', (low) => low.floor < EXOTIC_DREAM_RULES.hermittower.floor],
  ['hate:heights', 'dream:hermittower', (heights) => heights.floor < EXOTIC_DREAM_RULES.hermittower.floor],
  ['hate:amenity', 'dream:hermittower', hatesWithin('shrine', EXOTIC_DREAM_RULES.hermittower.shrine)],
  ['want:low', 'dream:cartosummit', (low) => low.floor < EXOTIC_DREAM_RULES.cartosummit.floor],
  ['hate:heights', 'dream:cartosummit', (heights) => heights.floor < EXOTIC_DREAM_RULES.cartosummit.floor],
  ['hate:amenity', 'dream:cartovista', hatesWithin('lookout', EXOTIC_DREAM_RULES.cartovista.lookout)],
  ['want:high', 'dream:ratundercroft'],
  ['hate:ground', 'dream:ratundercroft'],
  ['hate:amenity', 'dream:mentorlibrary', hatesWithin('library', EXOTIC_DREAM_RULES.mentorlibrary.library)],
  ['hate:amenity', 'dream:mentorschool', (hate) => hatesWithin('school', EXOTIC_DREAM_RULES.mentorschool.school)(hate) || hatesWithin('lookout', EXOTIC_DREAM_RULES.mentorschool.lookout)(hate)],
  ['hate:amenity', 'dream:alchemistbaths', hatesWithin('bathhouse', EXOTIC_DREAM_RULES.alchemistbaths.bathhouse)],
];

const tagOf = (trait) => `${trait.kind}:${trait.id}`;

// True when two tagged traits can never both be met
export function impossiblePair(first, second) {
  return IMPOSSIBLE_PAIRS.some(([one, two, narrow]) => {
    const [a, b] = tagOf(first) === one && tagOf(second) === two ? [first, second] : tagOf(first) === two && tagOf(second) === one ? [second, first] : [null, null];
    return !!a && (!narrow || narrow(a, b));
  });
}

// Traits of a resident or an evaluation, tagged; perk lines left out
const tagged = (holder) => [
  ...(holder.wants || []).filter((trait) => trait.id !== 'perk').map((trait) => ({ kind: 'want', ...trait })),
  ...(holder.hates || []).filter((trait) => trait.id !== 'perk').map((trait) => ({ kind: 'hate', ...trait })),
  ...(holder.dream ? [{ kind: 'dream', ...holder.dream }] : []),
];

// Impossible pairs on one resident (record or evaluation), as [first, second]
export function impossiblePairs(holder) {
  const traits = tagged(holder);
  const pairs = [];
  traits.forEach((first, index) => traits.slice(index + 1).forEach((second) => impossiblePair(first, second) && pairs.push([first, second])));
  return pairs;
}

// A resident issued before a rule change whose wants and hates cannot all be met
export const isWeirdo = (record) => !!record && impossiblePairs(record).length > 0;

// Failing halves of impossible pairs that never count toward a notice: one per pair
export function forgivenOf(evaluation) {
  const out = { wants: 0, hates: 0, dream: false };
  const failing = (trait) => (trait.kind === 'hate' ? !!trait.triggered : !trait.met);
  const used = new Set();
  for (const pair of impossiblePairs(evaluation)) {
    const half = pair.find((trait) => failing(trait) && !used.has(trait));
    if (!half) continue;
    used.add(half);
    if (half.kind === 'want') out.wants += 1;
    else if (half.kind === 'hate') out.hates += 1;
    else out.dream = true;
  }
  return out;
}
