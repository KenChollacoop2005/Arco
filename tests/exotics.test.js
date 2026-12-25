import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { EXOTICS, PUZZLE_WEEK } from '../js/config.js';
import { DREAMS, EXOTIC_DREAMS, rollResident, evaluateResidents, structureResults } from '../js/core/residents.js';
import { scorePuzzleLayout, exoticChoices, namedExotic } from '../js/core/puzzle.js';
import { parsePuzzle } from '../js/core/daily.js';
import { rollPerks, UNIQUE_PERKS } from '../js/core/perks.js';
import { offerRow } from '../server/src/owned.js';
import { serverData } from '../server/src/sync.js';
import { residentRecord } from '../js/core/roster.js';
import { savedPuzzle } from './puzzlefixtures.js';

const PUZZLES = new URL('../puzzles/', import.meta.url); // daily files
const EXOTIC_SEED = 'exotic-2360'; // a seed whose first try has an Exotic that par satisfies
const EXOTIC_DATE = '2027-03-07'; // a Sunday, so four residents
const at = (id, family, x, y, z = 0, extra = {}) => ({ id, family, fp: '1x1', h: 1, x, y, z, rot: 0, seed: id, mask: 15, roof: false, ...extra });

// Every named Exotic in a puzzle: named, its own dream, met by par
function checkExotics(puzzle, label) {
  const evaluations = scorePuzzleLayout(puzzle, puzzle.par.layout).evaluations;
  const exotics = puzzle.residents.filter((resident) => resident.rarity === 'exotic');
  for (const resident of exotics) {
    const named = EXOTICS[resident.exotic];
    assert.ok(named, `${label} ${resident.id} is a named Exotic`);
    assert.equal(resident.name, named.name);
    assert.ok(named.dreams.includes(resident.dream.id), `${label} dream ${resident.dream.id} is the ${resident.exotic}'s`);
    assert.equal(evaluations.find((result) => result.id === resident.id).dream.met, true, `${label} par meets the ${resident.exotic}'s dream`);
  }
  return exotics.length;
}

test('named Exotics: seven fixed characters, each with its unique perk and dreams the game can judge', () => {
  assert.equal(Object.keys(EXOTICS).length, 7);
  assert.deepEqual(Object.values(EXOTICS).map((entry) => entry.perk).sort(), [...UNIQUE_PERKS].sort());
  for (const entry of Object.values(EXOTICS)) for (const dream of entry.dreams) assert.ok(EXOTIC_DREAMS[dream] && DREAMS[dream].exotic, dream);
  // Exotic dreams are never rolled
  for (let seed = 1; seed <= 300; seed++) {
    const dream = rollResident(seed, 'r1', { dream: 1, rarity: seed % 2 ? 'landmark' : null }).dream;
    assert.ok(!dream || !EXOTIC_DREAMS[dream.id], `seed ${seed}`);
  }
  // The order covers every pair once and replays
  const choices = exoticChoices('some-seed', 'r2');
  assert.deepEqual(exoticChoices('some-seed', 'r2'), choices);
  assert.equal(new Set(choices.map((choice) => `${choice.exotic}:${choice.dream}`)).size, Object.values(EXOTICS).reduce((sum, entry) => sum + entry.dreams.length, 0));
});

test('a named Exotic carries its own unique perk on the server, and replays it', () => {
  for (const [exotic, entry] of Object.entries(EXOTICS)) {
    for (const seed of [3, 77, 9001]) {
      const rolled = rollPerks(seed, 'exotic', exotic);
      assert.equal(rolled.perks[0].id, entry.perk, exotic);
      assert.deepEqual(rollPerks(seed, 'exotic', exotic), rolled);
    }
  }
  assert.ok(UNIQUE_PERKS.includes(rollPerks(3, 'exotic').perks[0].id), 'an unnamed Exotic still draws one');
  const resident = namedExotic(rollResident(9, 'r1', { rarity: 'exotic' }), { exotic: 'cartographer', dream: 'cartosummit' });
  const offers = { r1: residentRecord(resident, null) };
  const row = offerRow(1, { residents: [{ id: 'r1', rarity: 'exotic', perk: null, temperament: 'all-needs' }] }, offers, 'r1', 1000, 'daily');
  assert.equal(JSON.parse(row[1]).exotic, 'cartographer', 'the collected Exotic keeps its name and dream');
  assert.equal(JSON.parse(row[1]).dream.id, 'cartosummit');
  assert.equal(JSON.parse(row[9]).perks[0].id, 'cartographer');
  assert.equal(serverData('residents', { name: 'Bo', source: 'infinite', exotic: 'ratking' }, 5).exotic, undefined, 'visitors never carry an Exotic name');
});

test('Exotic dreams judge what they say: shanties, a summit penthouse and a school with a lookout', () => {
  const judge = (modules, dream, homeId = 1) => {
    const results = structureResults(modules, 'exotic', {}, { decor: false });
    return evaluateResidents(modules, results, [{ id: 'x', needs: [], wants: [], hates: [], dream: { id: dream } }], { x: homeId })[0].dream;
  };
  const shacks = [at(1, 'shacks', 0, 0), at(2, 'shacks', 1, 0), at(3, 'shacks', 0, 2)];
  assert.equal(judge(shacks, 'ratshanties').met, true);
  assert.equal(judge(shacks.slice(0, 2), 'ratshanties').met, false);
  assert.equal(judge([at(1, 'housing', 0, 0), at(2, 'shacks', 1, 0)], 'ratundercroft').met, true);
  assert.equal(judge([at(1, 'housing', 0, 0), at(2, 'shacks', 1, 0), at(3, 'gym', 0, 2)], 'ratundercroft').met, false, 'an amenity within 3 cells');
  const tower = [0, 1, 2, 3].map((level) => at(10 + level, 'core', 0, 0, level));
  assert.equal(judge([...tower, at(1, 'housing', 0, 0, 4)], 'cartosummit').met, true, 'penthouse on floor 5');
  assert.equal(judge([...tower.slice(0, 3), at(1, 'housing', 0, 0, 3)], 'cartosummit').met, false, 'floor 4');
  const school = [at(1, 'housing', 0, 0), at(2, 'school', 2, 0, 0, { fp: '1x1' }), at(3, 'lookout', 0, 3)];
  assert.equal(judge(school, 'mentorschool').met, true);
  assert.equal(judge(school.slice(0, 2), 'mentorschool').met, false);
});

test('Daily Exotics: the generator names one and picks a dream par reaches', () => {
  const puzzle = savedPuzzle(EXOTIC_SEED, { date: EXOTIC_DATE });
  assert.equal(puzzle.residents.length, PUZZLE_WEEK[puzzle.week].residents);
  assert.ok(checkExotics(puzzle, EXOTIC_SEED) >= 1, 'the seed has a named Exotic');
  // Every daily file with an Exotic follows the same rule
  for (const file of readdirSync(PUZZLES).filter((name) => name.endsWith('.json'))) checkExotics(parsePuzzle(readFileSync(new URL(file, PUZZLES), 'utf8')), file);
});
