import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parsePuzzle } from '../js/core/daily.js';
import { scorePuzzleLayout, layoutModules } from '../js/core/puzzle.js';
import { playScore, submissionOf } from '../js/core/puzzleplay.js';
import { residentExtras, structureResults, evaluateResidents, floorOf, topFloorOf, traitsOf } from '../js/core/residents.js';
import { datesToWrite } from '../tools/gen-dailies.js';

const PUZZLES = new URL('../puzzles/', import.meta.url); // daily files
const TODAY = '2026-12-24'; // today when the floor rule came in (Run M9)
const FIRST_KEPT = '2026-12-04'; // earlier days are pinned in tests/dailykept.test.js
// SHA-256 of today's and past files from Dec 4, LF line ends, first 16 hex digits
const KEPT = JSON.parse(readFileSync(new URL('./fixtures/dailies-kept-m9.json', import.meta.url), 'utf8'));
const FLOOR_TRAITS = ['want:high', 'want:low', 'hate:heights', 'hate:ground']; // traits that read the home's floor

const readDaily = (date) => parsePuzzle(readFileSync(new URL(`${date}.json`, PUZZLES), 'utf8'));
const hashOf = (text) => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex').slice(0, 16);
const verdicts = (evaluations) => evaluations.map((evaluation) => ({ id: evaluation.id, home: evaluation.home, needs: evaluation.needs.map((item) => item.met), wants: evaluation.wants.map((item) => item.met), hates: evaluation.hates.map((item) => item.triggered), dream: evaluation.dream ? evaluation.dream.met : null }));

test('today\'s and past Dailies were not regenerated for the floor rule', () => {
  const files = readdirSync(PUZZLES).filter((file) => /^\d{4}-\d{2}-\d{2}\.json$/.test(file) && file >= FIRST_KEPT && file.slice(0, 10) <= TODAY).sort();
  assert.deepEqual(files, Object.keys(KEPT).sort());
  for (const file of files) assert.equal(hashOf(readFileSync(new URL(file, PUZZLES), 'utf8')), KEPT[file], `${file} unchanged`);
  assert.equal(datesToWrite('2027-02-28', TODAY)[0], '2026-12-25', 'the generator writes only days after today');
});

test('the browser, the submission, the score tool and the par solver read floors the same way', () => {
  const puzzle = readDaily(TODAY);
  const layout = puzzle.par.layout;
  const tool = scorePuzzleLayout(puzzle, layout, { par: 0 });
  const play = playScore(puzzle, layout);
  const sent = submissionOf(puzzle, layout);
  // The analysis worker's path: structure, then residents
  const modules = layoutModules(puzzle, layout);
  const assignments = Object.fromEntries(puzzle.residents.map((resident) => [resident.id, layout.residents[resident.id] ?? null]));
  const shown = evaluateResidents(modules, structureResults(modules, puzzle.seed, residentExtras(puzzle.residents, assignments), { wiring: layout.wires || null, decor: false }), puzzle.residents, assignments);
  assert.equal(tool.valid, true);
  assert.deepEqual(verdicts(play.evaluations), verdicts(tool.evaluations));
  assert.deepEqual(verdicts(shown).map((entry) => [entry.id, entry.wants, entry.hates]), verdicts(tool.evaluations).map((entry) => [entry.id, entry.wants, entry.hates]));
  assert.equal(sent.points, play.score.points);
  assert.ok(tool.score.points > puzzle.par.points, `today's par layout gains under the floor rule (${puzzle.par.points} to ${tool.score.points})`);
  // A floor trait on a home spanning floors is judged on a floor above the lowest
  const byId = new Map(modules.map((instance) => [instance.id, instance]));
  const spanned = tool.evaluations.filter((evaluation) => evaluation.home !== null && topFloorOf(byId.get(evaluation.home)) > floorOf(byId.get(evaluation.home)));
  const floorTraits = spanned.flatMap((evaluation) => traitsOf(puzzle.residents.find((resident) => resident.id === evaluation.id)).filter((trait) => FLOOR_TRAITS.includes(`${trait.kind}:${trait.id}`)));
  assert.ok(floorTraits.length > 0, 'today has a floor trait on a home spanning floors');
});

test('the floor rule lives in one place', () => {
  const sources = ['../js/core/puzzle.js', '../js/core/puzzleplay.js', '../js/core/perkeffects.js', '../js/workers/analysis.worker.js', '../tools/verify-arcology.js', '../tools/verify-scores.js', '../server/src/index.js', '../server/src/arcology.js'];
  for (const path of sources) {
    const text = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.ok(!/\bfloorOf\(|\btopFloorOf\(|\.at\.z ===/.test(text), `${path} reads a home's floor itself`);
  }
  assert.ok(/floorRule\(/.test(readFileSync(new URL('../js/core/perkeffects.js', import.meta.url), 'utf8')), 'perks use the shared floor rule');
});
