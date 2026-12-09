import test from 'node:test';
import assert from 'node:assert/strict';
import { RESIDENT_LIKE_CHANCE, RESIDENT_LIKE_TIERS, RESIDENT_LIKE_BOOST, RESIDENT_LIKE_CELLS, CELL_MM } from '../js/config.js';
import { CROPS } from '../js/core/crops.js';
import { rollLike, likeOf, likeMet, withLikeBoosts } from '../js/core/likes.js';
import { offerRow, ownedResidentView, INSERT_RESIDENT_SQL } from '../server/src/owned.js';
import { likeRows, fillSql } from '../tools/backfill-likes.js';

const home = { id: 5, family: 'housing', fp: '1x1', h: 1, x: 0, y: 0, z: 1, rot: 0 };
const plant = (crop, cells, extra = {}) => ({ crop, x: (0.5 + cells) * CELL_MM, y: 0.5 * CELL_MM, share: 1, sprout: false, ...extra });

test('likes: about 35% of residents like a crop, only tiers 1 to 3, the same seed always rolls the same', () => {
  let liking = 0;
  for (let seed = 1; seed <= 4000; seed++) {
    const like = rollLike(seed * 7919);
    assert.equal(rollLike(seed * 7919), like);
    if (!like) continue;
    liking += 1;
    assert.ok(CROPS[like].tier >= RESIDENT_LIKE_TIERS[0] && CROPS[like].tier <= RESIDENT_LIKE_TIERS[1], like);
  }
  assert.ok(Math.abs(liking / 4000 - RESIDENT_LIKE_CHANCE) < 0.03, `${liking} of 4000`);
  assert.equal(likeOf(''), null);
  assert.equal(likeOf('nonsense'), null);
  assert.equal(likeOf('basil'), 'basil');
});

test('a like is met by a grown plant of that crop within the farm want reach, never a sprout or a young plant', () => {
  assert.equal(likeMet(home, 'basil', [plant('basil', RESIDENT_LIKE_CELLS)]), true);
  assert.equal(likeMet(home, 'basil', [plant('basil', RESIDENT_LIKE_CELLS + 0.2)]), false);
  assert.equal(likeMet(home, 'basil', [plant('mint', 1)]), false);
  assert.equal(likeMet(home, 'basil', [plant('basil', 1, { share: 0.6 })]), false);
  assert.equal(likeMet(home, 'basil', [plant('basil', 1, { sprout: true })]), false);
});

test('the bonus is half a want on the boost, only for residents whose like is met', () => {
  const evaluations = [{ id: 'o1', home: 5, boost: 0.25 }, { id: 'o2', home: 5 }, { id: 'o3', home: null }];
  const likes = { o1: 'basil', o2: 'pea', o3: 'basil' };
  const out = withLikeBoosts(evaluations, (key) => likes[key], [home], [plant('basil', 1)]);
  assert.equal(out[0].boost, 0.25 + RESIDENT_LIKE_BOOST);
  assert.deepEqual(out[0].like, { crop: 'basil', met: true });
  assert.equal(out[1].boost, undefined);
  assert.deepEqual(out[1].like, { crop: 'pea', met: false });
  assert.equal(out[2], evaluations[2]);
  assert.equal(RESIDENT_LIKE_BOOST, 0.5);
});

test('ownership rolls and stores the like; the view reads it; the back-fill rolls the same and only fills empty rows', () => {
  const offers = { r1: { name: 'Ana', looks: 4242, exotic: null } };
  const rolls = { residents: [{ id: 'r1', rarity: 'common', perk: null, temperament: 'easy' }] };
  const bound = offerRow(9, rolls, offers, 'r1', 1, 'daily');
  assert.equal(INSERT_RESIDENT_SQL.match(/\?\d+/g).length, bound.length);
  assert.equal(bound.at(-1), rollLike(4242));
  const row = { id: 3, data: JSON.stringify({ name: 'Ana' }), rarity: 'common', source: 'daily', status: 'collection', acquired: 1, perk: null, perks: null, likes: 'basil' };
  assert.equal(ownedResidentView(row).likes, 'basil');
  assert.equal(ownedResidentView({ ...row, likes: null }).likes, null);
  const rolled = likeRows([{ id: 3, seed: 4242, name: 'Ana' }]);
  assert.deepEqual(rolled, [{ id: 3, name: 'Ana', likes: rollLike(4242) }]);
  assert.match(fillSql(rolled), /WHERE id = 3 AND likes IS NULL;$/);
});
