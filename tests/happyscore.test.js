import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ARCOLOGY_RENT, ARCOLOGY_BASE_BRICKS, PIECE_ID_BASE } from '../js/config.js';
import { happinessScore, rentPercent, filedScore } from '../js/core/happyscore.js';
import { rentOf, payerRent, capacityOf, planProblems, basicById, residentFacts, cleanFacts, servedBy, filedScores } from '../js/core/arcology.js';
import { bricksLeft, canPlace, canFile } from '../js/core/overdraft.js';
import { arcologyView, filingContext } from '../server/src/arcology.js';
import { verifyFiling, designsFrom, planReport } from '../tools/verify-arcology.js';

// Ken, Run M6: graded happiness and rent in the Arcology
const NO_MODS = { pct: 0, flat: 0, share: 1, least: 0 }; // perk rent with no perk
const housed = (fields = {}) => ({ id: 'o1', home: PIECE_ID_BASE, needs: [{ id: 'water', met: true }, { id: 'power', met: true }], wants: [], hates: [], dream: null, happy: true, boost: 0, boosts: [], ...fields });

test('graded rent: the score sets the percent of base rent, 15 off a point below 5 down to 50, the bonus steps above', () => {
  const table = [[0, 50], [1, 50], [5 / 3, 50], [2, 55], [3, 70], [4, 85], [5, 100], [5.5, 105], [6, 110], [7, 118], [8, 125], [10, 125]];
  for (const [score, percent] of table) assert.ok(Math.abs(rentPercent(score) - percent) < 1e-9, `${score}: ${rentPercent(score)}`);
  // 1.67 as written is 50.05%, a whole 50 once shown; 50 itself starts at 5/3
  assert.equal(Math.round(rentPercent(1.67)), 50);
  assert.ok(Math.abs(rentPercent(6.5) - 114) < 1e-9, 'straight between whole scores');
  assert.ok(Math.abs(rentPercent(7.5) - 121.5) < 1e-9);
});

test('graded score: start at 5, less unmet wants and hates, plus boosts, never below 0; fractions kept', () => {
  assert.equal(happinessScore(housed()).score, 5);
  assert.equal(happinessScore(housed({ home: null })), null, 'unhoused');
  const short = housed({ wants: [{ id: 'roommate', met: false }, { id: 'lit', met: true }], happy: false });
  assert.equal(happinessScore(short).score, 4);
  // A boost makes up for an unmet want
  assert.equal(happinessScore({ ...short, boost: 1, boosts: [{ source: 'neighbour', by: 'o2', value: 1 }] }).score, 5);
  assert.equal(happinessScore({ ...short, boost: 0.75 }).score, 4.75, 'fractions kept');
  // Every want missed and hates on top: held at 0
  const wants = Array.from({ length: 4 }, () => ({ id: 'lit', met: false }));
  assert.equal(happinessScore(housed({ wants, hates: [{ id: 'noise', triggered: true }, { id: 'ground', triggered: true }] })).score, 0);
  assert.equal(happinessScore(housed({ boost: 3 })).score, 8);
});

test('graded score: a hate triggered by two sources counts once; an ignored hate not at all', () => {
  const market = { id: 'perk', perk: 'nightmarket', met: true, triggered: true };
  const two = housed({ hates: [market, { ...market }], happy: false });
  assert.equal(happinessScore(two).score, 4);
  assert.equal(happinessScore(two).hates.length, 1);
  const other = housed({ hates: [market, { id: 'perk', perk: 'billboard', triggered: true }], happy: false });
  assert.equal(happinessScore(other).score, 3, 'two different hates');
  assert.equal(happinessScore(housed({ hates: [{ id: 'noise', triggered: false, ignored: true }] })).score, 5);
});

test('graded rent: a boost never covers a need; an unhoused or unsupplied resident pays nothing', () => {
  const dry = housed({ needs: [{ id: 'water', met: false }, { id: 'power', met: true }], boost: 2 });
  assert.equal(happinessScore(dry).score, 7, 'needs are not in the score');
  assert.equal(servedBy(dry), false, 'but no water means no rent at all');
  const home = basicById('home');
  const plan = { pieces: [{ key: home.key, cell: [0, 0, 0], rot: 0 }], residents: { o1: PIECE_ID_BASE } };
  const people = { o1: { rarity: 'common', status: 'collection', score: 7 } };
  assert.equal(planProblems(plan, { groups: [], residents: people, served: new Set() }).capacity.rent, 0);
  assert.equal(planProblems(plan, { groups: [], residents: people, served: new Set(['o1']) }).capacity.rent, Math.round(ARCOLOGY_RENT.common * 1.18));
});

test('graded rent: the dream never lowers rent; a met dream adds its bonus on top', () => {
  const dreamer = housed({ dream: { id: 'tall', met: false }, happy: false });
  assert.equal(happinessScore(dreamer).score, 5, 'an unmet dream takes nothing off');
  assert.equal(happinessScore({ ...dreamer, dream: { id: 'tall', met: true }, happy: true }).score, 5, 'a met dream adds no points');
  assert.equal(rentOf('common', { score: 5 }), 8);
  assert.equal(rentOf('common', { score: 5, dream: true }), 10);
  assert.equal(rentOf('rare', { score: 4, dream: true }), Math.round(12 * 0.85 + 3));
  // An old filing found her not perfectly happy for the dream alone; the score from its counts is 5.5
  assert.equal(filedScore({ asked: 4, met: 4, hates: 0, happy: false, segments: 4, boost: 0.5, wants: true, needs: true, dream: false }), 5.5);
});

test('graded rent: rounded once at the end; at least 1 for a paying resident', () => {
  const recluse = { ...NO_MODS, pct: 11 };
  // 8 x 70% = 5.6, plus 11% of 8 = 0.88: 6.48 pays 6 (rounding each part would give 7)
  assert.equal(rentOf('common', { score: 3, mods: recluse }), 6);
  assert.equal(rentOf('common', { score: 3, mods: recluse, dream: true }), 8);
  // A tiny kept share still pays 1; the Rat King keeps none and pays none, as its perk says
  assert.equal(rentOf('common', { score: 0, mods: { ...NO_MODS, share: 0.05 } }), 1);
  assert.equal(rentOf('exotic', { score: 0, mods: { ...NO_MODS, share: 0 } }), 0);
});

test('graded rent: filings carry the score; older ones are worked out from their counts', () => {
  const facts = residentFacts(housed({ wants: [{ id: 'lit', met: false }], happy: false, boost: 0.25 }), 3);
  assert.equal(facts.score, 4.25);
  assert.equal(cleanFacts(facts).score, 4.25);
  assert.equal(cleanFacts({ ...facts, score: -1 }), null);
  assert.equal(cleanFacts({ ...facts, score: 'high' }), null);
  assert.equal(filedScore({ asked: 5, met: 3, hates: 1, happy: false, segments: 1 }), 2);
  assert.equal(filedScore(null), null);
  assert.deepEqual(filedScores({ o1: facts, o2: null }), { o1: 4.25 });
});

test('graded rent: capacity below Bricks spent removes nothing; buying waits until back under', () => {
  const home = basicById('home');
  const block = basicById('block');
  const fits = ARCOLOGY_BASE_BRICKS + ARCOLOGY_RENT.common - home.bricks;
  const pieces = [{ key: home.key, cell: [0, 0, 0], rot: 0 }, ...Array.from({ length: fits }, (unused, index) => ({ key: block.key, cell: [index, 1, 0], rot: 0 }))];
  const plan = { pieces, residents: { o1: PIECE_ID_BASE } };
  const atFive = planProblems(plan, { groups: [], residents: { o1: { rarity: 'common', status: 'collection', score: 5 } } });
  const atTwo = planProblems(plan, { groups: [], residents: { o1: { rarity: 'common', status: 'collection', score: 2 } } });
  assert.deepEqual(atFive.problems, []);
  assert.deepEqual(atTwo.problems, ['over-bricks']);
  assert.equal(atTwo.used, atFive.used, 'every piece still counted, none taken away');
  const left = bricksLeft(atTwo.used, atTwo.capacity.total);
  assert.equal(left, Math.round(ARCOLOGY_RENT.common * 0.55) - ARCOLOGY_RENT.common);
  assert.equal(canPlace(1, left), false);
  assert.equal(canPlace(0, left), true, 'free pieces still go');
  assert.equal(canFile(atTwo.used, atTwo.capacity.total), false);
});

test('graded rent: the browser, the Worker and verify-arcology agree on player 2\'s live filed layout', () => {
  const live = JSON.parse(readFileSync(new URL('./fixtures/arcology-player2.json', import.meta.url), 'utf8'));
  const designs = designsFrom(live.designs);
  assert.equal(verifyFiling(live.arcology, live.residents, live.pieces, designs).verified, 1);
  // Tool: a fresh scoring of the filed plan
  const found = planReport({ seed: live.arcology.seed, planText: live.arcology.filed, factsText: live.arcology.facts, residentRows: live.residents, pieceRows: live.pieces, designs });
  // Worker: the scores it sends the browser, from the stored facts
  const view = arcologyView(live.arcology, live.residents);
  for (const entry of found.residents) assert.equal(happinessScore(entry.evaluation).score, view.scores[entry.key], `${entry.key} score`);
  // Browser: rent from the view's score with the same perk terms
  const rents = Object.fromEntries(found.residents.map((entry) => [entry.key, payerRent({ ...entry.payer, score: view.scores[entry.key] })]));
  assert.deepEqual(rents, Object.fromEntries(found.residents.map((entry) => [entry.key, entry.rent])));
  // Hand check: o4 score 3 (6), o7 score 4 (7), o20 score 5.5 (12.6, pays 13); the rest as before
  assert.deepEqual(rents, { o1: 10, o2: 8, o3: 8, o4: 6, o6: 12, o7: 7, o9: 8, o11: 15, o20: 13 });
  const plan = JSON.parse(live.arcology.filed);
  const context = filingContext(plan, live.pieces, live.residents, designs, live.arcology.facts);
  assert.equal(capacityOf(Object.keys(plan.residents).map((key) => ({ ...context.residents[key], mods: found.residents.find((entry) => entry.key === key).payer.mods, dream: found.residents.find((entry) => entry.key === key).payer.dream }))).rent, 87);
  assert.equal(found.capacity.total, 112);
  assert.equal(found.used, 86);
});
