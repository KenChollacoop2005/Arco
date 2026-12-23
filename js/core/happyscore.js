import { HAPPY_SCORE_START, HAPPY_SCORE_WANT, HAPPY_SCORE_HATE, RENT_FULL_PERCENT, RENT_DROP_PER_POINT, RENT_FLOOR_PERCENT, RENT_BONUS_PERCENT } from '../config.js';

// Arcology happiness score and the rent percent it sets (Run M6)
const HUNDREDTHS = 100; // boosts come in hundredths; this only clears float noise

const clean = (value) => Math.round(value * HUNDREDTHS) / HUNDREDTHS;

// One count per hate: own hates by place, perk hates by perk
const hateKey = (hate, index) => (hate.id === 'perk' ? `perk:${hate.perk}` : `own:${index}`);

// Housed resident's score: start, less unmet wants and hates, plus boosts
// Needs and the dream never count; null when not housed
export function happinessScore(evaluation) {
  if (!evaluation || evaluation.home === null || evaluation.home === undefined) return null;
  const unmet = evaluation.wants.filter((want) => !want.met);
  const seen = new Set();
  const hates = evaluation.hates.filter((hate, index) => {
    if (!hate.triggered || seen.has(hateKey(hate, index))) return false;
    seen.add(hateKey(hate, index));
    return true;
  });
  const boost = evaluation.boost || 0;
  const score = Math.max(0, clean(HAPPY_SCORE_START - unmet.length * HAPPY_SCORE_WANT - hates.length * HAPPY_SCORE_HATE + boost));
  return { score, unmet, hates, boosts: evaluation.boosts || [], boost, percent: rentPercent(score) };
}

// Rent percent of base: down to the floor below 5, bonus steps above
export function rentPercent(score) {
  if (score <= HAPPY_SCORE_START) return Math.max(RENT_FLOOR_PERCENT, RENT_FULL_PERCENT - RENT_DROP_PER_POINT * (HAPPY_SCORE_START - score));
  const steps = [RENT_FULL_PERCENT, ...RENT_BONUS_PERCENT];
  const over = score - HAPPY_SCORE_START;
  const whole = Math.floor(over);
  if (whole >= steps.length - 1) return steps[steps.length - 1];
  return steps[whole] + (steps[whole + 1] - steps[whole]) * (over - whole);
}

// A stored filing's score, or one worked out from older counts
// Older counts mix in unmet needs and count hates per source
export function filedScore(facts) {
  if (!facts || typeof facts !== 'object') return null;
  if (Number.isFinite(facts.score)) return facts.score;
  if (!Number.isInteger(facts.asked) || !Number.isInteger(facts.met)) return null;
  const hates = Number.isInteger(facts.hates) ? facts.hates : 0;
  return Math.max(0, clean(HAPPY_SCORE_START - (facts.asked - facts.met) * HAPPY_SCORE_WANT - hates * HAPPY_SCORE_HATE + (Number.isFinite(facts.boost) ? facts.boost : 0)));
}
