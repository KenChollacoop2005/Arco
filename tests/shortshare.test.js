import test from 'node:test';
import assert from 'node:assert/strict';
import { shortShareText, SHARE_MARKS } from '../js/core/puzzleplay.js';

test('short share: date and percent, one row of squares for needs then wants per resident, the link', () => {
  const residents = [
    { id: 'a', needs: ['water', 'power'], wants: [{ id: 'view' }, { id: 'quiet' }], dream: null },
    { id: 'b', needs: ['water'], wants: [{ id: 'view' }], dream: { id: 'tall' } },
    { id: 'c', needs: ['power'], wants: [{ id: 'view' }], dream: null },
  ];
  const evaluations = [
    { id: 'a', home: 3, needs: [{ met: true }, { met: false }], wants: [{ met: true }, { met: true }], hates: [], dream: null },
    { id: 'b', home: 4, needs: [{ met: true }], wants: [{ met: false }], hates: [{ triggered: true }], dream: { met: true } },
  ];
  const text = shortShareText({ title: 'Arco Daily Nov 30 2026', percent: 118, residents, evaluations, link: 'https://example.org/arco/' });
  const [first, squares, link] = text.split('\n');
  assert.equal(first, 'Arco Daily Nov 30 2026: 118%');
  const { met: g, missed: w } = SHARE_MARKS;
  assert.equal(squares, [g, w, g, g, g, w, w, w].join(''), 'c is not placed, so all of theirs are missed');
  assert.equal(link, 'https://example.org/arco/');
  assert.equal(shortShareText({ title: 'Arco', percent: 0, residents: [], evaluations: [] }), 'Arco: 0%\n');
});
