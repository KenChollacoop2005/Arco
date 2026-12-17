import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PORT_ERA } from '../js/config.js';
import * as A from '../js/core/arcology.js';
import { variantMounts, stampPorts, hasPortEras } from '../js/core/mounts.js';
import { stampPortEras, lineResults, OLD_PORT_ERA } from '../js/core/portera.js';
import { designOf } from '../js/core/owned.js';
import { variantOf } from '../js/core/collection.js';
import { setPlinth } from '../js/core/grid.js';

const FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/arcology-blocked-pipe.json', import.meta.url), 'utf8')); // a live draft, Dec 17
const CISTERN = 1017; // rain cistern with a pipe on each layout's second outlet
const OLD_PIPE = 14; // drawn on the outlet before Run T9
const NEW_PIPE = 18; // drawn on the Run T9 outlet
const OLD_STACK_MM = 5.5; // era 0 solar array: second port straight over the first
const LOOK_SAMPLE = [0, 1, 2, 3, 7, 11, 4242, 99991]; // look seeds tried

setPlinth(A.arcologyPlinth());
const designs = {};
for (const row of FIXTURE.designs) {
  const variant = variantOf(JSON.parse(row.data));
  if (variant) designs[row.item_id] = designOf(variant);
}
const draft = () => A.cleanPlan(structuredClone(FIXTURE.draft));
const groupsOf = (plan) => A.ownedGroups(FIXTURE.pieces, plan.skins || {}, designs);
const without = (plan, index) => ({ ...plan, wires: { ...plan.wires, connections: plan.wires.connections.filter((line, at) => at !== index) } });
const blockedOf = (plan) => lineResults(plan, groupsOf(plan)).map((result, index) => (result.ok ? null : index)).filter((index) => index !== null);
const eraOn = (result, id) => result.stamped.find((entry) => entry.id === id);

test('port eras: a newly placed cistern or solar array gets the Run T9 layout', () => {
  for (const id of ['cistern', 'solararray']) {
    const variant = A.basicById(id).variant;
    assert.equal(hasPortEras(variant), true);
    assert.deepEqual(stampPorts(variant), { pe: PORT_ERA });
    assert.deepEqual(variantMounts({ ...variant, pe: PORT_ERA }), variantMounts(variant), `${id}: today's ports`);
  }
  assert.deepEqual(stampPorts(A.basicById('scrapsolar').variant), {}, 'pieces whose ports never moved get no stamp');
});

test('port eras: a solar array placed before Run T9 keeps its stacked ports', () => {
  const variant = A.basicById('solararray').variant;
  for (const look of [{}, ...LOOK_SAMPLE.map((lk) => ({ lk, le: 0 }))]) {
    const [first, second] = variantMounts({ ...variant, ...look, pe: OLD_PORT_ERA });
    assert.equal(second.side, first.side, 'same face');
    assert.ok(Math.abs(second.position[0] - first.position[0]) < 1e-6 && Math.abs(second.position[1] - first.position[1]) < 1e-6, 'same spot on the face');
    assert.ok(Math.abs(second.position[2] - first.position[2] - OLD_STACK_MM) < 1e-6, 'straight over');
  }
  const [, today] = variantMounts(variant);
  assert.notEqual(today.side, 0, 'today the second port is on its own block');
});

test('port eras: a placed old cistern keeps its pipe', () => {
  const plan = draft();
  const old = { ...plan, pieces: plan.pieces.map((piece, index) => (index === CISTERN - 1000 ? { ...piece, pe: OLD_PORT_ERA } : piece)) };
  const now = { ...plan, pieces: plan.pieces.map((piece, index) => (index === CISTERN - 1000 ? { ...piece, pe: PORT_ERA } : piece)) };
  assert.deepEqual(blockedOf(old), [NEW_PIPE]);
  assert.deepEqual(blockedOf(now), [OLD_PIPE]);
});

test('port eras: a tie keeps the old layout (Ken\'s cistern, one pipe each way)', () => {
  const result = stampPortEras(draft(), groupsOf(draft()));
  assert.deepEqual(eraOn(result, CISTERN), { index: CISTERN - 1000, id: CISTERN, key: FIXTURE.draft.pieces[CISTERN - 1000].key, era: OLD_PORT_ERA, old: 2, now: 2 });
  assert.deepEqual(blockedOf(result.plan), [NEW_PIPE]);
});

test('port eras: the layout keeping more lines wins', () => {
  const newer = stampPortEras(without(draft(), OLD_PIPE), groupsOf(draft()));
  assert.equal(eraOn(newer, CISTERN).era, PORT_ERA);
  assert.deepEqual(blockedOf(newer.plan), []);
  const older = stampPortEras(without(draft(), NEW_PIPE), groupsOf(draft()));
  assert.equal(eraOn(older, CISTERN).era, OLD_PORT_ERA);
  assert.deepEqual(blockedOf(older.plan), []);
});

test('port eras: a stamp survives a reload and never flips', () => {
  const stamped = stampPortEras(draft(), groupsOf(draft())).plan;
  const reloaded = A.cleanPlan(JSON.parse(JSON.stringify(stamped)));
  assert.equal(reloaded.pieces[CISTERN - 1000].pe, OLD_PORT_ERA);
  // With the old pipe gone the new layout would win, but the stamp holds
  const again = stampPortEras(without(reloaded, OLD_PIPE), groupsOf(reloaded));
  assert.deepEqual(again.stamped, []);
  assert.equal(again.plan.pieces[CISTERN - 1000].pe, OLD_PORT_ERA);
  assert.equal(A.cleanPlan({ ...reloaded, pieces: reloaded.pieces.map((piece) => ({ ...piece, pe: PORT_ERA + 1 })) }).pieces[0].pe, undefined, 'an unknown era is dropped');
});

test('port eras: the scorer reads the stamp', () => {
  const stamped = stampPortEras(draft(), groupsOf(draft())).plan;
  const modules = A.planModules(stamped, groupsOf(stamped));
  assert.equal(modules.find((instance) => instance.id === CISTERN).pe, OLD_PORT_ERA);
});
