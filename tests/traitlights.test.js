import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECE_ID_BASE } from '../js/config.js';
import { normalizeVariant } from '../js/core/catalog.js';
import { variantKey } from '../js/core/grid.js';
import { assignServices, lightIds, LIGHT_FUNCTIONS } from '../js/core/modfunctions.js';
import { planServiceRent } from '../js/core/arcology.js';
import { computeEffects } from '../js/core/perkeffects.js';
import { attachFx } from '../js/core/fx.js';
import { lightPlan } from '../js/core/lights.js';

const variant = (family, fp = '1x1') => normalizeVariant({ family, fp, h: 1, seed: 3 });
// One owned group per piece: Ken's Canteen 5 needs a light within 2 cells
const group = (family, fn, extra = [], fp = '1x1') => {
  const plain = variant(family, fp);
  return { key: `${variantKey(plain)}#${family}${fn}`, plain, variant: plain, rarity: 'rare', fn, extra, mod: null };
};
const CANTEEN = group('canteen', 'community', ['lit']);

// A plan of these groups at these cells; keys are the group keys
function planOf(entries) {
  const groups = entries.map(([item]) => item);
  const plan = { pieces: entries.map(([item, x]) => ({ key: item.key, cell: [x, 0, 0], rot: 0 })), residents: {} };
  const fixed = groups.map((item) => ({ ...item, key: item.key }));
  return { plan, groups: fixed };
}
// Variant map by group key, as planModules reads it
const withKeys = (groups) => groups.map((item) => ({ ...item, variant: item.plain }));

// The canteen's missing requirements, filing check path (shared with the Worker)
function filingMissing(light, distance) {
  const { plan, groups } = planOf([[CANTEEN, 0], [light, distance]]);
  return planServiceRent(plan, withKeys(groups), [], () => true).amenities[PIECE_ID_BASE].missing;
}

test("Ken's Night clinic counts as a light for his Canteen 5, in the filing check", () => {
  assert.deepEqual(filingMissing(group('clinic', 'nightclinic'), 2), [], 'within 2 cells');
  assert.ok(filingMissing(group('clinic', 'nightclinic'), 4).includes('lit'), 'too far away');
  assert.ok(filingMissing(group('clinic', null), 2).includes('lit'), 'a plain clinic is no light');
});

test('a Warm light floodlight and a Solar lamp floodlight count as lights', () => {
  assert.deepEqual(filingMissing(group('floodlight', 'warmlight'), 2), []);
  assert.deepEqual(filingMissing(group('floodlight', 'solarlamp'), 1), []);
});

test('every function or trait that gives a light is listed', () => {
  for (const fn of ['lamp', 'latenight', 'nightclinic', 'neon']) assert.ok(LIGHT_FUNCTIONS.includes(fn), fn);
  assert.ok(!LIGHT_FUNCTIONS.includes('community'));
  const modules = [{ id: 1 }, { id: 2 }];
  assert.deepEqual([...lightIds(modules, (id) => (id === 2 ? 'neon' : null))], [2]);
});

test('in the browser: the canteen works beside a Night clinic, and nearby residents count as lit', () => {
  const canteen = { ...variant('canteen'), id: PIECE_ID_BASE, x: 0, y: 0, z: 0, rot: 0 };
  const clinic = { ...variant('clinic'), id: PIECE_ID_BASE + 1, x: 2, y: 0, z: 0, rot: 0 };
  const homeAt = { ...variant('housing'), id: PIECE_ID_BASE + 2, x: 2, y: 2, z: 0, rot: 0 };
  const fns = { [canteen.id]: ['community', ['lit']], [clinic.id]: ['nightclinic', []] };
  const info = (id) => (fns[id] ? { owned: true, rarity: 'rare', fn: fns[id][0], extra: fns[id][1], mod: null, special: null } : { owned: false });
  const effects = computeEffects({ modules: [canteen, clinic, homeAt], residents: [{ key: 'r1', home: homeAt.id, rarity: 'common', perks: null, wants: [], hates: [] }], info, arcology: true });
  assert.ok(effects.standIns.some((entry) => entry.id === canteen.id), 'the canteen is working on geometry');
  const lights = lightPlan(attachFx([canteen, clinic, homeAt].map((item) => ({ ...item })), effects), null);
  assert.ok(lights.sources.some((source) => source.module === clinic.id && source.lit && source.radius >= 2), 'the clinic lights its surroundings');
  // Same rule without the clinic's trait: the canteen misses its light
  const plain = computeEffects({ modules: [canteen, { ...clinic }], residents: [], info: (id) => (id === canteen.id ? info(id) : { owned: true, rarity: 'rare', fn: null, extra: [], mod: null }), arcology: true });
  assert.ok(!plain.standIns.some((entry) => entry.id === canteen.id));
});

test('the light rule reaches the shared service assignment directly', () => {
  const canteen = { ...variant('canteen'), id: 1, x: 0, y: 0, z: 0, rot: 0 };
  const clinic = { ...variant('clinic'), id: 2, x: 1, y: 0, z: 0, rot: 0 };
  const amenities = [{ instance: canteen, rarity: 'rare', fn: 'community', extra: ['lit'] }];
  assert.equal(assignServices({ amenities, homes: [], modules: [canteen, clinic], supplied: () => true }).amenities[1].reason, 'lit');
  assert.equal(assignServices({ amenities, homes: [], modules: [canteen, clinic], supplied: () => true, lights: new Set([2]) }).amenities[1].reason, null);
});
