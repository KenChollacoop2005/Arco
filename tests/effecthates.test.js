import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './fakedom.js';
import { PIECE_ID_BASE } from '../js/config.js';
import { basicById, arcologyPuzzle, effectsSpec, ownedGroups, planLayout, residentFacts } from '../js/core/arcology.js';
import { scorePuzzleLayout } from '../js/core/puzzle.js';
import { happinessScore } from '../js/core/happyscore.js';
import { happiness } from '../js/core/roster.js';
import { computeEffects } from '../js/core/perkeffects.js';
import { evaluateResidents, structureResults } from '../js/core/residents.js';
import { normalizeVariant } from '../js/core/catalog.js';

installFakeDom();
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { COPY } = await import('../js/ui/copy.js');
const { renderResidentDetail, renderResidentCards, effectHates } = await import('../js/ui/residentview.js');

// Ken, Run M12: a trait, perk or signature that turns a want into a hate, or adds one, shows at once with its source
const BILLBOARD = { id: 3, family: 'smokestack', fp: '1x1', rarity: 'common', seed: 1621060305 }; // a live owned piece whose trait is Billboard
const groups = ownedGroups([BILLBOARD]);
const izzy = { id: 'o19', name: 'Izzy', needs: ['water', 'power'], wants: [{ id: 'outward' }], hates: [], dream: null, rarity: 'rare' };
const HOME = { key: basicById('home').key, cell: [0, -1, 0], rot: 0 };
const boardAt = (cell) => ({ key: groups[0].key, cell, rot: 0 });
const pieceName = (id) => (id === PIECE_ID_BASE + 1 ? 'Smokestack' : 'Home');

// The shared scorer, as the browser's live score and the filing both run it
function scored(pieces) {
  const puzzle = arcologyPuzzle({ seed: 7, groups, residents: [izzy], effects: effectsSpec(groups, { o19: { rarity: 'rare', perks: null } }) });
  const result = scorePuzzleLayout(puzzle, planLayout({ pieces, residents: { o19: PIECE_ID_BASE } }));
  assert.ok(result.valid, String(result.problems));
  return result.evaluations[0];
}
function detailOf(evaluation) {
  const body = document.createElement('div');
  renderResidentDetail(body, { ...izzy, home: PIECE_ID_BASE }, evaluation, { portrait: () => '', nameOf: (id) => id, pieceName });
  return body;
}
const wantLine = (body) => body.querySelectorAll('.trait-line').find((line) => line.dataset.kind === 'want' && line.dataset.index === '0');

test('a Billboard within reach of a resident who wants a wall that looks out shows HATE on that want, with its source', () => {
  assert.equal(groups[0].fn, 'billboard');
  const evaluation = scored([HOME, boardAt([1, -2, 0])]);
  const hate = evaluation.hates.find((item) => item.perk === 'billboard');
  assert.equal(hate.triggered, true);
  assert.deepEqual(hate.modules, [PIECE_ID_BASE + 1]);
  assert.deepEqual(hate.on, [{ kind: 'want', id: 'outward' }]);
  const line = wantLine(detailOf(evaluation));
  const chip = line.querySelector('.chip');
  assert.equal(chip.textContent, COPY.traitHate);
  assert.ok(chip.className.includes('chip-dry') && chip.className.includes('chip-hate'), 'the hate style');
  assert.equal(chip.title, "Triggered by Smokestack's Billboard");
  assert.equal(line.dataset.byModules, String(PIECE_ID_BASE + 1), 'the hover lights the Billboard');
  // Card, score, breakdown and the filing claim all count the one hate
  const graded = happinessScore(evaluation);
  const facts = residentFacts(evaluation, happiness(evaluation).segments);
  assert.equal(graded.hates.length, 1);
  assert.equal(facts.hates, 1);
  assert.equal(facts.happy, false);
  assert.equal(facts.score, graded.score);
  assert.equal(evaluation.happy, false);
  // The tray card shows the want as a solid hate with the trigger
  const list = document.createElement('ul');
  renderResidentCards(list, [{ ...izzy, home: PIECE_ID_BASE }], { evaluationOf: () => evaluation, portrait: () => '', nameOf: (id) => id, onPress() {}, onDrag: null, pieceName });
  const icons = list.children[0].querySelector('.trait-icons').children;
  assert.match(icons[0].children[0].textContent, /HATE\. Triggered by Smokestack's Billboard/);
});

test('removing or moving the Billboard out of reach clears the hate at once; card, score and filing agree', () => {
  for (const pieces of [[HOME], [HOME, boardAt([4, 1, 0])]]) {
    const evaluation = scored(pieces);
    assert.equal(evaluation.hates.filter((item) => item.triggered).length, 0);
    const chip = wantLine(detailOf(evaluation)).querySelector('.chip');
    assert.equal(chip.textContent, evaluation.wants[0].met ? COPY.traitMet : COPY.traitNotMet);
    const facts = residentFacts(evaluation, happiness(evaluation).segments);
    assert.equal(facts.hates, 0);
    assert.equal(facts.score, happinessScore(evaluation).score);
  }
});

// The rest of the effects of this kind, through the effects pass and the judge
let nextId = PIECE_ID_BASE;
const at = (family, x, y) => ({ ...normalizeVariant({ family, fp: '1x1', h: 1, seed: 3 }), id: nextId++, x, y, z: 0, rot: 0 });
function judged(modules, fns, people) {
  const info = (id) => (fns[id] ? { owned: true, rarity: 'common', fn: fns[id], extra: [], mod: null, special: null } : { owned: false });
  const residents = people.map((person) => ({ key: person.id, home: person.home, rarity: 'common', perks: person.perks || null, wants: person.wants, hates: person.hates }));
  const effects = computeEffects({ modules, residents, info, arcology: true });
  const records = people.map((person) => ({ id: person.id, name: person.id, needs: [], wants: person.wants, hates: person.hates, dream: null }));
  const assignments = Object.fromEntries(people.map((person) => [person.id, person.home]));
  return evaluateResidents(modules, structureResults(modules, 't'), records, assignments, effects);
}
const person = (id, home, fields = {}) => ({ id, home, wants: [], hates: [], ...fields });

test('noise traits (Night market, Late night, Neon, Overdrive, Twin rotor) add a hate line with their piece', () => {
  const families = { nightmarket: 'foodstall', latenight: 'foodstall', neon: 'arcade', overdrive: 'generator', twinrotor: 'turbine' };
  for (const [fn, family] of Object.entries(families)) {
    const home = at('housing', 0, 0);
    const source = at(family, 1, 0);
    const [evaluation] = judged([home, source], { [source.id]: fn }, [person('o1', home.id)]);
    const [group] = effectHates(evaluation);
    assert.equal(group.perk, fn);
    assert.equal(group.triggered, true, fn);
    assert.deepEqual(group.modules, [source.id], fn);
    const body = document.createElement('div');
    renderResidentDetail(body, { id: 'o1', name: 'o1', needs: [], wants: [], hates: [], dream: null, home: home.id }, evaluation, { portrait: () => '', nameOf: (id) => id, pieceName: () => 'Piece' });
    const line = body.querySelectorAll('.trait-line').find((item) => item.dataset.kind === 'effect');
    assert.equal(line.querySelector('.chip').textContent, COPY.traitHate, fn);
    assert.equal(line.querySelector('.chip').title, `Triggered by Piece's ${COPY.moduleFunctionNames[fn]}`, fn);
  }
});

test('a Musician turns a calm want into a hate; Recluse and Celebrity name the residents who trigger them', () => {
  const homes = [at('housing', 0, 0), at('housing', 1, 0)];
  const musician = { v: 1, perks: [{ id: 'musician', values: { serves: 1 } }], prefers: null };
  const [quiet] = judged(homes, {}, [person('o1', homes[0].id, { wants: [{ id: 'calm' }] }), person('o2', homes[1].id, { perks: musician })]);
  const [group] = effectHates(quiet);
  assert.deepEqual([group.perk, group.residents, group.on], ['musician', ['o2'], [{ kind: 'want', id: 'calm' }]]);
  const body = document.createElement('div');
  renderResidentDetail(body, { id: 'o1', name: 'o1', needs: [], wants: [{ id: 'calm' }], hates: [], dream: null, home: homes[0].id }, quiet, { portrait: () => '', nameOf: (id) => (id === 'o2' ? 'Sam' : id) });
  const line = body.querySelectorAll('.trait-line').find((item) => item.dataset.kind === 'want');
  assert.equal(line.querySelector('.chip').textContent, COPY.traitHate);
  assert.equal(line.querySelector('.chip').title, 'Triggered by Sam');
  assert.equal(line.dataset.byResidents, 'o2');
  const recluse = { v: 1, perks: [{ id: 'recluse', values: { rent: 10 } }], prefers: null };
  const [alone] = judged(homes, {}, [person('o1', homes[0].id, { perks: recluse }), person('o2', homes[1].id)]);
  assert.deepEqual(effectHates(alone).map((item) => [item.perk, item.triggered, item.residents]), [['recluse', true, ['o2']]]);
  // Alone, the Recluse hate shows Clear
  const [apart] = judged([homes[0]], {}, [person('o1', homes[0].id, { perks: recluse })]);
  const clear = document.createElement('div');
  renderResidentDetail(clear, { id: 'o1', name: 'o1', needs: [], wants: [], hates: [], dream: null, home: homes[0].id }, apart, { portrait: () => '', nameOf: (id) => id });
  assert.equal(clear.querySelectorAll('.trait-line').find((item) => item.dataset.kind === 'effect').querySelector('.chip').textContent, COPY.traitClear);
});
