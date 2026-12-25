import test from 'node:test';
import assert from 'node:assert/strict';
import { PERKS } from '../js/config.js';
import { computeEffects, perkReach } from '../js/core/perkeffects.js';
import { perkFocus } from '../js/core/focus.js';
import { perkHover } from '../js/ui/residentview.js';

const at = (id, family, x, y, z = 0, extra = {}) => ({ id, family, fp: '1x1', h: 1, x, y, z, rot: 0, seed: id, mask: 15, roof: false, ...extra });
const baseValues = (id) => Object.fromEntries(Object.entries(PERKS[id].up).map(([stat, [low]]) => [stat, low]));
const resident = (key, home, id = null, rarity = 'common') => ({ key, home, rarity, perks: id ? { v: 1, perks: [{ id, values: baseValues(id) }], prefers: null } : null, notice: false, wants: [] });
const LAYOUT = [at(1, 'housing', 0, 0), at(2, 'housing', 1, 0), at(3, 'housing', 8, 0), at(4, 'smallpump', 0, 1), at(5, 'powerroom', -1, 0), at(7, 'farm', 2, 1), at(8, 'stair', 2, 0), at(9, 'smallpump', 8, 5), at(10, 'bridge', 0, 3), at(11, 'housing', 2, 2)];
const byId = new Map(LAYOUT.map((instance) => [instance.id, instance]));
const housedOf = (list) => list.map((item) => ({ key: item.key, at: byId.get(item.home), rarity: item.rarity }));
const reachOf = (id, list) => perkReach(id, baseValues(id), housedOf(list)[0], housedOf(list), LAYOUT);

test('a perk reach lights what its effect counts: pieces in a cell box, touching pieces, residents', () => {
  // Plumber: pumps within its reach get the head
  const plumber = reachOf('plumber', [resident('a', 1, 'plumber')]);
  const fx = computeEffects({ modules: LAYOUT, residents: [resident('a', 1, 'plumber')], arcology: true }).fx;
  assert.deepEqual(plumber.modules, LAYOUT.filter((instance) => fx[instance.id] && fx[instance.id].head > 0).map((instance) => instance.id));
  assert.equal(plumber.cells, PERKS.plumber.reach);
  // Electrician: relays touching the home, no cell box
  const electrician = reachOf('electrician', [resident('a', 1, 'electrician')]);
  assert.deepEqual([electrician.cells, electrician.touch, electrician.modules], [null, true, [5]]);
  // Storyteller: Commons within reach only
  const list = [resident('a', 1, 'storyteller'), resident('b', 2), resident('c', 11, null, 'rare'), resident('d', 3)];
  const story = reachOf('storyteller', list);
  const lifted = computeEffects({ modules: LAYOUT, residents: list, arcology: true }).residents;
  assert.deepEqual(story.residents, Object.keys(lifted).filter((key) => lifted[key].boosts.some((boost) => boost.source === 'storyteller')));
  assert.deepEqual(story.residents, ['b']);
  // A perk with no range has none
  assert.equal(reachOf('foreman', [resident('a', 1, 'foreman')]), null);
});

test('the focus draws a cell box round the home for a range, the touching faces for touch perks', () => {
  const home = byId.get(1);
  const box = perkFocus([{ reach: reachOf('mason', [resident('a', 1, 'mason')]), home }]);
  assert.equal(box.shapes.length, 1);
  assert.equal(box.shapes[0].type, 'box');
  assert.equal(box.tone, 'want');
  const touch = perkFocus([{ reach: reachOf('electrician', [resident('a', 1, 'electrician')]), home }]);
  assert.ok(touch.shapes.length > 0 && touch.shapes.every((shape) => shape.type !== 'box' || shape.max[0] - shape.min[0] < 50));
  assert.deepEqual(touch.modules, [5]);
});

test('perk lines carry the perk and whose it is for the hover', () => {
  const element = perkHover({ dataset: {} }, 'mason', 'o19');
  assert.deepEqual({ ...element.dataset }, { perk: 'mason', perkOf: 'o19' });
});

test('Mason: every piece in the Decor tab counts as structural, and the line says decor pieces', async () => {
  const { ARCOLOGY_BASIC } = await import('../js/config.js');
  const { isStructural } = await import('../js/core/perkeffects.js');
  const { COPY } = await import('../js/ui/copy.js');
  const decor = ARCOLOGY_BASIC.filter((entry) => entry.tab === 'decor');
  assert.ok(decor.length > 10);
  for (const entry of decor) assert.equal(isStructural({ family: entry.family, fp: entry.fp, h: entry.h, seed: entry.seed }), true, `${entry.id} counts`);
  assert.match(COPY.perkUp.mason, /decor pieces within 2 cells/);
});
