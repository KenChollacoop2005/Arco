import test from 'node:test';
import assert from 'node:assert/strict';
import { PERKS, ARCOLOGY_RENT, STRUCTURE_FAMILIES } from '../js/config.js';
import { computeEffects, isStructural } from '../js/core/perkeffects.js';
import { rentOf, planProblems } from '../js/core/arcology.js';
import { stepValues } from '../js/core/perks.js';
import { perkLine } from '../js/ui/perktext.js';

// A module at a cell, one story, no turn
const at = (id, family, x, y, z = 0, extra = {}) => ({ id, family, fp: '1x1', h: 1, x, y, z, rot: 0, seed: id, mask: 15, roof: false, ...extra });
const low = (id) => Object.fromEntries(Object.entries(PERKS[id].up).map(([stat, [value]]) => [stat, value]));
const valuesAt = (id, rarity) => Object.fromEntries(Object.keys(PERKS[id].up).map((stat) => [stat, stepValues(id, stat, rarity)[0]]));
const person = (key, home, rarity = 'common', id = null, values = null) => ({ key, home, rarity, perks: id ? { v: 1, perks: [{ id, values: values || valuesAt(id, rarity) }], prefers: null } : null, notice: false, wants: [] });
const effectsFor = (modules, residents) => computeEffects({ modules, residents, info: () => ({ owned: false }), arcology: true });
const rentFor = (effects, key, rarity) => rentOf(rarity, { mods: effects.residents[key].rent });

const HOME = at(1, 'housing', 0, 0);
const HOME_B = at(2, 'housing', 1, 0);
const HOME_C = at(3, 'housing', 2, 0);
const HOME_D = at(4, 'housing', 3, 0);

test('Steady adds at least +1 rent at Common, more for rarer residents', () => {
  const common = effectsFor([HOME], [person('a', 1, 'common', 'steady', low('steady'))]);
  assert.equal(rentFor(common, 'a', 'common'), ARCOLOGY_RENT.common + 1, 'a 4% roll on 8 rounds to 0, the floor gives 1');
  const exotic = effectsFor([HOME], [person('a', 1, 'exotic', 'steady')]);
  const percent = exotic.residents.a.rent.pct;
  assert.equal(rentFor(exotic, 'a', 'exotic'), Math.max(Math.round(ARCOLOGY_RENT.exotic * (1 + percent / 100)), ARCOLOGY_RENT.exotic + 3));
  const landmark = effectsFor([HOME], [person('a', 1, 'landmark', 'steady')]);
  assert.ok(rentFor(landmark, 'a', 'landmark') >= ARCOLOGY_RENT.landmark + 2, 'landmark floor is 2');
  assert.equal(perkLine('steady', { rent: 4 }, 'common'), '+4% rent, at least +1 Brick.');
  assert.equal(perkLine('steady', { rent: 12 }, 'exotic'), '+12% rent, at least +3 Bricks.');
});

test('Benefactor gives each tenant at least +1, at most +2 in all at Common strength, scaled for rarer holders', () => {
  const homes = [HOME, HOME_B, HOME_C, HOME_D];
  const tenants = [person('b', 2), person('c', 3), person('d', 4)];
  const common = effectsFor(homes, [person('a', 1, 'common', 'benefactor', low('benefactor')), ...tenants]);
  const gifts = ['a', 'b', 'c', 'd'].map((key) => common.residents[key].rent.flat);
  assert.deepEqual(gifts, [1, 1, 0, 0]);
  assert.equal(rentFor(common, 'b', 'common'), ARCOLOGY_RENT.common + 1);
  const landmark = effectsFor(homes, [person('a', 1, 'landmark', 'benefactor', low('benefactor')), ...tenants]);
  assert.deepEqual(['a', 'b', 'c', 'd'].map((key) => landmark.residents[key].rent.flat), [1, 1, 1, 1], 'landmark holder: up to 4 in all');
  const alone = effectsFor([HOME], [person('a', 1, 'common', 'benefactor', low('benefactor'))]);
  assert.equal(alone.residents.a.rent.flat, 1, 'the holder is a tenant too');
  assert.equal(perkLine('benefactor', { rentAll: 2 }, 'landmark'), 'Every resident pays +2% rent, at least +1 Brick each (at most +4 Bricks in all).');
});

// Structural pieces in a ring 1 to 2 cells from home
const RING = [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2], [2, -2], [-2, 2]];
const ring = (count, family = 'stair') => RING.slice(0, count).map(([x, y], index) => at(100 + index, family, x, y));

test('Mason: +1 capacity for every 4 structural pieces within 2 cells, at most +2 at Common', () => {
  const masonAt = (count, rarity = 'common', values = null) => effectsFor([HOME, ...ring(count)], [person('a', 1, rarity, 'mason', values || (rarity === 'common' ? low('mason') : null))]).capacity;
  assert.deepEqual([3, 4, 8, 12].map((count) => masonAt(count)), [0, 1, 2, 2]);
  const rare = valuesAt('mason', 'rare').bricks;
  assert.deepEqual([3, 4, 8, 12].map((count) => masonAt(count, 'rare')), [0, rare, 2 * rare, 2 * rare], `rare steps of ${rare}`);
  const far = effectsFor([HOME, ...RING.slice(0, 4).map(([x, y], index) => at(100 + index, 'stair', x * 3, y * 3))], [person('a', 1, 'common', 'mason', low('mason'))]);
  assert.equal(far.capacity, 0, 'pieces 3 cells away do not count');
  const homes = effectsFor([HOME, ...ring(4, 'housing')], [person('a', 1, 'common', 'mason', low('mason'))]);
  assert.equal(homes.capacity, 0, 'homes are not structural');
  const core = effectsFor([HOME, ...ring(3), at(200, 'core', 2, 1, 0, { hub: true })], [person('a', 1, 'common', 'mason', low('mason'))]);
  assert.equal(core.capacity, 0, 'the Core supplies, so it is not structural');
  assert.equal(perkLine('mason', { bricks: 1 }, 'common'), '+1 Brick of capacity for every 4 stairs, arches, bridges and other structural pieces within 2 cells (at most +2).');
});

test('structural pieces: the listed families, never homes, amenities, sources or the Core', () => {
  for (const family of STRUCTURE_FAMILIES) assert.equal(isStructural(at(1, family, 0, 0)), true, family);
  for (const family of ['housing', 'studio', 'clinic', 'solar', 'raincatcher', 'farm', 'smallpump', 'powerroom', 'lamppost', 'vent']) assert.equal(isStructural(at(1, family, 0, 0)), false, family);
  assert.equal(isStructural(at(1, 'core', 0, 0, 0, { hub: true })), false);
});

test('the filing check adds Mason capacity to the plan, as the Worker does', async () => {
  const { basicById } = await import('../js/core/arcology.js');
  const { PIECE_ID_BASE } = await import('../js/config.js');
  const home = basicById('home');
  const stair = basicById('stair');
  const cells = [[1, 0], [0, 1], [1, 1], [2, 0]];
  const pieces = [{ key: home.key, cell: [0, 0, 0], rot: 0 }, ...cells.map(([x, y]) => ({ key: stair.key, cell: [x, y, 0], rot: 0 }))];
  const plan = { pieces, residents: { o1: PIECE_ID_BASE }, wires: { connections: [], cuts: [] }, skins: {} };
  const residents = { o1: { rarity: 'common', status: 'collection', perks: { v: 1, perks: [{ id: 'mason', values: low('mason') }], prefers: null } } };
  const checked = planProblems(plan, { groups: [], residents });
  assert.equal(checked.capacity.perks, 1);
  const without = planProblems({ ...plan, pieces: pieces.slice(0, 4) }, { groups: [], residents });
  assert.equal(without.capacity.perks, undefined);
  assert.equal(checked.capacity.total - without.capacity.total, 1);
});
