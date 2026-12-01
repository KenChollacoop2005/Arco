import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './fakedom.js';

installFakeDom();
const { badgeSvg } = await import('../js/ui/badgeart.js');
const { NAME_BADGE_SIZE } = await import('../js/ui/board.js');

const groundbreaker = { id: 'groundbreaker', name: 'Groundbreaker', art: 'groundbreaker', colour: '#6e1b24', style: 'seal' };
const fills = (svg) => svg.all.map((element) => element.getAttribute('fill')).filter(Boolean);
const strokes = (svg) => svg.all.map((element) => element.getAttribute('stroke')).filter(Boolean);

test('Groundbreaker is a wax seal: poured oxblood wax, cream marker sprout, moss leaves, no stamp filter', () => {
  const svg = badgeSvg(groundbreaker, { size: 124, key: 'a' });
  assert.match(svg.getAttribute('class'), /is-seal/);
  assert.equal(svg.querySelector('filter'), null, 'not a rubber stamp');
  const wax = svg.querySelector('[class=badge-wax]');
  assert.match(wax.getAttribute('d'), /^M[\d.\s]+(Q[\d.\s]+)+Z$/);
  assert.ok(svg.querySelector('radialGradient'), 'wax shading');
  assert.ok(svg.querySelector('[class=badge-gloss]'), 'a slight gloss');
  assert.ok(strokes(svg).includes('#f3e5c2'), 'cream marker');
  assert.ok(fills(svg).includes('#6f8b3a'), 'moss on the leaves');
});

test('the poured edge is the same for everyone; only the pressing tilt follows the key', () => {
  const one = badgeSvg(groundbreaker, { size: 124, key: 'a' });
  const two = badgeSvg(groundbreaker, { size: 124, key: 'b' });
  assert.equal(one.querySelector('[class=badge-wax]').getAttribute('d'), two.querySelector('[class=badge-wax]').getAttribute('d'));
});

test('at the leaderboard size the seal keeps only the wax, gloss and a bold sprout', () => {
  const big = badgeSvg(groundbreaker, { size: 124 });
  const small = badgeSvg(groundbreaker, { size: NAME_BADGE_SIZE });
  assert.ok(small.all.length < big.all.length, 'fewer marks');
  const widths = (svg) => svg.querySelector('[class=badge-marker]').children.map((path) => Number(path.getAttribute('stroke-width')));
  assert.ok(Math.min(...widths(small)) >= 4, 'strokes thick enough to read at 18 px');
  assert.ok(small.querySelector('[class=badge-wax]'));
});
