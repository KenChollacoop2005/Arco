import test from 'node:test';
import assert from 'node:assert/strict';
import { signaturePath, SIGN_STYLES } from '../js/core/signature.js';

// Ken, Run F3: print hands never take a cursive loop capital or an underline, and four script styles appear
test('print hands keep plain capitals and no underline; every script style is drawn', () => {
  const seen = new Set();
  for (let index = 0; index < 3000; index++) {
    const { hand, d } = signaturePath(`Test Person${index}`, index * 7919);
    seen.add(hand.style || 'classic');
    assert.ok(d.length > 0);
    if (hand.font === 'print') {
      assert.ok(['plain', 'big'].includes(hand.capital), `${index}: print capital ${hand.capital}`);
      assert.ok(['none', 'dots'].includes(hand.ending), `${index}: print ending ${hand.ending}`);
    }
    if (hand.style) assert.notEqual(hand.font, 'print', 'script styles use the script or cursive hand');
  }
  assert.deepEqual([...seen].sort(), Object.keys(SIGN_STYLES).sort());
  assert.equal(signaturePath('Emily Harrison', 1868903139).hand.ending, 'none', 'RES-6364-71ER: no stray line under E.H.');
  assert.equal(signaturePath('Piotr Wojcik', 207867937).hand.capital, 'plain', 'RES-3414-JULJ: no loop on the printed P');
});
