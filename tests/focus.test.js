import test from 'node:test';
import assert from 'node:assert/strict';
import { STORY_MM, CELL_MM } from '../js/config.js';
import { normalizeVariant } from '../js/core/catalog.js';
import { analyze } from '../js/core/analysis.js';
import { walkingNetwork, plinthRoutes } from '../js/core/walking.js';
import { traitFocus } from '../js/core/focus.js';

const part = (id, family, fp, h, x, y, z) => ({ ...normalizeVariant({ family, fp, h, seed: 3, mask: 15, roof: false }), id, x, y, z, rot: 0 });
// A three story house with a flat on top, a house beside it, a generator, and a clinic farther off
const STACK = [part(1, 'housing', '1x1', 3, 0, 0, 0), part(2, 'housing', '1x1', 1, 0, 0, 3), part(3, 'housing', '1x1', 2, 1, 0, 0), part(4, 'generator', '1x1', 1, -1, 0, 0), part(5, 'clinic', '1x1', 1, 3, 3, 0)];

function context(homeId, extra = {}) {
  const network = walkingNetwork(STACK);
  const analysis = { ...analyze(STACK), walking: { modules: network.modules, routes: plinthRoutes(network) }, lights: { sources: [{ module: 9, kind: 'lamppost', point: [10, 20, 30], radius: 2, lit: true }, { module: 8, kind: 'floodlight', point: [0, 0, 0], radius: 3, lit: false }] }, flows: null };
  return { modules: STACK, home: STACK.find((instance) => instance.id === homeId), homeOf: (id) => ({ b: 3 })[id] ?? null, analysis, start: 1, ...extra };
}

test('plinth routes walk from a module down to free plinth cells', () => {
  const network = walkingNetwork(STACK);
  const routes = plinthRoutes(network);
  const top = routes[2];
  assert.ok(top && top.length >= 2, 'the top flat has a route');
  assert.ok(top[0][2] >= 3 * STORY_MM, 'starts in the flat');
  assert.ok(top[top.length - 1][2] < STORY_MM, 'ends on the plinth');
  // Each step moves at most one cell across and one story up or down
  for (let index = 1; index < top.length; index++) {
    assert.ok(Math.abs(top[index][0] - top[index - 1][0]) + Math.abs(top[index][1] - top[index - 1][1]) <= CELL_MM + 1e-6);
    assert.ok(Math.abs(top[index][2] - top[index - 1][2]) <= STORY_MM + 1e-6);
  }
});

test('trait focus: what each trait points at', () => {
  assert.deepEqual(traitFocus('want', { id: 'calm', cells: 2 }, context(1)).modules, [4]);
  assert.deepEqual(traitFocus('hate', { id: 'noise' }, context(1)).modules, [4]);
  assert.deepEqual(traitFocus('want', { id: 'amenity', type: 'clinic', steps: 8 }, context(1)).modules, [5]);
  const friend = traitFocus('want', { id: 'nextto', resident: 'b' }, context(1));
  assert.deepEqual([friend.residents, friend.modules], [['b'], [3]]);
  assert.equal(traitFocus('want', { id: 'high', floor: 3 }, context(1)).level, 2 * STORY_MM);
  assert.equal(traitFocus('hate', { id: 'heights', floor: 3 }, context(1)).level, 3 * STORY_MM);
  assert.equal(traitFocus('hate', { id: 'ground' }, context(1)).level, STORY_MM);
  assert.deepEqual(traitFocus('want', { id: 'lit' }, context(1)).rings, [{ point: [10, 20, 30], radius: 2 * CELL_MM, module: 9 }]);
  assert.equal(traitFocus('want', { id: 'stepfree' }, context(2)).lines.length, 1);
  assert.deepEqual(traitFocus('want', { id: 'neighbour' }, context(1)).modules.sort(), [2, 3]);
  assert.deepEqual(traitFocus('want', { id: 'stay' }, context(3)).modules, [1]);
  // Anything else points at the home itself
  assert.deepEqual(traitFocus('want', { id: 'outward' }, context(1)).modules, [1]);
  // A blocked cable into the home, its blocker and the nearest relay
  const flows = { services: { blocked: [{ type: 'wire', to: { module: 1 }, points: [[0, 0, 0], [1, 1, 1]], blocked: { module: 3 } }], power: { consumers: { 1: { nearestRelay: { module: 4 } } } } } };
  const power = traitFocus('need', { id: 'power' }, context(1, { analysis: { ...context(1).analysis, flows } }));
  assert.deepEqual([power.modules, power.lines.length], [[3, 4], 1]);
});

test('every need, want, hate and dream maps to a range visual, and each visual makes its shape', async () => {
  const { WANTS, HATES, DREAMS } = await import('../js/core/residents.js');
  const { TRAIT_VISUALS, traitVisuals } = await import('../js/core/focus.js');
  const KNOWN = ['sphere', 'box', 'touch', 'view', 'light', 'plane', 'route'];
  const ids = [...['water', 'power'].map((id) => ['need', id]), ...Object.keys(WANTS).map((id) => ['want', id]), ...Object.keys(HATES).map((id) => ['hate', id]), ...Object.keys(DREAMS).map((id) => ['dream', id])];
  assert.equal(Object.keys(TRAIT_VISUALS).length, ids.length, 'no visual for a condition that does not exist');
  for (const [kind, id] of ids) {
    const visuals = traitVisuals(kind, id);
    assert.ok(Array.isArray(visuals), `${kind}:${id} has a visual`);
    assert.ok(visuals.every((visual) => KNOWN.includes(visual)), `${kind}:${id} ${visuals}`);
    const trait = { id, cells: 2, floor: 3, floors: 4, homes: 2, steps: 8, type: 'clinic', resident: 'b' };
    const focus = traitFocus(kind, trait, context(1));
    const types = focus.shapes.map((shape) => shape.type);
    if (visuals.includes('sphere')) assert.ok(types.includes('sphere'), `${kind}:${id} sphere`);
    if (visuals.includes('light')) assert.equal(types.filter((type) => type === 'sphere').length, focus.rings.length, `${kind}:${id} one sphere per lit light`);
    if (['box', 'touch', 'view'].some((visual) => visuals.includes(visual))) assert.ok(types.includes('box'), `${kind}:${id} box`);
    if (visuals.includes('plane')) assert.ok(focus.shapes.some((shape) => shape.type === 'plane' && Number.isFinite(shape.z)), `${kind}:${id} plane`);
    if (visuals.length === 0 || visuals.every((visual) => visual === 'route')) assert.equal(focus.shapes.length, 0, `${kind}:${id} highlight only`);
    assert.equal(focus.tone, kind === 'need' ? id : kind);
  }
  // Before the resident is placed: no shape at all
  assert.deepEqual(traitFocus('want', { id: 'calm', cells: 2 }, context(1, { home: null })).shapes, []);
});

test('range shapes measure as their rules do', () => {
  // Home 1: one cell at 0,0, floors 1 to 3
  const calm = traitFocus('want', { id: 'calm', cells: 2 }, context(1)).shapes[0];
  assert.deepEqual([calm.min, calm.max], [[-2 * CELL_MM, -2 * CELL_MM, 0], [3 * CELL_MM, 3 * CELL_MM, 5 * STORY_MM]], 'cells on every axis, never under the plinth');
  const farm = traitFocus('want', { id: 'farm', cells: 4 }, context(1)).shapes[0];
  assert.deepEqual([farm.core.min, farm.core.max, farm.radius], [[CELL_MM / 2, CELL_MM / 2, STORY_MM / 2], [CELL_MM / 2, CELL_MM / 2, 2.5 * STORY_MM], 4 * CELL_MM], 'straight-line cells from the cell centres');
  const glare = traitFocus('hate', { id: 'glare' }, context(1)).shapes;
  assert.equal(glare.length, 0, 'an unlit floodlight has no reach');
  const lit = traitFocus('want', { id: 'lit' }, context(1)).shapes;
  assert.deepEqual(lit.map((shape) => [shape.core.min, shape.radius]), [[[10, 20, 30], 2 * CELL_MM]], 'a lit light reaches its radius');
  assert.equal(traitFocus('want', { id: 'high', floor: 3 }, context(1)).shapes[0].z, 2 * STORY_MM);
  assert.equal(traitFocus('want', { id: 'neighbour' }, context(1)).shapes.length, 5, 'four sides and above, nothing under the plinth');
});
