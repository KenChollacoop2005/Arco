import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCOLOGY_BASIC, BRIDGE_FAMILIES, OPEN_TOP_FAMILIES, OPEN_TOP_BASICS } from '../js/config.js';
import { FAMILIES } from '../js/core/catalog.js';
import { buildRecipe } from '../js/core/recipes.js';
import { analyze } from '../js/core/analysis.js';
import { archBridges, isOpenTop } from '../js/core/archbridge.js';
import { evaluateResidents, structureResults } from '../js/core/residents.js';
import { traitFocus } from '../js/core/focus.js';
import { walledShare } from './wallshare.js';

const at = (id, family, x, y, z = 0, extra = {}) => ({ id, family, fp: '1x1', h: 1, x, y, z, rot: 0, seed: id, mask: 15, roof: false, ...extra });
const basic = (id, pieceId, x, y, z) => {
  const entry = ARCOLOGY_BASIC.find((row) => row.id === pieceId);
  return { id, family: entry.family, fp: entry.fp, h: entry.h, seed: entry.seed, x, y, z, rot: 0, mask: 15, roof: false };
};
// Two towers two floors tall, one cell apart, an arch between them on floor 2
const TOWERS = [at(1, 'housing', 0, 0), at(2, 'housing', 0, 0, 1), at(3, 'housing', 2, 0), at(4, 'housing', 2, 0, 1)];
const ARCH = at(5, 'archway', 1, 0, 1, { seed: 4136 });
const statusOf = (modules) => archBridges(modules).get(ARCH.id);
const dream = (modules, id, extra = {}) => {
  const results = structureResults(modules, 'arch', {}, { decor: false });
  return evaluateResidents(modules, results, [{ id: 'x', needs: [], wants: [], hates: [], dream: { id, ...extra } }], { x: 2 })[0].dream;
};

test('Run T6A: an arch alone between two towers is a bridge, and the towers are two buildings', () => {
  const modules = [...TOWERS, ARCH];
  assert.deepEqual(statusOf(modules), { bridge: true, reason: null, ends: [2, 4], tops: [], blocker: null });
  assert.equal(dream(modules, 'bridge').met, true, 'a bridge to another building');
  assert.equal(dream(modules, 'tall', { floors: 3 }).met, false, 'the tower alone is 2 floors');
  assert.equal(dream(TOWERS, 'bridge').met, false, 'no arch, no bridge');
});

test('Run T6A: a home on top makes the arch part of one building, not a bridge', () => {
  const modules = [...TOWERS, ARCH, at(6, 'housing', 1, 0, 2)];
  const status = statusOf(modules);
  assert.equal(status.bridge, false);
  assert.equal(status.reason, 'built-on');
  assert.equal(status.blocker, 6);
  assert.equal(dream(modules, 'bridge').met, false);
  assert.equal(dream(modules, 'tall', { floors: 3 }).met, true, 'one building of 3 floors through the arch');
});

test('Run T6A: a planter or a market on top keeps it a bridge', () => {
  for (const top of [basic(6, 'farm', 1, 0, 2), at(6, 'market', 1, 0, 2), at(6, 'shrine', 1, 0, 2), basic(6, 'scrapsolar', 1, 0, 2)]) {
    const modules = [...TOWERS, ARCH, top];
    const status = statusOf(modules);
    assert.equal(status.bridge, true, `${top.family} on top`);
    assert.deepEqual(status.tops, [6]);
    assert.equal(dream(modules, 'bridge').met, true, `${top.family} on top still bridges`);
  }
  assert.equal(statusOf([...TOWERS, ARCH, basic(6, 'solararray', 1, 0, 2)]).reason, 'built-on', 'a solar array has a full wall');
});

test('Run T6A: a second link elsewhere means it is not a bridge', () => {
  const modules = [...TOWERS, ARCH, at(6, 'housing', 1, 0, 0)];
  const status = statusOf(modules);
  assert.equal(status.bridge, false);
  assert.equal(status.reason, 'linked');
  assert.equal(dream(modules, 'bridge').met, false);
  const ring = [...TOWERS, ARCH, at(6, 'housing', 0, 1), at(7, 'housing', 1, 1), at(8, 'housing', 2, 1)];
  assert.equal(statusOf(ring).reason, 'linked', 'joined round the back');
  const walked = [...TOWERS, ARCH, at(6, 'walkway', 0, -1, 1, { fp: '1x3', seed: 4120 })];
  assert.equal(statusOf(walked).bridge, true, 'a walkway is a bridge itself, not a second link');
});

test('Run T6A: the bridge dream lights bridge arches; other arches stay out', () => {
  const show = (modules) => traitFocus('dream', { id: 'bridge' }, { modules, home: modules[1], analysis: analyze(modules), homeOf: () => null }).modules;
  assert.ok(show([...TOWERS, ARCH]).includes(ARCH.id));
  assert.ok(!show([...TOWERS, ARCH, at(6, 'housing', 1, 0, 2)]).includes(ARCH.id));
});

test('Run T6A: open pieces are exactly the ones measured with no full wall that nothing stacks on', () => {
  const open = (ops, fp) => walledShare(ops, fp) < 0.85;
  const families = Object.values(FAMILIES).filter((family) => !family.stack && !family.disabled && !BRIDGE_FAMILIES.includes(family.id));
  const measured = families.filter((family) => [1, 2, 3, 4, 5, 6, 7, 8].every((seed) => open(buildRecipe({ family: family.id, fp: family.footprints[0], h: family.minStories, seed, rot: 0, mask: 15 }).ops, family.footprints[0]))).map((family) => family.id);
  assert.deepEqual(measured, OPEN_TOP_FAMILIES);
  const basics = ARCOLOGY_BASIC.filter((entry) => !FAMILIES[entry.family].stack && !BRIDGE_FAMILIES.includes(entry.family));
  assert.deepEqual(basics.filter((entry) => open(buildRecipe({ ...entry, rot: 0, mask: 15 }).ops, entry.fp)).map((entry) => entry.id), OPEN_TOP_BASICS);
  assert.equal(isOpenTop(at(9, 'housing', 0, 0)), false, 'stackable pieces never count');
  assert.equal(isOpenTop(basic(9, 'cistern', 0, 0, 0)), false, 'a cistern has full walls');
  assert.equal(isOpenTop(basic(9, 'scrapwater', 0, 0, 0)), true);
});

test('Run T6A: only bridge arches get stair railings, run on over clear support roofs, drawn only', async () => {
  const { fitModules, BRIDGE_RAIL, RAIL_ON_HIGH, RAIL_ON_LOW } = await import('../js/core/amenityfit.js');
  const { SIDE_CLEAR_MM, CONNECTOR_CLEARANCE_MM } = await import('../js/config.js');
  const fitted = (modules) => fitModules(modules).find((instance) => instance.id === ARCH.id);
  assert.equal(fitted([...TOWERS, ARCH]).br, BRIDGE_RAIL | RAIL_ON_HIGH | RAIL_ON_LOW, 'both tower roofs are clear at deck level');
  assert.equal(fitted([...TOWERS, ARCH, at(7, 'housing', 0, 0, 2)]).br, BRIDGE_RAIL | RAIL_ON_HIGH, 'a taller tower stops the low end');
  assert.equal(fitted([...TOWERS, ARCH, basic(6, 'farm', 1, 0, 2)]).br, BRIDGE_RAIL | RAIL_ON_HIGH | RAIL_ON_LOW, 'a planter on top keeps them');
  assert.equal(fitted([...TOWERS, ARCH, at(6, 'housing', 1, 0, 2)]).br, undefined, 'a home on top removes them');
  assert.equal(fitted([...TOWERS, ARCH, at(6, 'housing', 1, 0, 0)]).br, undefined, 'a second link removes them');
  const shown = fitted([...TOWERS, ARCH]);
  const rails = buildRecipe(shown, undefined, { forms: true }).ops.filter((op) => op.group === 'concreteStub');
  assert.equal(rails.length, 2, 'one railing on each open edge');
  const thin = 1.6;
  const reach = SIDE_CLEAR_MM + thin;
  // Ken, after Run T6A: flush with the arch's outer edges (was: set in by the stair inset)
  const edge = CONNECTOR_CLEARANCE_MM / 2;
  for (const [index, rail] of rails.entries()) {
    const xs = rail.shape.poly.map(([x]) => x);
    const ys = rail.shape.poly.map(([, y]) => y);
    assert.deepEqual([Math.min(...xs), Math.max(...xs)], [-reach, 25 + reach], 'runs on by the inset plus the thickness');
    assert.equal(rail.shape.to, 25 + 6, 'stair railing height over the deck');
    assert.deepEqual([Math.min(...ys), Math.max(...ys)].map((value) => +value.toFixed(2)), (index === 0 ? [edge, edge + thin] : [25 - edge - thin, 25 - edge]).map((value) => +value.toFixed(2)), 'flush with the outer edge');
  }
  assert.equal(buildRecipe(shown).ops.filter((op) => op.group === 'concreteStub').length, 0, 'the plain body has none');
  const { br, ...clean } = shown;
  assert.equal(br > 0, true);
  assert.equal(buildRecipe(clean, undefined, { forms: true }).ops.filter((op) => op.group === 'concreteStub').length, 0, 'an arch that is no bridge stays clean');
});

test('Run T6A: a planter on a bridge arch takes the bridge look and shows only a walkway end inlet', async () => {
  const { fitModules } = await import('../js/core/amenityfit.js');
  const { structureMounts } = await import('../js/core/mounts.js');
  const { slotLayout } = await import('../js/core/plots.js');
  const { clutterSpots } = await import('../js/core/bedclutter.js');
  const { BRIDGE_WALK_HALF_MM, PLOT_FITTING_HALF, CELL_MM, BRIDGE_BED_RAIL_MM } = await import('../js/config.js');
  const core = { id: 99, family: 'core', fp: '1x1', h: 1, seed: 4111, x: 5, y: 5, z: 0, rot: 0, mask: 15, roof: false, hub: true };
  for (const [archRot, planterRot] of [[0, 0], [0, 1], [1, 0], [1, 3]]) {
    const arch = { ...ARCH, rot: archRot, x: 1, y: 0 };
    const towers = archRot === 0 ? TOWERS : [at(1, 'housing', 1, -1), at(2, 'housing', 1, -1, 1), at(3, 'housing', 1, 1), at(4, 'housing', 1, 1, 1)];
    const planter = { ...basic(6, 'farm', 1, 0, 2), rot: planterRot, lk: 7 };
    const modules = [core, ...towers, arch, planter];
    const shown = fitModules(modules).find((instance) => instance.id === 6);
    assert.equal(shown.bp, 1 + ((archRot - planterRot) & 1), `bridge look, walkway axis (arch ${archRot}, planter ${planterRot})`);
    const ports = structureMounts(modules).filter((port) => port.module === 6 && port.active);
    assert.equal(ports.length, 1, 'one inlet shows');
    const [port] = ports;
    const across = 1 - (archRot & 1);
    assert.equal(port.type, 'water-in');
    assert.equal(port.side & 1, archRot & 1, 'it faces along the walkway, at one end');
    const offset = Math.abs(port.position[across] - 1.5 * CELL_MM * (across === 0 ? 1 : 0) - 0.5 * CELL_MM * (across === 1 ? 1 : 0));
    // Run T6C (Ken): centred on its bed's end wall, its fitting short of the railing face
    assert.ok(offset >= BRIDGE_WALK_HALF_MM + PLOT_FITTING_HALF[0] - 1e-6 && offset <= CELL_MM / 2 - BRIDGE_BED_RAIL_MM - PLOT_FITTING_HALF[0], `clear of walkway and railing (${offset})`);
    assert.equal(slotLayout(shown).length, 4, 'the slots stay a 2x2 grid');
    // Run T7 (Ken): beds take at most a third of the arch each, so the drawn crop rows move across into them; slots keep count, order, cell, height and their place along the walkway
    const [moved, plain] = [slotLayout(shown), slotLayout(planter)];
    const walk = archRot & 1;
    const middle = (walk === 0 ? 0.5 : 1.5) * CELL_MM;
    moved.forEach((slot, index) => {
      assert.deepEqual([slot.index, slot.cell, slot.z, slot.pitch, slot[walk === 0 ? 'x' : 'y']], [plain[index].index, plain[index].cell, plain[index].z, plain[index].pitch, plain[index][walk === 0 ? 'x' : 'y']], 'slots keep their order, cell, height and place along');
      const across = Math.abs(slot[walk === 0 ? 'y' : 'x'] - middle);
      assert.ok(across >= CELL_MM / 6 && across <= CELL_MM / 2 - 1.7, `a crop row sits in its bed (${across})`);
    });
    assert.equal(clutterSpots(modules).filter((spot) => Math.abs(spot.z - 50) < 1).length, 0, 'no props on the bridge');
  }
  const walled = fitModules([...TOWERS, ARCH, basic(6, 'farm', 1, 0, 2), at(8, 'housing', 1, 0, 0)]).find((instance) => instance.id === 6);
  assert.equal(walled.bp, undefined, 'back to the normal look when the arch stops being a bridge');
  const looks = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((lk) => JSON.stringify(buildRecipe({ ...basic(6, 'farm', 0, 0, 0), lk, bp: 1 }, undefined, { forms: true }).ops.map((op) => op.group))));
  assert.ok(looks.size >= 3, 'seeded looks from a set');
  const again = (lk) => JSON.stringify(buildRecipe({ ...basic(6, 'farm', 0, 0, 0), lk, bp: 1 }, undefined, { forms: true }).ops);
  assert.equal(again(4), again(4), 'the same look every time');
});

// Plan box of a prism op in world mm, for a module at a cell with rot 0
const worldBox = (op, cellX, cellY, z) => {
  const axes = op.shape.axes;
  const points = op.shape.poly.flatMap(([a, b]) => [op.shape.from, op.shape.to].map((c) => [0, 1, 2].map((k) => a * axes[0][k] + b * axes[1][k] + c * axes[2][k])));
  const span = (k, base) => [Math.min(...points.map((point) => point[k])) + base, Math.max(...points.map((point) => point[k])) + base].map((value) => +value.toFixed(3));
  return { x: span(0, cellX * 25), y: span(1, cellY * 25), z: span(2, z * 25) };
};

test('Ken, after Run T6A: a bridge railing turns in to meet a flight\'s inset railing end to end, at its top or its foot', async () => {
  const { fitModules, BRIDGE_RAIL, RAIL_ON_HIGH, RAIL_ON_LOW, railJoinBit } = await import('../js/core/amenityfit.js');
  const { SIDE_CLEAR_MM, CONNECTOR_CLEARANCE_MM } = await import('../js/config.js');
  const edge = CONNECTOR_CLEARANCE_MM / 2;
  // Arch railings are swept up from the deck; flight railings are thin prisms across the flight
  const railsOf = (instance) => buildRecipe(instance, undefined, { forms: true }).ops.filter((op) => op.shape.kind === 'prism' && (instance.family === 'steps' ? /^concrete/.test(op.group) && op.shape.to - op.shape.from < 2 : op.group === 'concreteStub' && op.shape.axes[2][2] === 1));
  // Foot: steps on the high tower's roof, climbing away from the arch
  const steps = at(8, 'steps', 2, 0, 2);
  const foot = fitModules([...TOWERS, ARCH, steps]);
  const arch = foot.find((instance) => instance.id === ARCH.id);
  assert.equal(arch.br, BRIDGE_RAIL | RAIL_ON_LOW | railJoinBit(0, 0, true) | railJoinBit(0, 1, true), 'both bands meet the flight foot; the high end has no plain run on');
  const flight = foot.find((instance) => instance.id === 8);
  const stairRails = railsOf(flight).map((op) => worldBox(op, 2, 0, 2));
  const bridge = railsOf(arch).map((op) => worldBox(op, 1, 0, 1));
  assert.equal(stairRails.length >= 2, true);
  for (const [index, band] of bridge.entries()) {
    const stair = stairRails.find((box) => (index === 0 ? box.y[0] < 12.5 : box.y[0] > 12.5));
    assert.equal(band.x[1], stair.x[0], 'the turn-in ends exactly where the flight railing starts');
    assert.deepEqual(index === 0 ? [band.y[0], band.y[1]] : [band.y[0], band.y[1]], index === 0 ? [edge, stair.y[1]] : [stair.y[0], 25 - edge], 'from the flush edge to the flight railing inner face');
    assert.equal(band.z[1], 50 + 6);
  }
  // Top: steps beside a ground arch, climbing up to it
  const ground = [at(1, 'steps', 0, 0), at(5, 'archway', 1, 0, 0, { seed: 4136 }), at(3, 'housing', 2, 0)];
  const top = fitModules(ground);
  const low = top.find((instance) => instance.id === 5);
  assert.equal(low.br & (railJoinBit(1, 0, false) | railJoinBit(1, 1, false)), railJoinBit(1, 0, false) | railJoinBit(1, 1, false));
  assert.equal(low.br & RAIL_ON_HIGH, RAIL_ON_HIGH);
  const topRails = railsOf(top.find((instance) => instance.id === 1)).map((op) => worldBox(op, 0, 0, 0));
  for (const [index, band] of railsOf(low).map((op) => worldBox(op, 1, 0, 0)).entries()) {
    const stair = topRails.filter((box) => (index === 0 ? box.y[0] < 12.5 : box.y[0] > 12.5));
    const end = Math.max(...stair.map((box) => box.x[1]));
    assert.equal(band.x[0], end, 'the turn-in starts exactly where the flight railing ends');
    assert.equal(index === 0 ? band.y[1] : band.y[0], index === 0 ? SIDE_CLEAR_MM + 1.6 : 25 - SIDE_CLEAR_MM - 1.6);
  }
});

test('Ken, after Run T6A: 1x2 and 1x3 bridge arches get flush railings on both open edges', async () => {
  const { fitModules } = await import('../js/core/amenityfit.js');
  const { CONNECTOR_CLEARANCE_MM, SIDE_CLEAR_MM } = await import('../js/config.js');
  const edge = CONNECTOR_CLEARANCE_MM / 2;
  const reach = SIDE_CLEAR_MM + 1.6;
  for (const pieceId of ['arch2', 'arch3']) {
    const piece = basic(5, pieceId, 1, 0, 1);
    const length = Number(piece.fp.split('x')[1]);
    const towers = [at(10, 'housing', 0, 0), at(11, 'housing', 0, 0, 1), at(12, 'housing', 1 + length, 0), at(13, 'housing', 1 + length, 0, 1)];
    const fitted = fitModules([...towers, piece]).find((instance) => instance.id === 5);
    assert.ok(fitted.br, pieceId);
    const rails = buildRecipe(fitted, undefined, { forms: true }).ops.filter((op) => op.group === 'concreteStub');
    const range = (list) => [Math.min(...list), Math.max(...list)].map((value) => +value.toFixed(2));
    assert.deepEqual(rails.map((op) => range(op.shape.poly.map(([, y]) => y))), [[edge, edge + 1.6], [25 - edge - 1.6, 25 - edge]].map((pair) => pair.map((value) => +value.toFixed(2))), pieceId);
    for (const op of rails) assert.deepEqual(range(op.shape.poly.map(([x]) => x)), [-reach, length * 25 + reach], `${pieceId} runs the whole span and on past each end`);
  }
});
