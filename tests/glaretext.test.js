import test from 'node:test';
import assert from 'node:assert/strict';
import { LIGHT_RADIUS_CELLS } from '../js/config.js';
import { traitDetail } from '../js/ui/residentview.js';

test('the glare description names line of sight and the floodlight reach', () => {
  const text = traitDetail('hate', { id: 'glare' });
  assert.match(text, /clear line of sight/);
  assert.ok(text.includes(`within ${LIGHT_RADIUS_CELLS.floodlight} cells`));
  assert.ok(!text.includes('{'));
});
