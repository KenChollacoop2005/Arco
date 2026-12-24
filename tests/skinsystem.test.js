import test from 'node:test';
import assert from 'node:assert/strict';
import { variantKey } from '../js/core/grid.js';
import { designOf, pieceVariant } from '../js/core/owned.js';
import { basicPieces, ownedGroups, skinTargetsOf } from '../js/core/arcology.js';
import { withLooks, savedLook, stampLook } from '../js/core/basiclooks.js';
import { buildRecipe } from '../js/core/recipes.js';
import { createCollection } from '../js/core/collection.js';
import { createTombstones } from '../js/core/sync.js';
import { createScopedStorage, scopeOf } from '../js/core/devicescope.js';
import { skinShows, skinProblem, wornMask } from '../js/core/skinfit.js';
import { COPY } from '../js/ui/copy.js';

// Plain map storage like localStorage
function memory() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}

const basic = (id) => basicPieces().find((entry) => entry.id === id).variant;
// A basic piece placed where the Arcology puts it, look locked at that cell
const placedBasic = (id, x, pieceId = 1000) => {
  const instance = { ...basic(id), id: pieceId, x, y: 0, z: 0, rot: 0 };
  return { ...instance, ...stampLook(instance) };
};
// Wearing a design as the Arcology does: its key and its seed
const wearing = (instance, entry) => ({ ...instance, skin: entry.key, ws: designOf(entry.variant).seed });
const bodyOf = (instance) => JSON.stringify(buildRecipe(withLooks([instance])[0], 0.1, {}).ops);
// Ken's canteen 5, an owned amenity shown at mask 0
const CANTEEN = { ...pieceVariant({ family: 'canteen', fp: '2x2', seed: 4242 }), id: 1005, x: 4, y: 4, z: 0, rot: 0 };

test('Save skin keeps the look each piece shows, so saves in a row all land', () => {
  const store = createCollection(memory());
  const homes = [placedBasic('home', 0, 1000), placedBasic('home', 3, 1001), placedBasic('home', 6, 1002)];
  const results = homes.map((home) => store.add(savedLook(home), ''));
  assert.deepEqual(results.map((result) => result.added), [true, true, true], 'every new look saves');
  assert.equal(new Set(results.map((result) => result.key)).size, 3);
  assert.equal(store.add(savedLook(homes[1]), '').added, false, 'the same look again is already saved');
  for (const [index, home] of homes.entries()) assert.equal(store.list()[index].variant.seed, withLooks([home])[0].lk, 'the design seed is the shown look');
});

test('saves from different pieces and families, and an owned piece, each keep their own design', () => {
  const store = createCollection(memory());
  const pieces = [placedBasic('home', 0, 1000), placedBasic('studio', 3, 1001), placedBasic('fins', 6, 1002), CANTEEN];
  for (const piece of pieces) assert.equal(store.add(savedLook(piece), '').added, true, piece.family);
  assert.deepEqual(store.list().map((entry) => entry.variant.family), pieces.map((piece) => piece.family));
  assert.equal(store.list()[3].variant.seed, CANTEEN.seed, 'an unworn owned piece saves its own seed');
});

test('a piece wearing a design saves that design, not its own look', () => {
  const store = createCollection(memory());
  store.add(savedLook(placedBasic('home', 0, 1000)), '');
  const source = store.list()[0];
  const worn = wearing(placedBasic('home', 3, 1001), source);
  assert.equal(store.add(savedLook(worn), '').added, false, 'already saved: it is the same design');
});

test('the drawer lists designs of the same kind and size, named in saved order', () => {
  const store = createCollection(memory());
  for (const piece of [placedBasic('home', 0, 1000), placedBasic('home', 3, 1001), placedBasic('studio', 6, 1002)]) store.add(savedLook(piece), '');
  const home = basic('home');
  const listed = store.list().filter((entry) => entry.variant.family === home.family && entry.variant.fp === home.fp);
  assert.equal(listed.length, 2);
  const names = listed.map((entry, index) => COPY.arcologySkinDesign.replace('{number}', index + 1));
  assert.equal(new Set(names).size, 2, 'each listed design has its own name');
  assert.ok(names.every((name) => !name.includes('{')));
});

test('applying a design to a piece of the same family shows that design', () => {
  const store = createCollection(memory());
  const source = placedBasic('home', 0, 1000);
  const target = placedBasic('home', 5, 1001);
  store.add(savedLook(source), '');
  const entry = store.list()[0];
  assert.notEqual(bodyOf(target), bodyOf(source), 'two cells give two looks to start');
  assert.equal(skinProblem(target, designOf(entry.variant)), '');
  assert.equal(bodyOf(wearing(target, entry)), bodyOf(source), 'the worn piece now looks like the saved one');
});

test('a design that does not fit says so: another kind, or a piece it does not change', () => {
  const store = createCollection(memory());
  store.add(savedLook(placedBasic('studio', 0, 1000)), '');
  const studio = designOf(store.list()[0].variant);
  assert.equal(skinProblem(placedBasic('home', 3, 1001), studio), 'no-fit');
  const walkway = { ...pieceVariant({ family: 'walkway', fp: '1x2', seed: 3 }), id: 1009, x: 0, y: 0, z: 0, rot: 0 };
  assert.equal(skinProblem(walkway, { ...designOf({ ...walkway, seed: 99 }), mask: 0 }), 'fixed');
  assert.ok(COPY.arcologySkinRefused['no-fit'] && COPY.arcologySkinRefused.fixed && COPY.arcologySkinNoneHere && COPY.applySkinFixed);
  // Ken, Run M8: the drawer for a piece with no skins says only that, so its old line is gone
  assert.equal(COPY.arcologySkinFixed, undefined);
});

test("Ken's canteen and owned homes change when they wear a design", () => {
  // The canteen is drawn by its display build, which a design's seed reshapes
  assert.equal(skinShows(CANTEEN), true);
  assert.equal(skinProblem(CANTEEN, designOf({ ...CANTEEN, seed: 99 })), '');
  const groups = ownedGroups([{ id: 5, family: 'canteen', fp: '2x2', seed: 4242, rarity: 'rare' }]);
  assert.equal(skinTargetsOf(designOf({ ...CANTEEN, seed: 99 }), groups, []).filter((group) => skinShows(group.plain)).length, 1);
  // An owned home has no facades of its own: it wears the design's faces and look
  const ownedHome = { ...pieceVariant({ family: 'housing', fp: '1x1', seed: 11 }), id: 1010, x: 0, y: 0, z: 0, rot: 0 };
  const source = placedBasic('home', 3, 1001);
  const design = { ...designOf(savedLook(source)), mask: savedLook(source).mask };
  assert.equal(wornMask(ownedHome, design), source.mask);
  assert.equal(skinProblem(ownedHome, design), '');
  const worn = { ...ownedHome, skin: 'k', ws: design.seed, wm: wornMask(ownedHome, design) };
  assert.notEqual(bodyOf(worn), bodyOf(ownedHome));
  assert.equal(withLooks([worn])[0].mask, source.mask, 'drawn with the design faces');
  assert.equal(worn.mask, 0, 'the piece itself keeps mask 0, so its key, ports and price stay');
  assert.equal(wornMask(CANTEEN, design), null, 'amenities keep their own display faces');
});

test('removing a design leaves a deletion record, and the rest stay after a reload', () => {
  const base = memory();
  const tombstones = createTombstones(base);
  const store = createCollection(base, { removed: (key) => tombstones.add('collection', key) });
  store.add(savedLook(placedBasic('home', 0, 1000)), '');
  store.add(savedLook(placedBasic('home', 3, 1001)), '');
  const [gone, kept] = store.list().map((entry) => entry.key);
  store.remove(gone);
  assert.ok(tombstones.list('collection')[gone], 'the Arcology reads this to take the skin off');
  const reloaded = createCollection(base);
  assert.deepEqual(reloaded.load().map((entry) => entry.key), [kept]);
  assert.equal(designOf(reloaded.list()[0].variant).seed, designOf(store.list()[0].variant).seed);
});

test('designs stay with the account that saved them', () => {
  const store = createScopedStorage(memory(), scopeOf(2));
  const kens = createCollection(store);
  kens.add(savedLook(placedBasic('home', 0, 1000)), '');
  store.use(scopeOf(5));
  assert.deepEqual(createCollection(store).load(), []);
  store.use(scopeOf(2));
  assert.equal(createCollection(store).load().length, 1);
});

test('saving changes nothing on the piece; unworn pieces and Sandbox pieces keep their look and print', () => {
  const home = placedBasic('home', 0, 1000);
  const before = JSON.stringify(home);
  const bodyBefore = bodyOf(home);
  savedLook(home);
  assert.equal(JSON.stringify(home), before);
  assert.equal(bodyOf(home), bodyBefore);
  const sandbox = { family: 'housing', fp: '1x1', h: 2, seed: 77, mask: 5, roof: true, id: 1, x: 0, y: 0, z: 0, rot: 0 };
  assert.equal(savedLook(sandbox), sandbox, 'a Sandbox piece saves as it always did');
  assert.equal(variantKey(savedLook(CANTEEN)), variantKey(CANTEEN), 'an owned piece keeps its rolled key');
});
