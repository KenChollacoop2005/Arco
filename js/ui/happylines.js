import { COPY } from './copy.js';
import { HAPPY_SCORE_WANT, HAPPY_SCORE_HATE } from '../config.js';
import { traitText } from './residentview.js';
import { perkName } from './perktext.js';
import { PREFERENCE_PERK } from '../core/perkeffects.js';
import { FAVOURITE_SOURCE } from '../core/residents.js';

// Happiness breakdown lines for the inspector and the meter's hover (Run M6)
const PLACES = 100; // scores and boosts show at most two decimals

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => String(values[name]));
export const numberText = (value) => String(Math.round(value * PLACES) / PLACES);
const pointsText = (value) => (value > 0 ? `+${numberText(value)}` : numberText(value));
const lowerFirst = (text) => text.charAt(0).toLowerCase() + text.slice(1);

// A boost's source and giver: a resident's perk, a piece's function, a liked crop
function boostLine(boost, { nameOf, pieceName }) {
  const points = pointsText(boost.value);
  if (boost.source === FAVOURITE_SOURCE) return fill(COPY.happyFavourite, { points });
  if (boost.source === 'like') return fill(COPY.happyLike, { crop: ((COPY.crops || {})[boost.by] || {}).name || boost.by, points });
  const pieceSource = COPY.moduleFunctionNames[boost.source] || COPY.amenityFunctionNames[boost.source];
  if (pieceSource) return fill(COPY.happyBoost, { source: pieceSource, by: pieceName(boost.by), points });
  if (boost.by === undefined || boost.by === null || boost.source === PREFERENCE_PERK) return fill(COPY.happyBoostOwn, { source: perkName(boost.source), points });
  return fill(COPY.happyBoost, { source: perkName(boost.source), by: nameOf(boost.by), points });
}

// graded: happinessScore's result; paid: the rent percent the last filing set
export function happyLines(graded, paid, { nameOf = (id) => id, pieceName = (id) => String(id) } = {}) {
  if (!graded) return [];
  const lines = [
    ...graded.unmet.map((want) => fill(COPY.happyWant, { trait: lowerFirst(traitText('want', want, nameOf)), points: pointsText(-HAPPY_SCORE_WANT) })),
    ...graded.hates.map((hate) => fill(COPY.happyHate, { trait: lowerFirst(traitText('hate', hate, nameOf)), points: pointsText(-HAPPY_SCORE_HATE) })),
    ...graded.boosts.map((boost) => boostLine(boost, { nameOf, pieceName })),
    fill(COPY.happyScore, { score: numberText(graded.score) }),
    fill(COPY.happyRent, { percent: Math.round(graded.percent) }),
  ];
  // Until the next filing, the last filing's percent is paid
  if (Math.round(paid) !== Math.round(graded.percent)) lines.push(fill(COPY.happyRentPaid, { percent: Math.round(paid) }));
  return lines;
}
