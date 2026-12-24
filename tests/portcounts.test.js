import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { generate } from '../js/core/generator.js';
import { instanceMounts, variantMounts } from '../js/core/mounts.js';
import { coreInstance, basicPieces } from '../js/core/arcology.js';
import { pieceVariant } from '../js/core/owned.js';
import { SPECIAL_MODULES } from '../js/config.js';
import { parsePuzzle } from '../js/core/daily.js';
import { scorePuzzleLayout } from '../js/core/puzzle.js';

// Per seed: modules, power, water in, water out, line ports; water ports re-typed by the source rule (Ken, Run H1)
const BEFORE = [[33, 33, 20, 7, 17], [26, 37, 22, 5, 22], [24, 23, 22, 37, 12], [30, 30, 22, 9, 27], [39, 39, 31, 8, 23], [38, 52, 34, 12, 32], [59, 74, 61, 31, 35], [19, 14, 8, 5, 7]];
const TODAY = '2026-12-04'; // today when this test was written (Run F4C)
const TODAY_HASH = 'f0b37f3da4e2e7c4'; // SHA-256 of today's file, LF line ends, first 16 hex digits
const RULE_DAY = '2026-12-25'; // first Daily under the floor rule (Run M9); earlier pars are exempt
const RARITIES = ['common', 'rare', 'landmark', 'exotic'];

const listOf = (variant) => variantMounts(variant).map((port) => `${port.type}/${port.capacity}${port.roof ? 'r' : ''}`).join(',');

test('generated structures get the same ports per seed as before the 0.4 series', () => {
  BEFORE.forEach((expected, index) => {
    const modules = generate({ seed: `ports-${index + 1}` }).modules;
    const totals = { power: 0, 'water-in': 0, 'water-out': 0, line: 0 };
    for (const instance of modules) for (const port of instanceMounts(instance)) totals[port.type] += 1;
    assert.deepEqual([modules.length, totals.power, totals['water-in'], totals['water-out'], totals.line], expected, `seed ports-${index + 1}`);
  });
});

test('the Core has one water out and one power port (Run F4E); the basic sources keep exactly the ports Run F4D gave them', () => {
  assert.equal(listOf(coreInstance()), 'water-out/4,power/4');
  const basic = Object.fromEntries(basicPieces().map((entry) => [entry.id, listOf(entry.variant)]));
  // Ken, Run F4M round 2: the generator room and water main have exactly 3 outlets (was: water out and in; four power)
  assert.equal(basic.water, 'water-out/2,water-out/2,water-out/2');
  assert.equal(basic.power, 'power/4,power/4,power/4');
  assert.equal(basic.pump, 'water-in/2,water-out/2,power/2');
  assert.equal(basic.block, '');
});

test('an owned piece of a special family has the same ports at every rarity and seed as its plain family rules give', () => {
  const families = [...new Set(Object.values(SPECIAL_MODULES).flatMap((special) => special.families))];
  for (const family of families) {
    for (let seed = 1; seed <= 12; seed++) {
      const lists = RARITIES.map((rarity) => listOf(pieceVariant({ family, fp: '1x1', seed, rarity })));
      assert.ok(lists.every((list) => list === lists[0]), `${family} ${seed}`);
      assert.ok(variantMounts(pieceVariant({ family, fp: '1x1', seed })).every((port) => !port.extra), `${family} ${seed} has no seeded extras`);
    }
  }
});

test('today\'s Daily is byte for byte as written and scores its par exactly', () => {
  const text = readFileSync(new URL(`../puzzles/${TODAY}.json`, import.meta.url), 'utf8');
  assert.equal(createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex').slice(0, 16), TODAY_HASH);
  // Par is scored on the first Daily under the floor rule; earlier pars are exempt (Runs F4L and M9)
  const puzzle = parsePuzzle(readFileSync(new URL(`../puzzles/${RULE_DAY}.json`, import.meta.url), 'utf8'));
  const scored = scorePuzzleLayout(puzzle, puzzle.par.layout);
  assert.equal(scored.valid, true);
  assert.equal(scored.score.points, puzzle.par.points);
});
