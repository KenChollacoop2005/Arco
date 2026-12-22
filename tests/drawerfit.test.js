import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shareHeights, fitFloors } from '../js/ui/drawerfit.js';

test('drawers share the room fairly and pass on what one does not need', () => {
  assert.deepEqual(shareHeights(500, [400, 400]), [250, 250]);
  assert.deepEqual(shareHeights(500, [100, 600]), [100, 400]);
  assert.deepEqual(shareHeights(500, [100, 200]), [100, 200]);
  assert.deepEqual(shareHeights(500, [700]), [500]);
  assert.deepEqual(shareHeights(-20, [300]), [0]);
});

test('each open drawer keeps at least its header and one row', () => {
  assert.deepEqual(shareHeights(300, [400, 400], [180, 180]), [180, 180]);
  assert.deepEqual(shareHeights(300, [100, 400], [180, 180]), [100, 200]);
  assert.deepEqual(shareHeights(407, [400, 400], [0, 214]), [193, 214], 'a kept row is taken from the other drawer');
});

test('cards never change size: the fit sets drawer heights only, the grid uses one fixed card width (Ken, Run F3)', () => {
  const fit = readFileSync(new URL('../js/ui/drawerfit.js', import.meta.url), 'utf8');
  assert.ok(!fit.includes('gridTemplateColumns'), 'no card width written by the fit');
  const css = readFileSync(new URL('../css/arco.css', import.meta.url), 'utf8');
  assert.match(css, /\.cards \{[^}]*grid-template-columns: repeat\(auto-fill, var\(--card-w, var\(--card-min\)\)\)/);
  assert.match(css, /\.residents-panel > \.drawer-body \{ scrollbar-gutter: stable;/);
});

test('keepScroll: a re-render that empties and refills a list keeps its scroll (Ken, Run T7)', async () => {
  const { keepScroll } = await import('../js/ui/drawerfit.js');
  // A scroller that clamps like the browser: no taller content, no scroll
  const scroller = (content, view) => {
    let top = 0;
    return { content, view, get scrollTop() { return top; }, set scrollTop(value) { top = Math.max(0, Math.min(value, this.content - this.view)); } };
  };
  const [list, body] = [scroller(900, 300), scroller(1200, 500)];
  list.scrollTop = 420;
  body.scrollTop = 260;
  keepScroll([list, null, body], () => {
    for (const element of [list, body]) {
      element.content = 0;
      element.scrollTop = element.scrollTop;
    }
    list.content = 900;
    body.content = 1200;
  });
  assert.deepEqual([list.scrollTop, body.scrollTop], [420, 260]);
  assert.equal(keepScroll([], () => 'drawn'), 'drawn');
});

test('short windows: a kept resident card gives way to its tools first, then every minimum shrinks so the column never overflows (Run F3)', () => {
  assert.deepEqual(fitFloors(600, [250, 300], [50]), [250, 300], 'room enough: unchanged');
  assert.deepEqual(fitFloors(500, [250, 300], [50], [80, null]), [80, 300], 'the resident card goes first');
  const floors = fitFloors(300, [250, 300], [50], [80, null]);
  assert.ok(Math.abs(floors[0] + floors[1] + 50 - 300) < 1e-9, 'then all fit exactly');
});
