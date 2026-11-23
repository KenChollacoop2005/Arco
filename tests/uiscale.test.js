import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { UI_REF_HEIGHT, UI_MIN_SCALE } from '../js/config.js';
import { uiScale } from '../js/core/uiscale.js';

test('one UI scale from the window height: full size on tall windows, smaller on laptops, never under the floor', () => {
  assert.equal(uiScale(1440), 1, '2560x1440 keeps the current look');
  assert.equal(uiScale(1080), 1);
  assert.equal(uiScale(UI_REF_HEIGHT), 1);
  assert.equal(uiScale(864), 864 / UI_REF_HEIGHT);
  assert.equal(uiScale(768), Math.max(UI_MIN_SCALE, 768 / UI_REF_HEIGHT));
  assert.ok(uiScale(768) < 1 && uiScale(768) >= UI_MIN_SCALE);
  assert.equal(uiScale(400), UI_MIN_SCALE);
  assert.equal(uiScale(NaN), 1);
});

test('the scale reaches text, boxes, buttons and gaps through one rule on every floating box', () => {
  const css = readFileSync(new URL('../css/arco.css', import.meta.url), 'utf8');
  const rule = css.match(/([^{}]+)\{\s*zoom:\s*var\(--ui\);\s*\}/);
  assert.ok(rule, 'one zoom rule');
  for (const selector of ['.topbar', '.column', '.legend', '.results', '.assembly']) assert.ok(rule[1].includes(selector), selector);
});
