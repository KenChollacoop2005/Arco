import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom } from './fakedom.js';
import { parsePuzzle } from '../js/core/daily.js';
import { layoutModules } from '../js/core/puzzle.js';
import { layoutOf, playScore } from '../js/core/puzzleplay.js';
import { arcologyPuzzle, starterPlan, starterSeed, planLayout } from '../js/core/arcology.js';
import { homeFits } from '../js/core/perkeffects.js';
import { rarityOf } from '../js/core/rarity.js';
import { residentRecord } from '../js/core/roster.js';
import { rollResident } from '../js/core/residents.js';
import { residentCapacity } from '../js/core/catalog.js';
import { COPY } from '../js/ui/copy.js';
import { savedPuzzle } from './puzzlefixtures.js';

installFakeDom();
const { setupResidents } = await import('../js/ui/residents.js');
const { setupResidentPanel } = await import('../js/ui/residentpanel.js');

const DAILY = '2026-12-05'; // the first Daily under the water source rule; earlier pars are exempt (Run F4L)
const PAR_DAILY = '2026-12-25'; // the first Daily under the floor rule (Run M9), so its par is exact
const INFINITE_SEED = 'count-1'; // a generated Infinite puzzle
const ARCOLOGY_SEED = starterSeed(1, '2026-12-03'); // a starter Arcology draft
const IDS = ['residentsDrawer', 'residentCards', 'residentsCount', 'residentPanel', 'residentDetail', 'residentNav', 'residentPage', 'residentMove', 'residentBack', 'residentStatus', 'residentTools', 'residentsStatus', 'newResident', 'residentSave', 'residentPrev', 'residentNext', 'physicsToggle', 'residentsClear', 'residentFilters'];
const BUTTONS = ['residentMove', 'residentBack', 'newResident', 'residentSave', 'residentPrev', 'residentNext', 'residentsClear'];
const settle = () => new Promise((resolve) => setImmediate(resolve));

// The real residents state and panel on one world, scored as arco.js scores a puzzle
function world({ puzzle, modules, records, wires = null, fits = null, mode = 'puzzle' }) {
  document.body.replaceChildren();
  const element = {};
  for (const id of IDS) {
    element[id] = document.createElement(BUTTONS.includes(id) ? 'button' : id === 'physicsToggle' ? 'input' : 'div');
    element[id].id = id;
  }
  element.residentsDrawer.append(element.residentsClear, element.residentFilters, element.residentCards, element.residentsCount, element.residentsStatus, element.newResident);
  element.residentPanel.append(element.residentDetail, element.residentNav, element.residentPage, element.residentMove, element.residentBack, element.residentStatus, element.residentTools, element.residentSave);
  element.residentNav.append(element.residentPrev, element.residentNext);
  document.body.append(element.residentsDrawer, element.residentPanel, element.physicsToggle);
  const app = { structure: { modules, seed: puzzle.seed }, analysis: null, selection: [], mode, world: mode, modeListeners: [], structureListeners: [], analysisListeners: [], selectListeners: [] };
  const scorer = async (payload) => {
    const { layout, toLayout, fromLayout } = layoutOf(payload.modules, payload.assignments, puzzle.site, payload.wiring);
    const preview = payload.preview ? { resident: payload.preview.resident, homes: payload.preview.homes.map((home) => toLayout.get(home) || home) } : null;
    const report = playScore(puzzle, layout, { preview });
    const back = (home) => (home === null ? null : fromLayout.get(home) || home);
    const previews = Object.fromEntries(Object.entries(report.previews).map(([home, value]) => [back(Number(home)), value]));
    return { ...report, evaluations: report.evaluations.map((entry) => ({ ...entry, home: back(entry.home) })), previews, points: report.score ? report.score.points : 0 };
  };
  const marks = { setPins() {}, setShown() {} };
  const residents = setupResidents(app, { marks, scorer, wiring: () => wires, fits });
  residents.setRecords(records);
  const shown = [];
  const hooks = { fits, select: (id) => shown.push(id), face() {}, idAt: () => null, setState() {}, canvas: document.createElement('canvas'), carry() {}, drop() {}, save: () => '' };
  const panel = setupResidentPanel(app, residents, hooks);
  panel.render();
  // Picks an unhoused resident's card up and clicks a home, as a player does
  const moveIn = (id, home) => {
    const card = element.residentCards.children.find((entry) => entry.dataset.id === id);
    assert.ok(card, `card for ${id}`);
    card.click();
    assert.equal(panel.placing(), id, `${id} is carried`);
    return panel.click(home);
  };
  return { residents, panel, element, shown, moveIn };
}

// Each resident into a par home: housed, selected, the home shown, scored with needs and wants
async function housesEveryone(label, setup, homes) {
  const { residents, panel, element, shown, moveIn } = world(setup);
  await settle();
  for (const [id, home] of Object.entries(homes)) {
    assert.equal(moveIn(id, home), true, `${label}: the click on ${home} is used`);
    const record = residents.list().find((entry) => entry.id === id);
    assert.equal(record.home, home, `${label}: ${id} lives in ${home}`);
    assert.equal(panel.placing(), null, `${label}: ${id} left the cursor`);
    assert.equal(residents.selected(), id, `${label}: ${id} is selected`);
    assert.equal(shown.at(-1), home, `${label}: the inspector shows ${home}`);
    assert.equal(residents.homeOf(id).id, home, `${label}: ${home} lists ${id}`);
    assert.equal(element.residentStatus.textContent, '', `${label}: no moved-in log line (Ken, Run F4)`);
    await settle();
    const evaluation = residents.evaluation(id);
    assert.ok(evaluation, `${label}: ${id} is scored`);
    assert.equal(evaluation.home, home, `${label}: ${id} is scored in ${home}`);
    assert.ok(evaluation.needs.length > 0 && evaluation.wants.length > 0, `${label}: needs and wants for ${id}`);
  }
  return residents;
}

test('today\'s Daily: residents carried to their par homes move in, and the score reaches par exactly', async () => {
  const puzzle = parsePuzzle(readFileSync(new URL(`../puzzles/${PAR_DAILY}.json`, import.meta.url), 'utf8'));
  const records = puzzle.residents.map((resident) => residentRecord(resident, null));
  const residents = await housesEveryone('Daily', { puzzle, modules: layoutModules(puzzle, puzzle.par.layout), records, wires: puzzle.par.layout.wires }, puzzle.par.layout.residents);
  assert.equal(residents.points(), puzzle.par.points);
});

test('an Infinite puzzle: residents carried to their par homes move in, and the score reaches par exactly', async () => {
  const puzzle = savedPuzzle(INFINITE_SEED);
  const records = puzzle.residents.map((resident) => residentRecord(resident, null));
  const residents = await housesEveryone('Infinite', { puzzle, modules: layoutModules(puzzle, puzzle.par.layout), records, wires: puzzle.par.layout.wires || null }, puzzle.par.layout.residents);
  assert.equal(residents.points(), puzzle.par.points);
});

test('an Arcology draft: residents move in under the home rule, and a full home still says no room', async () => {
  const plan = starterPlan(ARCOLOGY_SEED);
  const records = ['o1', 'o2', 'o3'].map((id, index) => residentRecord(rollResident(ARCOLOGY_SEED + index, id, { amenities: [], others: [], names: [] }), null));
  const puzzle = arcologyPuzzle({ seed: ARCOLOGY_SEED, groups: [], residents: records });
  const modules = layoutModules(puzzle, planLayout(plan));
  const slots = modules.filter((instance) => residentCapacity(instance) > 0).flatMap((instance) => Array(residentCapacity(instance)).fill(instance.id));
  assert.equal(slots.length, 2);
  let asked = 0;
  const fits = (instance, occupants) => {
    asked++;
    return homeFits(instance, occupants.map((record) => rarityOf(record)), {});
  };
  const setup = { puzzle, modules, records, wires: plan.wires || null, fits, mode: 'arcology' };
  await housesEveryone('Arcology', setup, { o1: slots[0], o2: slots[1] });
  assert.ok(asked > 0, 'the Arcology home rule was asked');
  const { residents, panel, element, moveIn } = world({ ...setup, records: records.map((record, index) => (index < 2 ? { ...record, home: slots[index] } : record)) });
  for (const home of slots) {
    assert.equal(moveIn('o3', home), true);
    assert.equal(element.residentsStatus.textContent, COPY.residentNoRoom);
    assert.equal(residents.list().find((record) => record.id === 'o3').home, null, 'a full home takes nobody');
    panel.cancel();
  }
});

// Ken's playtest (Run F4C): Move on a housed resident, then a press on the residents tray, puts them in the tray
async function movesBackToTray(label, setup) {
  const { residents, panel, element } = world(setup);
  await settle();
  const record = residents.list().find((entry) => entry.home !== null);
  assert.ok(record, `${label}: someone is housed`);
  residents.select(record.id);
  element.residentMove.click();
  assert.equal(panel.placing(), record.id, `${label}: Move carries ${record.id}`);
  element.residentCards.dispatch('pointerdown', { button: 0 });
  assert.equal(panel.placing(), null, `${label}: nobody is carried`);
  assert.equal(residents.list().find((entry) => entry.id === record.id).home, null, `${label}: ${record.id} is back in the tray`);
  assert.match(element.residentsStatus.textContent, new RegExp(COPY.residentBackDone));
  // The drawer still puts a moved resident back in their home
  const other = residents.list().find((entry) => entry.home !== null);
  if (!other) return;
  residents.select(other.id);
  element.residentMove.click();
  element.residentDetail.dispatch('pointerdown', { button: 0 });
  assert.equal(residents.list().find((entry) => entry.id === other.id).home, other.home, `${label}: the drawer press keeps ${other.id} at home`);
}

test('Move, then a press on the residents tray, puts the resident in the tray in the Daily, Infinite and the Arcology', async () => {
  const daily = parsePuzzle(readFileSync(new URL(`../puzzles/${DAILY}.json`, import.meta.url), 'utf8'));
  const housed = (puzzle) => puzzle.residents.map((resident) => residentRecord(resident, puzzle.par.layout.residents[resident.id] ?? null));
  await movesBackToTray('Daily', { puzzle: daily, modules: layoutModules(daily, daily.par.layout), records: housed(daily), wires: daily.par.layout.wires });
  const infinite = savedPuzzle(INFINITE_SEED);
  await movesBackToTray('Infinite', { puzzle: infinite, modules: layoutModules(infinite, infinite.par.layout), records: housed(infinite), wires: infinite.par.layout.wires || null });
  const plan = starterPlan(ARCOLOGY_SEED);
  const records = ['o1', 'o2'].map((id, index) => residentRecord(rollResident(ARCOLOGY_SEED + index, id, { amenities: [], others: [], names: [] }), null));
  const puzzle = arcologyPuzzle({ seed: ARCOLOGY_SEED, groups: [], residents: records });
  const modules = layoutModules(puzzle, planLayout(plan));
  const homes = modules.filter((instance) => residentCapacity(instance) > 0).flatMap((instance) => Array(residentCapacity(instance)).fill(instance.id));
  const fits = (instance, occupants) => homeFits(instance, occupants.map((entry) => rarityOf(entry)), {});
  await movesBackToTray('Arcology', { puzzle, modules, records: records.map((record, index) => ({ ...record, home: homes[index] })), wires: plan.wires || null, fits, mode: 'arcology' });
});

// Ken's playtest (Dec 17): Back to tray closes the drawer, or shows a housemate left behind
test('Back to tray in the Daily leaves no card for the returned resident', async () => {
  const daily = parsePuzzle(readFileSync(new URL(`../puzzles/${DAILY}.json`, import.meta.url), 'utf8'));
  const records = daily.residents.map((resident) => residentRecord(resident, daily.par.layout.residents[resident.id] ?? null));
  const { residents, element } = world({ puzzle: daily, modules: layoutModules(daily, daily.par.layout), records, wires: daily.par.layout.wires });
  await settle();
  const record = residents.list().find((entry) => entry.home !== null);
  assert.ok(record, 'someone is housed');
  const home = record.home;
  residents.select(record.id);
  element.residentBack.click();
  assert.equal(residents.list().find((entry) => entry.id === record.id).home, null, 'back in the tray');
  const left = residents.list().filter((entry) => entry.home === home);
  assert.equal(residents.selected(), left.length > 0 ? left[0].id : null, 'the drawer moves off the returned resident');
  if (left.length === 0) assert.equal(element.residentPanel.hidden, true, 'the drawer closes');
});
