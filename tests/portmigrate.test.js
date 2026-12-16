import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ARCOLOGY_PLAN_PORTS, ARCOLOGY_CORE, PIECE_ID_BASE } from '../js/config.js';
import { basicById, basicPieces, coreInstance, starterPlan, planModules, withArcologyRules, arcologySeedText, cleanPlan } from '../js/core/arcology.js';
import { migratePorts, needsPorts, oldPorts, upgradePlan } from '../js/core/portmigrate.js';
import { variantMounts } from '../js/core/mounts.js';
import { worldFromModules, variantKey } from '../js/core/grid.js';
import { checkPlacement, coreFrontSide } from '../js/core/placement.js';
import { serviceBase } from '../js/core/wiring.js';
import { structureResults } from '../js/core/residents.js';
import { portRows, portSql } from '../tools/migrate-ports.js';

const PLANS = JSON.parse(readFileSync(new URL('./fixtures/old-ports-plans.json', import.meta.url), 'utf8')); // two stored drafts from before Run F4E (Dec 4)
// Service status of each consumer before the move, measured with the code before Run F4E
// Measured under the power rule of that time, so statusOf uses it too (Run T6C)
const SERVED_BEFORE = [
  { water: { 1003: 'full', 1004: 'full' }, power: { 1003: 'full' } },
  { water: { 1003: 'full', 1004: 'dry', 1006: 'dry', 1008: 'dry', 1010: 'full' }, power: { 1003: 'full', 1006: 'dry', 1010: 'full' } },
];

const typesOf = (variant) => variantMounts(variant).map((port) => port.type).sort().join(',');
function statusOf(plan, seed) {
  const ruled = withArcologyRules(planModules(plan).map((instance) => ({ ...instance })));
  const services = structureResults(ruled, arcologySeedText(seed), {}, { wiring: plan.wires, base: serviceBase(ruled), auto: false, decor: false, oldPower: true }).services;
  return Object.fromEntries(['water', 'power'].map((need) => [need, Object.fromEntries(Object.entries(services[need].consumers).map(([id, report]) => [id, report.status]))]));
}

// Water source rule (Run F4L): the gutter is now a second water inlet
test('basic Home and Studio have a generated home\'s port count: 2 power, 2 line hooks, a water in and a high inlet', () => {
  for (const id of ['home', 'studio']) {
    assert.equal(typesOf(basicById(id).variant), 'line,line,power,power,water-in,water-in', id);
    assert.equal(basicById(id).variant.mask, 15, `${id} keeps four facades, so it still sits against every basic piece`);
  }
});

test('the Core is one story with one water out and one power port; the cell in front of them is kept clear', () => {
  const core = coreInstance();
  const ports = variantMounts(core);
  assert.deepEqual(ports.map((port) => port.type), ['water-out', 'power']);
  assert.equal(coreFrontSide(core), 0);
  const world = worldFromModules([core]);
  const home = (cellX, cellY) => ({ ...basicById('home').variant, id: PIECE_ID_BASE, x: cellX, y: cellY, z: 0, rot: 0 });
  assert.equal(checkPlacement(world, home(1, 0)).ok, false, 'in front of the ports');
  assert.equal(checkPlacement(world, home(-1, 0)).ok, true, 'behind the Core');
  assert.equal(checkPlacement(worldFromModules([home(1, 0)]), core).ok, false, 'the Core never faces a piece');
});

test('migration: the stored plans get the new keys and ports, nothing is dropped and every home is served as before', () => {
  PLANS.forEach(({ seed, plan }, index) => {
    assert.ok(needsPorts(plan) && oldPorts(cleanPlan(plan)));
    const result = migratePorts(plan, seed);
    assert.deepEqual(result.dropped, []);
    const next = result.plan;
    assert.equal(next.ports, ARCOLOGY_PLAN_PORTS);
    assert.deepEqual(next.pieces.map((piece) => piece.cell), plan.pieces.map((piece) => piece.cell), 'pieces stay put');
    assert.deepEqual(next.residents, plan.residents);
    assert.deepEqual(next.core, plan.core);
    const known = new Set(basicPieces().map((entry) => entry.key));
    assert.ok(next.pieces.every((piece) => known.has(piece.key)), 'no old keys left');
    assert.deepEqual(statusOf(next, seed), SERVED_BEFORE[index]);
    assert.equal(oldPorts(next), false);
    assert.deepEqual(migratePorts(next, seed).plan, next, 'a second run changes nothing');
  });
});

const V2_PLANS = JSON.parse(readFileSync(new URL('./fixtures/v2-ports-plans.json', import.meta.url), 'utf8')); // a stored draft at port version 2 (Dec 4, Run F4F)
const V2_SERVED_BEFORE = [{ water: { 1003: 'full', 1004: 'full' }, power: { 1003: 'full' } }]; // measured with the code before Run F4F

// Ken, Run F4F: the Core's ports sit side by side; version 2 plans move their Core lines and keep everything served
test('migration: a version 2 plan with Core lines is old, moves to the side by side ports and keeps every line and home served', () => {
  V2_PLANS.forEach(({ seed, plan }, index) => {
    assert.equal(plan.ports, 2);
    assert.equal(cleanPlan(plan).ports, 2, 'an older version is kept when cleaned, so the right migration runs');
    assert.ok(oldPorts(cleanPlan(plan)));
    const result = migratePorts(plan, seed);
    assert.deepEqual(result.dropped, []);
    assert.equal(result.plan.ports, ARCOLOGY_PLAN_PORTS);
    assert.deepEqual(result.plan.pieces, plan.pieces, 'no keys change from version 2');
    assert.equal(result.plan.wires.connections.length, plan.wires.connections.length);
    assert.deepEqual(statusOf(result.plan, seed), V2_SERVED_BEFORE[index]);
    assert.equal(oldPorts(result.plan), false);
  });
});

test("the Core's two ports are side by side: one face, one height", () => {
  const ports = variantMounts(coreInstance());
  assert.equal(new Set(ports.map((port) => port.side)).size, 1);
  assert.equal(ports[0].position[2], ports[1].position[2]);
  assert.ok(Math.abs(ports[0].position[1] - ports[1].position[1]) > 4);
});

test('migration: a line whose old port has no match is dropped and listed', () => {
  const { seed, plan } = PLANS[0];
  // Five power lines on the Core's old power ports: its one new port takes four
  const extra = Array.from({ length: 5 }, (unused, index) => ({ a: { module: ARCOLOGY_CORE.id, index: 4 + (index % 4) }, b: { module: PIECE_ID_BASE + 3, index: index % 4 }, type: 'power' }));
  const result = migratePorts({ ...plan, wires: { connections: extra, cuts: [] } }, seed);
  assert.ok(result.dropped.length >= 1);
  assert.ok(result.dropped.every((line) => line.type === 'power'));
});

test('new plans are made with the new ports; an unmarked plan without old keys or Core lines is not old', () => {
  const plan = starterPlan(11);
  assert.equal(plan.ports, ARCOLOGY_PLAN_PORTS);
  assert.equal(cleanPlan(plan).ports, ARCOLOGY_PLAN_PORTS);
  assert.equal(oldPorts({ pieces: [{ key: basicById('home').key, cell: [0, 2, 0], rot: 0 }], residents: {}, wires: { connections: [], cuts: [] }, skins: {} }), false);
  assert.equal(upgradePlan(plan, 11).plan.ports, ARCOLOGY_PLAN_PORTS);
});

// Run F4F: version 2 plans are older too, so the guard reads the version, not only a missing one
test('migrate-ports tool: one guarded UPDATE per plan with older ports; a moved plan is left alone', () => {
  const rows = [...PLANS, ...V2_PLANS].map(({ seed, plan }, index) => ({ user_id: index + 1, seed, draft: JSON.stringify(plan), filed: null }));
  const migrated = portRows(rows);
  const sql = portSql(migrated);
  assert.equal(sql.split('\n').length, 3);
  assert.ok(sql.split('\n').every((line) => line.includes(`IFNULL(json_extract(draft, '$.ports'), 1) < ${ARCOLOGY_PLAN_PORTS}`)));
  const again = portRows(migrated.map((row) => ({ user_id: row.userId, seed: 1, draft: JSON.stringify(row.plans.draft.plan), filed: null })));
  assert.equal(portSql(again), '');
});
