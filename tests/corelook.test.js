import test from 'node:test';
import assert from 'node:assert/strict';
import { coreLook, signWidth } from '../js/core/corelook.js';

const SIGN_SOOT = 'soot'; // the dark fill behind each sign letter
const SOUTH_SETBACK_MM = 1.8; // the Core's south wall setback, as in corelook.js

// Ken, Run F4G: the ARCO sign moves about a pixel right so it reads centred
test('the ARCO sign sits a hair right of the east face middle, under a millimetre', () => {
  const added = [];
  const kit = { W: 25, D: 25, H: 25, inset: 0.05, forms: true, slab() {}, cut() {}, add: (group, shape) => added.push([group, shape]) };
  coreLook(kit);
  const letters = added.filter(([group]) => group === SIGN_SOOT).map(([, shape]) => shape);
  assert.ok(letters.length > 0);
  const low = Math.min(...letters.map((shape) => shape.min[1]));
  const high = Math.max(...letters.map((shape) => shape.max[1]));
  const shift = (low + high) / 2 - kit.D / 2;
  assert.ok(shift > 0.1 && shift < 1, `shift ${shift.toFixed(2)} mm`);
  assert.ok(high - low > signWidth() * 0.5);
});

// Ken, Run F4M: measured, the sign sits in the middle of the face you can see, past the south setback
test('the ARCO sign leaves equal margins on the visible east face', () => {
  const added = [];
  const kit = { W: 25, D: 25, H: 25, inset: 0.05, forms: true, slab() {}, cut() {}, add: (group, shape) => added.push([group, shape]) };
  coreLook(kit);
  const letters = added.filter(([group]) => group === SIGN_SOOT).map(([, shape]) => shape);
  const low = Math.min(...letters.map((shape) => shape.min[1]));
  const high = Math.max(...letters.map((shape) => shape.max[1]));
  const southMargin = low - (kit.inset + SOUTH_SETBACK_MM);
  const northMargin = kit.D - kit.inset - high;
  assert.ok(Math.abs(southMargin - northMargin) < 0.01, `margins ${southMargin.toFixed(2)} and ${northMargin.toFixed(2)} mm`);
});
