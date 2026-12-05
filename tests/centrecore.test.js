import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCOLOGY_CORE } from '../js/config.js';
import { needsCentre, centreRows, centreSql } from '../tools/centre-core.js';

const plan = (extra = {}) => ({ pieces: [], residents: {}, wires: { connections: [], cuts: [] }, skins: {}, core: [-1, -2], ports: 2, ...extra });

// Ken, Run F4F: an Arcology with nothing built gets the Core at the plinth centre
test('only an empty plan with the Core off the centre is moved, to the Core\'s home cell', () => {
  assert.equal(needsCentre(plan()), true);
  assert.equal(needsCentre(plan({ core: [...ARCOLOGY_CORE.cell] })), false, 'already centred');
  assert.equal(needsCentre(plan({ pieces: [{ key: 'deck:1x1:1:4105:15:0', cell: [2, 0, 0], rot: 0 }] })), false, 'something built');
  assert.equal(needsCentre(plan({ wires: { connections: [{ a: { module: 1, index: 0 }, b: { module: 1001, index: 0 }, type: 'water' }], cuts: [] } })), false, 'a line left');
  assert.equal(needsCentre(plan({ residents: { o5: 1001 } })), false, 'a resident placed');
  assert.equal(needsCentre(null), false);
  assert.equal(needsCentre(plan({ core: undefined })), false, 'a plan from before the Core is left to add-core');
});

test('centre-core tool: one guarded UPDATE per moved plan, everything else in the plan kept', () => {
  const rows = [
    { user_id: 2, draft: JSON.stringify(plan()), filed: null },
    { user_id: 3, draft: JSON.stringify(plan({ pieces: [{ key: 'deck:1x1:1:4105:15:0', cell: [2, 0, 0], rot: 0 }] })), filed: JSON.stringify(plan({ core: [0, 0] })) },
  ];
  const moved = centreRows(rows);
  assert.deepEqual(moved[0].plans.draft.plan, { ...plan(), core: [...ARCOLOGY_CORE.cell] });
  assert.deepEqual(moved[1].plans, {});
  const sql = centreSql(moved).split('\n');
  assert.equal(sql.length, 1);
  assert.match(sql[0], /WHERE user_id = 2 AND json_array_length\(json_extract\(draft, '\$\.pieces'\)\) = 0;$/);
});
