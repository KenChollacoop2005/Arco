import test from 'node:test';
import assert from 'node:assert/strict';
import { CELL_MM, POWER_RELAYS, WIRE_BUDGET_CELLS, WATER_SOURCES, GRAVITY_HEAD, PASS_THROUGH_SHARE, PASS_POWER_SHARE } from '../js/config.js';
import { FAMILIES, PASS_FAMILIES, PT_POWER, PT_WATER, rollPassThrough, rollExtraPorts, hasServiceNeed, normalizeVariant, passEligible } from '../js/core/catalog.js';
import { variantKey } from '../js/core/grid.js';
import { variantMounts } from '../js/core/mounts.js';
import { generate } from '../js/core/generator.js';
import { powerRole } from '../js/core/power.js';
import { headAt, wireUsedAt, passInner, freshPower } from '../js/core/drawn.js';
import { serviceBase, checkWiring, withConnection, emptyWiring, wiringProblems } from '../js/core/wiring.js';
import { planServices } from '../js/core/services.js';
import { linkCost } from '../js/core/water.js';
import { COPY } from '../js/ui/copy.js';

const part = (id, family, x, y, extra = {}) => ({ ...normalizeVariant({ family, fp: '1x1', h: 1, seed: 7, mask: 15, roof: false, ...extra }), id, x, y, z: 0, rot: 0 });
const cells = (count) => count * CELL_MM;
const lengthOf = (points) => points.slice(1).reduce((sum, point, index) => sum + Math.hypot(...point.map((value, axis) => value - points[index][axis])), 0) / CELL_MM;
const SEEDS = 4000; // seeds rolled for the share checks
const SHARE_SLACK = 0.02; // allowed drift of the pass-through share
const SPLIT_SLACK = 0.04; // allowed drift of the power and water split
const NO_NEED_VARIANTS = 10000; // variants built per no-need family

test('candidates are the families with no service role of their own', () => {
  for (const id of ['core', 'stair', 'support', 'pilotis', 'transfer', 'strut', 'fins', 'brise', 'panel', 'walkway', 'bridge', 'deck', 'balcony', 'terrace', 'arch', 'gym']) assert.ok(PASS_FAMILIES.includes(id), id);
  for (const id of ['housing', 'penthouse', 'hall', 'shop', 'tank', 'pumptank', 'watermain', 'turbine', 'solar', 'generator', 'powerroom', 'lamppost', 'floodlight', 'farm', 'garden', 'plant', 'antenna', 'spout', 'runoff', 'disposal', 'wheelup']) assert.ok(!PASS_FAMILIES.includes(id), id);
  for (const id of PASS_FAMILIES) {
    const plain = part(1, id, 0, 0);
    assert.equal(powerRole(plain), null, `${id} has no power role`);
    assert.equal(FAMILIES[id].disabled, false);
  }
});

test('a quarter of candidates roll a pass-through, split evenly, seeded and stored', () => {
  let rolled = 0;
  let power = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const pt = rollPassThrough('core', seed);
    assert.equal(pt, rollPassThrough('core', seed), 'same seed, same roll');
    assert.ok([0, PT_POWER, PT_WATER].includes(pt));
    if (pt) rolled++;
    if (pt === PT_POWER) power++;
    assert.equal(rollPassThrough('housing', seed), 0, 'never on a service family');
  }
  assert.ok(Math.abs(rolled / SEEDS - PASS_THROUGH_SHARE) <= SHARE_SLACK, `share ${rolled / SEEDS}`);
  assert.ok(Math.abs(power / rolled - PASS_POWER_SHARE) <= SPLIT_SLACK, `power split ${power / rolled}`);
  const record = normalizeVariant({ family: 'core', fp: '1x1', h: 1, seed: 3, mask: 15, roof: false, pt: PT_WATER });
  assert.equal(record.pt, PT_WATER);
  assert.notEqual(variantKey(record), variantKey({ ...record, pt: undefined }));
  assert.equal(normalizeVariant({ family: 'housing', fp: '1x1', h: 1, seed: 3, mask: 15, roof: false, pt: PT_POWER }).pt, undefined);
  // The generator stores it on candidates only
  let stored = 0;
  for (const seed of ['arco', 'habitat', 'barbican']) {
    for (const instance of generate({ seed, scale: 'mega', density: 2 }).modules) {
      if (!instance.pt) continue;
      stored++;
      assert.ok(PASS_FAMILIES.includes(instance.family), instance.family);
    }
  }
  assert.ok(stored > 0, 'generated modules carry pass-throughs');
});

test('a power pass-through has one relay port, a water one an inlet and an outlet, after the base ports', () => {
  const missing = { power: [], water: [] };
  for (const id of PASS_FAMILIES) {
    const family = FAMILIES[id];
    for (const [pt, name] of [[PT_POWER, 'power'], [PT_WATER, 'water']]) {
      let placed = false;
      for (let seed = 1; seed <= 6 && !placed; seed++) {
        const shape = { family: id, fp: family.footprints[0], h: family.minStories, seed, mask: 15, roof: false };
        const plain = variantMounts(normalizeVariant(shape));
        const ports = variantMounts(normalizeVariant({ ...shape, pt }));
        // Base ports keep their indices and spots
        assert.deepEqual(ports.slice(0, plain.length).map((port) => [port.type, port.position]), plain.map((port) => [port.type, port.position]), `${id} base ports`);
        const pass = ports.filter((port) => port.pass);
        if (pt === PT_POWER) {
          assert.ok(pass.length <= 1);
          assert.ok(pass.every((port) => port.type === 'power' && port.relay));
          placed = pass.length === 1;
        } else {
          assert.ok(pass.every((port) => port.type === 'water-in' || port.type === 'water-out'));
          placed = pass.filter((port) => port.type === 'water-in').length === 1 && pass.filter((port) => port.type === 'water-out').length === 1;
        }
      }
      if (!placed) missing[name].push(id);
    }
  }
  assert.deepEqual(missing, { power: [], water: [] });
});

test('the inspector names both kinds', () => {
  assert.equal(COPY.passPower, 'Pass-through (power)');
  assert.equal(COPY.passWater, 'Pass-through (water)');
});

test('a power pass-through resets wire length like a junction box', () => {
  const generator = part(1, 'generator', 0, 0);
  const plain = part(2, 'core', 4, 0);
  const pass = part(2, 'core', 4, 0, { pt: PT_POWER });
  const home = part(3, 'housing', 8, 0);
  const roleOf = (instance) => (instance ? powerRole(instance) : null);
  const line = (a, b, length) => ({ a: { module: a }, b: { module: b }, points: [[0, 0, 0], [cells(length), 0, 0]] });
  const lines = [line(1, 2, 5), line(2, 3, 2)];
  assert.equal(freshPower(pass, roleOf(pass)), true);
  assert.equal(freshPower(plain, roleOf(plain)), false);
  assert.equal(wireUsedAt([generator, pass, home], lines, 3, roleOf), 2);
  assert.equal(wireUsedAt([generator, plain, home], lines, 3, roleOf), 7);
});

// Generator, power pass-through core and a house whose two drawn wires pass every rule
function powerLayout() {
  const off = (port, mm) => port.position.map((value, axis) => value + port.normal[axis] * mm);
  for (let seed = 1; seed <= 30; seed++) {
    for (const [homeX, homeY] of [[5, 5], [5, -5], [10, 0]]) {
      const modules = [part(1, 'generator', 0, 0), part(2, 'core', 5, 0, { seed, pt: PT_POWER }), part(3, 'housing', homeX, homeY)];
      const base = serviceBase(modules);
      const ports = base.mounts.filter((port) => port.active);
      const relay = ports.find((port) => port.module === 2 && port.pass);
      if (!relay) continue;
      for (const from of ports.filter((port) => port.module === 1 && port.type === 'power')) {
        for (const to of ports.filter((port) => port.module === 3 && port.type === 'power')) {
          const first = { a: { module: 1, index: from.index }, b: { module: 2, index: relay.index }, type: 'power', pivots: [off(from, 2), off(relay, 2)] };
          const second = { a: { module: 2, index: relay.index }, b: { module: 3, index: to.index }, type: 'power', pivots: [off(relay, 2), off(to, 2)] };
          const legs = [[from.position, ...first.pivots, relay.position], [relay.position, ...second.pivots, to.position]].map(lengthOf);
          if (legs[0] + legs[1] <= WIRE_BUDGET_CELLS) continue;
          const wiring = withConnection(withConnection(emptyWiring(), first), second);
          if (checkWiring(base, wiring).connections.every((result) => result.ok)) return { modules, base, wiring, legs };
        }
      }
    }
  }
  return null;
}

test('solver and validator carry power through a power pass-through', () => {
  const layout = powerLayout();
  assert.ok(layout, 'a layout exists');
  const { modules, base, wiring, legs } = layout;
  assert.ok(legs[0] <= WIRE_BUDGET_CELLS && legs[1] <= WIRE_BUDGET_CELLS && legs[0] + legs[1] > WIRE_BUDGET_CELLS, `legs ${legs}`);
  assert.deepEqual(wiringProblems(base, wiring), []);
  const services = planServices(modules, 'pass', { base, wiring, auto: false });
  assert.equal(services.power.consumers[3].status, 'full');
  const relay = services.power.nodes.find((node) => node.id === '2:box');
  assert.ok(relay, 'the pass-through is a relay node');
  assert.equal(relay.kind, 'relay');
  assert.deepEqual([relay.reach, relay.throughput], POWER_RELAYS.junction);
});

test('a water pass-through spends head from inlet to outlet and never refills it', () => {
  const tank = part(1, 'pumptank', 0, 0);
  const pass = part(2, 'core', 2, 0, { seed: 1, pt: PT_WATER });
  const home = part(3, 'housing', 4, 0);
  const modules = [tank, pass, home];
  const inner = passInner(pass);
  assert.ok(inner.head > 0 && inner.up > 0, 'this seed climbs inside');
  const outlet = variantMounts(pass).find((port) => port.pass && port.type === 'water-out');
  const feed = { a: { module: 1 }, b: { module: 2 }, points: [[0, 0, 0], [cells(2), 0, 0]] };
  const head = headAt(modules, [feed], { module: 2, index: outlet.index });
  assert.equal(head.gravity, false);
  assert.ok(Math.abs(head.head - (WATER_SOURCES.pumptank[1] - 2 - inner.head)) < 1e-9, `head ${head.head}`);
  // Nothing in: no head of its own beyond gravity
  assert.deepEqual(headAt(modules, [], { module: 2, index: outlet.index }), { head: GRAVITY_HEAD, gravity: true });
  // Gravity water cannot climb inside it
  const spring = part(1, 'spring', 0, 0);
  assert.ok(headAt([spring, pass, home], [feed], { module: 2, index: outlet.index }).head < 0);
});

test('solver and validator carry water through a water pass-through', () => {
  let found = null;
  for (let seed = 1; seed <= 30 && !found; seed++) {
    // Water source rule (Run F4L): a well, since a pumped tank makes no water; its lower head needs the house a cell nearer
    const modules = [part(1, 'well', 0, 0, { seed: 3 }), part(2, 'core', 2, 0, { seed, pt: PT_WATER }), part(3, 'housing', 3, 0), part(4, 'generator', 0, -2)];
    const base = serviceBase(modules);
    const ports = base.mounts.filter((port) => port.active);
    const passIn = ports.find((port) => port.module === 2 && port.pass && port.type === 'water-in');
    const passOut = ports.find((port) => port.module === 2 && port.pass && port.type === 'water-out');
    if (!passIn || !passOut) continue;
    const feed = ports.find((port) => port.module === 4 && port.type === 'power');
    const pump = ports.find((port) => port.module === 1 && port.type === 'power');
    for (const out of ports.filter((port) => port.module === 1 && port.type === 'water-out')) {
      for (const inlet of ports.filter((port) => port.module === 3 && port.type === 'water-in')) {
        let wiring = withConnection(emptyWiring(), { a: { module: 4, index: feed.index }, b: { module: 1, index: pump.index }, type: 'power' });
        wiring = withConnection(wiring, { a: { module: 1, index: out.index }, b: { module: 2, index: passIn.index }, type: 'water' });
        wiring = withConnection(wiring, { a: { module: 2, index: passOut.index }, b: { module: 3, index: inlet.index }, type: 'water' });
        if (checkWiring(base, wiring).connections.every((result) => result.ok)) found = { modules, base, wiring };
      }
    }
  }
  assert.ok(found, 'a layout exists');
  const { modules, base, wiring } = found;
  assert.deepEqual(wiringProblems(base, wiring), []);
  const services = planServices(modules, 'pass', { base, wiring, auto: false });
  assert.equal(services.water.consumers[3].status, 'full');
  assert.equal(services.water.nodes.find((node) => node.id === '2').kind, 'main');
  // The pipe out of it carries the run inside the module
  const inner = passInner(modules[1]);
  const checked = checkWiring(base, wiring).connections[2];
  const onward = services.water.links.find((link) => link.from === '2');
  assert.ok(checked.size.up >= 0);
  assert.ok(Math.abs(linkCost(onward) - (linkCost(checked.size) + inner.head)) < 1e-5, 'inner run added once');
  assert.ok(services.water.solved.nodes['2'].head < WATER_SOURCES.pumptank[1], 'no head refill');
});

test('no-need families get no regular power or water ports, only a pass-through on a quarter of eligible variants', (t) => {
  const total = { modules: 0, power: 0, water: 0 };
  for (const id of PASS_FAMILIES) {
    const family = FAMILIES[id];
    assert.equal(hasServiceNeed(id), false, id);
    const tally = { power: 0, water: 0, eligible: 0 };
    for (let seed = 1; seed <= NO_NEED_VARIANTS; seed++) {
      const fp = family.footprints[seed % family.footprints.length];
      const h = family.minStories + (seed % (family.maxStories - family.minStories + 1));
      const mask = seed % 16;
      const variant = normalizeVariant({ family: id, fp, h, seed, mask, roof: false, jb: 1, xp: rollExtraPorts(id, seed), pt: rollPassThrough(id, seed, mask) });
      assert.equal(variant.xp, undefined, `${id} extra roll`);
      assert.equal(variant.jb, undefined, `${id} junction box`);
      const service = variantMounts(variant).filter((port) => port.type !== 'line');
      assert.ok(service.every((port) => port.pass), `${variantKey(variant)} regular port`);
      // Variants that can't hold one get no pass-through at all
      if (!passEligible(id, variant.mask)) {
        assert.equal(variant.pt, undefined, `${variantKey(variant)} ineligible pass-through`);
        assert.equal(service.length, 0, `${variantKey(variant)} ineligible ports`);
        continue;
      }
      tally.eligible++;
      if (service.length === 1 && service[0].type === 'power' && service[0].relay) tally.power++;
      else if (service.length === 2 && service.some((port) => port.type === 'water-in') && service.some((port) => port.type === 'water-out')) tally.water++;
      else assert.equal(service.length, 0, `${variantKey(variant)} pass-through set`);
    }
    const rate = (tally.power + tally.water) / tally.eligible;
    assert.ok(Math.abs(rate - PASS_THROUGH_SHARE) <= SHARE_SLACK, `${id} pass-through rate ${rate}`);
    assert.ok(Math.abs(tally.power / (tally.power + tally.water) - PASS_POWER_SHARE) <= SPLIT_SLACK, `${id} power split`);
    total.modules += tally.eligible;
    total.power += tally.power;
    total.water += tally.water;
  }
  t.diagnostic(`pass-through rate ${((total.power + total.water) / total.modules).toFixed(4)}, power ${(total.power / total.modules).toFixed(4)}, water ${(total.water / total.modules).toFixed(4)}`);
});

// Generator into a house's own port, out of its junction box to a lamp post, and the reverse
test('power into a home and out of its junction box lights both; power into the box alone never feeds the home', () => {
  const off = (port, mm) => port.position.map((value, axis) => value + port.normal[axis] * mm);
  const wire = (from, to) => ({ a: { module: from.module, index: from.index }, b: { module: to.module, index: to.index }, type: 'power', pivots: [off(from, 2), off(to, 2)] });
  const found = { 'house in, box out': null, 'box in, house out': null };
  for (let seed = 1; seed <= 12 && Object.values(found).some((entry) => !entry); seed++) {
    const modules = [part(1, 'generator', 0, 0), part(2, 'housing', 3, 0, { seed, jb: 1 }), part(3, 'lamppost', 6, 0, { seed })];
    const base = serviceBase(modules);
    const ports = base.mounts.filter((port) => port.active && port.type === 'power');
    const own = ports.filter((port) => port.module === 2 && !port.relay);
    const box = ports.filter((port) => port.module === 2 && port.relay);
    for (const from of ports.filter((port) => port.module === 1)) for (const lamp of ports.filter((port) => port.module === 3)) for (const house of own) for (const relay of box) {
      for (const [name, into, out] of [['house in, box out', house, relay], ['box in, house out', relay, house]]) {
        if (found[name]) continue;
        const wiring = withConnection(withConnection(emptyWiring(), wire(from, into)), wire(out, lamp));
        if (checkWiring(base, wiring).connections.every((result) => result.ok)) found[name] = { modules, base, wiring };
      }
    }
  }
  const plan = (name) => {
    assert.ok(found[name], `${name}: a layout exists`);
    const services = planServices(found[name].modules, 'own-box', { base: found[name].base, wiring: found[name].wiring, auto: false });
    assert.equal(services.wires.length, 2, `${name}: only the two drawn wires are strung`);
    return services.power.consumers;
  };
  const through = plan('house in, box out');
  assert.equal(through[2].status, 'full', 'into the house, then out of its box: the house is powered');
  assert.equal(through[3].status, 'full', 'into the house, then out of its box: the lamp is lit');
  const boxed = plan('box in, house out');
  assert.notEqual(boxed[2].status, 'full', 'into the box only: the house is not powered');
});
