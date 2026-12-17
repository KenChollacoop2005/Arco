import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCOLOGY_SCRAPPY_SUPPLY, ARCOLOGY_SCRAPPY_BRICKS, ARCOLOGY_SOURCE_BRICKS, ARCOLOGY_WATER_SUPPLY, ARCOLOGY_POWER_SUPPLY, ARCOLOGY_MID_SUPPLY, ARCOLOGY_MID_BRICKS, ARCOLOGY_HIGH_SUPPLY, PIECE_ID_BASE } from '../js/config.js';
import { basicById, starterPlan, starterSeed, coreInstance } from '../js/core/arcology.js';
import { isScrappy, isMidSource, sourceUnits } from '../js/core/fx.js';
import { powerRole, heightBonus } from '../js/core/power.js';
import { buildRecipe } from '../js/core/recipes.js';
import { variantMounts, structureMounts } from '../js/core/mounts.js';
import { checkPlacement } from '../js/core/placement.js';
import { worldFromModules } from '../js/core/grid.js';
import { refundPlan } from '../tools/refund-sources.js';

const arc = { supply: { water: ARCOLOGY_WATER_SUPPLY, power: ARCOLOGY_POWER_SUPPLY }, slot: { water: 1, power: 1 } };
const withArc = (variant) => ({ ...variant, fx: { arc } });

test('scrappy sources: 1 unit each for 3 Bricks; the generator room and water main are 3 units for 14', () => {
  const solar = basicById('scrapsolar');
  const catcher = basicById('scrapwater');
  assert.deepEqual([solar.bricks, catcher.bricks], [ARCOLOGY_SCRAPPY_BRICKS, ARCOLOGY_SCRAPPY_BRICKS]);
  assert.equal(ARCOLOGY_SCRAPPY_BRICKS, 3);
  assert.ok(isScrappy(solar.variant) && isScrappy(catcher.variant));
  assert.equal(ARCOLOGY_SCRAPPY_SUPPLY, 1);
  assert.deepEqual([basicById('power').bricks, basicById('water').bricks], [14, 14]);
  assert.deepEqual([ARCOLOGY_SOURCE_BRICKS.power, ARCOLOGY_WATER_SUPPLY.tank, ARCOLOGY_POWER_SUPPLY.generator], [14, 3, 3]);
  assert.equal(isScrappy(basicById('power').variant), false);
});

test('Run H1 (Ken): each tier up gives more per Brick and more per cell; the solar array keeps the solar height bonus', () => {
  const tiers = [['scrapsolar', 'scrapwater'], ['solararray', 'cistern'], ['power', 'water']];
  const ruled = (id, z = 0) => ({ ...basicById(id).variant, id: PIECE_ID_BASE, x: 0, y: 0, z, rot: 0, fx: { arc, power: 0, budget: 0 } });
  const units = (id) => (['scrapwater', 'cistern', 'water'].includes(id) ? sourceUnits(ruled(id), 'water', 'tank', 0) : powerRole(ruled(id)).supply);
  const rows = tiers.map((pair) => pair.map((id) => ({ id, units: units(id), bricks: basicById(id).bricks })));
  assert.deepEqual(rows.map((pair) => pair.map((row) => row.units)), [[ARCOLOGY_SCRAPPY_SUPPLY, ARCOLOGY_SCRAPPY_SUPPLY], [ARCOLOGY_MID_SUPPLY, ARCOLOGY_MID_SUPPLY], [ARCOLOGY_HIGH_SUPPLY, ARCOLOGY_HIGH_SUPPLY]]);
  assert.deepEqual(rows.map((pair) => pair.map((row) => row.bricks)), [[3, 3], [ARCOLOGY_MID_BRICKS, ARCOLOGY_MID_BRICKS], [14, 14]]);
  for (let tier = 1; tier < tiers.length; tier++) {
    for (const side of [0, 1]) {
      const [low, high] = [rows[tier - 1][side], rows[tier][side]];
      assert.ok(high.units / high.bricks > low.units / low.bricks, `${high.id} gives more per Brick than ${low.id}`);
      assert.ok(high.units > low.units, `${high.id} gives more per cell than ${low.id}`);
    }
  }
  assert.ok(isMidSource(basicById('solararray').variant) && isMidSource(basicById('cistern').variant) && !isMidSource(basicById('scrapsolar').variant));
  // Ken, Run T6B: the Arcology's height bonus is +10% of the piece's own output per floor above the plinth, at most +50%
  const raised = ruled('solararray', 5);
  assert.equal(powerRole(raised).supply, ARCOLOGY_MID_SUPPLY * 1.5);
  assert.ok(heightBonus(raised).bonus > 0, 'higher is better');
});

test('Arcology sources: each has its own body, not the family look; the generator room and water main have 3 outlets, scrappy ones 1', () => {
  const counts = { power: ['power', 3], water: ['water-out', 3], scrapsolar: ['power', 1], scrapwater: ['water-out', 1] };
  for (const [id, [type, count]] of Object.entries(counts)) {
    const variant = basicById(id).variant;
    const ports = variantMounts(variant);
    assert.equal(ports.length, count, `${id} ports`);
    assert.ok(ports.every((port) => port.type === type), `${id} ports are ${type}`);
    assert.equal(new Set(ports.map((port) => port.side)).size, count, `${id} one outlet per side`);
    if (id === 'power') continue;
    const family = buildRecipe({ ...variant, seed: variant.seed + 1 }).ops;
    assert.notDeepEqual(buildRecipe(variant).ops.map((op) => op.group).sort(), family.map((op) => op.group).sort(), `${id} is a new module`);
  }
});

test('scrappy sources: the look changes with where the piece is placed, its ports never move', () => {
  for (const id of ['scrapsolar', 'scrapwater']) {
    const variant = basicById(id).variant;
    const looks = new Set();
    for (let lk = 1; lk <= 12; lk++) {
      looks.add(JSON.stringify(buildRecipe({ ...variant, lk }).ops));
      assert.deepEqual(variantMounts({ ...variant, lk }), variantMounts(variant), `${id} look ${lk} keeps its port`);
    }
    assert.ok(looks.size >= 10, `${id} has ${looks.size} looks in 12 placements`);
  }
});

test('the water main sits only on the plinth in the Arcology', () => {
  const variant = basicById('water').variant;
  const world = worldFromModules([{ ...variant, id: 2, x: 0, y: 0, z: 0, rot: 0, mask: 15 }]);
  assert.equal(checkPlacement(worldFromModules([]), { ...variant, id: 1, x: 0, y: 0, z: 0, rot: 0 }, { arcology: true }).ok, true);
  assert.equal(checkPlacement(world, { ...variant, id: 1, x: 0, y: 0, z: 1, rot: 0 }, { arcology: true }).reason, 'Plinth only');
});

test('refund tool: takes out the generator room and water main, drops their lines, keeps homes and ids in step', () => {
  const plan = starterPlan(starterSeed(2, '2026-12-07'));
  const generator = { key: basicById('power').key, cell: [4, 4, 0], rot: 0 };
  const pieces = [generator, ...plan.pieces];
  const homeId = PIECE_ID_BASE + 1;
  const wires = { connections: [{ a: { module: PIECE_ID_BASE, index: 0 }, b: { module: homeId, index: 0 }, type: 'power' }, { a: { module: 1, index: 1 }, b: { module: homeId, index: 1 }, type: 'power' }], cuts: [] };
  const raw = { ...plan, pieces, residents: { o5: homeId }, wires, core: [0, 0], ports: 3 };
  const result = refundPlan(raw);
  assert.equal(result.removed, 1);
  assert.equal(result.lines, 1);
  assert.equal(result.bricks, 14);
  assert.deepEqual(result.plan.pieces, plan.pieces);
  assert.equal(result.plan.residents.o5, homeId - 1);
  assert.deepEqual(result.plan.wires.connections.map((line) => [line.a.module, line.b.module]), [[1, homeId - 1]]);
});

// Ken: a scrappy solar on a roof kept losing its port to the roof under it
test('a scrappy solar keeps its port when it stands on a home, a studio or the plinth', () => {
  for (const under of ['home', 'studio', null]) {
    for (const rot of [0, 1, 2, 3]) {
      const below = under ? [{ ...basicById(under).variant, id: PIECE_ID_BASE, x: 3, y: 2, z: 0, rot: 0 }] : [];
      const solar = { ...basicById('scrapsolar').variant, id: PIECE_ID_BASE + 1, x: 3, y: 2, z: under ? 1 : 0, rot };
      const ports = structureMounts([coreInstance([0, 0]), ...below, solar]).filter((port) => port.module === solar.id);
      assert.ok(ports.length > 0 && ports.every((port) => port.active), `${under || 'plinth'} turn ${rot}`);
    }
  }
});

// Ken: a Solar array on another module lost its port, as the scrappy solar did
test('every supply piece keeps its ports on the plinth and stacked on a module', () => {
  for (const id of ['scrapsolar', 'scrapwater', 'solararray', 'cistern', 'power', 'water']) {
    for (const under of ['home', 'studio', 'block', 'slab', null]) {
      for (const rot of [0, 1, 2, 3]) {
        const below = under ? [{ ...basicById(under).variant, id: PIECE_ID_BASE, x: 3, y: 2, z: 0, rot: 0 }] : [];
        const piece = { ...basicById(id).variant, id: PIECE_ID_BASE + 1, x: 3, y: 2, z: under ? 1 : 0, rot };
        const ports = structureMounts([coreInstance([0, 0]), ...below, piece]).filter((port) => port.module === piece.id);
        assert.ok(ports.length > 0 && ports.every((port) => port.active), `${id} on ${under || 'plinth'} turn ${rot}`);
      }
    }
  }
});

test('Run T6A: each supply tier reaches a little further, in the Arcology only', async () => {
  const { gravityHead, wireBudget, tierBends } = await import('../js/core/fx.js');
  const { rolesOf } = await import('../js/core/water.js');
  const { headAt } = await import('../js/core/drawn.js');
  const { GRAVITY_HEAD, WIRE_BUDGET_CELLS } = await import('../js/config.js');
  const ruled = (id) => ({ ...basicById(id).variant, id: PIECE_ID_BASE, x: 0, y: 0, z: 0, rot: 0, fx: { arc, power: 0, budget: 0, head: 0, supply: 0, bends: { power: 0, water: 0 }, baseBudget: 5, heads: {} } });
  const water = { scrapwater: [3, 6], cistern: [4, 7], water: [5, 8] };
  for (const [id, [head, bends]] of Object.entries(water)) {
    const piece = ruled(id);
    assert.equal(gravityHead(piece), head, `${id} head`);
    assert.equal(6 + tierBends(piece, 'water'), bends, `${id} pipe bends`);
    assert.equal(rolesOf(piece, null).find((role) => role.kind === 'source').still, head, `${id} solver head`);
    assert.equal(headAt([piece], [], { module: piece.id }).head, head, `${id} head at its outlet`);
  }
  const power = { scrapsolar: [5, 4], solararray: [7, 6], power: [9, 8] };
  for (const [id, [cells, bends]] of Object.entries(power)) {
    const piece = ruled(id);
    assert.equal(wireBudget(piece), cells, `${id} wire cells`);
    assert.equal(4 + tierBends(piece, 'power'), bends, `${id} wire bends`);
    assert.equal(powerRole(piece).reach, cells, `${id} solver reach`);
  }
  for (const id of ['cistern', 'water', 'solararray', 'power']) {
    const plain = { ...basicById(id).variant, id: PIECE_ID_BASE, x: 0, y: 0, z: 0, rot: 0 };
    assert.equal(gravityHead(plain), GRAVITY_HEAD, `${id} outside the Arcology`);
    assert.equal(wireBudget(plain), WIRE_BUDGET_CELLS, `${id} wire outside the Arcology`);
    assert.equal(tierBends(plain, 'water') + tierBends(plain, 'power'), 0, `${id} bends outside the Arcology`);
  }
});

// Ken, Run T8: outlets by tier, 1, 2 and 3, on every look, on the plinth and stacked on a module
const TIER_PORTS = { scrapsolar: 1, scrapwater: 1, solararray: 2, cistern: 2, power: 3, water: 3 };
const LOOK_SAMPLE = Array.from({ length: 24 }, (unused, index) => index * 7919 + 13);

test('supply outlets scale with tier on every look: scrappy 1, solar array and rain cistern 2, generator room and water main 3; the first never moves', async () => {
  const { LOOK_ERA } = await import('../js/config.js');
  for (const [id, count] of Object.entries(TIER_PORTS)) {
    const plain = variantMounts(basicById(id).variant);
    assert.equal(plain.length, count, `${id} tray body`);
    for (const lk of LOOK_SAMPLE) {
      for (const le of [0, LOOK_ERA]) {
        const ports = variantMounts({ ...basicById(id).variant, lk, le });
        assert.equal(ports.length, count, `${id} look ${lk} era ${le}`);
        assert.deepEqual(ports[0].position, plain[0].position, `${id} look ${lk}: the first outlet stays put`);
        assert.ok(ports.every((port) => port.capacity >= 2), `${id} each outlet takes 2 lines or more`);
      }
    }
  }
});

test('the solar array stacks its second outlet straight over the first; a rain cistern stacks it where its look has room', async () => {
  const { PORT_STACK_MM } = await import('../js/core/mounts.js');
  const [first, second] = variantMounts(basicById('solararray').variant);
  assert.equal(second.side, first.side);
  assert.ok(Math.abs(second.position[1] - first.position[1]) < 1e-6 && Math.abs(second.position[0] - first.position[0]) < 1e-6, 'same spot on the face');
  assert.ok(Math.abs(second.position[2] - first.position[2] - PORT_STACK_MM) < 1e-6, 'straight over');
  let stacked = 0;
  for (const lk of LOOK_SAMPLE) {
    const [base, extra] = variantMounts({ ...basicById('cistern').variant, lk, le: 0 });
    if (extra.side === base.side && Math.abs(extra.position[1] - base.position[1]) < 1e-6) stacked += 1;
  }
  assert.ok(stacked > 0, 'some cistern looks stack');
});

test('every look of every supply piece keeps its outlets on the plinth and stacked on a module', async () => {
  const { LOOK_ERA } = await import('../js/config.js');
  for (const [id, count] of Object.entries(TIER_PORTS)) {
    for (const lk of LOOK_SAMPLE.slice(0, 6)) {
      for (const under of ['home', 'block', null]) {
        const below = under ? [{ ...basicById(under).variant, id: PIECE_ID_BASE, x: 3, y: 2, z: 0, rot: 0 }] : [];
        const piece = { ...basicById(id).variant, lk, le: LOOK_ERA, id: PIECE_ID_BASE + 1, x: 3, y: 2, z: under ? 1 : 0, rot: lk & 3 };
        const ports = structureMounts([coreInstance([0, 0]), ...below, piece]).filter((port) => port.module === piece.id);
        assert.equal(ports.length, count, `${id} look ${lk} on ${under || 'plinth'}`);
        assert.ok(ports.every((port) => port.active), `${id} look ${lk} on ${under || 'plinth'} all open`);
      }
    }
  }
});
