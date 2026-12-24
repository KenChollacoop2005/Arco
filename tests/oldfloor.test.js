import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePuzzle } from '../js/core/daily.js';
import { scorePuzzleLayout } from '../js/core/puzzle.js';
import { playScore, submissionOf } from '../js/core/puzzleplay.js';
import { floorRuleOn, FLOOR_RULES } from '../js/core/residents.js';
import { computeEffects } from '../js/core/perkeffects.js';
import { normalizeVariant } from '../js/core/catalog.js';
import { OLD_FLOOR_UNTIL } from '../js/config.js';
import { traitDetail, perkReason } from '../js/ui/residentview.js';
import { useOldFloorWords, perkDownside } from '../js/ui/perktext.js';
import { COPY } from '../js/ui/copy.js';

const OLD_PAR_DAY = '2026-12-24'; // last Daily made under the old rule; its par is old-rule par
const readDaily = (date) => parsePuzzle(readFileSync(new URL(`../puzzles/${date}.json`, import.meta.url), 'utf8'));
const part = (id, fp, h, x, y, z) => ({ ...normalizeVariant({ family: 'housing', fp, h, seed: 3, mask: 15, roof: false }), id, x, y, z, rot: 0 });
const hermitOf = (floorRule) => {
  const modules = [part(1, '1x1', 1, 0, 0, 1), part(2, '1x1', 2, 1, 0, 0), part(3, '1x1', 1, 0, 0, 0)];
  const residents = [
    { key: 'a', home: 1, rarity: 'rare', perks: { v: 1, perks: [{ id: 'hermit', values: { rent: 10 } }], prefers: null }, notice: false, wants: [] },
    { key: 'b', home: 2, rarity: 'common', perks: null, notice: false, wants: [] },
  ];
  return computeEffects({ modules, residents, info: () => ({ owned: false }), arcology: true, floorRule }).perks.find((perk) => perk.key === 'a' && perk.id === 'hermit');
};

test('a listed account keeps the old rule until the Dec 28 Daily, everyone else has the new one', () => {
  assert.equal(OLD_FLOOR_UNTIL, '2026-12-28');
  assert.equal(floorRuleOn(true, '2026-12-24'), FLOOR_RULES.lowest);
  assert.equal(floorRuleOn(true, '2026-12-27'), FLOOR_RULES.lowest);
  assert.equal(floorRuleOn(true, '2026-12-28'), FLOOR_RULES.covered, 'from the Dec 28 Daily on, even if still listed');
  assert.equal(floorRuleOn(true, '2027-01-05'), FLOOR_RULES.covered);
  assert.equal(floorRuleOn(false, '2026-12-25'), FLOOR_RULES.covered, 'off the list');
  assert.equal(floorRuleOn(false, '2026-12-24'), FLOOR_RULES.covered);
});

test('the browser scores a listed account with the old rule and others with the new rule', () => {
  const puzzle = readDaily(OLD_PAR_DAY);
  const layout = puzzle.par.layout;
  const old = { ...puzzle, floorRule: floorRuleOn(true, puzzle.date) };
  const fresh = { ...puzzle, floorRule: floorRuleOn(false, puzzle.date) };
  assert.equal(scorePuzzleLayout(old, layout, { par: 0 }).score.points, puzzle.par.points, 'old rule: par as made');
  assert.ok(scorePuzzleLayout(fresh, layout, { par: 0 }).score.points > puzzle.par.points, 'new rule: more on this day');
  assert.equal(scorePuzzleLayout(puzzle, layout, { par: 0 }).score.points, scorePuzzleLayout(fresh, layout, { par: 0 }).score.points, 'no rule given means the new rule');
  assert.equal(playScore(old, layout).score.points, puzzle.par.points);
  assert.equal(submissionOf(old, layout).points, puzzle.par.points);
  const later = readDaily(OLD_PAR_DAY.replace('24', '28'));
  const stamped = { ...later, floorRule: floorRuleOn(true, later.date) };
  assert.equal(scorePuzzleLayout(stamped, later.par.layout, { par: 0 }).score.points, scorePuzzleLayout(later, later.par.layout, { par: 0 }).score.points, 'Dec 28: listed accounts score as everyone');
});

test('perk checks follow the rule: the Hermit Saint beside a two-floor home', () => {
  assert.equal(hermitOf(FLOOR_RULES.lowest).active, true, 'old rule: only the lowest floors are compared');
  assert.equal(hermitOf(FLOOR_RULES.covered).reason, 'floor-shared', 'new rule: the other home covers their floor');
});

test('old-rule accounts see the old wording, everyone else the new', () => {
  const high = { kind: 'want', id: 'high', floor: 3 };
  try {
    useOldFloorWords(true);
    assert.equal(traitDetail('want', high), 'The home\'s lowest floor is floor 3 or higher. Floor 1 is the level on the plinth.');
    assert.equal(traitDetail('hate', { kind: 'hate', id: 'ground' }), COPY.floorOld.traitDetails['hate:ground']);
    assert.equal(perkDownside('hermit'), COPY.floorOld.perkDown.hermit);
    assert.equal(perkReason({ reason: 'floor-shared' }), COPY.floorOld.perkReasons['floor-shared']);
    assert.equal(perkDownside('nightowl'), COPY.perkDown.nightowl, 'other lines unchanged');
    useOldFloorWords(false);
    assert.equal(traitDetail('want', high), 'Part of the home is on floor 3 or higher. Floor 1 is the level on the plinth.');
    assert.equal(perkDownside('hermit'), COPY.perkDown.hermit);
    assert.equal(perkReason({ reason: 'floor-shared' }), COPY.perkReasons['floor-shared']);
  } finally {
    useOldFloorWords(false);
  }
});
