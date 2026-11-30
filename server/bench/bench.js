import { scorePuzzleLayout } from '../../js/core/puzzle.js';
import { parsePuzzle } from '../../js/core/daily.js';
import day19 from '../../puzzles/2026-11-19.json';
import day20 from '../../puzzles/2026-11-20.json';
import day24 from '../../puzzles/2026-11-24.json';

const DAYS = { '19': day19, '20': day20, '24': day24 }; // bench puzzles by day

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const start = performance.now();
    if (url.pathname === '/score') {
      const puzzle = parsePuzzle(JSON.stringify(DAYS[url.searchParams.get('day')]));
      const result = scorePuzzleLayout(puzzle, puzzle.par.layout);
      return Response.json({ points: result.score && result.score.points, par: puzzle.par.points, clockMs: performance.now() - start });
    }
    if (url.pathname === '/pbkdf2') {
      const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('correct horse battery'), 'PBKDF2', false, ['deriveBits']);
      const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array(16), iterations: Number(url.searchParams.get('it')) }, key, 256);
      return Response.json({ bytes: bits.byteLength, clockMs: performance.now() - start });
    }
    return Response.json({ clockMs: performance.now() - start });
  },
};
