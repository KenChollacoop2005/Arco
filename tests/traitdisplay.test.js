import test from 'node:test';
import assert from 'node:assert/strict';
import { SIGNATURE_POOLS } from '../js/config.js';
import { signaturePool } from '../js/core/modfunctions.js';
import { FUNCTION_SYMBOLS } from '../js/ui/fnsymbols.js';
import { COPY } from '../js/ui/copy.js';
import { cardFacts, functionEffect, pieceLines, amenityInfo } from '../js/ui/functiontext.js';

const RARITIES = ['common', 'rare', 'landmark', 'exotic']; // every rarity a trait can roll at

test('every signature trait that can roll has a symbol, a name and a line with every number filled', () => {
  const traits = new Set(Object.keys(SIGNATURE_POOLS).flatMap(signaturePool));
  assert.ok(traits.size >= 28, `${traits.size} traits`);
  for (const trait of traits) {
    assert.ok(FUNCTION_SYMBOLS[trait], `${trait} symbol`);
    assert.ok(COPY.moduleFunctionNames[trait], `${trait} name`);
    for (const rarity of RARITIES) {
      const line = functionEffect(trait, rarity);
      assert.ok(line.length > 0 && !/\{|undefined|NaN/.test(line), `${trait} ${rarity}: ${line}`);
      assert.ok(!/[\u2013\u2014]/.test(line), `${trait} has no dashes`);
    }
  }
  assert.equal(new Set(Object.values(FUNCTION_SYMBOLS)).size, Object.keys(FUNCTION_SYMBOLS).length, 'every symbol is its own');
});

test('a utility shows its trait and keeps its rarity boost; an amenity shows its trait in the Function section', () => {
  const card = cardFacts('searchlight', 'floodlight', 'rare');
  assert.equal(card.fn, 'searchlight');
  assert.equal(card.boost, '+25%');
  assert.match(card.fnTip, /^Searchlight: Lights 3 cells further/);
  const lines = pieceLines('tallmast', 'turbine', 'landmark');
  assert.deepEqual(lines.map((line) => (line.fn ? line.fn.id : 'text')), ['tallmast', 'text']);
  const info = amenityInfo('express', 'courier', 'common');
  assert.equal(info.fn.id, 'express');
  assert.equal(info.rangeCells, 5, 'Express range shows');
  assert.equal(amenityInfo('nightclinic', 'clinic', 'common').bar.parts.bonus, 1);
});

test('symbol circles are drawn round their own centre: no near-closed arc that starts on the centre line (Ken, Run M2)', () => {
  for (const [id, path] of Object.entries(FUNCTION_SYMBOLS)) assert.ok(!/ 0 \.01/.test(path), `${id} has an offset circle`);
  const heads = [...FUNCTION_SYMBOLS.community.matchAll(/M([\d.]+) ([\d.]+)a([\d.]+) /g)].map(([, x, , radius]) => Number(x) + Number(radius));
  assert.deepEqual(heads, [5, 11], 'each head sits over its body (bodies span 2 to 8 and 8 to 14)');
});
