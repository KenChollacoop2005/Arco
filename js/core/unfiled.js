import { PIECE_ID_BASE } from '../config.js';

// One plan piece as text: kind, cell and turn
const pieceText = (piece) => (piece ? `${piece.key}@${piece.cell.join(',')}@${piece.rot & 3}` : null);

// The piece a resident lives in, as text; null when unhoused
export function homePiece(plan, key) {
  const home = plan && plan.residents ? plan.residents[key] : undefined;
  if (home === null || home === undefined) return null;
  return home >= PIECE_ID_BASE ? pieceText(plan.pieces[home - PIECE_ID_BASE]) : `site:${home}`;
}

// Every need, want, hate and dream result of one evaluation, as text
export function traitResults(evaluation) {
  if (!evaluation || evaluation.home === null || evaluation.home === undefined) return null;
  const flags = (list, field) => (list || []).map((entry) => (entry && entry[field] ? 1 : 0)).join('');
  return [flags(evaluation.needs, 'met'), flags(evaluation.wants, 'met'), flags(evaluation.hates, 'triggered'), evaluation.dream ? (evaluation.dream.met ? 1 : 0) : '-'].join('|');
}

// Residents whose home or any result differs from the last filed plan, scored by today's rules
// current and filed: {plan, evaluations: [{id, ...}]}; keys: the live resident keys in order
export function unfiledKeys(keys, current, filed) {
  const byId = (evaluations) => new Map((evaluations || []).map((entry) => [entry.id, entry]));
  const now = byId(current.evaluations);
  const then = byId(filed ? filed.evaluations : []);
  return keys.filter((key) => {
    const home = homePiece(current.plan, key);
    const filedHome = filed ? homePiece(filed.plan, key) : null;
    if (home !== filedHome) return true;
    if (home === null) return false;
    return traitResults(now.get(key)) !== traitResults(then.get(key));
  });
}

// A row's state: a need missing, perfectly happy, or in between
export function residentMood(evaluation) {
  if (!evaluation || evaluation.home === null || evaluation.home === undefined) return null;
  if ((evaluation.needs || []).some((need) => !need.met)) return 'need';
  return evaluation.happy ? 'happy' : 'mixed';
}

// An evaluation only while it belongs to the resident's home now; a moved resident waits for the next score
export const currentEvaluation = (evaluation, record) => (evaluation && record && evaluation.home === record.home ? evaluation : null);
