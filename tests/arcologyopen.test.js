import test from 'node:test';
import assert from 'node:assert/strict';
import { sharedLoad } from '../js/core/screens.js';
import { sceneProblem, coreInstance, arcologyPuzzle, arcologySeedText } from '../js/core/arcology.js';

// A read the test resolves by hand, like a slow server
function slowRead() {
  const calls = [];
  const read = () => new Promise((resolve) => { calls.push(resolve); });
  return { read, calls };
}

test('arcology open: a shown load behind a quiet boot read still shows the plan (Ken, Run T6B2)', async () => {
  const { read, calls } = slowRead();
  let shows = 0;
  const loads = sharedLoad(read, () => { shows += 1; return true; });
  // Boot: the Residents archive asks quietly; then Title, Arcology asks to show
  const boot = loads.quiet();
  const opened = loads.shown();
  await Promise.resolve();
  assert.equal(calls.length, 1, 'one server read');
  calls[0](true);
  assert.equal(await boot, true);
  assert.equal(await opened, true);
  assert.equal(shows, 1, 'the plan goes on the plinth');
});

test('arcology open: a quiet read alone shows nothing, a failed read shows nothing', async () => {
  let shows = 0;
  const ok = sharedLoad(() => true, () => { shows += 1; return true; });
  await ok.quiet();
  assert.equal(shows, 0);
  const failed = sharedLoad(() => false, () => { shows += 1; return true; });
  assert.equal(await failed.shown(), false);
  assert.equal(shows, 0);
  await ok.shown();
  assert.equal(shows, 1);
});

test('arcology open: two shown loads at once show once', async () => {
  const { read, calls } = slowRead();
  let shows = 0;
  const loads = sharedLoad(read, () => { shows += 1; return true; });
  const first = loads.shown();
  const second = loads.shown();
  await Promise.resolve();
  calls[0](true);
  await Promise.all([first, second]);
  assert.equal(shows, 1);
});

// The player's loaded plan and the scenes that are not it
const seed = 2653121778;
const own = arcologyPuzzle({ seed, groups: [], residents: [] });
const core = coreInstance();
const house = { family: 'housing', fp: '1x1', h: 2, x: 4, y: 4, z: 0, rot: 0, seed: 7, id: 1000 };
const scene = { mode: 'arcology', world: 'arcology', shown: own, own, modules: [core, house], user: 1, owner: 1, seed };

test('arcology save guard: the player\'s loaded plan passes', () => {
  assert.equal(own.seed, arcologySeedText(seed));
  assert.equal(sceneProblem(scene), null);
});

test('arcology save guard: a Sandbox scene under the Arcology screen is refused (Ken, Run T6B2)', () => {
  // The mixed screen: Arcology mode, Sandbox world, a generated build, no puzzle
  const sandbox = { ...scene, world: 'sandbox', shown: null, modules: [house, { ...house, id: 2, x: 6 }] };
  assert.match(sceneProblem(sandbox), /world sandbox/);
  assert.match(sceneProblem({ ...scene, shown: null }), /not the loaded Arcology plan/);
  assert.match(sceneProblem({ ...scene, modules: [house] }), /no Arcology Core/);
  assert.match(sceneProblem({ ...scene, modules: [] }), /no Arcology Core/);
});

test('arcology save guard: another puzzle, seed or account is refused', () => {
  const daily = { id: 'arco-2026-12-16', seed: 'arco-2026-12-16', site: [], tray: [] };
  assert.match(sceneProblem({ ...scene, mode: 'puzzle', world: 'daily', shown: daily }), /screen is puzzle/);
  assert.match(sceneProblem({ ...scene, shown: daily }), /not the loaded Arcology plan/);
  const other = arcologyPuzzle({ seed: seed + 1, groups: [], residents: [] });
  assert.match(sceneProblem({ ...scene, shown: other, own: other }), /another seed/);
  assert.match(sceneProblem({ ...scene, owner: 2 }), /loaded for account 2/);
  assert.match(sceneProblem({ ...scene, user: null }), /signed out/);
});
