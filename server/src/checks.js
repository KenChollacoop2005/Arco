import { anchorIds, sameSpot } from '../../js/core/puzzle.js';
import { variantKey } from '../../js/core/grid.js';
import { percentOf } from '../../js/core/scoring.js';
import { parseWiring } from '../../js/core/wiring.js';

const cellOk = (entry) => !!entry && Array.isArray(entry.cell) && entry.cell.length === 3 && entry.cell.every(Number.isInteger) && Number.isInteger(entry.rot);
const plainObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

// Layout shape alone, for puzzles the server has no file for
export function shapeProblems(layout) {
  if (!plainObject(layout) || !Array.isArray(layout.pieces) || !plainObject(layout.residents)) return ['bad-layout'];
  if (layout.site !== undefined && !plainObject(layout.site)) return ['bad-layout'];
  if (!parseWiring(layout.wires)) return ['bad-layout'];
  if (!layout.pieces.every((piece) => cellOk(piece) && typeof piece.key === 'string')) return ['bad-layout'];
  return [];
}

// Checks cheap enough per request: tray counts, anchors, residents, the stated percent
export function lightProblems(puzzle, layout, { points, percent }) {
  const shape = shapeProblems(layout);
  if (shape.length > 0) return shape;
  const problems = [];
  if (!Number.isInteger(points) || points < 0 || percent !== percentOf(points, puzzle.par.points)) problems.push('bad-score');
  const siteById = new Map(puzzle.site.map((instance) => [instance.id, instance]));
  const anchors = anchorIds(puzzle.site);
  const left = new Map(puzzle.tray.map((entry) => [entry.key, entry.count]));
  for (const [id, move] of Object.entries(layout.site || {})) {
    const instance = siteById.get(Number(id));
    if (!instance || (move !== null && !cellOk(move))) return ['unknown-piece'];
    if (anchors.has(instance.id)) problems.push('anchor-moved');
    else if (move !== null && move.cell[2] === 0 && !sameSpot(instance, move)) problems.push('site-on-plinth');
    // Returned site pieces join the tray
    if (move === null) left.set(variantKey(instance), (left.get(variantKey(instance)) || 0) + 1);
  }
  for (const piece of layout.pieces) {
    if (!left.has(piece.key)) return ['unknown-piece'];
    left.set(piece.key, left.get(piece.key) - 1);
    if (left.get(piece.key) < 0) problems.push('over-count');
  }
  const known = new Set(puzzle.residents.map((resident) => resident.id));
  for (const [resident, home] of Object.entries(layout.residents)) {
    if (!known.has(resident) || (home !== null && !Number.isInteger(home))) problems.push('unknown-resident');
  }
  return [...new Set(problems)];
}
